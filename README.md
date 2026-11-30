# KALAMPUSAN

Gym booking portal with a React and Vite frontend and an ASP.NET Core 8 API.

## Project layout

```text
src/
  components/   Shared interface pieces, including dashboard navigation
  pages/        Individual app screens
  services/     Frontend API calls
  utils/        Shared validation rules and helpers
  styles/       Global, shared, and page-specific CSS
  assets/       Images imported by source files
public/         Static files served as-is
backend/
  Kalampusan.Api/
    Data/        Entity Framework database context
    Models/      Database entities and API request/response models
    Services/    Email and assistant services
    Database/    SQL scripts for schema updates
```

Each screen stays in its own page file. Reusable layouts and navigation belong in `src/components`; keep styles in the matching file under `src/styles`.

## Run locally

Open two terminals at the project root.

**Terminal 1 — API**

```powershell
cd backend\Kalampusan.Api
dotnet run
```

The development API uses SQL Server LocalDB with the `KalampusanAuth` database by default. Set `ConnectionStrings:DefaultConnection` in User Secrets if your SQL Server instance or database is different. Swagger is available at `http://localhost:5080/swagger` when running in Development.

The API expects the authentication tables to already exist. It does not create the database or apply EF Core migrations on startup. The checked-in SQL update in `backend/Kalampusan.Api/Database` adds the `FullName` column to an existing `dbo.User` table.

**Terminal 2 — frontend**

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. Vite forwards `/api` requests to the local API. If the API uses a different address, configure `VITE_API_URL` for the frontend.

## Authentication notes

- Registration supports Student, Faculty / Staff, and Outsider account types. New accounts must verify their email before signing in.
- Passwords are stored as BCrypt hashes. Email codes and refresh tokens are stored as hashes.
- Login uses a short-lived access token and an HttpOnly refresh cookie. Logout revokes the current refresh session.
- Local development can use the development mailbox shown by the verification and password reset screens. Configure email credentials in User Secrets to send real email.
- Never put API keys, SMTP credentials, signing keys, or database passwords in frontend variables or commit them to Git.

For local API secrets, run `dotnet user-secrets set "Section:Key" "value"` from `backend\Kalampusan.Api`. For example, use `ConnectionStrings:DefaultConnection` for your database and `Jwt:SigningKey` for a stable development signing key.
