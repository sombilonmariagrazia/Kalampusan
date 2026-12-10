using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Services;

public sealed class BookingDeadlineService(IServiceScopeFactory scopeFactory, IConfiguration configuration, IHostEnvironment environment, ILogger<BookingDeadlineService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await ExpireOverdueBookingsAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception) { logger.LogError(exception, "Booking deadline processing failed."); }
            try { await SendScheduledBookingRemindersAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception) { logger.LogError(exception, "Booking reminder processing failed."); }
            try { await SendEventDayBookingRemindersAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception) { logger.LogError(exception, "Event-day booking reminder processing failed."); }
            try { await timer.WaitForNextTickAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }

    private async Task ExpireOverdueBookingsAsync(CancellationToken ct)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<KalampusanDbContext>();
        var now = DateTime.UtcNow;
        var overdue = await db.Bookings
            .Where(booking => (booking.BookingStatus == "NeedsCorrection" && booking.CorrectionDeadlineAt <= now)
                || (booking.BookingStatus == "AwaitingDeposit" && booking.DepositDeadlineAt <= now
                    && !db.Payments.Any(payment => payment.BookingId == booking.BookingId
                        && payment.PaymentType == "Deposit" && payment.PaymentStatus == "PendingVerification"
                        && payment.ReceiptNumber != null && payment.SubmittedAt <= booking.DepositDeadlineAt)))
            .ToListAsync(ct);
        if (overdue.Count == 0) return;

        foreach (var booking in overdue)
        {
            var previous = booking.BookingStatus;
            var deadlineKind = previous == "NeedsCorrection" ? "correction" : "deposit";
            booking.BookingStatus = "Expired";
            booking.DecisionDate = now;
            db.BookingStatusHistory.Add(new BookingStatusHistoryRecord
            {
                BookingId = booking.BookingId,
                PreviousStatus = previous,
                NewStatus = "Expired",
                Note = $"Booking expired because the {deadlineKind} deadline passed.",
                ChangedAt = now
            });
            db.Notifications.Add(new NotificationRecord
            {
                UserId = booking.UserId,
                NotificationTitle = "Booking request expired",
                NotificationMessage = $"Your booking request #{booking.BookingId} expired because the {deadlineKind} deadline passed. Its held time is now available again.",
                NotificationType = "Booking",
                RelatedEntityType = "Booking",
                RelatedEntityId = booking.BookingId,
                DateCreated = now
            });
            db.AuditLogs.Add(new AuditLogRecord
            {
                ActionType = "BookingExpired",
                EntityName = "Booking",
                RecordId = booking.BookingId,
                ActionDescription = $"Booking expired after its {deadlineKind} deadline."
            });
        }
        await db.SaveChangesAsync(ct);
    }

    private async Task SendScheduledBookingRemindersAsync(CancellationToken ct)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<KalampusanDbContext>();
        var mailer = scope.ServiceProvider.GetRequiredService<IEmailSender>();
        var now = DateTime.UtcNow;
        var daysAhead = environment.IsDevelopment()
            ? Math.Clamp(configuration.GetValue("BookingReminders:DaysAhead", 1), 0, 7)
            : 1;
        var targetDate = DateOnly.FromDateTime(now.AddHours(8)).AddDays(daysAhead);
        var scheduledRows = await (from schedule in db.BookingSchedules.AsNoTracking()
            join booking in db.Bookings.AsNoTracking() on schedule.BookingId equals booking.BookingId
            join user in db.Users.AsNoTracking() on booking.UserId equals user.UserId
            join facility in db.Facilities.AsNoTracking() on schedule.FacilityId equals facility.FacilityId
            where schedule.ScheduleDate == targetDate && schedule.Remarks != "RangePurpose:Setup"
                && (booking.BookingStatus == "Confirmed" || booking.BookingStatus == "Ready")
            orderby schedule.StartTime
            select new
            {
                booking.BookingId, booking.BookingTitle, booking.UserId,
                user.Email, user.FullName,
                schedule.ScheduleDate, schedule.StartTime, schedule.EndTime,
                facility.FacilityName
            }).ToListAsync(ct);
        if (scheduledRows.Count == 0) return;

        var staffIds = await db.Users.AsNoTracking()
            .Where(user => user.AccountStatus == AccountStates.Active && (user.Role.Name == "Admin" || user.Role.Name == "Operator"))
            .Select(user => user.UserId).ToListAsync(ct);

        foreach (var group in scheduledRows.GroupBy(row => row.BookingId))
        {
            ct.ThrowIfCancellationRequested();
            var first = group.First();
            var when = daysAhead == 0 ? "today" : daysAhead == 1 ? "tomorrow" : $"in {daysAhead} days";
            var title = $"Event {when} · {targetDate:MMM d}";
            var scheduleSummary = string.Join(Environment.NewLine, group.Select(row =>
                $"{row.FacilityName} · {row.StartTime.ToString("hh:mm tt", System.Globalization.CultureInfo.InvariantCulture)}–{row.EndTime.ToString("hh:mm tt", System.Globalization.CultureInfo.InvariantCulture)}"));
            var message = $"{first.BookingTitle} (booking #{first.BookingId}) is scheduled for {when}, {targetDate:dddd, MMMM d}. {scheduleSummary}";
            var recipientIds = staffIds.Append(first.UserId).Distinct().ToArray();
            var existingRecipientIds = await db.Notifications.AsNoTracking()
                .Where(item => item.RelatedEntityType == "Booking" && item.RelatedEntityId == first.BookingId
                    && item.NotificationTitle == title && recipientIds.Contains(item.UserId))
                .Select(item => item.UserId).Distinct().ToListAsync(ct);
            var existing = existingRecipientIds.ToHashSet();
            foreach (var recipientId in recipientIds.Where(id => !existing.Contains(id)))
            {
                db.Notifications.Add(new NotificationRecord
                {
                    UserId = recipientId,
                    NotificationTitle = title,
                    NotificationMessage = recipientId == first.UserId
                        ? $"Your event, {first.BookingTitle}, is scheduled for {when} ({targetDate:dddd, MMMM d}). {scheduleSummary}"
                        : message,
                    NotificationType = "Booking",
                    RelatedEntityType = "Booking",
                    RelatedEntityId = first.BookingId,
                    DateCreated = now
                });
            }
            await db.SaveChangesAsync(ct);

            var emailMarker = $"Sent schedule reminder for {targetDate:yyyy-MM-dd}.";
            var emailAlreadySent = await db.AuditLogs.AsNoTracking().AnyAsync(item => item.EntityName == "Booking"
                && item.RecordId == first.BookingId && item.ActionType == "BookingReminderEmailSent"
                && item.ActionDescription == emailMarker, ct);
            if (emailAlreadySent || string.IsNullOrWhiteSpace(first.Email)) continue;

            try
            {
                await mailer.SendBookingReminderAsync(first.Email, first.FullName, first.BookingId, first.BookingTitle, targetDate, scheduleSummary, ct);
                db.AuditLogs.Add(new AuditLogRecord
                {
                    ActionType = "BookingReminderEmailSent",
                    EntityName = "Booking",
                    RecordId = first.BookingId,
                    ActionDescription = emailMarker,
                    ActionDate = now
                });
                await db.SaveChangesAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception exception)
            {
                logger.LogError(exception, "Could not send the next-day reminder for booking {BookingId}; it will be retried.", first.BookingId);
            }
        }
    }

    private async Task SendEventDayBookingRemindersAsync(CancellationToken ct)
    {
        await using var scope = scopeFactory.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<KalampusanDbContext>();
        var mailer = scope.ServiceProvider.GetRequiredService<IEmailSender>();
        var nowUtc = DateTime.UtcNow;
        var campusNow = nowUtc.AddHours(8);
        var today = DateOnly.FromDateTime(campusNow);
        var lastDateToCheck = today.AddDays(1);
        var scheduledRows = await (from schedule in db.BookingSchedules.AsNoTracking()
            join booking in db.Bookings.AsNoTracking() on schedule.BookingId equals booking.BookingId
            join user in db.Users.AsNoTracking() on booking.UserId equals user.UserId
            join facility in db.Facilities.AsNoTracking() on schedule.FacilityId equals facility.FacilityId
            where schedule.ScheduleDate >= today && schedule.ScheduleDate <= lastDateToCheck
                && schedule.Remarks != "RangePurpose:Setup"
                && (booking.BookingStatus == "Confirmed" || booking.BookingStatus == "Ready")
            orderby schedule.ScheduleDate, schedule.StartTime
            select new
            {
                booking.BookingId, booking.BookingTitle, booking.UserId,
                user.Email, user.FullName,
                schedule.ScheduleDate, schedule.StartTime, schedule.EndTime,
                facility.FacilityName
            }).ToListAsync(ct);

        foreach (var group in scheduledRows.GroupBy(row => new { row.BookingId, row.ScheduleDate }))
        {
            ct.ThrowIfCancellationRequested();
            var first = group.OrderBy(row => row.StartTime).First();
            var startsAtCampus = first.ScheduleDate.ToDateTime(first.StartTime);
            var reminderDueAtCampus = startsAtCampus.AddHours(-2);
            if (campusNow < reminderDueAtCampus || campusNow >= startsAtCampus || string.IsNullOrWhiteSpace(first.Email)) continue;

            var emailMarker = $"Sent event-day reminder for {first.ScheduleDate:yyyy-MM-dd}.";
            var emailAlreadySent = await db.AuditLogs.AsNoTracking().AnyAsync(item => item.EntityName == "Booking"
                && item.RecordId == first.BookingId && item.ActionType == "BookingEventDayReminderEmailSent"
                && item.ActionDescription == emailMarker, ct);
            if (emailAlreadySent) continue;

            var scheduleSummary = string.Join(Environment.NewLine, group.OrderBy(row => row.StartTime).Select(row =>
                $"{row.FacilityName} · {row.StartTime.ToString("hh:mm tt", System.Globalization.CultureInfo.InvariantCulture)}–{row.EndTime.ToString("hh:mm tt", System.Globalization.CultureInfo.InvariantCulture)}"));
            try
            {
                await mailer.SendBookingEventDayReminderAsync(first.Email, first.FullName, first.BookingId, first.BookingTitle, first.ScheduleDate, first.StartTime, scheduleSummary, ct);
                db.AuditLogs.Add(new AuditLogRecord
                {
                    ActionType = "BookingEventDayReminderEmailSent",
                    EntityName = "Booking",
                    RecordId = first.BookingId,
                    ActionDescription = emailMarker,
                    ActionDate = nowUtc
                });
                await db.SaveChangesAsync(ct);
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { throw; }
            catch (Exception exception)
            {
                logger.LogError(exception, "Could not send the event-day reminder for booking {BookingId}; it will be retried while the event has not started.", first.BookingId);
            }
        }
    }
}
