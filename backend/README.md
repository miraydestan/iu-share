# IUShare Backend

ASP.NET Core Web API (`.NET 10`) and PostgreSQL 17 development setup for the IUShare project.

## Prerequisites

- **Docker Desktop** (running with WSL2 / Docker Engine and Docker Compose)
- **.NET 10 SDK** (`10.0.x`)

## Local PostgreSQL Setup (Docker Compose)

All commands below should be run from the `backend/` directory.

### 1. Create `.env` from `.env.example`

**PowerShell:**
```powershell
Copy-Item .env.example .env
```

**Bash / macOS / Linux:**
```bash
cp .env.example .env
```

Open `backend/.env` and replace `POSTGRES_PASSWORD` (and any other placeholder values as needed) with your local credentials.
- Host port defaults to `5433` (`127.0.0.1:5433 -> 5432`) to avoid conflicting with services already using port `5432`.
- `.env` is excluded from Git by `backend/.gitignore` and must never be committed.

### 2. Start PostgreSQL

```powershell
docker compose up -d
```

### 3. Inspect Container Status

```powershell
docker compose ps
```

Wait until the `iushare-postgres` container status reports `(healthy)`.

### 4. View Logs

```powershell
docker compose logs -f postgres
```

Press `Ctrl+C` to stop following logs.

### 5. Stop PostgreSQL Without Deleting Persistent Data

```powershell
docker compose stop
```

This stops the `iushare-postgres` container while keeping both the container and the `iushare_postgres_data` named volume intact. Restart it later with `docker compose start` or `docker compose up -d`.

### 6. Remove Containers While Preserving the Named Volume

```powershell
docker compose down
```

This stops and removes the container and network created by this Compose file, while **preserving** the `iushare_postgres_data` named volume and all stored database data.

> **Warning:** Do **not** run `docker compose down -v` unless you intentionally want to permanently delete the `iushare_postgres_data` volume and all database data.

## Connecting the ASP.NET Core API (Configuration)

Never hardcode database credentials in `appsettings.json` or `appsettings.Development.json`. Supply the connection string through an environment variable or .NET User Secrets:

```powershell
# Option A: Environment variable (current shell session)
$env:ConnectionStrings__DefaultConnection = "Host=localhost;Port=5433;Database=<POSTGRES_DB>;Username=<POSTGRES_USER>;Password=<POSTGRES_PASSWORD>"

# Option B: .NET User Secrets (stored outside the repository)
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=localhost;Port=5433;Database=<POSTGRES_DB>;Username=<POSTGRES_USER>;Password=<POSTGRES_PASSWORD>" --project IUShare.API/IUShare.API.csproj
```

## Phase 2 REST API Notes

### Temporary Development Identity (`X-Dev-User-Id`)

Authentication (JWT, registration, login, password reset, refresh tokens) is deferred to **Phase 3**.

- Public endpoints (`GET /api/health`, `GET /api/health/db`, `GET /api/listings`, `GET /api/listings/{id}`, `GET /api/listings/{id}/images`, `GET /api/users/{id}`, `GET /api/users/{id}/listings`) work without authentication headers.
- Write and user-scoped endpoints resolve the acting user via `ICurrentUserContext` (`DevelopmentCurrentUserContext`), which reads the **`X-Dev-User-Id`** header (an active user's `Guid`) **strictly in `Development` and `Testing` environments**.
- Outside `Development`/`Testing` (e.g., `Production`), `DevelopmentCurrentUserContext` always rejects requests with `401 Unauthorized`. **Do not treat `X-Dev-User-Id` as production authentication.**

### Listing Images (Metadata Layer)

`ListingImagesController` manages image metadata (`ImageUrl`, `StorageKey`, `ContentType`, `FileSizeBytes`, `DisplayOrder`, `IsPrimary`). Binary file upload to cloud/object storage (e.g., S3/R2/Azure Blob with pre-signed URLs) will integrate ahead of `POST /api/listings/{listingId}/images` in a later phase.

### Running the API, Swagger & Automated Tests

```powershell
# Build solution
dotnet build IUShare.sln -c Release

# Run automated PostgreSQL integration tests (uses an isolated ephemeral iushare_test_* DB, never touches iushare_dev)
dotnet test IUShare.sln -c Release

# Run the API (Development)
dotnet run --project IUShare.API/IUShare.API.csproj --launch-profile http
```

- OpenAPI spec: `http://localhost:5177/openapi/v1.json`
- Swagger UI: `http://localhost:5177/swagger`
- API health: `http://localhost:5177/api/health`
- Database health: `http://localhost:5177/api/health/db`
