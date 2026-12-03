# Vefalaş — İstanbul University Campus Marketplace

**Vefalaş** (*"Al, Sat, Paylaş. Kampüste buluş."*) is a full-stack mobile marketplace and campus sharing platform built for İstanbul University students (`@ogr.iu.edu.tr` and `@istanbul.edu.tr`). Students can list items for sale, rent, or borrow requests, save favorites, upload listing and profile photos, and exchange real-time text and photo messages over SignalR.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Mobile** | React Native `0.88`, Expo SDK `58`, Expo Router `58`, TypeScript, `expo-secure-store`, `expo-image`, `expo-image-picker`, `@microsoft/signalr` |
| **Backend** | ASP.NET Core Web API (`.NET 10`), ASP.NET Core SignalR, Entity Framework Core `10`, Npgsql |
| **Database** | PostgreSQL `17` (Docker) |
| **Auth & Security** | JWT Bearer (HS256 + DB `TokenVersion` validation), rotating Refresh Tokens with reuse-family revocation, PBKDF2 (220k iterations), HMAC-SHA256 6-digit OTP verification, strict ASCII IU email validation, per-endpoint Rate Limiting |

---

## Architecture Overview (Phase 5)

```text
Expo Mobile App (iOS / Android / Web)
 ├── REST API (JWT Bearer + Single-Flight Refresh) ──▶ ASP.NET Core Web API (.NET 10)
 ├── Multipart Media Uploads (Images / Chat Photos) ──▶ IFileStorageService (Local / Docker Volume)
 └── SignalR Real-Time Hub (/hubs/chat, JWT Auth)   ──▶ ChatHub + SignalRChatRealtimeNotifier
                                                              │
                                                              ▼
                                                      PostgreSQL 17
```

---

## Real-Time Messaging Architecture (SignalR)

- **Hub Endpoint:** `/hubs/chat` (`[Authorize]`, mapped via `app.MapHub<ChatHub>("/hubs/chat")`).
- **Authentication:** Uses the same JWT Bearer pipeline (`JwtBearerOptionsSetup` + `SubClaimUserIdProvider`). Clients authenticate via `Authorization: Bearer <token>` or SignalR's `access_token` query parameter strictly on `/hubs/chat` when headers are unavailable during WebSocket upgrades. Tokens are never logged.
- **Persistence-First Delivery:** Every message (sent via REST `POST /api/conversations/{id}/messages`, `POST /api/conversations/{id}/messages/media`, or Hub `SendMessage`) is validated for conversation membership, deduplicated via optional `clientMessageId`, persisted to PostgreSQL inside a transaction, and **then** broadcast to all connected devices of both participants via `Clients.Users(...)`.
- **Delivery & Read Receipts:**
  - `Sent` → persisted in PostgreSQL.
  - `Delivered` → recipient client invokes `AcknowledgeDelivered(conversationId, messageId)` (or `POST /api/conversations/{id}/messages/{messageId}/delivered`) and sender receives `MessageDelivered`.
  - `Read` → opening a chat invokes `POST /api/conversations/{id}/read` (or Hub `MarkAsRead`), clearing unread counts and broadcasting `MessagesRead` to both participants.
- **Lifecycle Resilience:** Mobile `signalRClient` + `MessagingProvider` automatically reconnect with exponential backoff, resync missed messages on reconnect or foreground (`AppState`), reconnect on token rotation (`onTokensRefreshed`), and tear down cleanly on logout or session expiry.

---

## Key API Endpoints

### Authentication & Profile
- `POST /api/auth/register` — Register with `@ogr.iu.edu.tr` / `@istanbul.edu.tr`
- `POST /api/auth/verify-email` / `POST /api/auth/resend-verification` — 6-digit OTP verification
- `POST /api/auth/login` / `POST /api/auth/refresh` / `POST /api/auth/logout` / `POST /api/auth/logout-all`
- `POST /api/auth/forgot-password` / `POST /api/auth/reset-password`
- `GET /api/users/me` / `PUT /api/users/me` / `GET /api/users/{id}/listings`

### Marketplace & Favorites
- `GET /api/listings` (search, `type`, `category`, `condition`, `isFree`, `minPrice`, `maxPrice`, `location`, `sortBy`, pagination)
- `GET /api/listings/{id}` / `POST /api/listings` / `PUT /api/listings/{id}` / `DELETE /api/listings/{id}` / `POST /api/listings/{id}/views`
- `GET /api/favorites` / `POST /api/favorites/{listingId}` / `DELETE /api/favorites/{listingId}` / `GET /api/favorites/{listingId}/status`

### Conversations & Real-Time Messaging (Phase 5)
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/conversations` | Create or reuse 1-to-1 conversation for `{ "listingId": "<guid>" }` (201 new / 200 existing; self-chat rejected 400) |
| `GET` | `/api/conversations?page=1&pageSize=20` | Paginated conversations ordered by latest activity with `unreadCount` & `lastMessagePreview` |
| `GET` | `/api/conversations/unread-count` | Total unread messages across all conversations (`{ "unreadCount": 3 }`) |
| `GET` | `/api/conversations/{id}` | Conversation detail (participants only; 403 for outsiders) |
| `GET` | `/api/conversations/{id}/messages?page=1&pageSize=30&latestFirst=true` | Paginated message history (`latestFirst=true` loads newest page in chronological order) |
| `POST` | `/api/conversations/{id}/messages` | Send text message (`{ "content": "...", "replyToMessageId": null, "clientMessageId": "<uuid>" }`) |
| `POST` | `/api/conversations/{id}/messages/media` | `multipart/form-data` (`files`, optional `content`, `replyToMessageId`, `clientMessageId`) — 1–4 validated images |
| `POST` | `/api/conversations/{id}/read` | Mark all incoming messages as read & broadcast `MessagesRead` |
| `POST` | `/api/conversations/{id}/messages/{messageId}/delivered` | Acknowledge message delivery & broadcast `MessageDelivered` |
| `DELETE` | `/api/conversations/{id}/messages/{messageId}` | Soft-delete own message, remove physical attachments, broadcast `MessageDeleted` |

### Media Upload & Secure Serving (Phase 5)
| Method | Endpoint | Auth Policy | Description |
|---|---|---|---|
| `POST` | `/api/listings/{listingId}/images/upload` | Owner only (`[Authorize]`) | `multipart/form-data` (`file`, optional `isPrimary`, `displayOrder`); max 5 MB, max 8/listing |
| `PATCH` | `/api/listings/{listingId}/images/{imageId}/primary` | Owner only (`[Authorize]`) | Atomically set cover image |
| `DELETE` | `/api/listings/{listingId}/images/{imageId}` | Owner only (`[Authorize]`) | Remove metadata and delete stored file |
| `GET` | `/api/media/listings/{imageId}` | Public for active listings (owner-only for archived/cancelled) | Streams validated listing image (`X-Content-Type-Options: nosniff`) |
| `GET` | `/api/media/attachments/{attachmentId}` | **Conversation participants only** (`[Authorize]`) | Streams private chat image (`401` unauthenticated, `403` non-participant, `Cache-Control: private`) |

#### Example: Send Text Message
```json
// POST /api/conversations/{id}/messages
{
  "content": "Merhaba, kitap hâlâ satılık mı?",
  "replyToMessageId": null,
  "clientMessageId": "0195c1e0-1234-7abc-8def-1234567890ab"
}
```

#### Example: Message Response
```json
{
  "id": "0195c1e0-5678-7abc-8def-1234567890ab",
  "conversationId": "0195c1df-0000-7abc-8def-1234567890ab",
  "senderId": "0195c1de-0000-7abc-8def-1234567890ab",
  "senderName": "Miray Destan Yiğit",
  "content": "Merhaba, kitap hâlâ satılık mı?",
  "isRead": false,
  "readAtUtc": null,
  "replyToMessageId": null,
  "replyTo": null,
  "createdAtUtc": "2026-12-01T18:45:00Z",
  "status": "Sent",
  "deliveredAtUtc": null,
  "clientMessageId": "0195c1e0-1234-7abc-8def-1234567890ab",
  "attachments": []
}
```

---

## File Storage & Security Design

- **Abstraction:** `IFileStorageService` (`LocalFileStorageService` for local development & Docker persistent volume). Cloud providers (S3, Azure Blob, GCS) can be plugged in by implementing `IFileStorageService` without changing controllers or services.
- **Validation (`MediaFileValidator`):** Validates size (≤ 5 MB), extension allowlist (`.jpg`, `.jpeg`, `.png`, `.webp`), MIME allowlist, **and binary magic bytes** (`FF D8 FF`, `89 50 4E 47...`, `RIFF....WEBP`) to block disguised payloads.
- **Path Traversal Defense:** Client filenames are never used on disk; files are stored under generated GUIDv7 names, and `LocalFileStorageService` rejects `..`, `:`, `\`, null bytes, and verifies `Path.GetFullPath(...)` stays strictly inside the canonical root directory.
- **Private Media Access:** Chat attachments are requested by the mobile app with `Authorization: Bearer <token>` headers via `expo-image` — JWTs are never placed in attachment URLs.

---

## Database Migrations

Apply pending additive migrations safely (never reset or drop existing data):

```powershell
dotnet ef database update --project backend/IUShare.API/IUShare.API.csproj --startup-project backend/IUShare.API/IUShare.API.csproj
```

Migrations in order:
1. `20261130195534_InitialCreate`
2. `20261201133428_AddAuthenticationAndTokens`
3. `20261201183622_AddMessagingMediaAndDelivery` (adds `message_attachments`, `messages.client_message_id`, `messages.delivered_at_utc`, `messages.has_attachments`, and idempotency unique index)

---

## Docker & Persistent Storage

`backend/docker-compose.yml` defines:
- `postgres` (`postgres:17-alpine`, persistent volume `iushare_postgres_data`)
- `api` (profile `full`, built from `backend/IUShare.API/Dockerfile`, persistent volume `iushare_media_storage:/app/storage`)

```powershell
# Start PostgreSQL only (default for local dotnet run):
docker compose -f backend/docker-compose.yml up -d

# Or run both PostgreSQL + containerized API with persistent media storage:
# (Ensure Jwt__SigningKey and AuthSecurity__OtpPepper are set in backend/.env first)
docker compose -f backend/docker-compose.yml --profile full up -d --build
```

---

## Environment Variables

Copy templates and fill local values (never commit `.env` or `backend/.env`):
- Mobile template: [`.env.example`](.env.example) → copy to `.env` or `.env.local`
- Backend template: [`backend/.env.example`](backend/.env.example) → copy to `backend/.env` and configure secrets via `dotnet user-secrets`

---

## Running on a Physical Android Device

`localhost` on a phone refers to the phone itself. Choose either:

### Option A — USB + `adb reverse` (Recommended on Public/Campus Wi-Fi)
1. Set `EXPO_PUBLIC_API_BASE_URL=http://localhost:5177` in `.env`.
2. Run `adb reverse tcp:5177 tcp:5177` and `adb reverse tcp:8081 tcp:8081`.
3. Start API: `dotnet run --project backend/IUShare.API --urls http://localhost:5177`.
4. Start Expo: `npx expo start --localhost`.

### Option B — Private Wi-Fi LAN IP
1. Ensure PC and phone are on the same **Private** Wi-Fi network and allow inbound TCP `5177` on Private/LocalSubnet only.
2. Set `EXPO_PUBLIC_API_BASE_URL=http://<YOUR_LAN_IP>:5177` in `.env`.
3. Start API bound to LAN: `dotnet run --project backend/IUShare.API --urls http://0.0.0.0:5177`.
4. Start Expo: `npx expo start` and scan QR in Expo Go. Both REST and SignalR (`/hubs/chat`) automatically use `EXPO_PUBLIC_API_BASE_URL`.

---

## Testing Commands

```powershell
# Backend build & full PostgreSQL + SignalR + Media test suite (uses isolated ephemeral iushare_test_* DB)
dotnet build backend/IUShare.sln -c Release
dotnet test backend/IUShare.sln -c Release --no-build

# Mobile TypeScript, ESLint, and Expo Doctor
npx tsc --noEmit
npx expo lint
npx expo-doctor
```

---

## Production Storage & HTTPS Notes

- **HTTPS / WSS:** Production mobile builds strictly enforce `https://` for `EXPO_PUBLIC_API_BASE_URL` in `src/config/api.ts` (SignalR automatically upgrades to `wss://`). Terminate TLS at a reverse proxy (Nginx/Caddy/Cloudflare) and configure `ReverseProxy:KnownProxies` + `Cors:AllowedOrigins` with exact production origins.
- **Cloud Object Storage:** Before scaling to multiple backend replicas, implement `IFileStorageService` backed by Amazon S3, Cloudflare R2, or Azure Blob Storage, configure credentials via a secret manager (never commit keys), and update `Storage:Provider`.
