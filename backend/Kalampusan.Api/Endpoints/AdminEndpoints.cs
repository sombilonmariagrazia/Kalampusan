using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Kalampusan.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class AdminEndpoints
{
    public static IEndpointRouteBuilder MapAdminEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var admin = endpoints.MapGroup("/api/admin").WithTags("Admin Management")
            .RequireAuthorization(policy => policy.RequireRole("Admin"));

        admin.MapPut("/users/{userId:int}/status", async (int userId, UpdateAccountStatusRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            if (request.AccountStatus is not (AccountStates.Active or AccountStates.Suspended))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["accountStatus"] = ["Choose Active or Suspended."] });
            if (userId == adminId) return Results.Conflict(new { message = "You cannot suspend your own administrator account." });
            var account = await db.Users.Include(x => x.Role).SingleOrDefaultAsync(x => x.UserId == userId, ct);
            if (account is null) return Results.NotFound(new { message = "Account not found." });
            if (account.Role.Name == "Admin") return Results.Conflict(new { message = "Administrator accounts cannot be suspended from this screen." });
            if (account.AccountStatus == AccountStates.PendingVerification && request.AccountStatus == AccountStates.Active)
                return Results.Conflict(new { message = "Pending accounts must complete email verification before activation." });
            var previous = account.AccountStatus;
            account.AccountStatus = request.AccountStatus;
            account.UpdatedAtUtc = DateTime.UtcNow;
            if (request.AccountStatus == AccountStates.Suspended)
            {
                var sessions = await db.UserSessions.Where(x => x.UserId == userId && x.RevokedAtUtc == null).ToListAsync(ct);
                foreach (var session in sessions) session.RevokedAtUtc = DateTime.UtcNow;
            }
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "AccountStatusChanged", EntityName = "User", RecordId = userId, ActionDescription = $"Account status changed from {previous} to {request.AccountStatus}.", OldValues = previous, NewValues = request.AccountStatus });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { userId, accountStatus = account.AccountStatus });
        });

        admin.MapPut("/payments/{paymentId:int}/verify", async (int paymentId, VerifyPaymentRequest request, ClaimsPrincipal principal, KalampusanDbContext db, BookingDocumentService documents, RequestLetterTemplateService requestLetters, IEmailSender mailer, ILoggerFactory loggerFactory, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
            var payment = await db.Payments.SingleOrDefaultAsync(item => item.PaymentId == paymentId, ct);
            if (payment is null || payment.PaymentType is not ("Deposit" or "Balance" or "Refund")) return Results.NotFound(new { message = "Pending booking payment not found." });
            if (payment.PaymentStatus != "PendingVerification") return Results.Conflict(new { message = "This payment has already been reviewed." });
            if (request.VerifiedAmount <= 0 || request.VerifiedAmount != payment.AmountDue)
                return Results.Conflict(new { message = $"The verified amount must match the amount due of PHP {payment.AmountDue:N2}. Check the original payment proof before confirming." });
            var receiptNumber = request.ReceiptNumber?.Trim();
            if (string.IsNullOrWhiteSpace(receiptNumber)) receiptNumber = payment.ReceiptNumber;
            if (string.IsNullOrWhiteSpace(receiptNumber) || receiptNumber.Length > 100)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["receiptNumber"] = ["Enter a cashier receipt or cheque number of up to 100 characters."] });
            if (await db.Payments.AnyAsync(item => item.PaymentId != paymentId && item.ReceiptNumber == receiptNumber, ct))
                return Results.Conflict(new { message = "That receipt number is already recorded. Check the cashier receipt and try again." });
            var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == payment.BookingId, ct);
            if (booking is null) return Results.NotFound(new { message = "Payment booking not found." });
            var receiptSubmittedInTime = payment.PaymentType == "Deposit" && payment.ReceiptProofPath is not null
                && payment.SubmittedAt.HasValue && payment.SubmittedAt <= booking.DepositDeadlineAt;
            if (payment.PaymentType == "Deposit" && (booking.BookingStatus != "AwaitingDeposit"
                || booking.DepositDeadlineAt <= DateTime.UtcNow && !receiptSubmittedInTime))
                return Results.Conflict(new { message = "This booking is no longer waiting for an in-time deposit." });
            if (payment.PaymentType == "Balance" && booking.BookingStatus != "Completed") return Results.Conflict(new { message = "The remaining balance can be recorded after event completion." });
            if (payment.PaymentType == "Refund" && booking.BookingStatus != "Cancelled") return Results.Conflict(new { message = "This refund is not attached to a cancelled booking." });
            var now = DateTime.UtcNow;
            payment.AmountPaid = request.VerifiedAmount;
            payment.ReceiptNumber = receiptNumber;
            payment.PaymentStatus = payment.PaymentType == "Refund" ? "Refunded" : "Verified";
            payment.VerifiedByUserId = adminId;
            payment.VerifiedAt = now;
            var previousBookingStatus = booking.BookingStatus;
            var isDeposit = payment.PaymentType == "Deposit";
            if (isDeposit) { booking.BookingStatus = "Confirmed"; booking.ConfirmedAt = now; booking.DepositDeadlineAt = null; }
            var paymentLabel = payment.PaymentType switch { "Deposit" => "deposit", "Balance" => "remaining balance", _ => "refund" };
            var paymentReferenceLabel = payment.PaymentMethod == "GCash" ? "GCash transaction" : "cashier receipt";
            var message = payment.PaymentType == "Deposit"
                ? $"Your deposit was verified against {paymentReferenceLabel} {receiptNumber}. Booking #{booking.BookingId} is confirmed."
                : payment.PaymentType == "Balance"
                    ? $"Your remaining balance was recorded against cashier receipt {receiptNumber}. Thank you for using the facility."
                    : $"Your 50% deposit refund was recorded against cheque {receiptNumber}.";
            db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = booking.BookingId, ChangedByUserId = adminId, PreviousStatus = previousBookingStatus, NewStatus = booking.BookingStatus, Note = payment.PaymentType == "Refund" ? $"Cheque refund recorded. Cheque number: {receiptNumber}." : $"{paymentReferenceLabel} for {paymentLabel} verified. Reference: {receiptNumber}.", ChangedAt = now });
            db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = isDeposit ? "Booking confirmed" : payment.PaymentType == "Balance" ? "Balance recorded" : "Refund recorded", NotificationMessage = message, NotificationType = "Payment", RelatedEntityType = "Booking", RelatedEntityId = booking.BookingId, DateCreated = now });
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = $"{payment.PaymentType}Recorded", EntityName = "Payment", RecordId = paymentId, ActionDescription = $"Recorded {paymentLabel} for booking #{booking.BookingId}; receipt {receiptNumber}.", NewValues = payment.AmountPaid?.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture), IPAddress = null, ActionDate = now });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            var confirmationEmailSent = false;
            if (isDeposit)
            {
                try
                {
                    var recipient = await db.Users.AsNoTracking().Where(user => user.UserId == booking.UserId).Select(user => new { user.Email, user.FullName }).SingleAsync(ct);
                    var pdf = await documents.CreateApprovedPdfAsync(booking.BookingId, ct);
                    var requestLetter = booking.BookingFor == "Organization" ? await requestLetters.CreateForBookingAsync(booking.BookingId, booking.UserId, ct) : null;
                    await mailer.SendBookingConfirmationAsync(recipient.Email, recipient.FullName, booking.BookingId, pdf, requestLetter, ct);
                    confirmationEmailSent = true;
                }
                catch (Exception exception) { loggerFactory.CreateLogger("Kalampusan.Api.Endpoints.AdminEndpoints").LogError(exception, "Could not email the approved PDF for booking {BookingId}; the booking remains confirmed.", booking.BookingId); }
            }
            return Results.Ok(new { payment.PaymentId, payment.PaymentStatus, booking.BookingId, booking.BookingStatus, payment.ReceiptNumber, payment.AmountPaid, payment.VerifiedAt, confirmationEmailSent });
        });
        admin.MapGet("/payments/{paymentId:int}/proof", async (int paymentId, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            var proof = await db.Payments.AsNoTracking().Where(payment => payment.PaymentId == paymentId && payment.PaymentType == "Deposit")
                .Select(payment => new { payment.ReceiptProofPath, payment.ReceiptProofContentType }).SingleOrDefaultAsync(ct);
            if (proof?.ReceiptProofPath is null) return Results.NotFound();
            var fileName = Path.GetFileName(proof.ReceiptProofPath);
            var path = Path.Combine(environment.ContentRootPath, "uploads", "payment-proofs", fileName);
            if (!File.Exists(path))
                path = Path.Combine(environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot"), "uploads", "payment-proofs", fileName);
            return File.Exists(path) ? Results.File(path, proof.ReceiptProofContentType ?? "application/octet-stream") : Results.NotFound();
        });
        admin.MapPut("/payments/{paymentId:int}/reject", async (int paymentId, RejectPaymentRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var reason = request.Reason?.Trim();
            if (string.IsNullOrWhiteSpace(reason) || reason.Length > 500)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["reason"] = ["Give a reason of up to 500 characters so the user can correct the submission."] });
            var payment = await db.Payments.SingleOrDefaultAsync(item => item.PaymentId == paymentId && item.PaymentType == "Deposit", ct);
            if (payment is null || payment.PaymentStatus != "PendingVerification") return Results.Conflict(new { message = "This deposit is no longer awaiting review." });
            var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == payment.BookingId, ct);
            if (booking is null || booking.BookingStatus != "AwaitingDeposit") return Results.Conflict(new { message = "This booking is no longer waiting for a deposit." });
            payment.PaymentStatus = "Rejected";
            payment.VerifiedByUserId = adminId;
            payment.VerifiedAt = DateTime.UtcNow;
            payment.Remarks = reason;
            db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = "Deposit receipt needs correction", NotificationMessage = $"Your receipt for booking #{booking.BookingId} could not be verified: {reason} Submit a corrected receipt before {booking.DepositDeadlineAt?.ToLocalTime():MMM d, yyyy h:mm tt}; the held slot is released if the deadline passes.", NotificationType = "Payment", RelatedEntityType = "Booking", RelatedEntityId = booking.BookingId, DateCreated = DateTime.UtcNow });
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "DepositReceiptRejected", EntityName = "Payment", RecordId = paymentId, ActionDescription = $"Rejected receipt proof for booking #{booking.BookingId}: {reason}" });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { payment.PaymentId, payment.PaymentStatus, payment.Remarks, booking.BookingId });
        });

        admin.MapGet("/maintenance", async (KalampusanDbContext db, CancellationToken ct) =>
        {
            var rows = await (from m in db.MaintenanceBlocks.AsNoTracking()
                join category in db.MaintenanceCategories.AsNoTracking() on m.CategoryId equals category.CategoryId
                join reporter in db.Users.AsNoTracking() on m.ReportedByUserId equals reporter.UserId
                join facility in db.Facilities.AsNoTracking() on m.FacilityId equals facility.FacilityId into facilities
                from facility in facilities.DefaultIfEmpty()
                join assignee in db.Users.AsNoTracking() on m.AssignedToUserId equals assignee.UserId into assignees
                from assignee in assignees.DefaultIfEmpty()
                where !m.IsCalendarBlock
                orderby m.DateReported descending
                select new { m.MaintenanceId, m.MaintenanceTitle, m.Description, m.Priority, m.MaintenanceStatus, m.DateReported, m.ScheduledStartAt, m.ScheduledEndAt, m.CompletionDate, m.Remarks, m.BookingId, bookingTitle = m.BookingId == null ? null : db.Bookings.Where(b => b.BookingId == m.BookingId).Select(b => b.BookingTitle).FirstOrDefault(), category = category.CategoryName, reporter = reporter.FullName, reporterUserId = reporter.UserId, facilityName = facility == null ? null : facility.FacilityName, assignedToUserId = m.AssignedToUserId, assignedTo = assignee == null ? null : assignee.FullName })
                .ToListAsync(ct);
            var taskIds = rows.Select(x => x.MaintenanceId).ToArray();
            var checklist = await db.MaintenanceChecklistItems.AsNoTracking().Where(x => taskIds.Contains(x.MaintenanceId))
                .OrderBy(x => x.SortOrder).Select(x => new { x.MaintenanceChecklistItemId, x.MaintenanceId, x.ItemText, x.SortOrder, x.IsCompleted, x.CompletedAt }).ToListAsync(ct);
            var checklistByTask = checklist.GroupBy(x => x.MaintenanceId).ToDictionary(group => group.Key, group => group.ToArray());
            return Results.Ok(rows.Select(task => new { task.MaintenanceId, task.MaintenanceTitle, task.Description, task.Priority, task.MaintenanceStatus, task.DateReported, task.ScheduledStartAt, task.ScheduledEndAt, task.CompletionDate, task.Remarks, task.BookingId, task.bookingTitle, task.category, task.reporter, task.reporterUserId, task.facilityName, task.assignedToUserId, task.assignedTo, checklistItems = checklistByTask.GetValueOrDefault(task.MaintenanceId) ?? [] }));
        });

        admin.MapPost("/maintenance", async (CreateMaintenanceTaskRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var title = request.Title?.Trim();
            var description = request.Description?.Trim();
            if (string.IsNullOrWhiteSpace(title) || title.Length > 200 || string.IsNullOrWhiteSpace(description))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["title"] = ["Enter a title (up to 200 characters) and task description."] });
            var checklistItems = (request.ChecklistItems ?? Array.Empty<string>()).Select(item => item?.Trim() ?? "").Where(item => item.Length > 0).ToArray();
            if (checklistItems.Length == 0)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["checklistItems"] = ["Add at least one checklist step before assigning maintenance work."] });
            if (checklistItems.Length > 30 || checklistItems.Any(item => item.Length > 500))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["checklistItems"] = ["A checklist can contain up to 30 items, each up to 500 characters."] });
            if (request.Priority is not ("Low" or "Medium" or "High"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["priority"] = ["Choose Low, Medium, or High."] });
            var category = await db.MaintenanceCategories.SingleOrDefaultAsync(x => x.CategoryId == request.CategoryId && x.CategoryStatus == "Active", ct);
            if (category is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["categoryId"] = ["Choose an active maintenance category."] });
            var operatorUser = await db.Users.Include(x => x.Role).SingleOrDefaultAsync(x => x.UserId == request.AssignedToUserId && x.AccountStatus == AccountStates.Active && x.Role.Name == "Operator", ct);
            if (operatorUser is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["assignedToUserId"] = ["Choose an active operator account."] });
            if (request.BookingId is int bookingId && !await db.Bookings.AnyAsync(x => x.BookingId == bookingId && (x.BookingStatus == "Confirmed" || x.BookingStatus == "Ready"), ct)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingId"] = ["Choose a confirmed booking for this assignment."] });
            if (request.FacilityId is int facilityId && !await db.Facilities.AnyAsync(x => x.FacilityId == facilityId, ct))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["facilityId"] = ["Choose a valid facility."] });
            var task = new MaintenanceBlockRecord { CategoryId = category.CategoryId, FacilityId = request.FacilityId, BookingId = request.BookingId, ReportedByUserId = adminId, AssignedToUserId = operatorUser.UserId, MaintenanceTitle = title, Description = description, Priority = request.Priority, MaintenanceStatus = "Assigned", DateReported = DateTime.UtcNow, ScheduledStartAt = request.ScheduledStartAt, ScheduledEndAt = request.ScheduledEndAt, Remarks = request.Remarks?.Trim(), IsCalendarBlock = false };
            if (task.ScheduledStartAt.HasValue != task.ScheduledEndAt.HasValue || (task.ScheduledStartAt.HasValue && task.ScheduledEndAt <= task.ScheduledStartAt))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["scheduledStartAt"] = ["Provide both scheduled date/time values and ensure the end is after the start."] });
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            db.MaintenanceBlocks.Add(task);
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "MaintenanceAssigned", EntityName = "Maintenance", ActionDescription = $"Created and assigned '{title}' to {operatorUser.FullName}." });
            await db.SaveChangesAsync(ct);
            for (var index = 0; index < checklistItems.Length; index++)
                db.MaintenanceChecklistItems.Add(new MaintenanceChecklistItemRecord { MaintenanceId = task.MaintenanceId, ItemText = checklistItems[index], SortOrder = index });
            db.Notifications.Add(new NotificationRecord { UserId = operatorUser.UserId, NotificationTitle = "New maintenance assignment", NotificationMessage = $"You were assigned: {title}. Open Maintenance to review the task details.", NotificationType = "Maintenance", RelatedEntityType = "Maintenance", RelatedEntityId = task.MaintenanceId, DateCreated = DateTime.UtcNow });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/admin/maintenance/{task.MaintenanceId}", new { task.MaintenanceId, task.MaintenanceTitle, task.MaintenanceStatus, assignedToUserId = operatorUser.UserId, assignedTo = operatorUser.FullName });
        });

        admin.MapPut("/maintenance/{maintenanceId:int}/assignment", async (int maintenanceId, AssignMaintenanceRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var task = await db.MaintenanceBlocks.SingleOrDefaultAsync(x => x.MaintenanceId == maintenanceId && !x.IsCalendarBlock, ct);
            if (task is null) return Results.NotFound(new { message = "Maintenance task not found." });
            var operatorUser = await db.Users.Include(x => x.Role).SingleOrDefaultAsync(x => x.UserId == request.AssignedToUserId && x.AccountStatus == AccountStates.Active && x.Role.Name == "Operator", ct);
            if (operatorUser is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["assignedToUserId"] = ["Choose an active operator account."] });
            task.AssignedToUserId = operatorUser.UserId;
            if (task.MaintenanceStatus == "Reported") task.MaintenanceStatus = "Assigned";
            if (!string.IsNullOrWhiteSpace(request.Note)) task.Remarks = request.Note.Trim();
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "MaintenanceReassigned", EntityName = "Maintenance", RecordId = maintenanceId, ActionDescription = $"Assigned task to {operatorUser.FullName}." });
            db.Notifications.Add(new NotificationRecord { UserId = operatorUser.UserId, NotificationTitle = "Maintenance work assigned", NotificationMessage = $"A maintenance task was assigned to you: {task.MaintenanceTitle}.", NotificationType = "Maintenance", RelatedEntityType = "Maintenance", RelatedEntityId = maintenanceId, DateCreated = DateTime.UtcNow });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { maintenanceId, assignedToUserId = operatorUser.UserId, assignedTo = operatorUser.FullName, task.MaintenanceStatus });
        });

        admin.MapPut("/maintenance/{maintenanceId:int}/status", async (int maintenanceId, UpdateMaintenanceStatusRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            if (request.Status is not ("Reported" or "Assigned" or "InProgress" or "Completed" or "Cancelled"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Choose a valid maintenance status."] });
            var task = await db.MaintenanceBlocks.SingleOrDefaultAsync(x => x.MaintenanceId == maintenanceId && !x.IsCalendarBlock, ct);
            if (task is null) return Results.NotFound(new { message = "Maintenance task not found." });
            if (request.Status == "Completed" && await db.MaintenanceChecklistItems.AnyAsync(item => item.MaintenanceId == maintenanceId && !item.IsCompleted, ct))
                return Results.Conflict(new { message = "Complete every assigned checklist item before closing this maintenance task." });
            var previous = task.MaintenanceStatus;
            task.MaintenanceStatus = request.Status;
            task.CompletionDate = request.Status == "Completed" ? DateTime.UtcNow : null;
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "MaintenanceStatusChanged", EntityName = "Maintenance", RecordId = maintenanceId, ActionDescription = $"Maintenance status changed from {previous} to {request.Status}." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { maintenanceId, task.MaintenanceStatus });
        });

        admin.MapGet("/maintenance-categories", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.MaintenanceCategories.AsNoTracking().Where(x => x.CategoryStatus == "Active").OrderBy(x => x.CategoryName).Select(x => new { x.CategoryId, x.CategoryName }).ToListAsync(ct)));

        admin.MapGet("/feedback", async (KalampusanDbContext db, CancellationToken ct) =>
        {
            var rows = await db.Feedback.AsNoTracking().OrderByDescending(x => x.DateSubmitted)
                .Select(x => new { x.FeedbackId, x.UserId, UserName = db.Users.Where(u => u.UserId == x.UserId).Select(u => u.FullName).FirstOrDefault(), x.BookingId, BookingTitle = x.BookingId == null ? null : db.Bookings.Where(b => b.BookingId == x.BookingId).Select(b => b.BookingTitle).FirstOrDefault(), x.FeedbackType, x.Rating, x.Message, x.DateSubmitted, x.FeedbackStatus, x.AdminResponse })
                .ToListAsync(ct);
            var ids = rows.Select(x => x.FeedbackId).ToArray();
            var photos = await db.FeedbackPhotos.AsNoTracking().Where(photo => ids.Contains(photo.FeedbackId)).Select(photo => new { photo.FeedbackId, photo.FeedbackPhotoId }).ToListAsync(ct);
            var messages = await db.FeedbackMessages.AsNoTracking().Where(message => ids.Contains(message.FeedbackId))
                .OrderBy(message => message.SentAt).ThenBy(message => message.FeedbackMessageId)
                .Select(message => new { message.FeedbackMessageId, message.FeedbackId, message.SenderRole, SenderName = message.SenderUserId == null ? null : db.Users.Where(user => user.UserId == message.SenderUserId).Select(user => user.FullName).FirstOrDefault(), message.Message, message.SentAt })
                .ToListAsync(ct);
            return Results.Ok(rows.Select(row => new { row.FeedbackId, row.UserId, row.UserName, row.BookingId, row.BookingTitle, row.FeedbackType, row.Rating, row.Message, row.DateSubmitted, row.FeedbackStatus, row.AdminResponse, photoIds = photos.Where(photo => photo.FeedbackId == row.FeedbackId).Select(photo => photo.FeedbackPhotoId).ToArray(), messages = messages.Where(message => message.FeedbackId == row.FeedbackId) }));
        });
        admin.MapGet("/feedback/photos/{photoId:int}", async (int photoId, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            var photo = await db.FeedbackPhotos.AsNoTracking().Where(item => item.FeedbackPhotoId == photoId)
                .Select(item => new { item.PhotoPath, item.ContentType }).SingleOrDefaultAsync(ct);
            if (photo is null) return Results.NotFound();
            var fileName = Path.GetFileName(photo.PhotoPath);
            var diskPath = Path.Combine(environment.ContentRootPath, "uploads", "feedback", fileName);
            if (!File.Exists(diskPath))
                diskPath = Path.Combine(environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot"), "uploads", "feedback", fileName);
            return File.Exists(diskPath) ? Results.File(diskPath, photo.ContentType ?? "application/octet-stream") : Results.NotFound();
        });
        admin.MapPut("/feedback/{feedbackId:int}/response", async (int feedbackId, AdminFeedbackResponseRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var feedback = await db.Feedback.SingleOrDefaultAsync(x => x.FeedbackId == feedbackId, ct);
            if (feedback is null) return Results.NotFound(new { message = "Feedback not found." });
            var response = request.Response?.Trim();
            if (string.IsNullOrWhiteSpace(response) || response.Length > 4000) return Results.ValidationProblem(new Dictionary<string, string[]> { ["response"] = ["Enter a reply of up to 4,000 characters."] });
            var now = DateTime.UtcNow;
            db.FeedbackMessages.Add(new FeedbackMessageRecord { FeedbackId = feedbackId, SenderUserId = adminId, SenderRole = "Admin", Message = response, SentAt = now });
            feedback.AdminResponse = response;
            feedback.RespondedByUserId = adminId;
            feedback.RespondedAt = now;
            feedback.FeedbackStatus = "AwaitingUser";
            db.Notifications.Add(new NotificationRecord { UserId = feedback.UserId, NotificationTitle = "Admin replied to your feedback", NotificationMessage = $"A new reply was added to your {feedback.FeedbackType} feedback. Open Review & Feedback to continue the conversation.", NotificationType = "Feedback", RelatedEntityType = "Feedback", RelatedEntityId = feedbackId, DateCreated = now });
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "FeedbackReplySent", EntityName = "Feedback", RecordId = feedbackId, ActionDescription = "An admin replied to feedback; waiting for the submitter." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { feedback.FeedbackId, feedback.FeedbackStatus, feedback.AdminResponse, feedback.RespondedAt, message = new { senderRole = "Admin", message = response, sentAt = now } });
        });
        admin.MapPut("/feedback/{feedbackId:int}/complete", async (int feedbackId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var feedback = await db.Feedback.SingleOrDefaultAsync(x => x.FeedbackId == feedbackId, ct);
            if (feedback is null) return Results.NotFound(new { message = "Feedback not found." });
            var latestSender = await db.FeedbackMessages.Where(message => message.FeedbackId == feedbackId)
                .OrderByDescending(message => message.SentAt).ThenByDescending(message => message.FeedbackMessageId)
                .Select(message => message.SenderRole).FirstOrDefaultAsync(ct);
            if (latestSender != "Admin") return Results.Conflict(new { message = "Reply to the user's latest message before marking this conversation complete." });
            feedback.FeedbackStatus = "Completed";
            db.Notifications.Add(new NotificationRecord { UserId = feedback.UserId, NotificationTitle = "Feedback conversation completed", NotificationMessage = $"Your {feedback.FeedbackType} feedback conversation was marked completed. You can reply from Review & Feedback if you need to reopen it.", NotificationType = "Feedback", RelatedEntityType = "Feedback", RelatedEntityId = feedbackId, DateCreated = DateTime.UtcNow });
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "FeedbackCompleted", EntityName = "Feedback", RecordId = feedbackId, ActionDescription = "Feedback conversation marked completed by an admin." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { feedback.FeedbackId, feedback.FeedbackStatus });
        });

        admin.MapGet("/announcements", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            TryUserId(principal, out var adminId);
            return Results.Ok(await db.Announcements.AsNoTracking().OrderByDescending(x => x.DatePublished).Select(x => new { x.AnnouncementId, x.AnnouncementTitle, x.AnnouncementMessage, x.AnnouncementType, x.TargetAudience, x.DatePublished, x.ExpirationDate, x.AnnouncementStatus, canEdit = x.CreatedByUserId == adminId }).ToListAsync(ct));
        });
        admin.MapPost("/announcements", async (CreateAnnouncementRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var title = request.Title?.Trim(); var message = request.Message?.Trim(); var audience = request.TargetAudience?.Trim();
            if (string.IsNullOrWhiteSpace(title) || title.Length > 200 || string.IsNullOrWhiteSpace(message)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["title"] = ["A title and message are required."] });
            if (audience is not ("All" or "Student" or "FacultyStaff" or "Outsider" or "Operator")) return Results.ValidationProblem(new Dictionary<string, string[]> { ["targetAudience"] = ["Choose a supported audience."] });
            if (request.ExpirationDate is DateTime expires && expires < DateTime.UtcNow) return Results.ValidationProblem(new Dictionary<string, string[]> { ["expirationDate"] = ["Expiration must be in the future."] });
            var publishedAt = DateTime.UtcNow;
            var announcement = new AnnouncementRecord { CreatedByUserId = adminId, AnnouncementTitle = title, AnnouncementMessage = message, AnnouncementType = string.IsNullOrWhiteSpace(request.Type) ? "General" : request.Type.Trim(), TargetAudience = audience, DatePublished = publishedAt, ExpirationDate = request.ExpirationDate ?? publishedAt.AddDays(7), AnnouncementStatus = "Published" };
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            db.Announcements.Add(announcement);
            await db.SaveChangesAsync(ct); // Populate the database-generated ID before linking recipient notifications.
            var recipients = await db.Users.Include(x => x.Role).Where(x => x.AccountStatus == AccountStates.Active && (audience == "All" || (audience == "Operator" ? x.Role.Name == "Operator" : audience == "FacultyStaff" ? x.AccountType == "FacultyStaff" && x.Role.Name != "Operator" : x.AccountType == audience))).Select(x => x.UserId).ToListAsync(ct);
            foreach (var recipient in recipients) db.Notifications.Add(new NotificationRecord { UserId = recipient, NotificationTitle = title, NotificationMessage = message, NotificationType = "Announcement", RelatedEntityType = "Announcement", RelatedEntityId = announcement.AnnouncementId, DateCreated = DateTime.UtcNow });
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "AnnouncementPublished", EntityName = "Announcement", ActionDescription = $"Published announcement '{title}' to {audience} ({recipients.Count} recipients)." });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/admin/announcements/{announcement.AnnouncementId}", new { announcement.AnnouncementId, announcement.AnnouncementTitle, announcement.TargetAudience, recipientCount = recipients.Count });
        });
        admin.MapPut("/announcements/{announcementId:int}", async (int announcementId, UpdateAnnouncementRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var announcement = await db.Announcements.SingleOrDefaultAsync(x => x.AnnouncementId == announcementId, ct);
            if (announcement is null) return Results.NotFound(new { message = "Announcement not found." });
            if (announcement.CreatedByUserId != adminId) return Results.Forbid();
            if (announcement.AnnouncementStatus != "Published") return Results.Conflict(new { message = "Only published announcements can be edited." });
            var title = request.Title?.Trim();
            var message = request.Message?.Trim();
            if (string.IsNullOrWhiteSpace(title) || title.Length > 200 || string.IsNullOrWhiteSpace(message))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["title"] = ["A title and message are required."] });
            if (request.ExpirationDate is DateTime expires && expires < DateTime.UtcNow)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["expirationDate"] = ["Expiration must be in the future."] });

            var oldTitle = announcement.AnnouncementTitle;
            var oldMessage = announcement.AnnouncementMessage;
            var oldExpiration = announcement.ExpirationDate;
            announcement.AnnouncementTitle = title;
            announcement.AnnouncementMessage = message;
            announcement.AnnouncementType = string.IsNullOrWhiteSpace(request.Type) ? announcement.AnnouncementType : request.Type.Trim();
            announcement.ExpirationDate = request.ExpirationDate ?? announcement.ExpirationDate ?? announcement.DatePublished.AddDays(7);
            var notifications = await db.Notifications.Where(x => x.RelatedEntityType == "Announcement" && x.RelatedEntityId == announcementId).ToListAsync(ct);
            foreach (var notification in notifications)
            {
                notification.NotificationTitle = title;
                notification.NotificationMessage = message;
            }
            db.AuditLogs.Add(new AuditLogRecord
            {
                UserId = adminId,
                ActionType = "AnnouncementEdited",
                EntityName = "Announcement",
                RecordId = announcementId,
                ActionDescription = $"Edited announcement '{title}'. Updated {notifications.Count} linked notification(s).",
                OldValues = System.Text.Json.JsonSerializer.Serialize(new { title = oldTitle, message = oldMessage, expirationDate = oldExpiration }),
                NewValues = System.Text.Json.JsonSerializer.Serialize(new { title, message, expirationDate = announcement.ExpirationDate })
            });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { announcement.AnnouncementId, announcement.AnnouncementTitle, announcement.AnnouncementMessage, announcement.AnnouncementType, announcement.ExpirationDate, updatedNotifications = notifications.Count });
        });
        admin.MapPut("/announcements/{announcementId:int}/archive", async (int announcementId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var announcement = await db.Announcements.SingleOrDefaultAsync(x => x.AnnouncementId == announcementId, ct);
            if (announcement is null) return Results.NotFound(new { message = "Announcement not found." });
            announcement.AnnouncementStatus = "Archived";
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "AnnouncementArchived", EntityName = "Announcement", RecordId = announcementId, ActionDescription = $"Archived announcement '{announcement.AnnouncementTitle}'." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { announcementId, announcement.AnnouncementStatus });
        });
        admin.MapPut("/announcements/{announcementId:int}/restore", async (int announcementId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var adminId)) return Results.Unauthorized();
            var announcement = await db.Announcements.SingleOrDefaultAsync(x => x.AnnouncementId == announcementId, ct);
            if (announcement is null) return Results.NotFound(new { message = "Announcement not found." });
            if (announcement.AnnouncementStatus != "Archived") return Results.Conflict(new { message = "Only archived announcements can be restored." });
            announcement.AnnouncementStatus = "Published";
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "AnnouncementRestored", EntityName = "Announcement", RecordId = announcementId, ActionDescription = $"Restored announcement '{announcement.AnnouncementTitle}' to Published." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { announcementId, announcement.AnnouncementStatus });
        });

        admin.MapGet("/audit-logs", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.AuditLogs.AsNoTracking().OrderByDescending(x => x.ActionDate).Take(500).Select(x => new { x.LogId, x.UserId, userName = x.UserId == null ? null : db.Users.Where(u => u.UserId == x.UserId).Select(u => u.FullName).FirstOrDefault(), x.ActionType, x.EntityName, x.RecordId, x.ActionDescription, x.ActionDate }).ToListAsync(ct)));

        admin.MapGet("/analytics", async (DateTime? from, DateTime? to, KalampusanDbContext db, CancellationToken ct) =>
        {
            var start = from ?? new DateTime(DateTime.UtcNow.Year, DateTime.UtcNow.Month, 1);
            var end = (to ?? DateTime.UtcNow).Date.AddDays(1);
            if (end <= start) return Results.ValidationProblem(new Dictionary<string, string[]> { ["to"] = ["End date must be after the start date."] });
            var scoped = db.Bookings.AsNoTracking().Where(x => x.DateSubmitted >= start && x.DateSubmitted < end);
            var total = await scoped.CountAsync(ct);
            var counts = await scoped.GroupBy(x => x.BookingStatus).Select(g => new { status = g.Key, count = g.Count() }).ToListAsync(ct);
            var monthly = await db.Bookings.AsNoTracking().Where(x => x.DateSubmitted >= start.AddMonths(-5) && x.DateSubmitted < end)
                .GroupBy(x => new { x.DateSubmitted.Year, x.DateSubmitted.Month }).Select(g => new { g.Key.Year, g.Key.Month, count = g.Count() }).OrderBy(x => x.Year).ThenBy(x => x.Month).ToListAsync(ct);
            var organizations = await scoped.Where(x => x.OrganizationId != null).GroupBy(x => x.OrganizationId)
                .Select(g => new { organizationId = g.Key, count = g.Count() }).OrderByDescending(x => x.count).Take(5)
                .Join(db.Organizations.AsNoTracking(), g => g.organizationId, o => (int?)o.OrganizationId, (g, o) => new { o.OrganizationName, g.count }).ToListAsync(ct);
            var approved = counts.Where(x => x.status is "Approved" or "Confirmed" or "Ready" or "Completed").Sum(x => x.count);
            return Results.Ok(new { from = start, to = end.AddDays(-1), totalBookings = total, approvalRate = total == 0 ? 0 : Math.Round(approved * 100d / total, 1), pendingCount = counts.Where(x => x.status is "Submitted" or "UnderReview" or "NeedsCorrection").Sum(x => x.count), statusCounts = counts, monthly, topOrganizations = organizations });
        });

        var notifications = endpoints.MapGroup("/api/notifications").WithTags("Notifications").RequireAuthorization();
        notifications.MapGet("/announcements/active", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            var user = await db.Users.AsNoTracking().Include(x => x.Role).SingleOrDefaultAsync(x => x.UserId == userId && x.AccountStatus == AccountStates.Active, ct);
            if (user is null) return Results.Unauthorized();
            var now = DateTime.UtcNow;
            var cutoff = now.AddDays(-7);
            var announcements = await db.Announcements.AsNoTracking()
                .Where(x => x.AnnouncementStatus == "Published"
                    && (x.ExpirationDate.HasValue ? x.ExpirationDate.Value > now : x.DatePublished >= cutoff)
                    && !db.Notifications.Any(notification => notification.UserId == userId
                        && notification.RelatedEntityType == "Announcement"
                        && notification.RelatedEntityId == x.AnnouncementId
                        && notification.IsArchived)
                    && (x.TargetAudience == "All"
                        || (x.TargetAudience == "Operator" && user.Role.Name == "Operator")
                        || (x.TargetAudience == "FacultyStaff" && user.AccountType == "FacultyStaff" && user.Role.Name != "Operator")
                        || (x.TargetAudience != "Operator" && x.TargetAudience != "FacultyStaff" && x.TargetAudience == user.AccountType)))
                .OrderByDescending(x => x.DatePublished)
                .Select(x => new { x.AnnouncementId, x.AnnouncementTitle, x.AnnouncementMessage, x.AnnouncementType, x.DatePublished, x.ExpirationDate })
                .ToListAsync(ct);
            return Results.Ok(announcements);
        });
        notifications.MapPut("/announcements/{announcementId:int}/archive", async (int announcementId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            var user = await db.Users.AsNoTracking().Include(x => x.Role)
                .SingleOrDefaultAsync(x => x.UserId == userId && x.AccountStatus == AccountStates.Active, ct);
            if (user is null) return Results.Unauthorized();
            var now = DateTime.UtcNow;
            var announcement = await db.Announcements.SingleOrDefaultAsync(x => x.AnnouncementId == announcementId
                && x.AnnouncementStatus == "Published"
                && (x.ExpirationDate.HasValue ? x.ExpirationDate.Value > now : x.DatePublished >= now.AddDays(-7))
                && (x.TargetAudience == "All"
                    || (x.TargetAudience == "Operator" && user.Role.Name == "Operator")
                    || (x.TargetAudience == "FacultyStaff" && user.AccountType == "FacultyStaff" && user.Role.Name != "Operator")
                    || (x.TargetAudience != "Operator" && x.TargetAudience != "FacultyStaff" && x.TargetAudience == user.AccountType)), ct);
            if (announcement is null) return Results.NotFound(new { message = "Current announcement not found." });
            var item = await db.Notifications.SingleOrDefaultAsync(x => x.UserId == userId
                && x.RelatedEntityType == "Announcement" && x.RelatedEntityId == announcementId, ct);
            if (item is null)
            {
                item = new NotificationRecord
                {
                    UserId = userId,
                    NotificationTitle = announcement.AnnouncementTitle,
                    NotificationMessage = announcement.AnnouncementMessage,
                    NotificationType = "Announcement",
                    RelatedEntityType = "Announcement",
                    RelatedEntityId = announcementId,
                    DateCreated = announcement.DatePublished
                };
                db.Notifications.Add(item);
            }
            if (!item.IsArchived)
            {
                item.IsArchived = true;
                item.ArchivedAt = now;
                db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "NotificationArchived", EntityName = "Announcement", RecordId = announcementId, ActionDescription = $"Archived announcement '{announcement.AnnouncementTitle}' from the personal notification list." });
                await db.SaveChangesAsync(ct);
            }
            return Results.Ok(new { announcementId, item.IsArchived });
        });
        notifications.MapGet("/mine", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            return Results.Ok(await db.Notifications.AsNoTracking().Where(x => x.UserId == userId && !x.IsArchived).OrderByDescending(x => x.DateCreated).Take(200)
                .Select(x => new { id = x.NotificationId, x.NotificationTitle, x.NotificationMessage, x.NotificationType, x.RelatedEntityType, x.RelatedEntityId, x.DateCreated, x.IsRead }).ToListAsync(ct));
        });
        notifications.MapGet("/archived", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            return Results.Ok(await db.Notifications.AsNoTracking().Where(x => x.UserId == userId && x.IsArchived).OrderByDescending(x => x.ArchivedAt)
                .Select(x => new { id = x.NotificationId, x.NotificationTitle, x.NotificationMessage, x.NotificationType, x.RelatedEntityType, x.RelatedEntityId, x.DateCreated, x.IsRead, x.ArchivedAt }).ToListAsync(ct));
        });
        notifications.MapPut("/{notificationId:int}/read", async (int notificationId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            var item = await db.Notifications.SingleOrDefaultAsync(x => x.NotificationId == notificationId && x.UserId == userId, ct);
            if (item is null) return Results.NotFound(new { message = "Notification not found." });
            var wasRead = item.IsRead;
            item.IsRead = true; item.DateRead = DateTime.UtcNow;
            if (!wasRead) db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "NotificationRead", EntityName = "Notification", RecordId = notificationId, ActionDescription = "Marked a notification as read." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { item.NotificationId, item.IsRead, item.DateRead });
        });
        notifications.MapPut("/read-all", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            var unread = await db.Notifications.Where(x => x.UserId == userId && !x.IsRead && !x.IsArchived).ToListAsync(ct);
            foreach (var item in unread) { item.IsRead = true; item.DateRead = DateTime.UtcNow; }
            if (unread.Count > 0) db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "NotificationsMarkedRead", EntityName = "Notification", ActionDescription = $"Marked {unread.Count} notification(s) as read." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { updated = unread.Count });
        });
        notifications.MapPut("/{notificationId:int}/archive", async (int notificationId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            var item = await db.Notifications.SingleOrDefaultAsync(x => x.NotificationId == notificationId && x.UserId == userId, ct);
            if (item is null) return Results.NotFound(new { message = "Notification not found." });
            item.IsArchived = true; item.ArchivedAt = DateTime.UtcNow;
            db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "NotificationArchived", EntityName = "Notification", RecordId = notificationId, ActionDescription = "Archived a notification." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { item.NotificationId, item.IsArchived });
        });
        notifications.MapPut("/{notificationId:int}/restore", async (int notificationId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryUserId(principal, out var userId)) return Results.Unauthorized();
            var item = await db.Notifications.SingleOrDefaultAsync(x => x.NotificationId == notificationId && x.UserId == userId && x.IsArchived, ct);
            if (item is null) return Results.NotFound(new { message = "Archived notification not found." });
            item.IsArchived = false; item.ArchivedAt = null;
            db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "NotificationRestored", EntityName = "Notification", RecordId = notificationId, ActionDescription = "Restored a notification to the inbox." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { item.NotificationId, item.IsArchived });
        });

        return endpoints;
    }

    private static bool TryUserId(ClaimsPrincipal principal, out int id) => int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out id);
}

public sealed record UpdateAccountStatusRequest(string AccountStatus);
public sealed record CreateMaintenanceTaskRequest(string? Title, string? Description, string Priority, int CategoryId, int? FacilityId, int AssignedToUserId, DateTime? ScheduledStartAt, DateTime? ScheduledEndAt, string? Remarks, int? BookingId = null, string[]? ChecklistItems = null);
public sealed record AssignMaintenanceRequest(int AssignedToUserId, string? Note);
public sealed record UpdateMaintenanceStatusRequest(string Status);
public sealed record CreateAnnouncementRequest(string? Title, string? Message, string? Type, string? TargetAudience, DateTime? ExpirationDate);
public sealed record UpdateAnnouncementRequest(string? Title, string? Message, string? Type, DateTime? ExpirationDate);
public sealed record AdminFeedbackResponseRequest(string? Response);
public sealed record RejectPaymentRequest(string? Reason);
