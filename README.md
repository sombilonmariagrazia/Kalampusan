# KALAMPUSAN

Gym booking portal with a React and Vite frontend and an ASP.NET Core 8 API.

## Project layout

```text
.env.example      Local environment template; copy it to the ignored .env
src/
  components/     Shared interface pieces, including dashboard navigation
  pages/          Screens grouped by user, operator, and admin role
  services/       Frontend API calls
  utils/          Shared validation rules and helpers
  styles/         Global, shared, and page-specific CSS
public/images/    Static images served as-is
backend/
  Kalampusan.Api/
    Data/        Entity Framework database context
    Migrations/  EF Core schema migrations
    Models/      Database entities and API request/response models
    Services/    Email and assistant services
    Database/    SQL scripts for schema updates
design/           Design references
output/pdf/        Sample generated booking document
```

Each screen stays in its own page file. Reusable layouts and navigation belong in `src/components`; keep styles in the matching file under `src/styles`.

## Run locally

Copy `.env.example` to `.env` at the project root. Set `ConnectionStrings__DefaultConnection` to the SQL Server 2019 instance hosting `KalampusanDB`. Set `Jwt__SigningKey` to a private random value of at least 32 characters for stable local sessions. The root `.env` is ignored by Git. ASP.NET loads it only for local Development runs; Vite reads only the public `VITE_API_URL` setting. Never put secrets in a `VITE_` variable.

Open two terminals at the project root.

**Terminal 1 — API**

```powershell
dotnet run --project backend\Kalampusan.Api\Kalampusan.Api.csproj --launch-profile Kalampusan.Api
```

The API reads local settings from `.env` and rejects any connection string whose database name is not `KalampusanDB`; it does not fall back to LocalDB or create another database. The API does not create tables or apply EF Core migrations on startup. Run `backend/Kalampusan.Api/Database/KalampusanDB_Final.sql` once in SSMS to create the clean schema, then run `backend/Kalampusan.Api/Database/SeedGymnasiumEquipment.sql` to add the gym equipment inventory. Swagger is available at `http://localhost:5080/swagger` when running in Development.

## EF Core migrations

The first migration is `20261202025033_InitialCreate`. `20261202055711_AddOperatorAccountType` adds `Operator` as a valid `User.AccountType` and converts existing accounts with the `Operator` role.

- **Fresh database:** run `backend/Kalampusan.Api/Database/EFMigrations.sql` against an empty database named `KalampusanDB`. It creates the schema and applies both migrations. Do not also run `KalampusanDB_Final.sql` on that same fresh database.
- **Existing database created from `KalampusanDB_Final.sql`:** if the initial migration is not already in `dbo.__EFMigrationsHistory`, review that the database matches the original schema and run `backend/Kalampusan.Api/Database/BaselineExistingKalampusanDB.sql` in SSMS. It checks required tables and key columns and records the initial migration without changing application data. Then run the updated `EFMigrations.sql` to apply any pending migrations; it skips the initial migration already recorded and applies the Operator account type update.
- **Gym equipment inventory:** run `backend/Kalampusan.Api/Database/SeedGymnasiumEquipment.sql` in SSMS after the schema exists. It safely adds the four default equipment rows from the booking form reference if they are not already present.
- **Future model changes:** from `backend\Kalampusan.Api`, run `dotnet ef migrations add DescriptiveChangeName`. Review the generated migration, then run `dotnet ef database update` to apply it. Install the matching tool if needed with `dotnet tool install --global dotnet-ef --version 8.0.22`.

The design-time context factory reads the configured `KalampusanDB` connection string and does not start API bootstrap provisioning. EF migrations are explicit; the API still does not modify the schema at startup.

If you prefer .NET User Secrets instead of `.env`, set the development connection string from `backend\Kalampusan.Api`:

```powershell
dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Server=NL100P;Database=KalampusanDB;Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True"
```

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

1. Confirm `ConnectionStrings:DefaultConnection` resolves to the `KalampusanDB` you created from `KalampusanDB_Final.sql`. For cloud hosting, set the same connection-string key in the API host's secret settings, with `Database=KalampusanDB`.
2. From `backend\Kalampusan.Api`, run `powershell -NoProfile -ExecutionPolicy Bypass -File .\Database\ConfigureFirstAdmin.ps1`. Enter the first Admin account details when prompted. Password input is hidden and saved in local User Secrets.
3. Start the API once. In Development, the bootstrap provisioner creates the `Member`, `Admin`, and `Operator` role records and only the first Admin account. It stops if a different Admin already exists.
4. Sign in through the shared login page as Admin. In **Users**, choose **Add Operator**. The Admin-only API creates the account with the Operator role; the new operator uses **Forgot Password** on the shared login page to set a private password.

The bootstrap flag and password are only for local Development setup. After the first Admin is created, set `BootstrapAccounts:Enabled` to `false` and remove `BootstrapAccounts:Admin:Password` from User Secrets. Do not enable bootstrap in Production.

Local API settings can be supplied through `.env`, .NET User Secrets, or the hosting provider's environment-variable settings. Explicit process/host environment variables take priority over `.env`; `.env` values override appsettings and User Secrets in Development. For hosted deployments, configure `ConnectionStrings__DefaultConnection`, `Jwt__SigningKey`, and any SMTP/Gemini keys in the API host's secret settings; do not deploy the local `.env` file.
