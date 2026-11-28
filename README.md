# KALAMPUSAN authentication

React + Vite frontend with a .NET 8 Web API and SQL Server authentication database.

## Start locally

Use two terminals from the project folder.

**Terminal 1 — API**

```powershell
cd backend\Kalampusan.Api
dotnet run
```

The API runs at `http://localhost:5080`. In Development it applies the EF Core migrations to `KalampusanAuth` when it starts and serves Swagger at `http://localhost:5080/swagger`.

The default development connection uses SQL Server LocalDB. For SQL Server Express or another SQL Server 2019 instance, set the connection string before `dotnet run`, for example:

```powershell
$env:ConnectionStrings__DefaultConnection = 'Server=localhost\SQLEXPRESS;Database=KalampusanAuth;Trusted_Connection=True;TrustServerCertificate=True'
dotnet run
```

Set `Jwt__SigningKey` to a random value of at least 32 characters if you want development sign-in cookies to remain valid after restarting the API. The development server generates a temporary key when this is unset.

**Terminal 2 — web app**

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`. Vite forwards `/api` requests to the local API. If the API is hosted elsewhere, set `VITE_API_URL` to its base URL before starting Vite.

## Authentication flow

- Registration accepts Student, Faculty / Staff, or Outsider account types. New accounts stay pending until their six-digit email verification code is confirmed.
- Login issues a short-lived JWT access token kept in memory and a rotating refresh token in an HttpOnly cookie. Logout revokes the current refresh session.
- Forgot password sends a short-lived, single-use code. Completing a reset revokes the user’s existing sessions.
- Passwords are BCrypt hashes. Email codes and refresh tokens are stored as SHA-256 hashes. Requests are validated on the server and auth endpoints are rate limited.
- Users receive the `Member` role at public registration. `Operator` and `Admin` roles are seeded for later protected features.

## Local email testing

No SMTP credentials are needed for local development. After requesting verification or a password reset, use **Check local development inbox** on the code screen. The development inbox endpoint is only mapped when ASP.NET runs in Development. It is not enabled for production.

To send actual email while running locally, create a Brevo account, add a verified sender, and create an SMTP key. Brevo's current Free plan includes transactional emails with a 300-email-per-day limit; sender/domain authentication is required for its SMTP setup. Use the SMTP key (not the API key) as the password. See [Brevo's SMTP setup](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP), [sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email), and [Free plan limits](https://help.brevo.com/hc/en-us/articles/208580669-FAQs-What-are-the-limits-of-the-Free-plan).

In PowerShell, run these from `backend\Kalampusan.Api`. This project already has a User Secrets ID, so credential values stay outside the repository:

```powershell
dotnet user-secrets set "Email:SmtpHost" "smtp-relay.brevo.com"
dotnet user-secrets set "Email:Port" "587"
dotnet user-secrets set "Email:Username" "YOUR_BREVO_SMTP_LOGIN"
dotnet user-secrets set "Email:Password" "YOUR_BREVO_SMTP_KEY"
dotnet user-secrets set "Email:From" "YOUR_VERIFIED_SENDER_EMAIL"
dotnet user-secrets set "Email:UseSsl" "true"
dotnet user-secrets set "Email:UseDevelopmentMailbox" "false"
$jwtKey = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
dotnet user-secrets set "Jwt:SigningKey" $jwtKey
Remove-Variable jwtKey
dotnet run
```

Use the SMTP login and key shown in Brevo's SMTP settings. Don't paste these secrets into chat or put them in a `VITE_` variable. With `UseDevelopmentMailbox` set to `false`, verification and reset codes go to the actual email address. Otherwise, local development keeps using its test inbox. For production, also configure `ConnectionStrings__DefaultConnection` and allowed frontend origins.

## Database

EF Core migrations are in `backend/Kalampusan.Api/Migrations`. Local Development applies them on API startup. The auth schema contains `Roles`, `Users`, `UserTokens`, and `UserSessions`; no real or sample user accounts are seeded.

For now the development connection creates a separate `KalampusanAuth` database so authentication can be built before the shared project database is ready. When Daiseree prepares the team database, point `ConnectionStrings__DefaultConnection` at that shared database and apply these migrations there so bookings and accounts use the same database.
