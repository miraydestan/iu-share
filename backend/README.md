# IUShare Backend

ASP.NET Core Web API (`.NET 10`) and PostgreSQL 17 backend for the IUShare Istanbul University marketplace application.

## Prerequisites

- **Docker Desktop** (running with WSL2 / Docker Engine and Docker Compose)
- **.NET 10 SDK** (`10.0.x`)

---

## Local PostgreSQL Setup (Docker Compose)

All commands below should be run from the `backend/` directory.

### 1. Create `.env` from `.env.example`

```powershell
Copy-Item .env.example .env
```

Replace placeholder passwords in `backend/.env`.
- Host port defaults to `5433` (`127.0.0.1:5433 -> 5432`).
- `.env` is ignored by `backend/.gitignore` and must never be committed.

### 2. Start / Stop PostgreSQL

```powershell
docker compose up -d     # Start PostgreSQL 17
docker compose ps        # Wait until status reports (healthy)
docker compose stop      # Stop container while preserving data volume
docker compose down      # Remove container/network while preserving iushare_postgres_data
```

> **Warning:** Never run `docker compose down -v` unless you intentionally want to permanently delete `iushare_postgres_data`.

---

## Required Configuration & Secrets

Never hardcode database credentials, JWT signing keys, OTP peppers, or SMTP credentials in `appsettings.json` or `appsettings.Development.json`. Supply all secrets via **.NET User Secrets** (local development) or **environment variables** (staging/production). Startup validation (`ValidateOnStart`) fails fast if any required secret is missing, weak (< 32 UTF-8 bytes), whitespace-padded, placeholder-valued, or reused across JWT and OTP hashing.

```powershell
# Database connection string
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5433;Database=iushare_dev;Username=iushare_user;Password=<POSTGRES_PASSWORD>" --project IUShare.API/IUShare.API.csproj

# JWT signing key (>= 32 random UTF-8 bytes)
dotnet user-secrets set "Jwt:SigningKey" "<RANDOM_32_PLUS_BYTE_JWT_SECRET>" --project IUShare.API/IUShare.API.csproj

# Dedicated OTP HMAC pepper (>= 32 random UTF-8 bytes, MUST differ from Jwt:SigningKey)
dotnet user-secrets set "AuthSecurity:OtpPepper" "<SEPARATE_RANDOM_32_PLUS_BYTE_OTP_PEPPER>" --project IUShare.API/IUShare.API.csproj
```

### University Email Domain Allowlist & Student Verification Semantics

- Registration is restricted to **strict ASCII** email addresses on exact domains configured in `AuthSecurity:AllowedEmailDomains` (defaulted in `appsettings.json` to `["ogr.iu.edu.tr", "istanbul.edu.tr"]`, with `+` subaddressing disabled by default via `AuthSecurity:AllowEmailSubaddressing = false`). Non-ASCII characters (including Unicode homoglyphs and Turkish characters) and unapproved subdomains are rejected with `400 Bad Request`.
- **Important Pre-Production Prerequisite:** The default domains `ogr.iu.edu.tr` and `istanbul.edu.tr` are **not** assumed to be authoritative student-only domains (for example, `istanbul.edu.tr` may include faculty, staff, or alumni). Before production deployment, the project owner must confirm the exact allowed domains against official Istanbul University IT documentation and update `AuthSecurity__AllowedEmailDomains__*` accordingly.
- **Email Ownership vs. Active Student Verification:** Completing `POST /api/auth/verify-email` proves ownership of the registered email inbox (`IsEmailVerified = true`, `EmailVerifiedAtUtc` set). It does **not** automatically set `IsVerifiedStudent = true`. Proving active student enrollment is a separate domain concern reserved for an explicit student-verification workflow.

### Email Delivery (SMTP vs Development Console)

- **Development / Testing:** `Email:Provider = "Console"` works with zero SMTP credentials. In `Development`, `ConsoleEmailSender` writes the plain-text verification/reset email to the local dev log; outside `Development`, OTPs are never logged.
- **Staging / Production:** `Email:Provider = "Smtp"` is strictly enforced at startup (`Console`, `.local` sender addresses, and `SecurityMode = None` are all rejected outside `Development`/`Testing`).
  - Configure `Email__SmtpHost`, `Email__SmtpPort`, `Email__SecurityMode` (`StartTls` for port 587 or `SslOnConnect` for port 465), `Email__FromAddress`, `Email__Username`, and `Email__Password`.

---

## Phase 3 Authentication & Authorization Architecture

### Core Security Controls

1. **Password Hashing:** ASP.NET Core Identity `PasswordHasher<User>` (`IdentityV3`, PBKDF2-HMAC-SHA512, 128-bit salt, 256-bit subkey, **`220,000` iterations**). Supports transparent automatic rehash upgrades (`SuccessRehashNeeded`).
2. **OTP Hashing:** 6-digit codes generated with `RandomNumberGenerator.GetInt32` and hashed using **keyed HMAC-SHA256** (`AuthSecurity:OtpPepper`, strictly independent of `Jwt:SigningKey`) bound to purpose (`email-verify` vs `password-reset`), `tokenId`, `userId`, and code; verified in constant time via `CryptographicOperations.FixedTimeEquals`. Plaintext OTPs and unsalted SHA-256 hashes are never persisted.
3. **JWT Access Tokens:** Short-lived (15 min default), HS256-signed, carrying `sub`, `email`, `role`, `email_verified`, `ver` (`TokenVersion`), `jti`, `iat`, `exp`, `iss`, `aud`. `JwtBearerEvents.OnTokenValidated` checks live DB state (`IsActive`, `IsEmailVerified`, `TokenVersion`, and current `Role`) once per request, synchronizes `role` and `email_verified` claims, and shares the request-scoped validated user snapshot via `HttpContext.Items` with `JwtCurrentUserContext` (no cross-request caching). `AuthorizationPolicies.VerifiedUser` enforces `email_verified == "true"`.
4. **Refresh Token Rotation & Reuse Detection:** 512-bit opaque tokens stored strictly as SHA-256 hashes with `FamilyId` tracking and unique 1:1 `ReplacedByTokenId` chains. Presenting an already-revoked refresh token revokes the entire session family (`RevokedReason = "ReuseDetected"`) and bumps `User.TokenVersion`.
5. **Concurrency & Transaction Boundaries:** Expensive PBKDF2 password verification and hashing run **outside** PostgreSQL transactions so `FOR UPDATE` row locks are held only for brief atomic state checks and writes. All OTP issuances, verifications, logins, password resets, and refresh rotations re-validate current state under per-user PostgreSQL `SELECT id AS "Value" FROM users WHERE ... FOR UPDATE` locks, backed by database filtered unique indexes (`uq_email_verification_tokens_user_id_active`, `uq_password_reset_tokens_user_id_active`, `uq_refresh_tokens_replaced_by_token_id`).
6. **Email Delivery Consistency:** Transactions commit **before** calling `IEmailSender.SendAsync` so rolled-back transactions never send invalid OTPs. If SMTP dispatch fails after commit, a compensating update revokes the undelivered token and returns `503 Service Unavailable` with a generic delivery error message. Compensated undelivered tokens cannot be consumed and do **not** trigger the 60-second resend cooldown, allowing immediate retry once SMTP recovers (in the rare case of a process crash between commit and SMTP send, the user can request a new code after the cooldown elapses).
7. **Rate Limiting & Anti-Enumeration:** Dedicated fixed-window IP rate limiters protect `/register` (10/15m), `/login` (15/5m), OTP endpoints (10/5m), and `/refresh` (30/5m). `/login` performs timing-equalized dummy password verification and returns an identical generic `401 Unauthorized` response for unknown emails, wrong passwords, locked accounts, inactive accounts, and unverified accounts; expired lockouts reset failed-attempt counters cleanly. `/resend-verification` (including during cooldown) and `/forgot-password` return identical generic `200 OK` responses to prevent account enumeration.
8. **Authorization & Dev Fallback:** Protected endpoints use `[Authorize]` with `JwtCurrentUserContext` resolving identity strictly from validated claims and the request-scoped DB snapshot. `DevIdentity` (`X-Dev-User-Id`) is disabled by default, completely ignored when an `Authorization` header is present, and **always fails closed (`401`) outside `Development`/`Testing`**.

---

## Authentication API Endpoints (`/api/auth`)

| Method | Route | Auth | Status Codes | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `201`, `400`, `409`, `429`, `503` | Register user with approved ASCII IU domain & email 6-digit OTP |
| `POST` | `/api/auth/verify-email` | Public | `200`, `400`, `429` | Verify 6-digit OTP, set `IsEmailVerified = true` & `EmailVerifiedAtUtc` (does not alter `IsVerifiedStudent`) |
| `POST` | `/api/auth/resend-verification` | Public | `200`, `400`, `429`, `503` | Resend verification OTP (generic `200 OK` during 60s cooldown; no cooldown after SMTP failure compensation) |
| `POST` | `/api/auth/login` | Public | `200`, `400`, `401`, `429` | Sign in verified active user; returns JWT + rotating refresh token (generic `401` on all credential/account-state failures) |
| `POST` | `/api/auth/refresh` | Public | `200`, `400`, `401`, `403`, `429` | Rotate refresh token & issue new JWT; detects replay/reuse |
| `POST` | `/api/auth/logout` | `[Authorize]` | `204`, `400`, `401`, `403` | Revoke caller's own refresh token (idempotent; blocks cross-user IDOR) |
| `POST` | `/api/auth/logout-all` | `[Authorize]` | `204`, `401` | Revoke all active refresh tokens & invalidate all JWTs (`TokenVersion++`) |
| `POST` | `/api/auth/forgot-password` | Public | `200`, `400`, `429`, `503` | Send 6-digit reset OTP if eligible (generic anti-enumeration response) |
| `POST` | `/api/auth/reset-password` | Public | `200`, `400`, `429` | Verify reset OTP for active verified user, update password hash, revoke all active sessions |
| `GET` | `/api/auth/me` | `[Authorize]` | `200`, `401`, `403` | Return authenticated user's `UserProfileDto` |

### Example Mobile Contracts

**Login (`POST /api/auth/login`):**
```json
// Request
{
  "email": "student@ogr.iu.edu.tr",
  "password": "StrongPassword!123",
  "deviceName": "iPhone 15"
}

// 200 OK Response
{
  "accessToken": "<jwt>",
  "accessTokenExpiresAtUtc": "2026-12-01T15:15:00Z",
  "refreshToken": "<opaque-512-bit-base64url>",
  "refreshTokenExpiresAtUtc": "2026-12-15T15:00:00Z",
  "tokenType": "Bearer",
  "user": {
    "id": "019...",
    "email": "student@ogr.iu.edu.tr",
    "fullName": "Miray Destan",
    "university": "İstanbul Üniversitesi",
    "faculty": "İktisat Fakültesi",
    "department": "Yönetim Bilişim Sistemleri",
    "grade": "3. Sınıf",
    "avatarUrl": null,
    "role": "Student",
    "isEmailVerified": true,
    "isVerifiedStudent": false,
    "createdAtUtc": "2026-12-01T14:55:00Z",
    "updatedAtUtc": "2026-12-01T15:00:00Z"
  }
}
```

### Mobile Client Expectations (Expo / React Native)

- Store `accessToken` and `refreshToken` **exclusively in `expo-secure-store`** (Keychain on iOS / Keystore on Android) under separate keys — **never** store refresh tokens in `AsyncStorage`.
- Send `Authorization: Bearer <accessToken>` on all protected requests.
- Implement a **single-flight refresh lock (shared Promise)** when intercepting `401` responses so parallel mobile requests never replay the same refresh token concurrently (which triggers server-side reuse detection and revokes the session family).
- Parse RFC 7807 `application/problem+json` responses (`title`, `detail`, `errors`, `traceId`) consistently.

---

## Building, Testing & Migrations

```powershell
# Build solution
dotnet build IUShare.sln -c Release

# Run automated PostgreSQL integration tests (isolated ephemeral iushare_test_* DB, never touches iushare_dev)
dotnet test IUShare.sln -c Release

# Check pending EF Core model changes
dotnet ef migrations has-pending-model-changes --project IUShare.API/IUShare.API.csproj --startup-project IUShare.API/IUShare.API.csproj

# Apply pending migrations to local development database (when explicitly ready)
dotnet ef database update --project IUShare.API/IUShare.API.csproj --startup-project IUShare.API/IUShare.API.csproj

# Run API (Development)
dotnet run --project IUShare.API/IUShare.API.csproj --launch-profile http
```

- OpenAPI spec (Development): `http://localhost:5177/openapi/v1.json`
- Swagger UI (Development): `http://localhost:5177/swagger`
- API health: `http://localhost:5177/api/health`
- Database health: `http://localhost:5177/api/health/db`
