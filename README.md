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

The API expects the authentication tables to already exist. It does not create the database or apply EF Core migrations on startup. Run `backend/Kalampusan.Api/Database/AddUserFullName.sql` in SSMS against the API database to normalize `dbo.User` to one required `FullName` column. The script keeps existing nonblank full names, fills any blank names from the legacy name columns, then removes `FirstName` and `LastName`.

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

## First Admin and Operator setup

Public registration always creates a `Member`. It does not accept a role, so users cannot register themselves as Admin or Operator.

1. Configure the API connection string in User Secrets to point to the project database.
2. From `backend\Kalampusan.Api`, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\Database\ConfigureFirstAdmin.ps1`. Enter the first Admin account details when prompted. Password input is hidden and saved in local User Secrets.
3. Start the API once. In Development, the bootstrap provisioner creates the `Member`, `Admin`, and `Operator` role records and only the first Admin account. It stops if a different Admin already exists.
4. Sign in through the shared login page as Admin. In **Users**, choose **Add Operator**. The Admin-only API creates the account with the Operator role; the new operator uses **Forgot Password** on the shared login page to set a private password.

The bootstrap flag and password are only for local Development setup. After the first Admin is created, set `BootstrapAccounts:Enabled` to `false` and remove `BootstrapAccounts:Admin:Password` from User Secrets. Do not enable bootstrap in Production.

For local API secrets, run `dotnet user-secrets set "Section:Key" "value"` from `backend\Kalampusan.Api`. For example, use `ConnectionStrings:DefaultConnection` for your database and `Jwt:SigningKey` for a stable development signing key.
