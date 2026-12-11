using System.ComponentModel.DataAnnotations;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Threading.RateLimiting;
using Kalampusan.Api;
using Kalampusan.Api.Data;
using Kalampusan.Api.Endpoints;
using Kalampusan.Api.Models;
using Kalampusan.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;

var configuredEnvironment = Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT")
    ?? Environment.GetEnvironmentVariable("DOTNET_ENVIRONMENT");
if (string.Equals(configuredEnvironment, Environments.Development, StringComparison.OrdinalIgnoreCase))
    DevelopmentEnvLoader.Load();

var builder = WebApplication.CreateBuilder(args);
var signingKey = builder.Configuration["Jwt:SigningKey"];
if (string.IsNullOrWhiteSpace(signingKey))
{
    if (!builder.Environment.IsDevelopment()) throw new InvalidOperationException("Jwt:SigningKey must be configured using an environment variable or secret store.");
    signingKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
    builder.Logging.AddConsole();
    Console.WriteLine("Development JWT signing key generated for this process. Configure Jwt__SigningKey for stable local sessions.");
}
builder.Configuration["Jwt:SigningKey"] = signingKey;
if (Encoding.UTF8.GetByteCount(signingKey) < 32)
    throw new InvalidOperationException("Jwt:SigningKey must contain at least 32 bytes.");

var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey));
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("ConnectionStrings:DefaultConnection must point to the KalampusanDB database. No temporary or fallback database is configured.");

var sqlConnection = new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(connectionString);
if (builder.Environment.IsDevelopment()
    && !string.Equals(sqlConnection.InitialCatalog, "KalampusanDB", StringComparison.OrdinalIgnoreCase))
    throw new InvalidOperationException($"The local API received database target '{sqlConnection.InitialCatalog}', but must connect to 'KalampusanDB'. Update ConnectionStrings:DefaultConnection.");

builder.Services.AddDbContext<KalampusanDbContext>(options => options.UseSqlServer(connectionString));
builder.Services.AddSingleton<DevelopmentMailbox>();
builder.Services.AddSingleton<AuthCodeRequestLimiter>();
builder.Services.AddScoped<BookingDocumentService>();
builder.Services.AddScoped<RequestLetterTemplateService>();
builder.Services.AddScoped<IEmailSender, EmailSender>();
builder.Services.AddHostedService<BookingDeadlineService>();
builder.Services.AddHttpClient<GeminiAssistantService>(client => client.Timeout = TimeSpan.FromSeconds(25));
builder.Services.AddCors(options => options.AddPolicy("frontend", policy => policy
    .WithOrigins(builder.Configuration.GetSection("Cors:Origins").Get<string[]>() ?? ["http://localhost:5173"])
    .WithExposedHeaders("Retry-After")
    .AllowAnyHeader().AllowAnyMethod().AllowCredentials()));
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 10,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
    options.AddPolicy("assistant", context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = 12,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
            AutoReplenishment = true
        }));
});
builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidIssuer = builder.Configuration["Jwt:Issuer"] ?? "Kalampusan.Api",
        ValidateAudience = true,
        ValidAudience = builder.Configuration["Jwt:Audience"] ?? "Kalampusan.Web",
        ValidateIssuerSigningKey = true,
        IssuerSigningKey = key,
        ValidateLifetime = true,
        ClockSkew = TimeSpan.FromSeconds(30),
        NameClaimType = ClaimTypes.Name,
        RoleClaimType = ClaimTypes.Role
    };
    options.Events = new JwtBearerEvents
    {
        OnTokenValidated = async context =>
        {
            var userId = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
            if (!int.TryParse(userId, out var id))
            {
                context.Fail("Account is not active.");
                return;
            }
            var db = context.HttpContext.RequestServices.GetRequiredService<KalampusanDbContext>();
            var currentRole = await db.Users.AsNoTracking()
                .Where(user => user.UserId == id && user.AccountStatus == AccountStates.Active)
                .Select(user => user.Role.Name)
                .SingleOrDefaultAsync(context.HttpContext.RequestAborted);
            if (currentRole is null || !string.Equals(currentRole, context.Principal?.FindFirstValue(ClaimTypes.Role), StringComparison.Ordinal))
                context.Fail("Account is not active.");
        }
    };
});
builder.Services.AddAuthorization();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Description = "Use the accessToken returned by /api/auth/login. Enter the token only; Swagger adds the Bearer prefix.",
        In = ParameterLocation.Header,
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT"
    });
    options.OperationFilter<JwtBearerOperationFilter>();
});

var app = builder.Build();
if (builder.Configuration.GetValue<bool>("BootstrapAccounts:Enabled"))
{
    if (!app.Environment.IsDevelopment())
        throw new InvalidOperationException("Bootstrap account provisioning is restricted to the Development environment.");

    await BootstrapAccountProvisioner.ProvisionAsync(app.Services, builder.Configuration);
}
app.UseCors("frontend");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.UseDefaultFiles();
app.UseStaticFiles();
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
app.MapBookingEndpoints();
app.MapAdminEndpoints();
app.MapFeedbackEndpoints();
app.MapDashboardHighlightEndpoints();
app.MapSearchEndpoints();

app.MapPost("/api/assistant/chat", async (AssistantChatRequest request, GeminiAssistantService assistant, CancellationToken ct) =>
{
    if (!assistant.IsConfigured)
        return Results.Problem("The booking assistant is not configured yet. Ask the project administrator to configure the Gemini API key on the server.", statusCode: StatusCodes.Status503ServiceUnavailable);

    var messages = request.Messages;
    if (messages is null || messages.Count is < 1 or > 12 || messages[^1]?.Role != "user" || messages.Any(message =>
        message is null || message.Role is not ("user" or "assistant") || string.IsNullOrWhiteSpace(message.Content) || message.Content.Length > 1200) ||
        messages.Sum(message => message?.Content?.Length ?? 0) > 6000)
        return Results.BadRequest(new { message = "Send 1–12 chat messages with 6,000 characters total or fewer. Each message must be 1–1,200 characters, and the newest message must be from you." });

    try
    {
        var reply = await assistant.GetReplyAsync(messages, ct);
        return reply is null
            ? Results.Problem("The assistant could not get a response. Please try again in a moment.", statusCode: StatusCodes.Status502BadGateway)
            : Results.Ok(reply);
    }
    catch (OperationCanceledException) when (!ct.IsCancellationRequested)
    {
        return Results.Problem("The assistant took too long to respond. Please try again.", statusCode: StatusCodes.Status504GatewayTimeout);
    }
    catch (HttpRequestException)
    {
        return Results.Problem("The assistant service is temporarily unavailable. Please try again later.", statusCode: StatusCodes.Status502BadGateway);
    }
})
    .WithTags("AI Booking Assistant")
    .WithDescription("Provides guidance about booking rules. This route does not check availability or create bookings.")
    .RequireAuthorization(policy => policy.RequireRole("Member"))
    .RequireRateLimiting("assistant");

app.MapGet("/api/admin/users", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(await db.Users.Include(u => u.Role)
        .OrderBy(u => u.FullName)
        .Select(u => new { u.UserId, u.FullName, u.Email, u.AccountType, u.ProgramDepartment, u.AccountStatus, hasProfilePhoto = u.ProfilePhotoPath != null, role = u.Role.Name, u.CreatedAtUtc })
        .ToListAsync(ct)))
    .RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapGet("/api/admin/users/{userId:int}/profile-photo", async (int userId, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
{
    var relativePath = await db.Users.AsNoTracking().Where(user => user.UserId == userId)
        .Select(user => user.ProfilePhotoPath).SingleOrDefaultAsync(ct);
    if (string.IsNullOrWhiteSpace(relativePath)) return (IResult)Results.NoContent();
    var path = Path.Combine(environment.ContentRootPath, relativePath.Replace('/', Path.DirectorySeparatorChar));
    return File.Exists(path) ? (IResult)Results.File(await File.ReadAllBytesAsync(path, ct), "image/jpeg") : Results.NoContent();
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapPost("/api/admin/operators", async (CreateOperatorRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var fullName = request.FullName.Trim();
    var email = request.Email.Trim();
    var department = request.ProgramDepartment.Trim();
    if (!System.Text.RegularExpressions.Regex.IsMatch(fullName, @"^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,99}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["fullName"] = ["Enter a valid name using letters and common name punctuation."] });
    if (await db.Users.AnyAsync(user => user.Email.ToUpper() == email.ToUpper(), ct))
        return Results.Conflict(new { message = "An account already uses that email. Choose another address or ask the account holder to sign in with their current role." });

    var operatorRole = await db.Roles.SingleOrDefaultAsync(role => role.Name == "Operator", ct);
    if (operatorRole is null)
    {
        operatorRole = new Role { Name = "Operator" };
        db.Roles.Add(operatorRole);
        await db.SaveChangesAsync(ct);
    }

    var randomPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48));
    var account = new User
    {
        FullName = fullName,
        Email = email,
        PasswordHash = HashPassword(randomPassword),
        AccountType = "Operator",
        ProgramDepartment = department,
        AccountStatus = AccountStates.Active,
        RoleId = operatorRole.RoleId
    };
    await using var accountTransaction = await db.Database.BeginTransactionAsync(ct);
    db.Users.Add(account);
    try
    {
        await db.SaveChangesAsync(ct);
        db.AuditLogs.Add(new AuditLogRecord
        {
            UserId = adminId,
            ActionType = "OperatorCreated",
            EntityName = "User",
            RecordId = account.UserId,
            ActionDescription = $"Created operator account for {fullName} ({email}).",
            ActionDate = DateTime.UtcNow
        });
        await db.SaveChangesAsync(ct);
        await accountTransaction.CommitAsync(ct);
    }
    catch (DbUpdateException)
    {
        await accountTransaction.RollbackAsync(ct);
        return Results.Conflict(new { message = "An account was created for that email at the same time. Refresh the user list and try another address if needed." });
    }

    return Results.Created($"/api/admin/users/{account.UserId}", new
    {
        account.UserId,
        fullName = account.FullName,
        account.Email,
        account.AccountType,
        account.ProgramDepartment,
        account.AccountStatus,
        role = operatorRole.Name,
        message = "Operator account created. The operator must use Forgot Password with this email to set a private password before signing in."
    });
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapGet("/api/operator/active-member-count", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(new { activeMembers = await db.Users.CountAsync(u => u.Role.Name == "Member" && u.AccountStatus == AccountStates.Active, ct) }))
    .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));

app.MapGet("/api/operator/active-user-count", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(new { activeUsers = await db.Users.CountAsync(user => user.AccountStatus == AccountStates.Active, ct) }))
    .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));

var organizations = app.MapGroup("/api/organizations").WithTags("Organizations and Memberships")
    .RequireAuthorization(policy => policy.RequireRole("Member"));

organizations.MapGet("", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(await db.Organizations.AsNoTracking().OrderBy(item => item.OrganizationName)
        .Select(item => new { organizationId = item.OrganizationId, organizationName = item.OrganizationName, organizationScope = item.CollegeId == null ? "CampusWide" : "CollegeBased", collegeName = db.Colleges.Where(college => college.CollegeId == item.CollegeId).Select(college => college.CollegeName).FirstOrDefault(), hasAdviser = db.OrganizationAdviserAssignments.Any(assignment => assignment.OrganizationId == item.OrganizationId && assignment.Adviser.Role.Name == "Member" && assignment.Adviser.AccountType == "FacultyStaff" && assignment.Adviser.AccountStatus == AccountStates.Active) || (item.Adviser != null && item.Adviser.Role.Name == "Member" && item.Adviser.AccountType == "FacultyStaff" && item.Adviser.AccountStatus == AccountStates.Active) })
        .ToListAsync(ct)));

organizations.MapGet("/mine", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
    return Results.Ok(await db.OrganizationMemberships.AsNoTracking()
        .Where(item => item.StudentUserId == userId)
        .OrderByDescending(item => item.RequestedAtUtc)
        .Select(item => new { item.MembershipRequestId, item.OrganizationId, organizationName = item.Organization.OrganizationName, requestedRole = item.RequestedRole, role = item.RequestedRole, status = item.Status, adviserApproved = item.Status == OrganizationMembershipStates.Active, item.RequestedAtUtc, item.ReviewedAtUtc, adviserNote = item.AdviserNote })
        .ToListAsync(ct));
});

organizations.MapPost("/adviser-requests", async (OrganizationAdviserApplicationRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var facultyUserId)) return Results.Unauthorized();
    if (!await IsActiveFacultyAsync(db, facultyUserId, ct)) return Results.Forbid();
    var organization = await db.Organizations.AsNoTracking().SingleOrDefaultAsync(item => item.OrganizationId == request.OrganizationId && item.OrganizationStatus == "Active", ct);
    if (organization is null) return Results.NotFound(new { message = "Choose an active organization from the catalog." });

    await using var applicationTransaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
    var pendingApplication = await db.OrganizationMemberships.AsNoTracking().Include(item => item.Organization)
        .SingleOrDefaultAsync(item => item.StudentUserId == facultyUserId && item.RequestedRole == "Adviser" && item.Status == OrganizationMembershipStates.Pending, ct);
    if (pendingApplication is not null)
    {
        if (pendingApplication.OrganizationId == request.OrganizationId)
            return Results.Ok(new { pendingApplication.MembershipRequestId, pendingApplication.OrganizationId, organizationName = pendingApplication.Organization.OrganizationName, requestedRole = pendingApplication.RequestedRole, status = pendingApplication.Status, pendingApplication.RequestedAtUtc, alreadySubmitted = true });
        return Results.Conflict(new { message = $"You already have a pending adviser application for {pendingApplication.Organization.OrganizationName}. It appears under My adviser applications." });
    }
    var existing = await db.OrganizationMemberships.AnyAsync(item => item.StudentUserId == facultyUserId && item.OrganizationId == request.OrganizationId
        && item.RequestedRole == "Adviser" && item.Status == OrganizationMembershipStates.Approved, ct);
    if (existing)
    {
        var approvedApplication = await db.OrganizationMemberships.AsNoTracking().Include(item => item.Organization)
            .SingleAsync(item => item.StudentUserId == facultyUserId && item.OrganizationId == request.OrganizationId && item.RequestedRole == "Adviser" && item.Status == OrganizationMembershipStates.Approved, ct);
        return Results.Ok(new { approvedApplication.MembershipRequestId, approvedApplication.OrganizationId, organizationName = approvedApplication.Organization.OrganizationName, requestedRole = approvedApplication.RequestedRole, status = approvedApplication.Status, approvedApplication.RequestedAtUtc, alreadySubmitted = true });
    }

    var application = new OrganizationMembershipRecord
    {
        OrganizationId = request.OrganizationId, StudentUserId = facultyUserId, RequestedRole = "Adviser",
        Status = OrganizationMembershipStates.Pending, RequestedAtUtc = DateTime.UtcNow
    };
    db.OrganizationMemberships.Add(application);
    try
    {
        await db.SaveChangesAsync(ct);
        db.AuditLogs.Add(new AuditLogRecord { UserId = facultyUserId, ActionType = "OrganizationAdviserApplicationSubmitted", EntityName = "OrganizationMembership", RecordId = application.MembershipRequestId, ActionDescription = $"Applied to become faculty adviser for '{organization.OrganizationName}'." });
        await db.SaveChangesAsync(ct);
        await applicationTransaction.CommitAsync(ct);
    }
    catch (DbUpdateException) { return Results.Conflict(new { message = "The application could not be saved. Check that the latest database migration has been applied, then refresh and try again." }); }
    return Results.Created("/api/organizations/mine", new { application.MembershipRequestId, application.OrganizationId, organizationName = organization.OrganizationName, requestedRole = application.RequestedRole, status = application.Status, application.RequestedAtUtc });
});

organizations.MapPost("/{organizationId:int}/membership-requests", async (int organizationId, OrganizationMembershipApplicationRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
    var requestedRole = request.RequestedRole?.Trim().ToLowerInvariant() switch
    {
        "president" or "leader" => "President",
        "vice president" or "assistant" => "Vice President",
        _ => null
    };
    if (requestedRole is null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["requestedRole"] = ["Choose President or Vice President."] });

    var student = await db.Users.SingleOrDefaultAsync(item => item.UserId == userId && item.AccountStatus == AccountStates.Active, ct);
    if (student is null) return Results.Unauthorized();
    if (!string.Equals(student.AccountType, "Student", StringComparison.OrdinalIgnoreCase))
        return Results.Forbid();

    var organization = await db.Organizations.AsNoTracking().SingleOrDefaultAsync(item => item.OrganizationId == organizationId, ct);
    if (organization is null) return Results.NotFound(new { message = "Organization not found." });

    var assignedAdviser = await db.OrganizationAdviserAssignments.AnyAsync(assignment => assignment.OrganizationId == organizationId && assignment.Adviser.AccountStatus == AccountStates.Active && assignment.Adviser.AccountType == "FacultyStaff" && assignment.Adviser.Role.Name == "Member", ct)
        || (organization.AdviserUserId is int adviserId && await IsActiveFacultyAsync(db, adviserId, ct));
    if (!assignedAdviser)
        return Results.Conflict(new { message = "This organization needs an active faculty adviser before students can request a leadership role." });

    await using var membershipTransaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
    var existing = await db.OrganizationMemberships.AnyAsync(item => item.StudentUserId == userId && (item.Status == OrganizationMembershipStates.Pending || item.Status == OrganizationMembershipStates.Active), ct);
    if (existing) return Results.Conflict(new { message = "Students may have one pending organization request or one active organization membership at a time. Resolve your current request or membership first." });

    var membership = new OrganizationMembershipRecord
    {
        OrganizationId = organizationId,
        StudentUserId = userId,
        RequestedRole = requestedRole,
        Status = OrganizationMembershipStates.Pending,
        RequestedAtUtc = DateTime.UtcNow
    };
    db.OrganizationMemberships.Add(membership);
    try
    {
        await db.SaveChangesAsync(ct);
        db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "OrganizationMembershipRequested", EntityName = "OrganizationMembership", RecordId = membership.MembershipRequestId, ActionDescription = $"Requested the {requestedRole} role for '{organization.OrganizationName}'." });
        await db.SaveChangesAsync(ct);
        await membershipTransaction.CommitAsync(ct);
    }
    catch (DbUpdateException) { return Results.Conflict(new { message = "A pending organization request or active membership already exists for this student." }); }
    return Results.Created($"/api/organizations/mine", new { membership.MembershipRequestId, membership.OrganizationId, organizationName = organization.OrganizationName, membership.RequestedRole, membership.Status, membership.RequestedAtUtc });
});

organizations.MapPost("/membership-requests", async (OrganizationMembershipByNameApplicationRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
    var organizationName = request.OrganizationName?.Trim();
    if (string.IsNullOrWhiteSpace(organizationName))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationName"] = ["Choose an organization from the active catalog."] });

    var requestedRole = request.RequestedRole?.Trim().ToLowerInvariant() switch
    {
        "president" or "leader" => "President",
        "vice president" or "assistant" => "Vice President",
        _ => null
    };
    if (requestedRole is null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["requestedRole"] = ["Choose President or Vice President."] });

    var student = await db.Users.SingleOrDefaultAsync(item => item.UserId == userId && item.AccountStatus == AccountStates.Active, ct);
    if (student is null) return Results.Unauthorized();
    if (!string.Equals(student.AccountType, "Student", StringComparison.OrdinalIgnoreCase))
        return Results.Forbid();

    var organization = await db.Organizations.SingleOrDefaultAsync(item => item.OrganizationName.ToUpper() == organizationName.ToUpper(), ct);
    if (organization is null) return Results.NotFound(new { message = "Choose an organization that an admin has added to the catalog." });
    var adviserAvailable = await db.OrganizationAdviserAssignments.AnyAsync(assignment => assignment.OrganizationId == organization.OrganizationId && assignment.Adviser.AccountStatus == AccountStates.Active && assignment.Adviser.AccountType == "FacultyStaff" && assignment.Adviser.Role.Name == "Member", ct)
        || (organization.AdviserUserId is int adviserId && await IsActiveFacultyAsync(db, adviserId, ct));
    if (!adviserAvailable) return Results.Conflict(new { message = "This organization needs an active faculty adviser before students can request a leadership role." });

    await using var membershipTransaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
    var existing = await db.OrganizationMemberships.AnyAsync(item => item.StudentUserId == userId && (item.Status == OrganizationMembershipStates.Pending || item.Status == OrganizationMembershipStates.Active), ct);
    if (existing) return Results.Conflict(new { message = "Students may have one pending organization request or one active organization membership at a time. Resolve your current request or membership first." });

    var membership = new OrganizationMembershipRecord { OrganizationId = organization.OrganizationId, StudentUserId = userId, RequestedRole = requestedRole, Status = OrganizationMembershipStates.Pending, RequestedAtUtc = DateTime.UtcNow };
    db.OrganizationMemberships.Add(membership);
    try
    {
        await db.SaveChangesAsync(ct);
        db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "OrganizationMembershipRequested", EntityName = "OrganizationMembership", RecordId = membership.MembershipRequestId, ActionDescription = $"Requested the {requestedRole} role for '{organization.OrganizationName}'." });
        await db.SaveChangesAsync(ct);
        await membershipTransaction.CommitAsync(ct);
    }
    catch (DbUpdateException) { return Results.Conflict(new { message = "A pending organization request or active membership already exists for this student." }); }
    return Results.Created("/api/organizations/mine", new { membership.MembershipRequestId, membership.OrganizationId, organizationName = organization.OrganizationName, membership.RequestedRole, membership.Status, membership.RequestedAtUtc });
});

organizations.MapGet("/adviser/requests", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adviserId)) return Results.Unauthorized();
    if (!await IsActiveFacultyAsync(db, adviserId, ct)) return Results.Forbid();
    return Results.Ok(await db.OrganizationMemberships.AsNoTracking()
        .Where(item => (db.OrganizationAdviserAssignments.Any(assignment => assignment.OrganizationId == item.OrganizationId && assignment.AdviserUserId == adviserId) || item.Organization.AdviserUserId == adviserId) && item.RequestedRole != "Adviser" && item.Status == OrganizationMembershipStates.Pending)
        .OrderBy(item => item.RequestedAtUtc)
        .Select(item => new { item.MembershipRequestId, item.OrganizationId, organizationName = item.Organization.OrganizationName, studentUserId = item.StudentUserId, studentName = item.Student.FullName, item.Student.Email, item.Student.ProgramDepartment, requestedRole = item.RequestedRole, item.RequestedAtUtc })
        .ToListAsync(ct));
});

organizations.MapPost("/adviser/requests/{requestId:int}/decision", async (int requestId, OrganizationMembershipDecisionRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adviserId)) return Results.Unauthorized();
    if (!await IsActiveFacultyAsync(db, adviserId, ct)) return Results.Forbid();
    var decision = request.Decision.Trim().ToLowerInvariant();
    if (decision is not ("approve" or "reject"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["decision"] = ["Choose approve or reject."] });

    await using var membershipTransaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
    var membership = await db.OrganizationMemberships.Include(item => item.Organization).Include(item => item.Student)
        .SingleOrDefaultAsync(item => item.MembershipRequestId == requestId, ct);
    if (membership is null) return Results.NotFound(new { message = "Membership request not found." });
    if (!await db.OrganizationAdviserAssignments.AnyAsync(assignment => assignment.OrganizationId == membership.OrganizationId && assignment.AdviserUserId == adviserId, ct) && membership.Organization.AdviserUserId != adviserId) return Results.Forbid();
    if (membership.Status != OrganizationMembershipStates.Pending) return Results.Conflict(new { message = "This request has already been reviewed." });
    if (decision == "approve")
    {
        if (membership.Student.AccountStatus != AccountStates.Active || membership.Student.AccountType != "Student")
            return Results.Conflict(new { message = "Only an active student account can be approved." });
        if (await db.OrganizationMemberships.AnyAsync(item => item.StudentUserId == membership.StudentUserId && item.MembershipRequestId != membership.MembershipRequestId && item.Status == OrganizationMembershipStates.Active, ct))
            return Results.Conflict(new { message = "This student already has an active membership in another organization. Students may belong to one organization at a time." });
        var roleAlreadyAssigned = await db.OrganizationMemberships.AnyAsync(item =>
            item.OrganizationId == membership.OrganizationId
            && item.MembershipRequestId != membership.MembershipRequestId
            && item.Status == OrganizationMembershipStates.Active
            && ((membership.RequestedRole == "President" && (item.RequestedRole == "President" || item.RequestedRole == "Leader"))
                || (membership.RequestedRole == "Vice President" && (item.RequestedRole == "Vice President" || item.RequestedRole == "Assistant"))), ct);
        if (roleAlreadyAssigned)
            return Results.Conflict(new { message = $"This organization already has an active {membership.RequestedRole}. Reject this request or ask the student to request the other leadership role." });
        if (!await db.OrganizationAdviserAssignments.AnyAsync(assignment => assignment.OrganizationId == membership.OrganizationId && assignment.AdviserUserId == adviserId, ct) && membership.Organization.AdviserUserId != adviserId)
            return Results.Conflict(new { message = "You are no longer assigned to this organization as adviser. Ask an admin to assign its current faculty advisers." });
        membership.Status = OrganizationMembershipStates.Active;
    }
    else membership.Status = OrganizationMembershipStates.Rejected;
    membership.ReviewedByUserId = adviserId;
    membership.ReviewedAtUtc = DateTime.UtcNow;
    membership.AdviserNote = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
    db.AuditLogs.Add(new AuditLogRecord { UserId = adviserId, ActionType = "OrganizationMembershipReviewed", EntityName = "OrganizationMembership", RecordId = membership.MembershipRequestId, ActionDescription = $"{(decision == "approve" ? "Approved" : "Rejected")} {membership.Student.FullName}'s {membership.RequestedRole} request for '{membership.Organization.OrganizationName}'." });
    try { await db.SaveChangesAsync(ct); await membershipTransaction.CommitAsync(ct); }
    catch (DbUpdateException) { return Results.Conflict(new { message = "The change conflicts with another active membership. Refresh and review the request again." }); }
    return Results.Ok(new { membership.MembershipRequestId, membership.Status, membership.ReviewedAtUtc });
});

app.MapGet("/api/admin/organizations", async (KalampusanDbContext db, CancellationToken ct) =>
{
    var rows = await db.Organizations.AsNoTracking().OrderBy(item => item.OrganizationName)
        .Select(item => new { item.OrganizationId, item.OrganizationName, item.CollegeId, collegeName = db.Colleges.Where(college => college.CollegeId == item.CollegeId).Select(college => college.CollegeName).FirstOrDefault(), item.AdviserUserId })
        .ToListAsync(ct);
    var organizationIds = rows.Select(item => item.OrganizationId).ToArray();
    var assignmentRows = await db.OrganizationAdviserAssignments.AsNoTracking()
        .Where(assignment => organizationIds.Contains(assignment.OrganizationId) && assignment.Adviser.AccountStatus == AccountStates.Active && assignment.Adviser.AccountType == "FacultyStaff" && assignment.Adviser.Role.Name == "Member")
        .Select(assignment => new { assignment.OrganizationId, assignment.AdviserUserId, fullName = assignment.Adviser.FullName, programDepartment = assignment.Adviser.ProgramDepartment })
        .ToListAsync(ct);
    var legacyAdviserIds = rows.Where(item => item.AdviserUserId.HasValue && assignmentRows.All(assignment => assignment.OrganizationId != item.OrganizationId || assignment.AdviserUserId != item.AdviserUserId))
        .Select(item => item.AdviserUserId!.Value).Distinct().ToArray();
    var legacyAdvisers = await db.Users.AsNoTracking().Where(user => legacyAdviserIds.Contains(user.UserId) && user.AccountStatus == AccountStates.Active && user.AccountType == "FacultyStaff" && user.Role.Name == "Member")
        .Select(user => new { user.UserId, user.FullName, user.ProgramDepartment }).ToListAsync(ct);
    var result = rows.Select(item =>
    {
        var assigned = assignmentRows.Where(assignment => assignment.OrganizationId == item.OrganizationId)
            .Select(assignment => new { userId = assignment.AdviserUserId, fullName = assignment.fullName, programDepartment = assignment.programDepartment }).ToList();
        if (item.AdviserUserId is int legacyId && assigned.All(assignment => assignment.userId != legacyId))
        {
            var legacy = legacyAdvisers.FirstOrDefault(user => user.UserId == legacyId);
            if (legacy is not null) assigned.Add(new { userId = legacy.UserId, fullName = legacy.FullName, programDepartment = legacy.ProgramDepartment });
        }
        return new
        {
            organizationId = item.OrganizationId, organizationName = item.OrganizationName, item.CollegeId, item.collegeName,
            organizationScope = item.CollegeId.HasValue ? "CollegeBased" : "CampusWide",
            adviserUserIds = assigned.Select(assignment => assignment.userId).ToArray(),
            adviserNames = assigned.Select(assignment => assignment.fullName).ToArray(),
            advisers = assigned,
            hasActiveAdviser = assigned.Count > 0
        };
    }).ToArray();
    return Results.Ok(result);
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapGet("/api/admin/organizations/adviser-requests", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(await db.OrganizationMemberships.AsNoTracking()
        .Where(item => item.RequestedRole == "Adviser" && item.Status == OrganizationMembershipStates.Pending)
        .OrderBy(item => item.RequestedAtUtc)
        .Select(item => new { item.MembershipRequestId, item.OrganizationId, organizationName = item.Organization.OrganizationName, facultyUserId = item.StudentUserId, facultyName = item.Student.FullName, email = item.Student.Email, programDepartment = item.Student.ProgramDepartment, item.RequestedAtUtc })
        .ToListAsync(ct)))
    .RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapGet("/api/admin/organizations/approved-adviser-applications", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(await db.OrganizationMemberships.AsNoTracking()
        .Where(item => item.RequestedRole == "Adviser" && item.Status == OrganizationMembershipStates.Approved)
        .OrderBy(item => item.Organization.OrganizationName).ThenBy(item => item.RequestedAtUtc)
        .Select(item => new { item.MembershipRequestId, item.OrganizationId, organizationName = item.Organization.OrganizationName, facultyUserId = item.StudentUserId, facultyName = item.Student.FullName, programDepartment = item.Student.ProgramDepartment })
        .ToListAsync(ct)))
    .RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapPost("/api/admin/organizations/adviser-requests/{requestId:int}/decision", async (int requestId, OrganizationMembershipDecisionRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var decision = request.Decision.Trim().ToLowerInvariant();
    if (decision is not ("approve" or "reject")) return Results.ValidationProblem(new Dictionary<string, string[]> { ["decision"] = ["Choose approve or reject."] });
    var application = await db.OrganizationMemberships.Include(item => item.Organization).Include(item => item.Student).SingleOrDefaultAsync(item => item.MembershipRequestId == requestId && item.RequestedRole == "Adviser", ct);
    if (application is null) return Results.NotFound(new { message = "Faculty adviser application not found." });
    if (application.Status != OrganizationMembershipStates.Pending) return Results.Conflict(new { message = "This adviser application has already been reviewed." });
    if (decision == "approve" && !await IsActiveFacultyAsync(db, application.StudentUserId, ct)) return Results.Conflict(new { message = "Only an active faculty / staff account can be approved as an adviser applicant." });
    application.Status = decision == "approve" ? OrganizationMembershipStates.Approved : OrganizationMembershipStates.Rejected;
    application.ReviewedByUserId = adminId;
    application.ReviewedAtUtc = DateTime.UtcNow;
    application.AdviserNote = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
    var decisionText = decision == "approve" ? "Approved" : "Rejected";
    db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = decision == "approve" ? "OrganizationAdviserApplicationApproved" : "OrganizationAdviserApplicationRejected", EntityName = "OrganizationMembership", RecordId = requestId, ActionDescription = $"{decisionText} {application.Student.FullName}'s adviser application for '{application.Organization.OrganizationName}'." });
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { application.MembershipRequestId, application.OrganizationId, application.Status, application.ReviewedAtUtc });
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapGet("/api/admin/colleges", async (KalampusanDbContext db, CancellationToken ct) =>
    Results.Ok(await db.Colleges.AsNoTracking().OrderBy(item => item.CollegeName).Select(item => new { item.CollegeId, item.CollegeName }).ToListAsync(ct)))
    .RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapPost("/api/admin/colleges", async (CreateCollegeRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var name = request.CollegeName.Trim();
    if (await db.Colleges.AnyAsync(item => item.CollegeName.ToUpper() == name.ToUpper(), ct)) return Results.Conflict(new { message = "That college is already listed." });
    var college = new CollegeRecord { CollegeName = name };
    db.Colleges.Add(college);
    db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "CollegeCreated", EntityName = "College", ActionDescription = $"Added college '{name}'." });
    await db.SaveChangesAsync(ct);
    return Results.Created($"/api/admin/colleges/{college.CollegeId}", new { college.CollegeId, college.CollegeName });
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapPost("/api/admin/organizations", async (CreateOrganizationRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var name = request.OrganizationName.Trim();
    var scope = request.OrganizationScope?.Trim();
    if (scope is not ("CollegeBased" or "CampusWide"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationScope"] = ["Choose college-based or campus-wide."] });
    if (scope == "CollegeBased" && request.CollegeId is null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["collegeId"] = ["Choose a college for a college-based organization."] });
    if (scope == "CampusWide" && request.CollegeId is not null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["collegeId"] = ["Campus-wide organizations must not be assigned to a college."] });
    if (await db.Organizations.AnyAsync(item => item.OrganizationName.ToUpper() == name.ToUpper(), ct))
        return Results.Conflict(new { message = "An organization with that name is already in the catalog." });
    if (scope == "CollegeBased" && !await db.Colleges.AnyAsync(item => item.CollegeId == request.CollegeId, ct)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["collegeId"] = ["Select a college in the catalog."] });
    var organization = new OrganizationRecord { OrganizationName = name, CollegeId = request.CollegeId };
    db.Organizations.Add(organization);
    db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "OrganizationCreated", EntityName = "Organization", ActionDescription = scope == "CampusWide" ? $"Added campus-wide organization '{name}'." : $"Added organization '{name}' to college #{request.CollegeId}." });
    try { await db.SaveChangesAsync(ct); }
    catch (DbUpdateException) { return Results.Conflict(new { message = "An organization with that name was just added. Refresh the list." }); }
    return Results.Created($"/api/admin/organizations/{organization.OrganizationId}", new { organizationId = organization.OrganizationId, organizationName = organization.OrganizationName, organizationScope = scope, collegeId = organization.CollegeId, adviserUserId = (int?)null, adviserName = (string?)null });
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

app.MapPut("/api/admin/organizations/{organizationId:int}/advisers", async (int organizationId, AssignOrganizationAdvisersRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    if (request.AdviserUserIds.Count > 5) return Results.ValidationProblem(new Dictionary<string, string[]> { ["adviserUserIds"] = ["An organization can have no more than five advisers."] });
    if (request.AdviserUserIds.Distinct().Count() != request.AdviserUserIds.Count) return Results.ValidationProblem(new Dictionary<string, string[]> { ["adviserUserIds"] = ["Each adviser may be selected only once."] });
    var organization = await db.Organizations.SingleOrDefaultAsync(item => item.OrganizationId == organizationId, ct);
    if (organization is null) return Results.NotFound(new { message = "Organization not found." });
    var selectedIds = request.AdviserUserIds.Distinct().ToArray();
    await using var assignmentTransaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
    var selectedAdvisers = await db.Users.Where(user => selectedIds.Contains(user.UserId) && user.AccountStatus == AccountStates.Active && user.AccountType == "FacultyStaff" && user.Role.Name == "Member")
        .Select(user => new { user.UserId, user.FullName }).ToListAsync(ct);
    if (selectedAdvisers.Count != selectedIds.Length) return Results.ValidationProblem(new Dictionary<string, string[]> { ["adviserUserIds"] = ["Select active faculty / staff member accounts. Admin and Operator accounts cannot be organization advisers."] });
    var assignedToAnotherOrganization = await db.OrganizationAdviserAssignments.AnyAsync(assignment => assignment.OrganizationId != organizationId && selectedIds.Contains(assignment.AdviserUserId), ct)
        || await db.Organizations.AnyAsync(other => other.OrganizationId != organizationId && other.AdviserUserId.HasValue && selectedIds.Contains(other.AdviserUserId.Value), ct);
    if (assignedToAnotherOrganization) return Results.Conflict(new { message = "Each faculty adviser can be assigned to one organization at a time. Remove and save the adviser’s assignment in the other organization before assigning them here." });
    var approvedIds = await db.OrganizationMemberships.Where(application => application.OrganizationId == organizationId && application.RequestedRole == "Adviser" && application.Status == OrganizationMembershipStates.Approved)
        .Select(application => application.StudentUserId).Distinct().ToListAsync(ct);
    var existingIds = await db.OrganizationAdviserAssignments.Where(assignment => assignment.OrganizationId == organizationId).Select(assignment => assignment.AdviserUserId).ToListAsync(ct);
    if (organization.AdviserUserId.HasValue) existingIds.Add(organization.AdviserUserId.Value);
    if (selectedIds.Except(approvedIds).Except(existingIds).Any())
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["adviserUserIds"] = ["Only faculty with an approved adviser application for this organization can be assigned."] });

    var oldAssignments = await db.OrganizationAdviserAssignments.Where(assignment => assignment.OrganizationId == organizationId).ToListAsync(ct);
    var legacyAdviserId = organization.AdviserUserId;
    db.OrganizationAdviserAssignments.RemoveRange(oldAssignments);
    foreach (var adviser in selectedAdvisers)
        db.OrganizationAdviserAssignments.Add(new OrganizationAdviserAssignmentRecord { OrganizationId = organizationId, AdviserUserId = adviser.UserId, AssignedByUserId = adminId, AssignedAtUtc = DateTime.UtcNow });
    organization.AdviserUserId = null;
    var oldNames = oldAssignments.Select(assignment => assignment.AdviserUserId).Concat(legacyAdviserId.HasValue ? new[] { legacyAdviserId.Value } : Array.Empty<int>()).Distinct().ToArray();
    db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "OrganizationAdvisersAssigned", EntityName = "Organization", RecordId = organizationId, ActionDescription = $"Assigned {selectedAdvisers.Count} faculty adviser(s) for '{organization.OrganizationName}'.", OldValues = string.Join(",", oldNames), NewValues = string.Join(",", selectedIds) });
    await db.SaveChangesAsync(ct);
    await assignmentTransaction.CommitAsync(ct);
    return Results.Ok(new { organization.OrganizationId, organization.OrganizationName, adviserUserIds = selectedIds, adviserNames = selectedAdvisers.Select(adviser => adviser.FullName).ToArray(), adviserCount = selectedIds.Length, maximumAdvisers = 5 });
}).RequireAuthorization(policy => policy.RequireRole("Admin"));

var auth = app.MapGroup("/api/auth").WithTags("Authentication").RequireRateLimiting("auth");

auth.MapPost("/register", async (RegisterRequest request, KalampusanDbContext db, IEmailSender mailer, AuthCodeRequestLimiter codeLimiter, HttpContext http, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var fullName = request.FullName.Trim();
    var email = request.Email.Trim();
    var type = NormalizeAccountType(request.AccountType);
    if (type is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["accountType"] = ["Choose a valid account type."] });
    if (!System.Text.RegularExpressions.Regex.IsMatch(fullName, @"^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,99}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["fullName"] = ["Enter a valid name using letters and common name punctuation."] });
    if (type != "Outsider" && string.IsNullOrWhiteSpace(request.ProgramDepartment))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["programDepartment"] = ["Program or department is required for this account type."] });
    var studentId = string.IsNullOrWhiteSpace(request.StudentId) ? null : request.StudentId.Trim();
    var facultyStaffId = string.IsNullOrWhiteSpace(request.FacultyStaffId) ? null : request.FacultyStaffId.Trim();
    if (type == "Student" && studentId is null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["studentId"] = ["Student ID is required for student accounts."] });
    if (studentId is not null && !System.Text.RegularExpressions.Regex.IsMatch(studentId, @"^[0-9]{7}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["studentId"] = ["Enter a 7-digit student ID using numbers only."] });
    if (type != "Student" && studentId is not null)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["studentId"] = ["Only student accounts can use a student ID."] });
    if (facultyStaffId is not null && !System.Text.RegularExpressions.Regex.IsMatch(facultyStaffId, @"^[0-9]+$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["facultyStaffId"] = ["Use numbers only for the faculty/staff ID."] });
    if (studentId is not null && await db.Users.AnyAsync(u => u.StudentId == studentId, ct))
        return Results.Conflict(new { message = "That student ID is already registered." });
    if (facultyStaffId is not null && await db.Users.AnyAsync(u => u.FacultyStaffId == facultyStaffId, ct))
        return Results.Conflict(new { message = "That faculty/staff ID is already registered." });
    if (!string.IsNullOrWhiteSpace(request.ContactNumber) && !System.Text.RegularExpressions.Regex.IsMatch(request.ContactNumber.Trim(), @"^[+0-9() -]{7,20}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["contactNumber"] = ["Enter a valid contact number."] });

    var normalized = email.ToUpperInvariant();
    if (await db.Users.AnyAsync(u => u.Email.ToUpper() == normalized, ct))
        return Results.Ok(new { message = "If this email can be registered, a verification code will be sent shortly." });

    var memberRole = await db.Roles.SingleOrDefaultAsync(role => role.Name == "Member", ct);
    if (memberRole is null)
        return Results.Problem("The Member role is not configured in the database yet.", statusCode: 503);

    if (!codeLimiter.TryRecordRequest(email, TokenKinds.EmailVerification, out var retryAfter))
        return CodeRequestRateLimited(http, retryAfter);

    var user = new User
    {
        FullName = fullName,
        Email = email,
        PasswordHash = HashPassword(request.Password),
        AccountType = type,
        StudentId = studentId,
        FacultyStaffId = facultyStaffId,
        ProgramDepartment = string.IsNullOrWhiteSpace(request.ProgramDepartment) ? null : request.ProgramDepartment.Trim(),
        Address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim(),
        ContactNumber = string.IsNullOrWhiteSpace(request.ContactNumber) ? null : request.ContactNumber.Trim(),
        AccountStatus = AccountStates.PendingVerification,
        RoleId = memberRole.RoleId,
        TermsAcceptedAtUtc = DateTime.UtcNow
    };
    await using var registrationTransaction = await db.Database.BeginTransactionAsync(ct);
    db.Users.Add(user);
    await db.SaveChangesAsync(ct);
    db.AuditLogs.Add(new AuditLogRecord { UserId = user.UserId, ActionType = "AccountRegistered", EntityName = "User", RecordId = user.UserId, ActionDescription = "Created an account pending email verification.", ActionDate = DateTime.UtcNow });
    await db.SaveChangesAsync(ct);
    await registrationTransaction.CommitAsync(ct);
    var code = await CreateCodeAsync(db, user, TokenKinds.EmailVerification, ct);
    try { await mailer.SendCodeAsync(user.Email, user.FullName, "verify", code, ct); }
    catch (Exception) { return Results.Problem("We could not send the verification email right now. Please request another code shortly.", statusCode: 503); }
    return Results.Ok(new { message = "If this email can be registered, a verification code will be sent shortly." });
});

auth.MapPost("/resend-verification", async (EmailRequest request, KalampusanDbContext db, IEmailSender mailer, AuthCodeRequestLimiter codeLimiter, HttpContext http, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var normalized = request.Email.Trim().ToUpperInvariant();
    if (!codeLimiter.TryRecordRequest(normalized, TokenKinds.EmailVerification, out var retryAfter))
        return CodeRequestRateLimited(http, retryAfter);
    var user = await db.Users.SingleOrDefaultAsync(u => u.Email.ToUpper() == normalized && u.AccountStatus == AccountStates.PendingVerification, ct);
    if (user is not null)
    {
        var code = await CreateCodeAsync(db, user, TokenKinds.EmailVerification, ct);
        try { await mailer.SendCodeAsync(user.Email, user.FullName, "verify", code, ct); }
        catch { return Results.Problem("We could not send a verification email right now.", statusCode: 503); }
    }
    return Results.Ok(new { message = "If an account needs verification, a new code will be sent shortly." });
});

auth.MapPost("/verify-email", async (VerifyEmailRequest request, KalampusanDbContext db, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var user = await db.Users.SingleOrDefaultAsync(u => u.Email.ToUpper() == request.Email.Trim().ToUpperInvariant(), ct);
    if (user is null || user.AccountStatus != AccountStates.PendingVerification) return Results.BadRequest(new { message = "That code is invalid or expired. Request a new code and try again." });
    var token = await db.UserTokens.Where(t => t.UserId == user.UserId && t.TokenType == TokenKinds.EmailVerification && t.UsedAtUtc == null)
        .OrderByDescending(t => t.CreatedAtUtc).FirstOrDefaultAsync(ct);
    if (token is null || token.ExpiresAtUtc <= DateTime.UtcNow || !await CheckCodeAsync(db, token, request.Code, ct))
        return Results.BadRequest(new { message = "That code is invalid or expired. Request a new code and try again." });
    token.UsedAtUtc = DateTime.UtcNow;
    user.AccountStatus = AccountStates.Active;
    user.EmailVerifiedAtUtc = DateTime.UtcNow;
    user.UpdatedAtUtc = DateTime.UtcNow;
    db.AuditLogs.Add(new AuditLogRecord { UserId = user.UserId, ActionType = "EmailVerified", EntityName = "User", RecordId = user.UserId, ActionDescription = "Verified the account email address.", ActionDate = DateTime.UtcNow });
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { message = "Your email is verified. You can now sign in." });
});

auth.MapPost("/login", async (LoginRequest request, HttpContext http, KalampusanDbContext db, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var user = await db.Users.Include(u => u.Role).SingleOrDefaultAsync(u => u.Email.ToUpper() == request.Email.Trim().ToUpperInvariant(), ct);
    var passwordValid = user is not null && VerifyPassword(request.Password, user.PasswordHash);
    if (!passwordValid)
        return Results.Json(new { message = "Unable to sign in. Check your email, password, and email verification." }, statusCode: 401);
    if (user!.AccountStatus == AccountStates.Suspended)
        return Results.Json(new { message = "This account has been suspended. Please contact an administrator to reactivate it." }, statusCode: 401);
    if (user.AccountStatus == AccountStates.PendingVerification)
        return Results.Json(new { message = "Please verify your email before signing in." }, statusCode: 401);
    if (user.AccountStatus != AccountStates.Active)
        return Results.Json(new { message = "This account is not active. Please contact an administrator for help." }, statusCode: 401);
    var lifetime = request.RememberMe ? TimeSpan.FromDays(30) : TimeSpan.FromDays(1);
    var issued = await IssueSessionAsync(db, user, http, lifetime, ct);
    db.AuditLogs.Add(new AuditLogRecord
    {
        UserId = user.UserId,
        ActionType = "LoginSucceeded",
        EntityName = "User",
        RecordId = user.UserId,
        ActionDescription = "User signed in successfully.",
        IPAddress = http.Connection.RemoteIpAddress?.ToString(),
        ActionDate = DateTime.UtcNow
    });
    await db.SaveChangesAsync(ct);
    SetRefreshCookie(http, issued.RefreshToken, lifetime);
    return Results.Ok(new AccessTokenResponse(issued.AccessToken));
});

auth.MapPost("/refresh", async (HttpContext http, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!http.Request.Cookies.TryGetValue("kalampusan_refresh", out var refresh)) return Results.Unauthorized();
    var hash = HashToken(refresh);
    var session = await db.UserSessions.Include(s => s.User).ThenInclude(u => u.Role)
        .SingleOrDefaultAsync(s => s.RefreshTokenHash == hash && s.RevokedAtUtc == null && s.ExpiresAtUtc > DateTime.UtcNow, ct);
    if (session is null || session.User.AccountStatus != AccountStates.Active)
    {
        ClearRefreshCookie(http);
        return Results.Unauthorized();
    }
    session.RevokedAtUtc = DateTime.UtcNow;
    session.LastUsedAtUtc = DateTime.UtcNow;
    var issued = await IssueSessionAsync(db, session.User, http, session.ExpiresAtUtc - DateTime.UtcNow, ct);
    SetRefreshCookie(http, issued.RefreshToken, session.ExpiresAtUtc - DateTime.UtcNow);
    return Results.Ok(new
    {
        accessToken = issued.AccessToken,
        user = ToUserResponse(session.User)
    });
});

auth.MapPost("/logout", async (HttpContext http, KalampusanDbContext db, CancellationToken ct) =>
{
    if (http.Request.Cookies.TryGetValue("kalampusan_refresh", out var refresh))
    {
        var hash = HashToken(refresh);
        var session = await db.UserSessions.Include(s => s.User).ThenInclude(u => u.Role)
            .SingleOrDefaultAsync(s => s.RefreshTokenHash == hash && s.RevokedAtUtc == null, ct);
        if (session is not null)
        {
            session.RevokedAtUtc = DateTime.UtcNow;
            db.AuditLogs.Add(new AuditLogRecord { UserId = session.UserId, ActionType = "LogoutSucceeded", EntityName = "User", RecordId = session.UserId, ActionDescription = $"{session.User.Role.Name} account signed out.", IPAddress = http.Connection.RemoteIpAddress?.ToString(), ActionDate = DateTime.UtcNow });
            await db.SaveChangesAsync(ct);
        }
    }
    ClearRefreshCookie(http);
    return Results.Ok(new { message = "You have signed out." });
});

auth.MapGet("/me", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (!int.TryParse(userId, out var id)) return Results.Unauthorized();
    var user = await db.Users.AsNoTracking().Include(item => item.Role)
        .SingleOrDefaultAsync(item => item.UserId == id && item.AccountStatus == AccountStates.Active, ct);
    return user is null ? Results.Unauthorized() : Results.Ok(ToUserResponse(user));
}).RequireAuthorization();

auth.MapPost("/change-password", async (ChangePasswordRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    if (!System.Text.RegularExpressions.Regex.IsMatch(request.NewPassword, @"^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,64}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["newPassword"] = ["Use 8–64 characters with an uppercase letter, a number, and a special character."] });
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (!int.TryParse(userId, out var id)) return Results.Unauthorized();
    var user = await db.Users.SingleOrDefaultAsync(item => item.UserId == id && item.AccountStatus == AccountStates.Active, ct);
    if (user is null || !VerifyPassword(request.CurrentPassword, user.PasswordHash)) return Results.BadRequest(new { message = "Your current password is incorrect." });
    if (request.CurrentPassword == request.NewPassword) return Results.ValidationProblem(new Dictionary<string, string[]> { ["newPassword"] = ["Choose a password different from your current one."] });
    user.PasswordHash = HashPassword(request.NewPassword);
    user.UpdatedAtUtc = DateTime.UtcNow;
    db.AuditLogs.Add(new AuditLogRecord { UserId = id, ActionType = "PasswordChanged", EntityName = "User", RecordId = id, ActionDescription = "Changed the account password.", ActionDate = DateTime.UtcNow });
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { message = "Your password has been changed." });
}).RequireAuthorization();

auth.MapPost("/profile", async (UpdateProfileRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    if (!System.Text.RegularExpressions.Regex.IsMatch(request.FullName.Trim(), @"^[\p{L}\p{M}][\p{L}\p{M} .'-]{0,99}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["fullName"] = ["Enter a valid name using letters and common name punctuation."] });
    if (!string.IsNullOrWhiteSpace(request.ContactNumber) && !System.Text.RegularExpressions.Regex.IsMatch(request.ContactNumber.Trim(), @"^[+0-9() -]{7,20}$"))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["contactNumber"] = ["Enter a valid contact number."] });
    var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
    if (!int.TryParse(userId, out var id)) return Results.Unauthorized();
    var user = await db.Users.SingleOrDefaultAsync(item => item.UserId == id && item.AccountStatus == AccountStates.Active, ct);
    if (user is null) return Results.Unauthorized();
    var changedFields = new List<string>();
    if (user.FullName != request.FullName.Trim()) changedFields.Add("full name");
    var address = string.IsNullOrWhiteSpace(request.Address) ? null : request.Address.Trim();
    if (user.Address != address) changedFields.Add("address");
    var contactNumber = string.IsNullOrWhiteSpace(request.ContactNumber) ? null : request.ContactNumber.Trim();
    if (user.ContactNumber != contactNumber) changedFields.Add("contact number");
    var programDepartment = user.ProgramDepartment;
    if (user.AccountType != "Outsider") programDepartment = string.IsNullOrWhiteSpace(request.ProgramDepartment) ? null : request.ProgramDepartment.Trim();
    if (user.ProgramDepartment != programDepartment) changedFields.Add("program or department");
    user.FullName = request.FullName.Trim();
    user.Address = address;
    user.ContactNumber = contactNumber;
    if (user.AccountType != "Outsider") user.ProgramDepartment = programDepartment;
    user.UpdatedAtUtc = DateTime.UtcNow;
    if (changedFields.Count > 0)
        db.AuditLogs.Add(new AuditLogRecord { UserId = id, ActionType = "ProfileUpdated", EntityName = "User", RecordId = id, ActionDescription = $"Updated profile fields: {string.Join(", ", changedFields)}.", ActionDate = DateTime.UtcNow });
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { fullName = user.FullName, address = user.Address, contactNumber = user.ContactNumber, programDepartment = user.ProgramDepartment, updatedAtUtc = user.UpdatedAtUtc });
}).RequireAuthorization();

auth.MapGet("/profile/preferences", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var id)) return (IResult)Results.Unauthorized();
    var preferencesJson = await db.Users.AsNoTracking()
        .Where(user => user.UserId == id && user.AccountStatus == AccountStates.Active)
        .Select(user => user.NotificationPreferencesJson)
        .SingleOrDefaultAsync(ct);
    if (preferencesJson is null) return Results.Ok(new { configured = false, preferences = new UpdateNotificationPreferencesRequest(true, true, false) });
    try
    {
        var preferences = System.Text.Json.JsonSerializer.Deserialize<UpdateNotificationPreferencesRequest>(preferencesJson)
            ?? new UpdateNotificationPreferencesRequest(true, true, false);
        return Results.Ok(new { configured = true, preferences });
    }
    catch (System.Text.Json.JsonException)
    {
        return Results.Ok(new { configured = false, preferences = new UpdateNotificationPreferencesRequest(true, true, false) });
    }
}).RequireAuthorization();

auth.MapPut("/profile/preferences", async (UpdateNotificationPreferencesRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var id)) return (IResult)Results.Unauthorized();
    var user = await db.Users.SingleOrDefaultAsync(item => item.UserId == id && item.AccountStatus == AccountStates.Active, ct);
    if (user is null) return Results.Unauthorized();
    var preferencesJson = System.Text.Json.JsonSerializer.Serialize(request);
    var preferencesChanged = user.NotificationPreferencesJson != preferencesJson;
    user.NotificationPreferencesJson = preferencesJson;
    user.UpdatedAtUtc = DateTime.UtcNow;
    if (preferencesChanged)
        db.AuditLogs.Add(new AuditLogRecord { UserId = id, ActionType = "NotificationPreferencesUpdated", EntityName = "User", RecordId = id, ActionDescription = "Updated notification preferences.", ActionDate = DateTime.UtcNow });
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { configured = true, preferences = request });
}).RequireAuthorization();

auth.MapPost("/profile/photo", async (UpdateProfilePhotoRequest request, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var id)) return (IResult)Results.Unauthorized();
    if (string.IsNullOrWhiteSpace(request.DataUrl) || request.DataUrl.Length > 3_000_000 || !request.DataUrl.StartsWith("data:image/jpeg;base64,", StringComparison.Ordinal))
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["photo"] = ["Choose a valid JPEG profile photo smaller than 2 MB."] });
    byte[] bytes;
    try { bytes = Convert.FromBase64String(request.DataUrl["data:image/jpeg;base64,".Length..]); }
    catch (FormatException) { return Results.ValidationProblem(new Dictionary<string, string[]> { ["photo"] = ["The selected photo could not be decoded."] }); }
    if (bytes.Length == 0 || bytes.Length > 2 * 1024 * 1024 || bytes.Length < 3 || bytes[0] != 0xFF || bytes[1] != 0xD8 || bytes[^2] != 0xFF || bytes[^1] != 0xD9)
        return Results.ValidationProblem(new Dictionary<string, string[]> { ["photo"] = ["Choose a valid JPEG profile photo smaller than 2 MB."] });
    var user = await db.Users.SingleOrDefaultAsync(item => item.UserId == id && item.AccountStatus == AccountStates.Active, ct);
    if (user is null) return Results.Unauthorized();
    var directory = Path.Combine(environment.ContentRootPath, "uploads", "profile-photos");
    Directory.CreateDirectory(directory);
    var filename = $"{id}-{Guid.NewGuid():N}.jpg";
    var path = Path.Combine(directory, filename);
    await File.WriteAllBytesAsync(path, bytes, ct);
    var previousPath = user.ProfilePhotoPath;
    user.ProfilePhotoPath = Path.Combine("uploads", "profile-photos", filename).Replace('\\', '/');
    user.UpdatedAtUtc = DateTime.UtcNow;
    db.AuditLogs.Add(new AuditLogRecord { UserId = id, ActionType = "ProfilePhotoUpdated", EntityName = "User", RecordId = id, ActionDescription = "Updated the profile photo.", ActionDate = DateTime.UtcNow });
    try { await db.SaveChangesAsync(ct); }
    catch { File.Delete(path); throw; }
    if (!string.IsNullOrWhiteSpace(previousPath))
    {
        var oldPath = Path.Combine(environment.ContentRootPath, previousPath.Replace('/', Path.DirectorySeparatorChar));
        if (File.Exists(oldPath)) File.Delete(oldPath);
    }
    return Results.Ok(new { updatedAtUtc = user.UpdatedAtUtc });
}).RequireAuthorization();

auth.MapGet("/profile/photo", async (ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
{
    if (!TryGetUserId(principal, out var id)) return Results.Unauthorized();
    var profile = await db.Users.AsNoTracking().Where(user => user.UserId == id)
        .Select(user => new { user.AccountStatus, user.ProfilePhotoPath }).SingleOrDefaultAsync(ct);
    if (profile is null || profile.AccountStatus != AccountStates.Active) return Results.Unauthorized();
    if (string.IsNullOrWhiteSpace(profile.ProfilePhotoPath)) return Results.NoContent();
    var path = Path.Combine(environment.ContentRootPath, profile.ProfilePhotoPath.Replace('/', Path.DirectorySeparatorChar));
    return File.Exists(path) ? (IResult)Results.File(await File.ReadAllBytesAsync(path, ct), "image/jpeg") : Results.NoContent();
}).RequireAuthorization();

auth.MapPost("/forgot-password", async (EmailRequest request, KalampusanDbContext db, IEmailSender mailer, AuthCodeRequestLimiter codeLimiter, HttpContext http, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var normalized = request.Email.Trim().ToUpperInvariant();
    if (!codeLimiter.TryRecordRequest(normalized, TokenKinds.PasswordReset, out var retryAfter))
        return CodeRequestRateLimited(http, retryAfter);
    var user = await db.Users.SingleOrDefaultAsync(u => u.Email.ToUpper() == normalized && u.AccountStatus == AccountStates.Active, ct);
    if (user is not null)
    {
        var code = await CreateCodeAsync(db, user, TokenKinds.PasswordReset, ct);
        try { await mailer.SendCodeAsync(user.Email, user.FullName, "reset", code, ct); }
        catch { return Results.Problem("We could not send a reset email right now. Please try again later.", statusCode: 503); }
    }
    return Results.Ok(new { message = "If an active account uses that email, a password reset code will be sent shortly." });
});

auth.MapPost("/validate-reset-code", async (VerifyEmailRequest request, KalampusanDbContext db, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var normalized = request.Email.Trim().ToUpperInvariant();
    var token = await db.UserTokens.Include(t => t.User).Where(t => t.User.Email.ToUpper() == normalized && t.TokenType == TokenKinds.PasswordReset && t.UsedAtUtc == null)
        .OrderByDescending(t => t.CreatedAtUtc).FirstOrDefaultAsync(ct);
    if (token is null || token.ExpiresAtUtc <= DateTime.UtcNow || !await CheckCodeAsync(db, token, request.Code, ct))
        return Results.BadRequest(new { message = "That code is invalid or expired. Request a new code and try again." });
    return Results.Ok(new { message = "Code verified. Choose a new password." });
});

auth.MapPost("/reset-password", async (ResetPasswordRequest request, KalampusanDbContext db, CancellationToken ct) =>
{
    var errors = Validate(request);
    if (errors is not null) return Results.ValidationProblem(errors);
    var normalized = request.Email.Trim().ToUpperInvariant();
    var token = await db.UserTokens.Include(t => t.User).Where(t => t.User.Email.ToUpper() == normalized && t.TokenType == TokenKinds.PasswordReset && t.UsedAtUtc == null)
        .OrderByDescending(t => t.CreatedAtUtc).FirstOrDefaultAsync(ct);
    if (token is null || token.ExpiresAtUtc <= DateTime.UtcNow || !await CheckCodeAsync(db, token, request.Code, ct))
        return Results.BadRequest(new { message = "That code is invalid or expired. Request a new code and try again." });
    token.UsedAtUtc = DateTime.UtcNow;
    token.User.PasswordHash = HashPassword(request.Password);
    token.User.UpdatedAtUtc = DateTime.UtcNow;
    db.AuditLogs.Add(new AuditLogRecord { UserId = token.UserId, ActionType = "PasswordResetCompleted", EntityName = "User", RecordId = token.UserId, ActionDescription = "Reset the account password using the password recovery flow.", ActionDate = DateTime.UtcNow });
    foreach (var session in await db.UserSessions.Where(s => s.UserId == token.UserId && s.RevokedAtUtc == null).ToListAsync(ct)) session.RevokedAtUtc = DateTime.UtcNow;
    await db.SaveChangesAsync(ct);
    return Results.Ok(new { message = "Your password has been changed. You can now sign in." });
});

if (app.Environment.IsDevelopment())
{
    auth.MapGet("/development-mailbox/status", (IConfiguration configuration) =>
        Results.Ok(new { enabled = IsDevelopmentMailboxEnabled(configuration) }));
    auth.MapGet("/development-mailbox", (string email, DevelopmentMailbox mailbox, IConfiguration configuration) =>
    {
        if (!IsDevelopmentMailboxEnabled(configuration)) return Results.NotFound();
        return Results.Ok(mailbox.For(email));
    })
        .WithDescription("Development only. Shows recent verification/reset codes for local testing.");
}

app.MapFallbackToFile("index.html");
app.Run();

static bool IsDevelopmentMailboxEnabled(IConfiguration configuration) =>
    configuration.GetValue("Email:UseDevelopmentMailbox", true)
    && string.IsNullOrWhiteSpace(configuration["Email:SmtpHost"])
    && string.IsNullOrWhiteSpace(configuration["Email:From"])
    && string.IsNullOrWhiteSpace(configuration["Email:Username"])
    && string.IsNullOrWhiteSpace(configuration["Email:Password"]);

static Dictionary<string, string[]>? Validate<T>(T value)
{
    var context = new ValidationContext(value!);
    var results = new List<ValidationResult>();
    if (Validator.TryValidateObject(value!, context, results, validateAllProperties: true)) return null;
    return results.SelectMany(result => (result.MemberNames.Any() ? result.MemberNames : ["request"])
        .Select(member => (member, message: result.ErrorMessage ?? "The value is invalid.")))
        .GroupBy(item => item.member)
        .ToDictionary(group => group.Key, group => group.Select(item => item.message).Distinct().ToArray());
}

static string? NormalizeAccountType(string value) => value.Trim().ToLowerInvariant() switch
{
    "student" => "Student",
    "faculty / staff" or "faculty/staff" or "facultystaff" => "FacultyStaff",
    "outsider" => "Outsider",
    _ => null
};

static string HashPassword(string password)
{
    var prehash = Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(password)));
    return BCrypt.Net.BCrypt.HashPassword(prehash, workFactor: 12);
}

static bool VerifyPassword(string password, string hash)
{
    try { return BCrypt.Net.BCrypt.Verify(Convert.ToBase64String(SHA256.HashData(Encoding.UTF8.GetBytes(password))), hash); }
    catch (BCrypt.Net.SaltParseException) { return false; }
}

static string HashToken(string token) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token)));

static IResult CodeRequestRateLimited(HttpContext http, TimeSpan retryAfter)
{
    var seconds = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds));
    http.Response.Headers.RetryAfter = seconds.ToString(System.Globalization.CultureInfo.InvariantCulture);
    var minutes = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalMinutes));
    return Results.Json(new { message = $"Too many code requests. Please wait {minutes} minute{(minutes == 1 ? "" : "s")} before requesting another code." }, statusCode: StatusCodes.Status429TooManyRequests);
}

static async Task<string> CreateCodeAsync(KalampusanDbContext db, User user, string kind, CancellationToken ct)
{
    foreach (var previous in await db.UserTokens.Where(t => t.UserId == user.UserId && t.TokenType == kind && t.UsedAtUtc == null).ToListAsync(ct)) previous.UsedAtUtc = DateTime.UtcNow;
    var code = RandomNumberGenerator.GetInt32(0, 1_000_000).ToString("D6");
    db.UserTokens.Add(new UserToken { UserId = user.UserId, TokenType = kind, TokenHash = HashToken(code), ExpiresAtUtc = DateTime.UtcNow.AddMinutes(5) });
    await db.SaveChangesAsync(ct);
    return code;
}

static async Task<bool> CheckCodeAsync(KalampusanDbContext db, UserToken token, string code, CancellationToken ct)
{
    if (token.FailedAttempts >= 5) return false;
    if (CryptographicOperations.FixedTimeEquals(Convert.FromHexString(token.TokenHash), Convert.FromHexString(HashToken(code)))) return true;
    token.FailedAttempts++;
    await db.SaveChangesAsync(ct);
    return false;
}

static async Task<(string AccessToken, string RefreshToken, DateTime ExpiresAtUtc)> IssueSessionAsync(KalampusanDbContext db, User user, HttpContext http, TimeSpan lifetime, CancellationToken ct)
{
    if (lifetime > TimeSpan.FromDays(30)) lifetime = TimeSpan.FromDays(30);
    if (lifetime < TimeSpan.FromMinutes(1)) lifetime = TimeSpan.FromDays(1);
    var now = DateTime.UtcNow;
    var accessExpiry = now.AddMinutes(15);
    var refresh = Convert.ToBase64String(RandomNumberGenerator.GetBytes(48)).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    db.UserSessions.Add(new UserSession
    {
        UserId = user.UserId,
        RefreshTokenHash = HashToken(refresh),
        CreatedAtUtc = now,
        ExpiresAtUtc = now.Add(lifetime),
        UserAgent = http.Request.Headers["User-Agent"].ToString() is { Length: > 256 } agent ? agent[..256] : http.Request.Headers["User-Agent"].ToString()
    });
    await db.SaveChangesAsync(ct);
    var issuer = http.RequestServices.GetRequiredService<IConfiguration>();
    var keyBytes = Encoding.UTF8.GetBytes(issuer["Jwt:SigningKey"] ?? throw new InvalidOperationException("JWT signing key is missing."));
    var securityKey = new SymmetricSecurityKey(keyBytes);
    var signingCredentials = new SigningCredentials(securityKey, SecurityAlgorithms.HmacSha256);
    var claims = new[]
    {
        new Claim(ClaimTypes.NameIdentifier, user.UserId.ToString()),
        new Claim(ClaimTypes.Role, user.Role.Name)
    };
    var token = new JwtSecurityToken(
        issuer: issuer["Jwt:Issuer"] ?? "Kalampusan.Api",
        audience: issuer["Jwt:Audience"] ?? "Kalampusan.Web",
        claims: claims,
        notBefore: now,
        expires: accessExpiry,
        signingCredentials: signingCredentials);
    return (new JwtSecurityTokenHandler().WriteToken(token), refresh, accessExpiry);
}

static void SetRefreshCookie(HttpContext http, string token, TimeSpan lifetime)
{
    http.Response.Cookies.Append("kalampusan_refresh", token, new CookieOptions
    {
        HttpOnly = true,
        Secure = http.Request.IsHttps,
        SameSite = SameSiteMode.Lax,
        Path = "/api/auth",
        MaxAge = lifetime,
        IsEssential = true
    });
}

static void ClearRefreshCookie(HttpContext http) => http.Response.Cookies.Delete("kalampusan_refresh", new CookieOptions
{
    HttpOnly = true, Secure = http.Request.IsHttps, SameSite = SameSiteMode.Lax, Path = "/api/auth"
});

static UserResponse ToUserResponse(User user) => new(user.UserId, user.FullName, user.Email, user.AccountType, user.ProgramDepartment, user.Role.Name, user.Address, user.ContactNumber, user.CreatedAtUtc, user.UpdatedAtUtc);

static bool TryGetUserId(ClaimsPrincipal principal, out int userId) =>
    int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

static Task<bool> IsActiveFacultyAsync(KalampusanDbContext db, int userId, CancellationToken ct) =>
    db.Users.AnyAsync(user => user.UserId == userId && user.Role.Name == "Member" && user.AccountType == "FacultyStaff" && user.AccountStatus == AccountStates.Active, ct);


