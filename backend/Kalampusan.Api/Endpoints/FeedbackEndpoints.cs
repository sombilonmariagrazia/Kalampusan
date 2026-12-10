using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class FeedbackEndpoints
{
    private const int MaxPhotoBytes = 10 * 1024 * 1024;

    public static IEndpointRouteBuilder MapFeedbackEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var feedback = endpoints.MapGroup("/api/feedback").WithTags("Feedback")
            .RequireAuthorization(policy => policy.RequireRole("Member"));

        feedback.MapGet("/mine", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var rows = await db.Feedback.AsNoTracking().Where(item => item.UserId == userId)
                .OrderByDescending(item => item.DateSubmitted)
                .Select(item => new { item.FeedbackId, item.BookingId, item.FeedbackType, item.Rating, item.Message, item.DateSubmitted, item.FeedbackStatus, item.AdminResponse })
                .ToListAsync(ct);
            var ids = rows.Select(item => item.FeedbackId).ToArray();
            var photos = await db.FeedbackPhotos.AsNoTracking().Where(photo => ids.Contains(photo.FeedbackId))
                .Select(photo => new { photo.FeedbackId, photo.FeedbackPhotoId }).ToListAsync(ct);
            var messages = await db.FeedbackMessages.AsNoTracking().Where(message => ids.Contains(message.FeedbackId))
                .OrderBy(message => message.SentAt).ThenBy(message => message.FeedbackMessageId)
                .Select(message => new { message.FeedbackMessageId, message.FeedbackId, message.SenderRole, SenderName = message.SenderUserId == null ? null : db.Users.Where(user => user.UserId == message.SenderUserId).Select(user => user.FullName).FirstOrDefault(), message.Message, message.SentAt })
                .ToListAsync(ct);
            return Results.Ok(rows.Select(item => new
            {
                item.FeedbackId, item.BookingId, item.FeedbackType, item.Rating, item.Message, item.DateSubmitted,
                item.FeedbackStatus, item.AdminResponse,
                photoIds = photos.Where(photo => photo.FeedbackId == item.FeedbackId).Select(photo => photo.FeedbackPhotoId).ToArray(),
                messages = messages.Where(message => message.FeedbackId == item.FeedbackId)
            }));
        });

        feedback.MapPost("/{feedbackId:int}/messages", async (int feedbackId, FeedbackMessageRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var messageText = request.Message?.Trim();
            if (string.IsNullOrWhiteSpace(messageText) || messageText.Length > 4000)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["message"] = ["Enter a reply of up to 4,000 characters."] });
            if (!await db.Users.AnyAsync(user => user.UserId == userId && user.AccountStatus == AccountStates.Active, ct)) return Results.Unauthorized();
            var record = await db.Feedback.SingleOrDefaultAsync(item => item.FeedbackId == feedbackId && item.UserId == userId, ct);
            if (record is null) return Results.NotFound(new { message = "Feedback was not found on your account." });
            var now = DateTime.UtcNow;
            var reply = new FeedbackMessageRecord { FeedbackId = feedbackId, SenderUserId = userId, SenderRole = "Member", Message = messageText, SentAt = now };
            db.FeedbackMessages.Add(reply);
            record.FeedbackStatus = "AwaitingAdmin";
            var adminIds = await db.Users.AsNoTracking().Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin")
                .Select(user => user.UserId).ToListAsync(ct);
            foreach (var adminId in adminIds)
                db.Notifications.Add(new NotificationRecord { UserId = adminId, NotificationTitle = "User replied to feedback", NotificationMessage = $"A user replied to feedback #{feedbackId} ({record.FeedbackType}). Open Feedback Reports to respond.", NotificationType = "Feedback", RelatedEntityType = "Feedback", RelatedEntityId = feedbackId, DateCreated = now });
            db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "FeedbackReplySubmitted", EntityName = "Feedback", RecordId = feedbackId, ActionDescription = "The feedback submitter replied; waiting for an admin." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { feedbackId, feedbackStatus = record.FeedbackStatus, message = new { feedbackMessageId = reply.FeedbackMessageId, senderRole = "Member", senderName = await db.Users.Where(user => user.UserId == userId).Select(user => user.FullName).FirstOrDefaultAsync(ct), message = reply.Message, sentAt = reply.SentAt } });
        });

        feedback.MapGet("/photos/{photoId:int}", async (int photoId, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var photo = await (from item in db.FeedbackPhotos.AsNoTracking()
                join feedbackItem in db.Feedback.AsNoTracking() on item.FeedbackId equals feedbackItem.FeedbackId
                where item.FeedbackPhotoId == photoId && feedbackItem.UserId == userId
                select new { item.PhotoPath, item.ContentType }).SingleOrDefaultAsync(ct);
            if (photo is null) return Results.NotFound();
            var fileName = Path.GetFileName(photo.PhotoPath);
            var diskPath = Path.Combine(environment.ContentRootPath, "uploads", "feedback", fileName);
            if (!File.Exists(diskPath))
                diskPath = Path.Combine(environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot"), "uploads", "feedback", fileName);
            return File.Exists(diskPath) ? Results.File(diskPath, photo.ContentType ?? "application/octet-stream") : Results.NotFound();
        });

        feedback.MapPost("", async (CreateFeedbackRequest request, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            if (!await db.Users.AnyAsync(user => user.UserId == userId && user.AccountStatus == AccountStates.Active, ct)) return Results.Unauthorized();
            if (!await db.Bookings.AnyAsync(booking => booking.UserId == userId, ct))
                return Results.Conflict(new { message = "Submit at least one booking request before sending feedback." });
            if (string.IsNullOrWhiteSpace(request.FeedbackType) || request.FeedbackType.Trim().Length > 50)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["feedbackType"] = ["Enter a feedback type of up to 50 characters."] });
            if (string.IsNullOrWhiteSpace(request.Details) || request.Details.Trim().Length > 4000)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["details"] = ["Enter feedback of up to 4,000 characters."] });
            if (request.Experience is not ("Excellent" or "Good" or "Fair" or "Poor"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["experience"] = ["Choose Excellent, Good, Fair, or Poor."] });
            if (request.Cleanliness is not ("Very Clean" or "Clean" or "Fair" or "Needs Attention"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["cleanliness"] = ["Choose a valid cleanliness rating."] });
            if (request.Photos is { Count: > 3 })
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["photos"] = ["Attach up to three photos."] });
            if (request.BookingId.HasValue && !await db.Bookings.AnyAsync(booking => booking.BookingId == request.BookingId && booking.UserId == userId, ct))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingId"] = ["The selected booking does not belong to your account."] });

            var decodedPhotos = new List<(string FileName, string ContentType, byte[] Bytes)>();
            foreach (var photo in request.Photos ?? [])
            {
                if (photo.ContentType is not ("image/jpeg" or "image/png") || string.IsNullOrWhiteSpace(photo.DataBase64))
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["photos"] = ["Only PNG and JPG images are accepted."] });
                byte[] bytes;
                try { bytes = Convert.FromBase64String(photo.DataBase64); }
                catch (FormatException) { return Results.ValidationProblem(new Dictionary<string, string[]> { ["photos"] = ["One of the photos could not be read. Please select it again."] }); }
                var validPng = photo.ContentType == "image/png" && bytes.Length >= 8 && bytes.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });
                var validJpeg = photo.ContentType == "image/jpeg" && bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF;
                if (bytes.Length == 0 || bytes.Length > MaxPhotoBytes || (!validPng && !validJpeg))
                    return Results.ValidationProblem(new Dictionary<string, string[]> { ["photos"] = ["Each attachment must be a valid PNG or JPG no larger than 10 MB."] });
                decodedPhotos.Add((Path.GetFileName(photo.FileName ?? "facility-photo"), photo.ContentType, bytes));
            }

            var rating = request.Experience switch { "Excellent" => 5, "Good" => 4, "Fair" => 3, _ => 1 };
            var now = DateTime.UtcNow;
            var record = new FeedbackRecord
            {
                UserId = userId,
                BookingId = request.BookingId,
                FeedbackType = request.FeedbackType.Trim(),
                Rating = rating,
                Message = $"Overall experience: {request.Experience}\nCleanliness: {request.Cleanliness}\n\n{request.Details.Trim()}",
                DateSubmitted = now,
                FeedbackStatus = "Visible"
            };
            var savedFiles = new List<string>();
            var savedPhotoIds = new List<int>();
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            try
            {
                db.Feedback.Add(record);
                await db.SaveChangesAsync(ct);
                var uploadDirectory = Path.Combine(environment.ContentRootPath, "uploads", "feedback");
                Directory.CreateDirectory(uploadDirectory);
                foreach (var photo in decodedPhotos)
                {
                    var extension = photo.ContentType == "image/png" ? ".png" : ".jpg";
                    var fileName = $"{Guid.NewGuid():N}{extension}";
                    var diskPath = Path.Combine(uploadDirectory, fileName);
                    await File.WriteAllBytesAsync(diskPath, photo.Bytes, ct);
                    savedFiles.Add(diskPath);
                    db.FeedbackPhotos.Add(new FeedbackPhotoRecord
                    {
                        FeedbackId = record.FeedbackId,
                        PhotoPath = $"/uploads/feedback/{fileName}",
                        OriginalFileName = photo.FileName.Length <= 255 ? photo.FileName : photo.FileName[^255..],
                        ContentType = photo.ContentType,
                        DateUploaded = now
                    });
                }
                await db.SaveChangesAsync(ct);
                savedPhotoIds.AddRange(await db.FeedbackPhotos.AsNoTracking().Where(photo => photo.FeedbackId == record.FeedbackId).Select(photo => photo.FeedbackPhotoId).ToArrayAsync(ct));
                var feedbackTarget = record.BookingId is int bookingId ? $"booking #{bookingId}" : "the facility";
                db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "FeedbackSubmitted", EntityName = "Feedback", RecordId = record.FeedbackId, ActionDescription = $"Submitted {record.FeedbackType} feedback about {feedbackTarget}.", ActionDate = now });
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return Results.Created("/api/feedback/mine", new
                {
                    record.FeedbackId, record.BookingId, record.FeedbackType, record.Rating, record.Message,
                    record.DateSubmitted, record.FeedbackStatus, record.AdminResponse,
                    photoIds = savedPhotoIds
                });
            }
            catch
            {
                foreach (var file in savedFiles) if (File.Exists(file)) File.Delete(file);
                throw;
            }
        }).WithMetadata(new RequestSizeLimitAttribute(45_000_000));

        return endpoints;
    }

    private static bool TryGetUserId(ClaimsPrincipal principal, out int userId) =>
        int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out userId);
}

public sealed record CreateFeedbackRequest(string FeedbackType, string Experience, string Cleanliness, string Details, int? BookingId, IReadOnlyList<FeedbackPhotoUpload>? Photos);
public sealed record FeedbackPhotoUpload(string? FileName, string ContentType, string DataBase64);
public sealed record FeedbackMessageRequest(string? Message);
