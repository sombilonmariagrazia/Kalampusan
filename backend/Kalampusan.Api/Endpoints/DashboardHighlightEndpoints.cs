using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class DashboardHighlightEndpoints
{
    private const int MaxImageBytes = 8 * 1024 * 1024;
    private static readonly string[] AllowedTypes = ["image/jpeg", "image/png", "image/webp"];

    public static IEndpointRouteBuilder MapDashboardHighlightEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var admin = endpoints.MapGroup("/api/admin/dashboard-highlights").WithTags("Dashboard Highlights")
            .RequireAuthorization(policy => policy.RequireRole("Admin"));
        admin.MapGet("", async (KalampusanDbContext db, CancellationToken ct) =>
            Results.Ok(await db.DashboardHighlights.AsNoTracking().OrderBy(item => item.DisplayOrder).ThenBy(item => item.DashboardHighlightId)
                .Select(item => ToResponse(item)).ToListAsync(ct)));

        admin.MapPost("", async (SaveDashboardHighlightRequest request, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var errors = Validate(request, requireImage: true);
            if (errors is not null) return Results.ValidationProblem(errors);
            var image = DecodeImage(request.ImageDataUrl!);
            if (image.Error is not null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["image"] = [image.Error] });
            var now = DateTime.UtcNow;
            var path = await SaveImage(environment, image.Bytes!, image.Extension!, ct);
            var item = new DashboardHighlightRecord
            {
                CreatedByUserId = adminId, Title = request.Title.Trim(), Description = (request.Description ?? "").Trim(), AltText = request.AltText.Trim(),
                TargetAudience = request.TargetAudience, ImagePath = path, ContentType = image.ContentType!, DisplayOrder = request.DisplayOrder,
                StartsAtUtc = AsUtc(request.StartsAtUtc), ExpiresAtUtc = AsUtc(request.ExpiresAtUtc), IsActive = request.IsActive, CreatedAtUtc = now, UpdatedAtUtc = now
            };
            db.DashboardHighlights.Add(item);
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "DashboardHighlightCreated", EntityName = "DashboardHighlight", ActionDescription = $"Created dashboard highlight '{item.Title}'.", ActionDate = now });
            try { await db.SaveChangesAsync(ct); }
            catch { DeleteImage(environment, path); throw; }
            return Results.Created($"/api/admin/dashboard-highlights/{item.DashboardHighlightId}", ToResponse(item));
        });

        admin.MapPut("/{id:int}", async (int id, SaveDashboardHighlightRequest request, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var errors = Validate(request, requireImage: false);
            if (errors is not null) return Results.ValidationProblem(errors);
            var item = await db.DashboardHighlights.SingleOrDefaultAsync(row => row.DashboardHighlightId == id, ct);
            if (item is null) return Results.NotFound(new { message = "Dashboard highlight not found." });
            byte[]? bytes = null;
            string? extension = null;
            string? contentType = null;
            if (!string.IsNullOrWhiteSpace(request.ImageDataUrl))
            {
                var image = DecodeImage(request.ImageDataUrl);
                if (image.Error is not null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["image"] = [image.Error] });
                bytes = image.Bytes; extension = image.Extension; contentType = image.ContentType;
            }
            var previousPath = item.ImagePath;
            var nextPath = bytes is null ? previousPath : await SaveImage(environment, bytes, extension!, ct);
            var now = DateTime.UtcNow;
            item.Title = request.Title.Trim(); item.Description = (request.Description ?? "").Trim(); item.AltText = request.AltText.Trim();
            item.TargetAudience = request.TargetAudience; item.DisplayOrder = request.DisplayOrder;
            item.StartsAtUtc = AsUtc(request.StartsAtUtc); item.ExpiresAtUtc = AsUtc(request.ExpiresAtUtc); item.IsActive = request.IsActive;
            item.ImagePath = nextPath; if (contentType is not null) item.ContentType = contentType; item.UpdatedAtUtc = now;
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "DashboardHighlightUpdated", EntityName = "DashboardHighlight", RecordId = id, ActionDescription = $"Updated dashboard highlight '{item.Title}'.", ActionDate = now });
            try { await db.SaveChangesAsync(ct); }
            catch { if (bytes is not null) DeleteImage(environment, nextPath); throw; }
            if (bytes is not null && previousPath != nextPath) DeleteImage(environment, previousPath);
            return Results.Ok(ToResponse(item));
        });

        admin.MapGet("/{id:int}/image", async (int id, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
            await ReadImage(id, requirePublic: false, null, db, environment, ct));

        var member = endpoints.MapGroup("/api/dashboard/highlights").WithTags("Dashboard Highlights")
            .RequireAuthorization(policy => policy.RequireRole("Member"));
        member.MapGet("", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var account = await db.Users.AsNoTracking().Where(user => user.UserId == userId && user.AccountStatus == AccountStates.Active)
                .Select(user => new { user.AccountType }).SingleOrDefaultAsync(ct);
            if (account is null) return Results.Unauthorized();
            var now = DateTime.UtcNow;
            var items = await db.DashboardHighlights.AsNoTracking().Where(item => item.IsActive &&
                (item.TargetAudience == "All" || item.TargetAudience == account.AccountType) &&
                (!item.StartsAtUtc.HasValue || item.StartsAtUtc <= now) && (!item.ExpiresAtUtc.HasValue || item.ExpiresAtUtc > now))
                .OrderBy(item => item.DisplayOrder).ThenBy(item => item.DashboardHighlightId).Select(item => ToResponse(item)).ToListAsync(ct);
            return Results.Ok(items);
        });
        member.MapGet("/{id:int}/image", async (int id, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var accountType = await db.Users.AsNoTracking().Where(user => user.UserId == userId && user.AccountStatus == AccountStates.Active)
                .Select(user => user.AccountType).SingleOrDefaultAsync(ct);
            if (accountType is null) return Results.Unauthorized();
            return await ReadImage(id, requirePublic: true, accountType, db, environment, ct);
        });
        return endpoints;
    }

    private static async Task<IResult> ReadImage(int id, bool requirePublic, string? accountType, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var item = await db.DashboardHighlights.AsNoTracking().Where(row => row.DashboardHighlightId == id &&
            (!requirePublic || (row.IsActive && (row.TargetAudience == "All" || row.TargetAudience == accountType) &&
             (!row.StartsAtUtc.HasValue || row.StartsAtUtc <= now) && (!row.ExpiresAtUtc.HasValue || row.ExpiresAtUtc > now))))
            .Select(row => new { row.ImagePath, row.ContentType }).SingleOrDefaultAsync(ct);
        if (item is null) return Results.NotFound();
        var path = GetDiskPath(environment, item.ImagePath);
        return File.Exists(path) ? Results.File(path, item.ContentType) : Results.NotFound();
    }

    private static Dictionary<string, string[]>? Validate(SaveDashboardHighlightRequest request, bool requireImage)
    {
        var errors = new Dictionary<string, string[]>();
        if (string.IsNullOrWhiteSpace(request.Title) || request.Title.Trim().Length > 160) errors["title"] = ["Enter a title of up to 160 characters."];
        if ((request.Description?.Trim().Length ?? 0) > 500) errors["description"] = ["Keep the description to 500 characters or fewer."];
        if (string.IsNullOrWhiteSpace(request.AltText) || request.AltText.Trim().Length > 250) errors["altText"] = ["Enter image text for accessibility (up to 250 characters)."];
        if (request.TargetAudience is not ("All" or "Student" or "FacultyStaff" or "Outsider")) errors["targetAudience"] = ["Choose a valid audience."];
        if (request.DisplayOrder is < 0 or > 1000) errors["displayOrder"] = ["Display order must be from 0 to 1000."];
        if (request.StartsAtUtc.HasValue && request.ExpiresAtUtc.HasValue && AsUtc(request.ExpiresAtUtc) <= AsUtc(request.StartsAtUtc)) errors["expiresAtUtc"] = ["End time must be later than the start time."];
        if (requireImage && string.IsNullOrWhiteSpace(request.ImageDataUrl)) errors["image"] = ["Choose an image."];
        return errors.Count == 0 ? null : errors;
    }

    private static (byte[]? Bytes, string? ContentType, string? Extension, string? Error) DecodeImage(string dataUrl)
    {
        var separator = dataUrl.IndexOf(',');
        var header = separator > 0 ? dataUrl[..separator] : "";
        var contentType = AllowedTypes.FirstOrDefault(type => header.Equals($"data:{type};base64", StringComparison.OrdinalIgnoreCase));
        if (contentType is null) return (null, null, null, "Choose a PNG, JPG, or WebP image.");
        byte[] bytes;
        try { bytes = Convert.FromBase64String(dataUrl[(separator + 1)..]); }
        catch (Exception ex) when (ex is FormatException or ArgumentOutOfRangeException) { return (null, null, null, "The selected image could not be read."); }
        var valid = contentType switch
        {
            "image/png" => bytes.Length >= 8 && bytes.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }),
            "image/jpeg" => bytes.Length >= 3 && bytes[0] == 0xff && bytes[1] == 0xd8 && bytes[2] == 0xff,
            "image/webp" => bytes.Length >= 12 && System.Text.Encoding.ASCII.GetString(bytes, 0, 4) == "RIFF" && System.Text.Encoding.ASCII.GetString(bytes, 8, 4) == "WEBP",
            _ => false
        };
        if (bytes.Length == 0 || bytes.Length > MaxImageBytes || !valid) return (null, null, null, "Choose a valid PNG, JPG, or WebP image up to 8 MB.");
        var extension = contentType switch { "image/png" => ".png", "image/webp" => ".webp", _ => ".jpg" };
        return (bytes, contentType, extension, null);
    }

    private static async Task<string> SaveImage(IWebHostEnvironment environment, byte[] bytes, string extension, CancellationToken ct)
    {
        var relative = Path.Combine("uploads", "dashboard-highlights", $"{Guid.NewGuid():N}{extension}").Replace('\\', '/');
        var path = GetDiskPath(environment, relative);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await File.WriteAllBytesAsync(path, bytes, ct);
        return relative;
    }
    private static string GetDiskPath(IWebHostEnvironment environment, string relative) => Path.Combine(environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot"), relative.Replace('/', Path.DirectorySeparatorChar));
    private static void DeleteImage(IWebHostEnvironment environment, string relative) { var path = GetDiskPath(environment, relative); if (File.Exists(path)) File.Delete(path); }
    private static DateTime? AsUtc(DateTime? value) => value.HasValue ? DateTime.SpecifyKind(value.Value, value.Value.Kind == DateTimeKind.Unspecified ? DateTimeKind.Utc : value.Value.Kind).ToUniversalTime() : null;
    private static bool TryGetUserId(ClaimsPrincipal principal, out int userId) => int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out userId);
    private static object ToResponse(DashboardHighlightRecord item) => new { item.DashboardHighlightId, item.Title, item.Description, item.AltText, item.TargetAudience, item.DisplayOrder, item.StartsAtUtc, item.ExpiresAtUtc, item.IsActive, item.ContentType, item.SeedKey, item.CreatedAtUtc, item.UpdatedAtUtc };
}

public sealed record SaveDashboardHighlightRequest(string Title, string? Description, string AltText, string TargetAudience, int DisplayOrder, DateTime? StartsAtUtc, DateTime? ExpiresAtUtc, bool IsActive, string? ImageDataUrl);
