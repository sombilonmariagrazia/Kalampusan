using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class SearchEndpoints
{
    public static IEndpointRouteBuilder MapSearchEndpoints(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGet("/api/search", async (string? q, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            var term = q?.Trim();
            if (string.IsNullOrWhiteSpace(term) || term.Length < 2) return Results.Ok(Array.Empty<SearchHit>());
            if (term.Length > 100) term = term[..100];
            if (!int.TryParse(term.StartsWith("BK-", StringComparison.OrdinalIgnoreCase) ? term[3..] : "", out var bookingCodeId)) bookingCodeId = 0;
            if (!int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)) return Results.Unauthorized();
            var role = principal.FindFirstValue(ClaimTypes.Role);
            var hits = new List<SearchHit>();

            if (role == "Admin")
            {
                var bookings = await db.Bookings.AsNoTracking().Where(item => item.BookingTitle.Contains(term) || item.Purpose.Contains(term) || item.RequesterName.Contains(term) || (bookingCodeId > 0 && item.BookingId == bookingCodeId))
                    .OrderByDescending(item => item.DateSubmitted).Take(8).Select(item => new { item.BookingId, item.BookingTitle, item.BookingStatus, item.RequesterName }).ToListAsync(ct);
                hits.AddRange(bookings.Select(item => new SearchHit(item.BookingTitle, $"BK-{item.BookingId:00000} · {item.BookingStatus} · {item.RequesterName}", "bookings", "Booking", item.BookingId)));
                var maintenance = await db.MaintenanceBlocks.AsNoTracking().Where(item => !item.IsCalendarBlock && (item.MaintenanceTitle.Contains(term) || item.Description.Contains(term)))
                    .OrderByDescending(item => item.DateReported).Take(6).Select(item => new { item.MaintenanceId, item.MaintenanceTitle, item.MaintenanceStatus }).ToListAsync(ct);
                hits.AddRange(maintenance.Select(item => new SearchHit(item.MaintenanceTitle, $"Maintenance · {item.MaintenanceStatus}", "maintenance", "Maintenance", item.MaintenanceId)));
                var users = await db.Users.AsNoTracking().Where(item => item.FullName.Contains(term) || item.Email.Contains(term))
                    .OrderBy(item => item.FullName).Take(6).Select(item => new { item.UserId, item.FullName, item.Email, item.AccountStatus }).ToListAsync(ct);
                hits.AddRange(users.Select(item => new SearchHit(item.FullName, $"{item.Email} · {item.AccountStatus}", "users", "Account", item.UserId)));
                var announcements = await db.Announcements.AsNoTracking().Where(item => item.AnnouncementTitle.Contains(term) || item.AnnouncementMessage.Contains(term))
                    .OrderByDescending(item => item.DatePublished).Take(4).Select(item => new { item.AnnouncementId, item.AnnouncementTitle, item.TargetAudience }).ToListAsync(ct);
                hits.AddRange(announcements.Select(item => new SearchHit(item.AnnouncementTitle, $"Announcement · {item.TargetAudience}", "notifications", "Announcement", item.AnnouncementId)));
            }
            else if (role == "Operator")
            {
                var bookings = await db.Bookings.AsNoTracking().Where(item => item.BookingStatus == "Confirmed" || item.BookingStatus == "Ready")
                    .Where(item => item.BookingTitle.Contains(term) || item.Purpose.Contains(term) || (bookingCodeId > 0 && item.BookingId == bookingCodeId))
                    .OrderByDescending(item => item.DateSubmitted).Take(8).Select(item => new { item.BookingId, item.BookingTitle, item.BookingStatus }).ToListAsync(ct);
                hits.AddRange(bookings.Select(item => new SearchHit(item.BookingTitle, $"BK-{item.BookingId:00000} · {item.BookingStatus}", "bookings", "Booking", item.BookingId)));
                var maintenance = await db.MaintenanceBlocks.AsNoTracking().Where(item => !item.IsCalendarBlock && item.AssignedToUserId == userId && (item.MaintenanceTitle.Contains(term) || item.Description.Contains(term)))
                    .OrderByDescending(item => item.DateReported).Take(6).Select(item => new { item.MaintenanceId, item.MaintenanceTitle, item.MaintenanceStatus }).ToListAsync(ct);
                hits.AddRange(maintenance.Select(item => new SearchHit(item.MaintenanceTitle, $"Assigned maintenance · {item.MaintenanceStatus}", "maintenance", "Maintenance", item.MaintenanceId)));
                var equipment = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
                    join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
                    join booking in db.Bookings.AsNoTracking() on request.BookingId equals booking.BookingId
                    join item in db.Equipment.AsNoTracking() on detail.EquipmentId equals item.EquipmentId
                    where item.EquipmentName.Contains(term) || booking.BookingTitle.Contains(term)
                    orderby request.RequestDate descending
                    select new { request.RequestId, item.EquipmentName, booking.BookingTitle, request.RequestStatus }).Take(6).ToListAsync(ct);
                hits.AddRange(equipment.Select(item => new SearchHit(item.EquipmentName, $"{item.BookingTitle} · {item.RequestStatus}", "equipment", "Equipment", item.RequestId)));
            }
            else if (role is "User" or "Member")
            {
                var bookings = await db.Bookings.AsNoTracking().Where(item => item.UserId == userId)
                    .Where(item => item.BookingTitle.Contains(term) || item.Purpose.Contains(term) || (bookingCodeId > 0 && item.BookingId == bookingCodeId))
                    .OrderByDescending(item => item.DateSubmitted).Take(8).Select(item => new { item.BookingId, item.BookingTitle, item.BookingStatus }).ToListAsync(ct);
                hits.AddRange(bookings.Select(item => new SearchHit(item.BookingTitle, $"BK-{item.BookingId:00000} · {item.BookingStatus}", "my-bookings", "Booking", item.BookingId)));
                var notifications = await db.Notifications.AsNoTracking().Where(item => item.UserId == userId && !item.IsArchived && (item.NotificationTitle.Contains(term) || item.NotificationMessage.Contains(term)))
                    .OrderByDescending(item => item.DateCreated).Take(5).Select(item => new { item.NotificationId, item.NotificationTitle, item.NotificationType }).ToListAsync(ct);
                hits.AddRange(notifications.Select(item => new SearchHit(item.NotificationTitle, $"{item.NotificationType} notification", "notifications", "Notification", item.NotificationId)));
                var accountType = await db.Users.AsNoTracking().Where(item => item.UserId == userId).Select(item => item.AccountType).SingleOrDefaultAsync(ct);
                var now = DateTime.UtcNow;
                var announcements = await db.Announcements.AsNoTracking().Where(item => item.AnnouncementStatus == "Published" && (item.ExpirationDate == null || item.ExpirationDate > now)
                        && (item.TargetAudience == "All" || item.TargetAudience == accountType)
                        && (item.AnnouncementTitle.Contains(term) || item.AnnouncementMessage.Contains(term)))
                    .OrderByDescending(item => item.DatePublished).Take(5).Select(item => new { item.AnnouncementId, item.AnnouncementTitle, item.AnnouncementType }).ToListAsync(ct);
                hits.AddRange(announcements.Select(item => new SearchHit(item.AnnouncementTitle, $"{item.AnnouncementType} announcement", "notifications", "Announcement", item.AnnouncementId)));
            }

            return Results.Ok(hits.Take(12));
        }).RequireAuthorization();

        return endpoints;
    }
}

public sealed record SearchHit(string Title, string Detail, string Section, string Category, int? EntityId);
