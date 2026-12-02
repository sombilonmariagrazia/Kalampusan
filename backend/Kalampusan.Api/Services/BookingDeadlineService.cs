using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Services;

public sealed class BookingDeadlineService(IServiceScopeFactory scopeFactory, ILogger<BookingDeadlineService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(1));
        while (!stoppingToken.IsCancellationRequested)
        {
            try { await ExpireOverdueBookingsAsync(stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception exception) { logger.LogError(exception, "Booking deadline processing failed."); }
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
                || (booking.BookingStatus == "AwaitingDeposit" && booking.DepositDeadlineAt <= now))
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
}
