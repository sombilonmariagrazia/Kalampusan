using System.Data;
using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Kalampusan.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class BookingEndpoints
{
    private const string DisclosureVersion = "booking-disclosure-terms-v2";
    private static readonly string[] BlockingBookingStatuses = ["Submitted", "UnderReview", "NeedsCorrection", "Approved", "AwaitingDeposit", "Confirmed", "Ready"];

    public static IEndpointRouteBuilder MapBookingEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var bookings = endpoints.MapGroup("/api/bookings").WithTags("Bookings")
            .RequireAuthorization(policy => policy.RequireRole("Member"));

        bookings.MapGet("/availability", async (DateOnly? date, KalampusanDbContext db, CancellationToken ct) =>
        {
            var earliest = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)).AddDays(2);
            var target = date ?? earliest;
            if (target < earliest) return Results.ValidationProblem(new Dictionary<string, string[]> { ["date"] = ["Choose a date at least two days from today."] });

            var weekday = (byte)target.DayOfWeek;
            var operatingRows = await db.FacilityOperatingHours.AsNoTracking()
                .Where(hours => hours.IsActive && hours.DayOfWeek == weekday
                    && (!hours.EffectiveFrom.HasValue || hours.EffectiveFrom <= target)
                    && (!hours.EffectiveTo.HasValue || hours.EffectiveTo >= target)
                    && hours.Facility.FacilityStatus == "Active")
                .Select(hours => new { hours.FacilityId, hours.Facility.FacilityName, hours.Facility.Capacity, hours.OpeningTime, hours.ClosingTime })
                .ToListAsync(ct);
            var activeFacilities = await db.Facilities.AsNoTracking().Where(x => x.FacilityStatus == "Active")
                .Select(x => new { x.FacilityId, x.FacilityName, x.Capacity }).ToListAsync(ct);
            if (activeFacilities.Count == 0) return Results.Ok(Array.Empty<object>());
            var facilityIds = activeFacilities.Select(x => x.FacilityId).ToArray();
            var booked = await db.BookingSchedules.AsNoTracking()
                .Where(schedule => schedule.ScheduleDate == target && facilityIds.Contains(schedule.FacilityId)
                    && BlockingBookingStatuses.Contains(schedule.Booking.BookingStatus))
                .Select(schedule => new { schedule.FacilityId, schedule.StartTime, schedule.EndTime })
                .ToListAsync(ct);
            var startOfDay = target.ToDateTime(TimeOnly.MinValue);
            var endOfDay = target.ToDateTime(TimeOnly.MaxValue);
            var blocks = await db.MaintenanceBlocks.AsNoTracking()
                .Where(block => block.IsCalendarBlock && block.FacilityId.HasValue && facilityIds.Contains(block.FacilityId.Value)
                    && block.MaintenanceStatus != "Cancelled" && block.MaintenanceStatus != "Completed"
                    && block.ScheduledStartAt < endOfDay && block.ScheduledEndAt > startOfDay)
                .Select(block => new { block.FacilityId, block.ScheduledStartAt, block.ScheduledEndAt, block.PublicReason, block.PublicDescription })
                .ToListAsync(ct);

            var result = activeFacilities.Select(facility =>
            {
                var intervals = operatingRows.Where(x => x.FacilityId == facility.FacilityId).Select(x => (Start: x.OpeningTime, End: x.ClosingTime)).ToList();
                var normalClosingTime = intervals.Count == 0 ? (TimeOnly?)null : intervals.Max(x => x.End);
                var facilityBlocks = blocks.Where(x => x.FacilityId == facility.FacilityId && x.ScheduledStartAt.HasValue && x.ScheduledEndAt.HasValue).ToList();
                var occupied = booked.Where(x => x.FacilityId == facility.FacilityId).Select(x => (x.StartTime, x.EndTime))
                    .Concat(facilityBlocks
                        .Select(x => (StartTime: TimeOnly.FromDateTime(DateTime.SpecifyKind(x.ScheduledStartAt!.Value, DateTimeKind.Unspecified)), EndTime: TimeOnly.FromDateTime(DateTime.SpecifyKind(x.ScheduledEndAt!.Value, DateTimeKind.Unspecified)))))
                    .OrderBy(x => x.StartTime).ToList();
                var windows = new List<object>();
                foreach (var interval in intervals)
                {
                    var cursor = interval.Start;
                    foreach (var busy in occupied)
                    {
                        if (busy.EndTime <= cursor || busy.StartTime >= interval.End) continue;
                        if (busy.StartTime > cursor) windows.Add(new { startTime = cursor.ToString("HH:mm"), endTime = busy.StartTime.ToString("HH:mm"), requiresAdminApproval = false });
                        if (busy.EndTime > cursor) cursor = busy.EndTime;
                    }
                    if (cursor < interval.End) windows.Add(new { startTime = cursor.ToString("HH:mm"), endTime = interval.End.ToString("HH:mm"), requiresAdminApproval = false });
                }
                var dayEnd = new TimeOnly(23, 59);
                var afterHoursCursor = normalClosingTime;
                foreach (var busy in normalClosingTime.HasValue ? occupied.Where(x => x.EndTime > normalClosingTime.Value && x.StartTime < dayEnd).OrderBy(x => x.StartTime) : Enumerable.Empty<(TimeOnly StartTime, TimeOnly EndTime)>())
                {
                    if (busy.StartTime > afterHoursCursor!.Value) windows.Add(new { startTime = afterHoursCursor.Value.ToString("HH:mm"), endTime = busy.StartTime.ToString("HH:mm"), requiresAdminApproval = true });
                    if (busy.EndTime > afterHoursCursor!.Value) afterHoursCursor = busy.EndTime;
                }
                if (afterHoursCursor.HasValue && afterHoursCursor < dayEnd) windows.Add(new { startTime = afterHoursCursor.Value.ToString("HH:mm"), endTime = dayEnd.ToString("HH:mm"), requiresAdminApproval = true });
                var publicBlocks = facilityBlocks.Select(block => new
                {
                    block.PublicReason, block.PublicDescription,
                    startTime = TimeOnly.FromDateTime(DateTime.SpecifyKind(block.ScheduledStartAt!.Value, DateTimeKind.Unspecified)).ToString("HH:mm"),
                    endTime = TimeOnly.FromDateTime(DateTime.SpecifyKind(block.ScheduledEndAt!.Value, DateTimeKind.Unspecified)).ToString("HH:mm")
                }).ToArray();
                return new { facility.FacilityId, facility.FacilityName, facility.Capacity, normalClosingTime = normalClosingTime?.ToString("HH:mm"), windows, blocks = publicBlocks };
            }).ToArray();
            return Results.Ok(result);
        });

        bookings.MapGet("/calendar", async (DateOnly? startDate, DateOnly? endDate, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (startDate is null || endDate is null || endDate < startDate || endDate.Value.DayNumber - startDate.Value.DayNumber > 62)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["dateRange"] = ["Choose a calendar range of up to 63 days."] });

            var visibleStatuses = new[] { "Submitted", "UnderReview", "NeedsCorrection", "Approved", "AwaitingDeposit", "Confirmed", "Ready", "Completed" };
            var bookingsForCalendar = await (from schedule in db.BookingSchedules.AsNoTracking()
                join booking in db.Bookings.AsNoTracking() on schedule.BookingId equals booking.BookingId
                join facility in db.Facilities.AsNoTracking() on schedule.FacilityId equals facility.FacilityId
                where schedule.ScheduleDate >= startDate.Value && schedule.ScheduleDate <= endDate.Value
                    && visibleStatuses.Contains(booking.BookingStatus)
                select new { schedule.ScheduleId, schedule.BookingId, schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, schedule.Remarks, booking.BookingTitle, booking.BookingStatus, facility.FacilityName })
                .ToListAsync(ct);

            var calendarBookings = bookingsForCalendar.Select(item => new CalendarEventResponse(
                $"booking-{item.ScheduleId}", item.ScheduleDate.ToString("yyyy-MM-dd"), item.BookingTitle,
                item.BookingStatus == "Completed" ? "completed" : item.BookingStatus is "Confirmed" or "Ready" ? "approved" : "pending",
                $"{item.FacilityName} · {item.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{item.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}", item.BookingStatus,
                item.Remarks == "RangePurpose:Setup"));

            var blocks = await (from block in db.MaintenanceBlocks.AsNoTracking()
                join facility in db.Facilities.AsNoTracking() on block.FacilityId equals (int?)facility.FacilityId
                where block.IsCalendarBlock && block.FacilityId.HasValue
                    && block.MaintenanceStatus != "Cancelled" && block.MaintenanceStatus != "Completed"
                    && block.ScheduledStartAt.HasValue && block.ScheduledEndAt.HasValue
                    && block.ScheduledStartAt.Value.Date <= endDate.Value.ToDateTime(TimeOnly.MaxValue)
                    && block.ScheduledEndAt.Value.Date >= startDate.Value.ToDateTime(TimeOnly.MinValue)
                select new { block.MaintenanceId, block.ScheduledStartAt, block.ScheduledEndAt, block.PublicReason, block.PublicDescription, block.MaintenanceStatus, facility.FacilityName })
                .ToListAsync(ct);
            var calendarBlocks = blocks.Select(item => new CalendarEventResponse(
                $"block-{item.MaintenanceId}", DateOnly.FromDateTime(item.ScheduledStartAt!.Value).ToString("yyyy-MM-dd"),
                item.PublicReason, "blocked",
                $"{item.FacilityName} · {TimeOnly.FromDateTime(item.ScheduledStartAt.Value).ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{TimeOnly.FromDateTime(item.ScheduledEndAt!.Value).ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}{(string.IsNullOrWhiteSpace(item.PublicDescription) ? "" : $" · {item.PublicDescription}")}",
                item.MaintenanceStatus, false));

            return Results.Ok(calendarBookings.Concat(calendarBlocks).OrderBy(item => item.Date).ThenBy(item => item.Title).ToArray());
        });

        bookings.MapGet("/equipment", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Equipment.AsNoTracking()
            .Where(item => item.TotalQuantity > 0 && item.EquipmentStatus == "Active")
            .OrderBy(item => item.EquipmentName)
            .Select(item => new { item.EquipmentId, item.EquipmentName, item.Description, totalQuantity = item.TotalQuantity, item.EquipmentStatus })
            .ToListAsync(ct)));

        bookings.MapGet("/mine", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            // Keep this as a few simple SQL queries. A single nested projection here
            // caused SQL Server/EF translation failures for real booking data.
            var bookingRows = await db.Bookings.AsNoTracking().Where(booking => booking.UserId == userId)
                .OrderByDescending(booking => booking.DateSubmitted)
                .Select(booking => new
                {
                    booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId,
                    booking.OrganizationDepartment, booking.RequesterName, booking.RequesterContactNumber, booking.RequesterAddress,
                    booking.TotalFeeAmount, booking.DepositRequiredAmount,
                    booking.Purpose, booking.NumberOfAttendees, booking.BookingStatus, booking.DateSubmitted,
                    booking.DecisionDate, booking.RejectionReason,
                    booking.CorrectionDeadlineAt, booking.DepositDeadlineAt, booking.ConfirmedAt, booking.CancelledAt, booking.CancellationReason
                }).ToListAsync(ct);

            if (bookingRows.Count == 0) return Results.Ok(Array.Empty<object>());

            var bookingIds = bookingRows.Select(booking => booking.BookingId).ToArray();
            var scheduleRows = await (from schedule in db.BookingSchedules.AsNoTracking()
                                      join facility in db.Facilities.AsNoTracking() on schedule.FacilityId equals facility.FacilityId
                                      where bookingIds.Contains(schedule.BookingId)
                                      orderby schedule.ScheduleDate, schedule.StartTime
                                      select new
                                      {
                                          schedule.BookingId, schedule.ScheduleId, schedule.FacilityId,
                                          schedule.ScheduleDate, schedule.StartTime, schedule.EndTime,
                                          rangePurpose = schedule.Remarks == "RangePurpose:Setup" ? "Setup" : "Event",
                                          facilityName = facility.FacilityName
                                      }).ToListAsync(ct);
            var paymentRows = await db.Payments.AsNoTracking()
                .Where(payment => bookingIds.Contains(payment.BookingId) && (payment.PaymentType == "Deposit" || payment.PaymentType == "Balance" || payment.PaymentType == "Refund"))
                .OrderByDescending(payment => payment.PaymentId)
                .Select(payment => new { payment.BookingId, payment.PaymentId, payment.PaymentType, payment.AmountDue, payment.AmountPaid, payment.PaymentStatus, payment.PaymentMethod, payment.ReceiptNumber, payment.SubmittedAt, payment.VerifiedAt, payment.Remarks, receiptProofAvailable = payment.ReceiptProofPath != null })
                .ToListAsync(ct);
            var equipmentRows = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
                join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
                join item in db.Equipment.AsNoTracking() on detail.EquipmentId equals item.EquipmentId
                where bookingIds.Contains(request.BookingId)
                select new { request.BookingId, request.Remarks, item.EquipmentName, detail.QuantityRequested, detail.DamageChargeAmount })
                .ToListAsync(ct);
            var afterHoursBookingIds = await db.BookingStatusHistory.AsNoTracking()
                .Where(history => bookingIds.Contains(history.BookingId) && history.Note != null && history.Note.Contains("After-hours schedule requested"))
                .Select(history => history.BookingId).Distinct().ToListAsync(ct);
            var completionReportedIds = (await db.AuditLogs.AsNoTracking()
                .Where(log => log.EntityName == "Booking" && log.ActionType == "BookingCompletionReported"
                    && log.RecordId.HasValue && bookingIds.Contains(log.RecordId.Value))
                .Select(log => log.RecordId!.Value).Distinct().ToListAsync(ct)).ToHashSet();
            var organizationIds = bookingRows.Where(booking => booking.OrganizationId.HasValue)
                .Select(booking => booking.OrganizationId!.Value).Distinct().ToArray();
            var organizationNames = await db.Organizations.AsNoTracking().Where(organization => organizationIds.Contains(organization.OrganizationId))
                .Select(organization => new { organization.OrganizationId, organization.OrganizationName })
                .ToDictionaryAsync(organization => organization.OrganizationId, organization => organization.OrganizationName, ct);

            var schedulesByBooking = scheduleRows.GroupBy(schedule => schedule.BookingId)
                .ToDictionary(group => group.Key, group => group.Select(schedule => new
                {
                    schedule.ScheduleId, schedule.FacilityId, schedule.ScheduleDate,
                    schedule.StartTime, schedule.EndTime, schedule.rangePurpose, schedule.facilityName
                }).ToArray());
            var paymentsByBooking = paymentRows.GroupBy(payment => payment.BookingId)
                .ToDictionary(group => group.Key, group => group.ToArray());
            var equipmentByBooking = equipmentRows.GroupBy(item => item.BookingId)
                .ToDictionary(group => group.Key, group => group.ToArray());
            var afterHoursIds = afterHoursBookingIds.ToHashSet();

            var rows = bookingRows.Select(booking =>
            {
                schedulesByBooking.TryGetValue(booking.BookingId, out var schedules);
                paymentsByBooking.TryGetValue(booking.BookingId, out var payments);
                equipmentByBooking.TryGetValue(booking.BookingId, out var equipment);
                var organizationName = booking.OrganizationId is int organizationId && organizationNames.TryGetValue(organizationId, out var name)
                    ? name
                    : null;
                return new
                {
                    booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId,
                    booking.RequesterName, booking.RequesterContactNumber, booking.RequesterAddress,
                    booking.TotalFeeAmount, booking.DepositRequiredAmount,
                    depositPayment = payments?.FirstOrDefault(payment => payment.PaymentType == "Deposit"),
                    balancePayment = payments?.FirstOrDefault(payment => payment.PaymentType == "Balance"),
                    refundPayment = payments?.FirstOrDefault(payment => payment.PaymentType == "Refund"),
                    equipmentAndSetupNotes = equipment?.FirstOrDefault()?.Remarks,
                    requestedEquipment = equipment?.Select(item => new { item.EquipmentName, item.QuantityRequested }).ToArray() ?? [],
                    damageChargeTotal = equipment?.Sum(item => item.DamageChargeAmount) ?? 0m,
                    organizationName,
                    organizationDepartment = booking.OrganizationDepartment ?? organizationName,
                    booking.Purpose, booking.NumberOfAttendees, booking.BookingStatus, booking.DateSubmitted,
                    booking.DecisionDate, booking.RejectionReason,
                    booking.CorrectionDeadlineAt, booking.DepositDeadlineAt, booking.ConfirmedAt, booking.CancelledAt, booking.CancellationReason,
                    completionReported = completionReportedIds.Contains(booking.BookingId),
                    completionReportAvailable = !completionReportedIds.Contains(booking.BookingId)
                        && booking.BookingStatus is "Confirmed" or "Ready"
                        && schedules?.Any(schedule => schedule.rangePurpose != "Setup") == true
                        && schedules.Where(schedule => schedule.rangePurpose != "Setup")
                            .All(schedule => CampusLocalToUtc(schedule.ScheduleDate, schedule.EndTime) <= DateTime.UtcNow),
                    requiresAfterHoursApproval = afterHoursIds.Contains(booking.BookingId),
                    schedules = schedules ?? [],
                    schedule = schedules?.FirstOrDefault()
                };
            }).ToArray();
            return Results.Ok(rows);
        });

        bookings.MapPost("", CreateBookingAsync);
        bookings.MapPost("/{bookingId:int}/deposit-submission", async (int bookingId, DepositSubmissionRequest request, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var paymentMethod = request.PaymentMethod?.Trim();
            if (paymentMethod is not ("InPerson" or "GCash"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["paymentMethod"] = ["Choose in-person cashier payment or GCash."] });
            var receiptNumber = string.IsNullOrWhiteSpace(request.ReceiptNumber) ? null : request.ReceiptNumber.Trim();
            if (paymentMethod == "InPerson" && receiptNumber is null)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["receiptNumber"] = ["Enter the cashier receipt number."] });
            if (receiptNumber is { Length: > 100 })
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["receiptNumber"] = ["The receipt or transaction reference cannot exceed 100 characters."] });
            if (request.ContentType is not ("image/jpeg" or "image/png") || string.IsNullOrWhiteSpace(request.DataBase64))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["proof"] = ["Upload a JPG or PNG image of the cashier receipt or GCash confirmation."] });
            byte[] bytes;
            try { bytes = Convert.FromBase64String(request.DataBase64); }
            catch (FormatException) { return Results.ValidationProblem(new Dictionary<string, string[]> { ["proof"] = ["The receipt photo could not be read. Choose it again."] }); }
            var validPng = request.ContentType == "image/png" && bytes.Length >= 8 && bytes.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 });
            var validJpeg = request.ContentType == "image/jpeg" && bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 && bytes[2] == 0xFF;
            if (bytes.Length == 0 || bytes.Length > 5 * 1024 * 1024 || (!validPng && !validJpeg))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["proof"] = ["The payment proof must be a valid JPG or PNG no larger than 5 MB."] });
            await using var transaction = await db.Database.BeginTransactionAsync(ct);
            var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == bookingId && item.UserId == userId, ct);
            if (booking is null) return Results.NotFound(new { message = "Booking not found on your account." });
            if (booking.BookingStatus != "AwaitingDeposit" || booking.DepositDeadlineAt <= DateTime.UtcNow)
                return Results.Conflict(new { message = "This booking is no longer accepting an in-time deposit submission." });
            var payment = await db.Payments.Where(item => item.BookingId == bookingId && item.PaymentType == "Deposit").OrderByDescending(item => item.PaymentId).FirstOrDefaultAsync(ct);
            if (payment is null || payment.PaymentStatus is not ("PendingVerification" or "Rejected")) return Results.Conflict(new { message = "The deposit is no longer waiting for verification." });
            if (receiptNumber is not null && await db.Payments.AnyAsync(item => item.PaymentId != payment.PaymentId && item.ReceiptNumber == receiptNumber, ct))
                return Results.Conflict(new { message = "That payment reference is already recorded. Check the receipt or confirmation and try again." });
            var extension = request.ContentType == "image/png" ? ".png" : ".jpg";
            var name = $"{Guid.NewGuid():N}{extension}";
            // Receipt images contain payment and personal information. Keep them outside
            // wwwroot so static file hosting cannot expose them without authorization.
            var directory = Path.Combine(environment.ContentRootPath, "uploads", "payment-proofs");
            Directory.CreateDirectory(directory);
            var diskPath = Path.Combine(directory, name);
            try
            {
                await File.WriteAllBytesAsync(diskPath, bytes, ct);
                payment.ReceiptNumber = receiptNumber;
                payment.PaymentMethod = paymentMethod;
                payment.ReceiptProofPath = $"/uploads/payment-proofs/{name}";
                payment.ReceiptProofContentType = request.ContentType;
                payment.SubmittedAt = DateTime.UtcNow;
                payment.PaymentStatus = "PendingVerification";
                payment.VerifiedByUserId = null;
                payment.VerifiedAt = null;
                payment.Remarks = null;
                var admins = await db.Users.AsNoTracking().Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin").Select(user => user.UserId).ToListAsync(ct);
                foreach (var adminId in admins)
                    db.Notifications.Add(new NotificationRecord { UserId = adminId, NotificationTitle = "Deposit proof submitted", NotificationMessage = $"Booking #{bookingId} submitted {paymentMethod} payment proof{(receiptNumber is null ? " without a reference number" : $" with reference {receiptNumber}")} for review before its deadline.", NotificationType = "Payment", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = DateTime.UtcNow });
                db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "DepositReceiptSubmitted", EntityName = "Payment", RecordId = payment.PaymentId, ActionDescription = $"User submitted a deposit receipt for booking #{bookingId}; awaiting administrator verification." });
                await db.SaveChangesAsync(ct);
                await transaction.CommitAsync(ct);
                return Results.Ok(new { bookingId, paymentId = payment.PaymentId, payment.PaymentStatus, payment.PaymentMethod, payment.ReceiptNumber, payment.SubmittedAt, receiptProofAvailable = true });
            }
            catch
            {
                if (File.Exists(diskPath)) File.Delete(diskPath);
                throw;
            }
        }).WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(8_000_000));
        bookings.MapGet("/payments/{paymentId:int}/proof", async (int paymentId, ClaimsPrincipal principal, KalampusanDbContext db, IWebHostEnvironment environment, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var proof = await (from payment in db.Payments.AsNoTracking()
                join booking in db.Bookings.AsNoTracking() on payment.BookingId equals booking.BookingId
                where payment.PaymentId == paymentId && booking.UserId == userId && payment.PaymentType == "Deposit"
                select new { payment.ReceiptProofPath, payment.ReceiptProofContentType }).SingleOrDefaultAsync(ct);
            if (proof?.ReceiptProofPath is null) return Results.NotFound();
            var fileName = Path.GetFileName(proof.ReceiptProofPath);
            var path = Path.Combine(environment.ContentRootPath, "uploads", "payment-proofs", fileName);
            if (!File.Exists(path))
                path = Path.Combine(environment.WebRootPath ?? Path.Combine(environment.ContentRootPath, "wwwroot"), "uploads", "payment-proofs", fileName);
            return File.Exists(path) ? Results.File(path, proof.ReceiptProofContentType ?? "application/octet-stream") : Results.NotFound();
        });
        bookings.MapPut("/{bookingId:int}/correction-response", SubmitCorrectionResponseAsync);
        bookings.MapPost("/{bookingId:int}/cancel", CancelBookingAsync);
        bookings.MapPost("/{bookingId:int}/completion-report", ReportBookingCompletionAsync);
        bookings.MapPost("/request-letter-template", CreateDraftRequestLetterAsync);
        bookings.MapGet("/{bookingId:int}/request-letter-template", async (int bookingId, ClaimsPrincipal principal, RequestLetterTemplateService requestLetters, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var document = await requestLetters.CreateForBookingAsync(bookingId, userId, ct);
            return document is null
                ? Results.NotFound(new { message = "Organization / department booking not found." })
                : Results.File(document, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", $"Organization-Department-Request-Letter-BK-{bookingId:D5}.docx");
        });
        bookings.MapGet("/{bookingId:int}/pdf", GetApprovedBookingPdfAsync);
        bookings.MapGet("/{bookingId:int}/receipt.pdf", GetVerifiedDepositReceiptPdfAsync);

        var admin = endpoints.MapGroup("/api/operator").WithTags("Admin Booking Operations")
            .RequireAuthorization(policy => policy.RequireRole("Admin"));
        admin.MapGet("/bookings", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Bookings.AsNoTracking()
            .OrderBy(booking => booking.DateSubmitted)
            .Select(booking => new
            {
                booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId,
                booking.TotalFeeAmount, booking.DepositRequiredAmount,
                depositPayment = db.Payments.Where(payment => payment.BookingId == booking.BookingId && payment.PaymentType == "Deposit")
                    .OrderByDescending(payment => payment.PaymentId)
                    .Select(payment => new { payment.PaymentId, payment.AmountDue, payment.PaymentStatus, payment.PaymentMethod, payment.ReceiptNumber, payment.SubmittedAt, payment.Remarks, receiptProofAvailable = payment.ReceiptProofPath != null }).FirstOrDefault(),
                balancePayment = db.Payments.Where(payment => payment.BookingId == booking.BookingId && payment.PaymentType == "Balance")
                    .OrderByDescending(payment => payment.PaymentId)
                    .Select(payment => new { payment.PaymentId, payment.AmountDue, payment.PaymentStatus, payment.ReceiptNumber }).FirstOrDefault(),
                refundPayment = db.Payments.Where(payment => payment.BookingId == booking.BookingId && payment.PaymentType == "Refund")
                    .OrderByDescending(payment => payment.PaymentId)
                    .Select(payment => new { payment.PaymentId, payment.AmountDue, payment.PaymentStatus, payment.ReceiptNumber }).FirstOrDefault(),
                organizationName = booking.OrganizationId == null ? null : db.Organizations.Where(o => o.OrganizationId == booking.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault(),
                organizationDepartment = booking.OrganizationDepartment ?? (booking.OrganizationId == null ? null : db.Organizations.Where(o => o.OrganizationId == booking.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault()),
                booking.Purpose, booking.NumberOfAttendees, booking.BookingStatus, booking.DateSubmitted,
                requiresAfterHoursApproval = db.BookingStatusHistory.Any(history => history.BookingId == booking.BookingId && history.Note != null && history.Note.Contains("After-hours schedule requested")),
                requesterCorrectionResponse = db.BookingStatusHistory.Where(history => history.BookingId == booking.BookingId && history.NewStatus == "UnderReview" && history.Note != null && history.Note.StartsWith("Requester updated booking details and responded:"))
                    .OrderByDescending(history => history.ChangedAt).Select(history => history.Note).FirstOrDefault(),
                requester = booking.RequesterName, requesterEmail = booking.User.Email,
                requesterContactNumber = booking.RequesterContactNumber, requesterAddress = booking.RequesterAddress,
                equipment = (from request in db.EquipmentRequests
                    where request.BookingId == booking.BookingId
                    from detail in db.EquipmentRequestDetails
                    where detail.RequestId == request.RequestId
                    join item in db.Equipment on detail.EquipmentId equals item.EquipmentId
                    select new { equipmentName = item.EquipmentName, detail.QuantityRequested }).ToList(),
                schedules = booking.Schedules.OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime).Select(s => new
                {
                    s.ScheduleId, s.FacilityId, s.ScheduleDate, s.StartTime, s.EndTime,
                    rangePurpose = s.Remarks == "RangePurpose:Setup" ? "Setup" : "Event",
                    facilityName = s.Facility.FacilityName
                }).ToList(),
                schedule = booking.Schedules.OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime).Select(s => new
                {
                    s.ScheduleId, s.FacilityId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName, capacity = s.Facility.Capacity
                }).FirstOrDefault()
            }).ToListAsync(ct)));
        admin.MapPost("/bookings/{bookingId:int}/decision", DecideBookingAsync);
        admin.MapPost("/bookings/{bookingId:int}/cancel", CancelBookingAsync);
        admin.MapPost("/bookings/{bookingId:int}/complete", CompleteBookingAsync);
        admin.MapGet("/facilities", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Facilities.AsNoTracking()
            .OrderBy(f => f.FacilityName).Select(f => new { f.FacilityId, f.FacilityName, f.CampusName, f.BuildingOrArea, f.Capacity, f.FacilityStatus }).ToListAsync(ct)));
        admin.MapPut("/facilities/{gymId:int}/capacity", async (int gymId, UpdateFacilityCapacityRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            if (request.Capacity is < 1 or > 1000) return Results.ValidationProblem(new Dictionary<string, string[]> { ["capacity"] = ["Capacity must be between 1 and 1,000 attendees."] });
            var facility = await db.Facilities.SingleOrDefaultAsync(x => x.FacilityId == gymId && x.FacilityStatus == "Active", ct);
            if (facility is null) return Results.NotFound(new { message = "Active gym record not found." });
            var previous = facility.Capacity;
            facility.Capacity = request.Capacity;
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "FacilityCapacityChanged", EntityName = "Facility", RecordId = gymId, ActionDescription = $"Changed gym attendee capacity from {previous} to {facility.Capacity}." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { facility.FacilityId, facility.Capacity });
        });
        admin.MapGet("/facilities/{gymId:int}/operating-hours", async (int gymId, KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.FacilityOperatingHours.AsNoTracking()
            .Where(x => x.FacilityId == gymId).OrderBy(x => x.DayOfWeek).Select(x => new { x.OperatingHoursId, x.FacilityId, x.DayOfWeek, x.OpeningTime, x.ClosingTime, x.IsActive, x.EffectiveFrom, x.EffectiveTo }).ToListAsync(ct)));
        admin.MapPost("/facilities/{gymId:int}/operating-hours", async (int gymId, OperatingHoursRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            if (!await db.Facilities.AnyAsync(x => x.FacilityId == gymId && x.FacilityStatus == "Active", ct)) return Results.NotFound(new { message = "Active gym record not found." });
            if (request.ClosingTime <= request.OpeningTime) return Results.ValidationProblem(new Dictionary<string, string[]> { ["closingTime"] = ["Closing time must be later than opening time."] });
            var sameDayHours = await db.FacilityOperatingHours.AsNoTracking().Where(x => x.FacilityId == gymId && x.DayOfWeek == request.DayOfWeek && x.IsActive
                && (!request.EffectiveTo.HasValue || !x.EffectiveFrom.HasValue || x.EffectiveFrom <= request.EffectiveTo)
                && (!x.EffectiveTo.HasValue || !request.EffectiveFrom.HasValue || x.EffectiveTo >= request.EffectiveFrom)
                && x.OpeningTime < request.ClosingTime && x.ClosingTime > request.OpeningTime).AnyAsync(ct);
            if (sameDayHours) return Results.Conflict(new { message = "These hours overlap an existing active interval for that day. Edit or remove the existing interval first." });
            var row = new FacilityOperatingHoursRecord { FacilityId = gymId, DayOfWeek = request.DayOfWeek, OpeningTime = request.OpeningTime, ClosingTime = request.ClosingTime, IsActive = request.IsActive, EffectiveFrom = request.EffectiveFrom, EffectiveTo = request.EffectiveTo };
            db.FacilityOperatingHours.Add(row);
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "OperatingHoursAdded", EntityName = "FacilityOperatingHours", RecordId = gymId, ActionDescription = $"Added {request.DayOfWeek} operating hours for gym #{gymId}: {request.OpeningTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{request.ClosingTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}." });
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/operator/facilities/{gymId}/operating-hours", new { row.OperatingHoursId });
        });
        admin.MapPut("/facilities/{gymId:int}/operating-hours/{operatingHoursId:int}", async (int gymId, int operatingHoursId, OperatingHoursRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            if (request.ClosingTime <= request.OpeningTime) return Results.ValidationProblem(new Dictionary<string, string[]> { ["closingTime"] = ["Closing time must be later than opening time."] });
            var row = await db.FacilityOperatingHours.SingleOrDefaultAsync(x => x.FacilityId == gymId && x.OperatingHoursId == operatingHoursId, ct);
            if (row is null) return Results.NotFound(new { message = "Operating hours were not found." });
            var overlaps = await db.FacilityOperatingHours.AnyAsync(x => x.FacilityId == gymId && x.OperatingHoursId != operatingHoursId
                && x.DayOfWeek == request.DayOfWeek && x.IsActive
                && (!request.EffectiveTo.HasValue || !x.EffectiveFrom.HasValue || x.EffectiveFrom <= request.EffectiveTo)
                && (!x.EffectiveTo.HasValue || !request.EffectiveFrom.HasValue || x.EffectiveTo >= request.EffectiveFrom)
                && x.OpeningTime < request.ClosingTime && x.ClosingTime > request.OpeningTime, ct);
            if (overlaps) return Results.Conflict(new { message = "These hours overlap another active interval for that day." });
            row.DayOfWeek = request.DayOfWeek;
            row.OpeningTime = request.OpeningTime;
            row.ClosingTime = request.ClosingTime;
            row.IsActive = request.IsActive;
            row.EffectiveFrom = request.EffectiveFrom;
            row.EffectiveTo = request.EffectiveTo;
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "OperatingHoursChanged", EntityName = "FacilityOperatingHours", RecordId = gymId, ActionDescription = $"Changed {request.DayOfWeek} operating hours for gym #{gymId}: {request.OpeningTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{request.ClosingTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}." });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { row.OperatingHoursId, row.FacilityId, row.DayOfWeek, row.OpeningTime, row.ClosingTime, row.IsActive });
        });
        admin.MapDelete("/facilities/{gymId:int}/operating-hours/{operatingHoursId:int}", async (int gymId, int operatingHoursId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var row = await db.FacilityOperatingHours.SingleOrDefaultAsync(x => x.FacilityId == gymId && x.OperatingHoursId == operatingHoursId, ct);
            if (row is null) return Results.NotFound();
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "OperatingHoursRemoved", EntityName = "FacilityOperatingHours", RecordId = gymId, ActionDescription = $"Removed weekly-hours record #{operatingHoursId} for gym #{gymId}." });
            db.FacilityOperatingHours.Remove(row);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).WithDescription("gymId is the ID of KALAMPUSAN Gym in dbo.Facility; operatingHoursId identifies a weekly opening-hours row. Neither ID is an equipment ID.");
        admin.MapGet("/facilities/{gymId:int}/blocks", async (int gymId, KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.MaintenanceBlocks.AsNoTracking()
            .Where(x => x.FacilityId == gymId && x.IsCalendarBlock && x.MaintenanceStatus != "Cancelled" && x.MaintenanceStatus != "Completed")
            .OrderBy(x => x.ScheduledStartAt).Select(x => new { x.MaintenanceId, x.ScheduledStartAt, x.ScheduledEndAt, x.PublicReason, x.PublicDescription, x.MaintenanceStatus }).ToListAsync(ct)));
        admin.MapPost("/facilities/{gymId:int}/blocks", async (int gymId, FacilityBlockRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var publicReason = request.PublicReason.Trim();
            var publicDescription = request.PublicDescription?.Trim();
            if (publicReason.Length < 2)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["publicReason"] = ["Enter a reason with at least 2 non-space characters."] });
            if (request.EndTime <= request.StartTime) return Results.ValidationProblem(new Dictionary<string, string[]> { ["endTime"] = ["End time must be later than start time."] });
            if (request.ScheduleDate < DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8))) return Results.ValidationProblem(new Dictionary<string, string[]> { ["scheduleDate"] = ["Choose today or a future date."] });
            if (!await db.Facilities.AnyAsync(x => x.FacilityId == gymId && x.FacilityStatus == "Active", ct)) return Results.NotFound(new { message = "Active gym record not found." });
            var categoryId = await db.MaintenanceCategories.Where(x => x.CategoryName == "Facility Block" && x.CategoryStatus == "Active").Select(x => (int?)x.CategoryId).SingleOrDefaultAsync(ct);
            if (categoryId is null) return Results.Problem("The Facility Block maintenance category is missing. Check that the final database seed ran.", statusCode: 409);
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var requestedStart = request.ScheduleDate.ToDateTime(request.StartTime);
            var requestedEnd = request.ScheduleDate.ToDateTime(request.EndTime);
            var bookingConflict = await db.BookingSchedules.AsNoTracking()
                .Where(schedule => schedule.FacilityId == gymId && schedule.ScheduleDate == request.ScheduleDate
                    && BlockingBookingStatuses.Contains(schedule.Booking.BookingStatus))
                .Select(schedule => new { schedule.Booking.BookingTitle, schedule.StartTime, schedule.EndTime })
                .FirstOrDefaultAsync(ct);
            if (bookingConflict is not null)
                return Results.Conflict(new { message = $"Cannot block this date because '{bookingConflict.BookingTitle}' already has an active booking from {bookingConflict.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)} to {bookingConflict.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}." });
            var blockConflict = await db.MaintenanceBlocks.AsNoTracking()
                .Where(existing => existing.FacilityId == gymId && existing.IsCalendarBlock
                    && existing.MaintenanceStatus != "Cancelled" && existing.MaintenanceStatus != "Completed"
                    && existing.ScheduledStartAt < requestedEnd && existing.ScheduledEndAt > requestedStart)
                .Select(existing => existing.PublicReason)
                .FirstOrDefaultAsync(ct);
            if (blockConflict is not null)
                return Results.Conflict(new { message = $"This overlaps an active calendar block: {blockConflict}." });
            var block = new MaintenanceBlockRecord
            {
                CategoryId = categoryId.Value, FacilityId = gymId, ReportedByUserId = adminId,
                MaintenanceTitle = publicReason, Description = publicDescription ?? publicReason,
                Priority = "Medium", MaintenanceStatus = "Blocked", DateReported = DateTime.UtcNow,
                ScheduledStartAt = request.ScheduleDate.ToDateTime(request.StartTime), ScheduledEndAt = request.ScheduleDate.ToDateTime(request.EndTime),
                IsCalendarBlock = true, PublicReason = publicReason, PublicDescription = string.IsNullOrWhiteSpace(publicDescription) ? null : publicDescription
            };
            db.MaintenanceBlocks.Add(block);
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "CalendarBlockCreated", EntityName = "Maintenance", ActionDescription = $"Blocked gym #{gymId} on {request.ScheduleDate:yyyy-MM-dd} from {request.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)} to {request.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)} for: {publicReason}." });
            await db.SaveChangesAsync(ct);
            var affectedUsers = await db.Users.Where(x => x.AccountStatus == AccountStates.Active).Select(x => x.UserId).ToListAsync(ct);
            foreach (var recipientId in affectedUsers)
                db.Notifications.Add(new NotificationRecord { UserId = recipientId, NotificationTitle = "Gym schedule blocked", NotificationMessage = $"{publicReason} · {request.ScheduleDate:MMM d, yyyy}, {request.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{request.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}{(string.IsNullOrWhiteSpace(publicDescription) ? "" : $". {publicDescription}")}", NotificationType = "ScheduleBlock", RelatedEntityType = "Maintenance", RelatedEntityId = block.MaintenanceId, DateCreated = DateTime.UtcNow });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/operator/facilities/{gymId}/blocks", new { block.MaintenanceId, block.ScheduledStartAt, block.ScheduledEndAt, block.PublicReason, block.PublicDescription, block.MaintenanceStatus });
        });
        admin.MapDelete("/facilities/{gymId:int}/blocks/{blockId:int}", async (int gymId, int blockId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var block = await db.MaintenanceBlocks.SingleOrDefaultAsync(x => x.FacilityId == gymId && x.MaintenanceId == blockId && x.IsCalendarBlock, ct);
            if (block is null) return Results.NotFound();
            if (block.MaintenanceStatus is "Completed" or "Cancelled") return Results.Conflict(new { message = "This calendar block is already closed." });
            block.MaintenanceStatus = "Cancelled";
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "CalendarBlockCancelled", EntityName = "Maintenance", RecordId = blockId, ActionDescription = $"Cancelled calendar block '{block.PublicReason}' for gym #{gymId}." });
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        }).WithDescription("gymId is the ID of KALAMPUSAN Gym in dbo.Facility; blockId is the ID of the calendar block in dbo.Maintenance. This marks the block cancelled and does not delete equipment.");

        var operations = endpoints.MapGroup("/api/operator/operations").WithTags("Operator Operations")
            .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));
        operations.MapGet("/calendar", async (DateOnly? startDate, DateOnly? endDate, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (startDate is null || endDate is null || endDate < startDate || endDate.Value.DayNumber - startDate.Value.DayNumber > 62)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["dateRange"] = ["Choose a calendar range of up to 63 days."] });

            var visibleStatuses = new[] { "Submitted", "UnderReview", "NeedsCorrection", "Approved", "AwaitingDeposit", "Confirmed", "Ready", "Completed" };
            var bookingsForCalendar = await (from schedule in db.BookingSchedules.AsNoTracking()
                join booking in db.Bookings.AsNoTracking() on schedule.BookingId equals booking.BookingId
                join facility in db.Facilities.AsNoTracking() on schedule.FacilityId equals facility.FacilityId
                where schedule.ScheduleDate >= startDate.Value && schedule.ScheduleDate <= endDate.Value
                    && visibleStatuses.Contains(booking.BookingStatus)
                select new { schedule.ScheduleId, schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, schedule.Remarks, booking.BookingTitle, booking.BookingStatus, facility.FacilityName })
                .ToListAsync(ct);

            var calendarBookings = bookingsForCalendar.Select(item => new CalendarEventResponse(
                $"booking-{item.ScheduleId}", item.ScheduleDate.ToString("yyyy-MM-dd"), item.BookingTitle,
                item.BookingStatus == "Completed" ? "completed" : item.BookingStatus is "Confirmed" or "Ready" ? "approved" : "pending",
                $"{item.FacilityName} · {item.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{item.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}", item.BookingStatus,
                item.Remarks == "RangePurpose:Setup"));

            var blocks = await (from block in db.MaintenanceBlocks.AsNoTracking()
                join facility in db.Facilities.AsNoTracking() on block.FacilityId equals (int?)facility.FacilityId
                where block.IsCalendarBlock && block.FacilityId.HasValue
                    && block.MaintenanceStatus != "Cancelled" && block.MaintenanceStatus != "Completed"
                    && block.ScheduledStartAt.HasValue && block.ScheduledEndAt.HasValue
                    && block.ScheduledStartAt.Value.Date <= endDate.Value.ToDateTime(TimeOnly.MaxValue)
                    && block.ScheduledEndAt.Value.Date >= startDate.Value.ToDateTime(TimeOnly.MinValue)
                select new { block.MaintenanceId, block.ScheduledStartAt, block.ScheduledEndAt, block.PublicReason, block.PublicDescription, block.MaintenanceStatus, facility.FacilityName })
                .ToListAsync(ct);
            var calendarBlocks = blocks.Select(item => new CalendarEventResponse(
                $"block-{item.MaintenanceId}", DateOnly.FromDateTime(item.ScheduledStartAt!.Value).ToString("yyyy-MM-dd"),
                item.PublicReason, "blocked",
                $"{item.FacilityName} · {TimeOnly.FromDateTime(item.ScheduledStartAt.Value).ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{TimeOnly.FromDateTime(item.ScheduledEndAt!.Value).ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}{(string.IsNullOrWhiteSpace(item.PublicDescription) ? "" : $" · {item.PublicDescription}")}",
                item.MaintenanceStatus, false));

            return Results.Ok(calendarBookings.Concat(calendarBlocks).OrderBy(item => item.Date).ThenBy(item => item.Title).ToArray());
        });
        operations.MapGet("/bookings", async (bool? includePending, bool? includeCompleted, KalampusanDbContext db, CancellationToken ct) =>
        {
            var bookings = await db.Bookings.AsNoTracking()
                .Where(b => b.BookingStatus == "Confirmed" || b.BookingStatus == "Ready"
                    || (includePending == true && (b.BookingStatus == "Submitted" || b.BookingStatus == "UnderReview" || b.BookingStatus == "NeedsCorrection"))
                    || (includeCompleted == true && b.BookingStatus == "Completed"))
                .OrderByDescending(b => b.DateSubmitted).Select(b => new
                {
                    b.BookingId, b.BookingTitle, b.BookingFor, b.OrganizationDepartment, b.Purpose, b.NumberOfAttendees, b.BookingStatus, b.DateSubmitted,
                    schedule = b.Schedules.OrderBy(s => s.ScheduleDate).Select(s => new { s.ScheduleId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName, capacity = s.Facility.Capacity }).FirstOrDefault(),
                    schedules = b.Schedules.OrderBy(s => s.ScheduleDate).Select(s => new { s.ScheduleId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName, capacity = s.Facility.Capacity }).ToList()
                }).ToListAsync(ct);
            var bookingIds = bookings.Select(b => b.BookingId).ToArray();
            var equipment = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
                join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
                join item in db.Equipment.AsNoTracking() on detail.EquipmentId equals item.EquipmentId
                where bookingIds.Contains(request.BookingId)
                select new { request.BookingId, request.Remarks, item.EquipmentName, detail.QuantityRequested })
                .ToListAsync(ct);
            return Results.Ok(bookings.Select(booking => new
            {
                booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationDepartment, booking.Purpose,
                booking.NumberOfAttendees, booking.BookingStatus, booking.DateSubmitted, booking.schedule, booking.schedules,
                facilityAndEquipmentNotes = equipment.FirstOrDefault(item => item.BookingId == booking.BookingId)?.Remarks,
                requestedEquipment = equipment.Where(item => item.BookingId == booking.BookingId)
                    .Select(item => new { item.EquipmentName, item.QuantityRequested }).ToList()
            }).ToList());
        });
        operations.MapGet("/facilities", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Facilities.AsNoTracking()
            .OrderBy(facility => facility.CampusName).ThenBy(facility => facility.FacilityName)
            .Select(facility => new { facility.FacilityId, facility.FacilityName, facility.CampusName, facility.BuildingOrArea, facility.Description, facility.Capacity, facility.FacilityStatus })
            .ToListAsync(ct)));
        operations.MapGet("/facilities/{facilityId:int}/schedules", async (int facilityId, KalampusanDbContext db, CancellationToken ct) =>
        {
            var facilityExists = await db.Facilities.AsNoTracking().AnyAsync(facility => facility.FacilityId == facilityId, ct);
            if (!facilityExists) return Results.NotFound(new { message = "Facility not found." });
            var schedules = await db.BookingSchedules.AsNoTracking()
                .Where(schedule => schedule.FacilityId == facilityId && schedule.Booking.BookingStatus != "Rejected" && schedule.Booking.BookingStatus != "Cancelled")
                .OrderBy(schedule => schedule.ScheduleDate).ThenBy(schedule => schedule.StartTime)
                .Select(schedule => new
                {
                    schedule.ScheduleId, date = schedule.ScheduleDate, schedule.StartTime, schedule.EndTime,
                    title = schedule.Booking.BookingTitle,
                    availabilityStatus = schedule.Booking.BookingStatus == "Confirmed" || schedule.Booking.BookingStatus == "Ready" ? "Booked" : "Pending",
                    bookingStatus = schedule.Booking.BookingStatus
                }).ToListAsync(ct);
            return Results.Ok(schedules);
        });
        operations.MapGet("/calendar-blocks", async (DateOnly? startDate, DateOnly? endDate, KalampusanDbContext db, CancellationToken ct) =>
        {
            var start = (startDate ?? DateOnly.FromDateTime(DateTime.UtcNow)).ToDateTime(TimeOnly.MinValue);
            var end = (endDate ?? startDate ?? DateOnly.FromDateTime(DateTime.UtcNow)).ToDateTime(TimeOnly.MaxValue);
            if (end < start) return Results.ValidationProblem(new Dictionary<string, string[]> { ["endDate"] = ["End date must be on or after the start date."] });
            var blocks = await (from block in db.MaintenanceBlocks.AsNoTracking()
                join facility in db.Facilities.AsNoTracking() on block.FacilityId equals (int?)facility.FacilityId
                where block.IsCalendarBlock && block.FacilityId.HasValue
                    && block.MaintenanceStatus != "Cancelled" && block.MaintenanceStatus != "Completed"
                    && block.ScheduledStartAt.HasValue && block.ScheduledEndAt.HasValue
                    && block.ScheduledStartAt.Value <= end && block.ScheduledEndAt.Value >= start
                orderby block.ScheduledStartAt
                select new { block.MaintenanceId, block.FacilityId, facility.FacilityName, block.PublicReason, block.PublicDescription, block.ScheduledStartAt, block.ScheduledEndAt, block.MaintenanceStatus })
                .ToListAsync(ct);
            return Results.Ok(blocks);
        });
        operations.MapGet("/equipment", async (KalampusanDbContext db, CancellationToken ct) =>
        {
            var inventory = await db.Equipment.AsNoTracking().OrderBy(x => x.EquipmentName)
                .Select(x => new { x.EquipmentId, x.EquipmentName, x.Description, totalQuantity = x.TotalQuantity, x.Condition, x.EquipmentStatus })
                .ToListAsync(ct);
            var requests = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
                join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
                join booking in db.Bookings.AsNoTracking() on request.BookingId equals booking.BookingId
                join equipment in db.Equipment.AsNoTracking() on detail.EquipmentId equals equipment.EquipmentId
                where request.RequestStatus != "Cancelled"
                select new { request.RequestId, request.RequestStatus, booking.BookingId, booking.BookingTitle, booking.BookingStatus, accountType = booking.User.AccountType,
                    ScheduleDate = db.BookingSchedules.Where(schedule => schedule.BookingId == booking.BookingId).OrderBy(schedule => schedule.ScheduleDate).Select(schedule => schedule.ScheduleDate).FirstOrDefault(),
                    detail.RequestDetailId, equipment.EquipmentName, quantityRequested = detail.QuantityRequested, detail.QuantityApproved,
                    detail.QuantityIssued, detail.QuantityReturned, detail.ReturnCondition, detail.DamageChargeAmount, detail.Remarks })
                .OrderBy(x => x.ScheduleDate).ThenBy(x => x.BookingTitle).ToListAsync(ct);
            return Results.Ok(new { inventory, requests = requests.Select(x => new { x.RequestId, x.RequestStatus, x.BookingId, x.BookingTitle, x.BookingStatus, x.accountType, date = x.ScheduleDate, x.RequestDetailId, x.EquipmentName, x.quantityRequested, x.QuantityApproved, x.QuantityIssued, x.QuantityReturned, x.ReturnCondition, x.DamageChargeAmount, x.Remarks }) });
        });
        operations.MapPost("/equipment", async (CreateEquipmentRequest request, KalampusanDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            var equipmentName = request.EquipmentName.Trim();
            if (string.IsNullOrWhiteSpace(equipmentName))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipmentName"] = ["Enter an equipment name."] });
            if (request.EquipmentStatus is not ("Active" or "Inactive" or "Unavailable"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipmentStatus"] = ["Choose Active, Inactive, or Unavailable."] });
            if (await db.Equipment.AnyAsync(item => item.EquipmentName == equipmentName, ct))
                return Results.Conflict(new { message = "An equipment item with this name already exists." });
            var equipment = new EquipmentRecord
            {
                EquipmentName = equipmentName,
                Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim(),
                TotalQuantity = request.TotalQuantity,
                Condition = string.IsNullOrWhiteSpace(request.Condition) ? null : request.Condition.Trim(),
                EquipmentStatus = request.EquipmentStatus,
                DateAdded = DateTime.UtcNow
            };
            db.Equipment.Add(equipment);
            await db.SaveChangesAsync(ct);
            return Results.Created("/api/operator/operations/equipment", new { equipment.EquipmentId, equipment.EquipmentName, equipment.Description, totalQuantity = equipment.TotalQuantity, equipment.Condition, equipment.EquipmentStatus });
        });
        operations.MapPut("/equipment/{equipmentId:int}", async (int equipmentId, UpdateEquipmentRequest request, KalampusanDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            var equipment = await db.Equipment.SingleOrDefaultAsync(item => item.EquipmentId == equipmentId, ct);
            if (equipment is null) return Results.NotFound(new { message = "Equipment item not found." });
            var equipmentName = request.EquipmentName.Trim();
            if (string.IsNullOrWhiteSpace(equipmentName))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipmentName"] = ["Enter an equipment name."] });
            if (request.EquipmentStatus is not ("Active" or "Inactive" or "Unavailable"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipmentStatus"] = ["Choose Active, Inactive, or Unavailable."] });
            if (await db.Equipment.AnyAsync(item => item.EquipmentId != equipmentId && item.EquipmentName == equipmentName, ct))
                return Results.Conflict(new { message = "An equipment item with this name already exists." });
            equipment.EquipmentName = equipmentName;
            equipment.Description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
            equipment.TotalQuantity = request.TotalQuantity;
            equipment.Condition = string.IsNullOrWhiteSpace(request.Condition) ? null : request.Condition.Trim();
            equipment.EquipmentStatus = request.EquipmentStatus;
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { equipment.EquipmentId, equipment.EquipmentName, equipment.Description, totalQuantity = equipment.TotalQuantity, equipment.Condition, equipment.EquipmentStatus });
        });
        operations.MapPut("/equipment/requests/{requestId:int}", UpdateEquipmentFulfillmentAsync);
        operations.MapGet("/maintenance", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
            var tasks = await (from task in db.MaintenanceBlocks.AsNoTracking()
                join category in db.MaintenanceCategories.AsNoTracking() on task.CategoryId equals category.CategoryId
                join facility in db.Facilities.AsNoTracking() on task.FacilityId equals facility.FacilityId into facilities
                from facility in facilities.DefaultIfEmpty()
                where !task.IsCalendarBlock && task.AssignedToUserId == operatorId
                orderby task.ScheduledStartAt, task.DateReported descending
                select new { task.MaintenanceId, task.MaintenanceTitle, task.Description, task.Priority, task.MaintenanceStatus, task.ScheduledStartAt, task.ScheduledEndAt, task.DateReported, task.Remarks, task.BookingId, bookingTitle = task.BookingId == null ? null : db.Bookings.Where(booking => booking.BookingId == task.BookingId).Select(booking => booking.BookingTitle).FirstOrDefault(), category = category.CategoryName, facilityName = facility == null ? null : facility.FacilityName })
                .ToListAsync(ct);
            var taskIds = tasks.Select(task => task.MaintenanceId).ToArray();
            var checklist = await db.MaintenanceChecklistItems.AsNoTracking().Where(item => taskIds.Contains(item.MaintenanceId))
                .OrderBy(item => item.SortOrder).Select(item => new { item.MaintenanceChecklistItemId, item.MaintenanceId, item.ItemText, item.SortOrder, item.IsCompleted, item.CompletedAt }).ToListAsync(ct);
            var checklistByTask = checklist.GroupBy(item => item.MaintenanceId).ToDictionary(group => group.Key, group => group.ToArray());
            return Results.Ok(tasks.Select(task => new { task.MaintenanceId, task.MaintenanceTitle, task.Description, task.Priority, task.MaintenanceStatus, task.ScheduledStartAt, task.ScheduledEndAt, task.DateReported, task.Remarks, task.BookingId, task.bookingTitle, task.category, task.facilityName, checklistItems = checklistByTask.GetValueOrDefault(task.MaintenanceId) ?? [] }));
        });
        operations.MapPut("/maintenance/{maintenanceId:int}/checklist/{itemId:int}", async (int maintenanceId, int itemId, UpdateMaintenanceChecklistItemRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
            var task = await db.MaintenanceBlocks.SingleOrDefaultAsync(item => item.MaintenanceId == maintenanceId && item.AssignedToUserId == operatorId && !item.IsCalendarBlock, ct);
            if (task is null) return Results.NotFound(new { message = "Assigned maintenance task not found." });
            if (task.MaintenanceStatus is "Cancelled" or "Completed") return Results.Conflict(new { message = "This maintenance task is already closed." });
            var checklistItem = await db.MaintenanceChecklistItems.SingleOrDefaultAsync(item => item.MaintenanceChecklistItemId == itemId && item.MaintenanceId == maintenanceId, ct);
            if (checklistItem is null) return Results.NotFound(new { message = "Checklist item not found." });
            if (checklistItem.IsCompleted == request.IsCompleted)
                return Results.Ok(new { checklistItem.MaintenanceChecklistItemId, checklistItem.IsCompleted, checklistItem.CompletedAt });
            var now = DateTime.UtcNow;
            checklistItem.IsCompleted = request.IsCompleted;
            checklistItem.CompletedByUserId = request.IsCompleted ? operatorId : null;
            checklistItem.CompletedAt = request.IsCompleted ? now : null;
            if (request.IsCompleted && task.MaintenanceStatus == "Assigned") task.MaintenanceStatus = "InProgress";
            db.AuditLogs.Add(new AuditLogRecord { UserId = operatorId, ActionType = request.IsCompleted ? "MaintenanceChecklistItemCompleted" : "MaintenanceChecklistItemReopened", EntityName = "Maintenance", RecordId = maintenanceId, ActionDescription = $"{(request.IsCompleted ? "Completed" : "Reopened")} checklist item '{checklistItem.ItemText}' for '{task.MaintenanceTitle}'.", ActionDate = now });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { checklistItem.MaintenanceChecklistItemId, checklistItem.IsCompleted, checklistItem.CompletedAt, task.MaintenanceStatus });
        });
        operations.MapPut("/maintenance/{maintenanceId:int}/status", async (int maintenanceId, UpdateOperatorMaintenanceStatusRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
            if (request.Status is not ("InProgress" or "Completed")) return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Choose InProgress or Completed."] });
            var task = await db.MaintenanceBlocks.SingleOrDefaultAsync(x => x.MaintenanceId == maintenanceId && x.AssignedToUserId == operatorId && !x.IsCalendarBlock, ct);
            if (task is null) return Results.NotFound(new { message = "Assigned maintenance task not found." });
            if (task.MaintenanceStatus is "Cancelled" or "Completed") return Results.Conflict(new { message = "This maintenance task is already closed." });
            if (request.Status == "Completed" && await db.MaintenanceChecklistItems.AnyAsync(item => item.MaintenanceId == maintenanceId && !item.IsCompleted, ct))
                return Results.Conflict(new { message = "Complete every assigned checklist item before closing this maintenance task." });
            var previous = task.MaintenanceStatus;
            task.MaintenanceStatus = request.Status;
            task.CompletionDate = request.Status == "Completed" ? DateTime.UtcNow : null;
            var now = DateTime.UtcNow;
            db.AuditLogs.Add(new AuditLogRecord { UserId = operatorId, ActionType = "OperatorMaintenanceStatusChanged", EntityName = "Maintenance", RecordId = maintenanceId, ActionDescription = $"Assigned task '{task.MaintenanceTitle}' changed from {previous} to {request.Status}." , ActionDate = now });
            var adminIds = await db.Users.Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin").Select(user => user.UserId).ToListAsync(ct);
            foreach (var adminId in adminIds)
                db.Notifications.Add(new NotificationRecord { UserId = adminId, NotificationTitle = request.Status == "Completed" ? "Operator completed assigned work" : "Operator started assigned work", NotificationMessage = $"{task.MaintenanceTitle} was marked {request.Status} by an Operator.", NotificationType = "Maintenance", RelatedEntityType = "Maintenance", RelatedEntityId = maintenanceId, DateCreated = now });
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { task.MaintenanceId, task.MaintenanceStatus, task.CompletionDate });
        });
        return endpoints;
    }

    private static async Task<IResult> GetApprovedBookingPdfAsync(int bookingId, ClaimsPrincipal principal, KalampusanDbContext db, BookingDocumentService documents, CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        var booking = await db.Bookings.AsNoTracking()
            .SingleOrDefaultAsync(item => item.BookingId == bookingId && item.UserId == userId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking not found." });
        if (booking.BookingStatus is not ("Confirmed" or "Ready" or "Completed")) return Results.Conflict(new { message = "The approved booking document is available after the booking is confirmed." });
        var content = await documents.CreateApprovedPdfAsync(bookingId, ct);
        return Results.File(content, "application/pdf", $"Kalampusan-Booking-{bookingId}.pdf");
    }

    private static async Task<IResult> GetVerifiedDepositReceiptPdfAsync(int bookingId, ClaimsPrincipal principal, KalampusanDbContext db, BookingDocumentService documents, CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        var ownsBooking = await db.Bookings.AsNoTracking().AnyAsync(item => item.BookingId == bookingId && item.UserId == userId, ct);
        if (!ownsBooking) return Results.NotFound(new { message = "Booking not found." });
        var verified = await db.Payments.AsNoTracking().AnyAsync(item => item.BookingId == bookingId && item.PaymentType == "Deposit" && item.PaymentStatus == "Verified", ct);
        if (!verified) return Results.Conflict(new { message = "The payment receipt is available after the deposit has been verified." });
        var content = await documents.CreateVerifiedDepositReceiptAsync(bookingId, ct);
        return Results.File(content, "application/pdf", $"Kalampusan-Receipt-BK-{bookingId:D5}.pdf");
    }

    private static async Task<IResult> CreateDraftRequestLetterAsync(RequestLetterTemplateDraftRequest request, ClaimsPrincipal principal, KalampusanDbContext db, RequestLetterTemplateService requestLetters, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        var user = await db.Users.AsNoTracking().SingleOrDefaultAsync(item => item.UserId == userId && item.AccountStatus == AccountStates.Active, ct);
        if (user is null) return Results.Unauthorized();
        if (user.AccountType is not ("Student" or "FacultyStaff")) return Results.Forbid();
        if (user.AccountType == "Student")
        {
            if (request.OrganizationId is null) return Results.Forbid();
            var membershipAllowed = await db.OrganizationMemberships.AnyAsync(membership => membership.StudentUserId == userId
                && membership.OrganizationId == request.OrganizationId && membership.Status == OrganizationMembershipStates.Active
                && (membership.RequestedRole == "President" || membership.RequestedRole == "Vice President")
                && membership.Organization.Adviser != null && membership.Organization.Adviser.Role.Name == "Member"
                && membership.Organization.Adviser.AccountType == "FacultyStaff" && membership.Organization.Adviser.AccountStatus == AccountStates.Active, ct);
            if (!membershipAllowed) return Results.Forbid();
        }
        else if (request.OrganizationId is int organizationId
            && !await db.Organizations.AnyAsync(organization => organization.OrganizationId == organizationId && organization.OrganizationStatus == "Active", ct))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationId"] = ["Choose an active organization or leave this blank for a department name."] });

        try
        {
            var document = await requestLetters.CreateDraftAsync(request, user.Email, ct);
            return Results.File(document, "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Organization-Department-Request-Letter.docx");
        }
        catch (InvalidDataException exception)
        {
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["request"] = [exception.Message] });
        }
    }

    private static async Task<IResult> CreateBookingAsync(CreateBookingRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        if (!request.DisclosureAccepted) return Results.ValidationProblem(new Dictionary<string, string[]> { ["disclosureAccepted"] = ["Accept the facility disclosure before submitting."] });
        if (!await db.Users.AnyAsync(u => u.UserId == userId && u.AccountStatus == AccountStates.Active, ct)) return Results.Unauthorized();
        var requestedSchedules = request.Schedules.OrderBy(x => x.ScheduleDate).ThenBy(x => x.StartTime).ToArray();
        var normalizedRanges = requestedSchedules.Select(range => range with { RangePurpose = NormalizeRangePurpose(range.RangePurpose) }).ToArray();
        if (normalizedRanges.Any(range => range.RangePurpose == "Invalid"))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Schedule purpose must be Event or Setup."] });
        if (normalizedRanges.Where(range => range.RangePurpose == "Event").Select(range => range.ScheduleDate).Distinct().Count() > 30
            || normalizedRanges.Where(range => range.RangePurpose == "Setup").GroupBy(range => range.ScheduleDate).Any(day => day.Count() > 1))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["A booking may include up to 30 event dates and one setup range per date."] });
        if (normalizedRanges.All(range => range.RangePurpose != "Event") || normalizedRanges.Where(range => range.RangePurpose == "Event").GroupBy(range => range.ScheduleDate).Any(day => day.Count() != 1))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Include exactly one event time range for every event date."] });
        if (requestedSchedules.Any(x => x.EndTime <= x.StartTime)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Each end time must be later than its start time."] });
        if (normalizedRanges.GroupBy(range => new { range.FacilityId, range.ScheduleDate }).Any(day => day.OrderBy(range => range.StartTime).Zip(day.OrderBy(range => range.StartTime).Skip(1), (left, right) => left.EndTime > right.StartTime).Any(overlap => overlap)))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Event and setup ranges for the same facility cannot overlap."] });
        var earliestStart = DateTime.SpecifyKind(DateTime.UtcNow.AddHours(56), DateTimeKind.Unspecified);
        if (requestedSchedules.Any(x => x.ScheduleDate.ToDateTime(x.StartTime) < earliestStart)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["The first requested use must begin at least 48 hours from now."] });
        var bookingFor = NormalizeBookingFor(request.BookingFor, out var error);
        if (error is not null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = [error] });

        var user = await db.Users.AsNoTracking().SingleAsync(u => u.UserId == userId, ct);
        if ((user.AccountType == "Outsider" && bookingFor != "Outsider") || (user.AccountType != "Outsider" && bookingFor == "Outsider"))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = ["The booking type must match your account type."] });
        if (bookingFor == "FacultyStaff" && user.AccountType != "FacultyStaff")
            return Results.Forbid();
        if (bookingFor == "Outsider" && normalizedRanges.Where(range => range.RangePurpose == "Event").Any(x => (x.EndTime.ToTimeSpan() - x.StartTime.ToTimeSpan()).TotalHours < 4))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Outsider bookings must be at least four hours per event day."] });
        if (bookingFor == "Organization")
        {
            if (request.OrganizationId is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationId"] = ["Select the organization for this booking."] });
            if (user.AccountType == "Student")
            {
                var membershipAllowed = await db.OrganizationMemberships.AnyAsync(m => m.StudentUserId == userId && m.OrganizationId == request.OrganizationId
                    && m.Status == OrganizationMembershipStates.Active && (m.RequestedRole == "President" || m.RequestedRole == "Vice President")
                    && m.Organization.Adviser != null && m.Organization.Adviser.Role.Name == "Member" && m.Organization.Adviser.AccountType == "FacultyStaff" && m.Organization.Adviser.AccountStatus == AccountStates.Active, ct);
                if (!membershipAllowed) return Results.Forbid();
            }
            else if (user.AccountType != "FacultyStaff") return Results.Forbid();
        }
        else if (request.OrganizationId is not null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationId"] = ["Only organization bookings can include an organization."] });

        var selectedEquipment = request.Equipment ?? [];
        if (selectedEquipment.GroupBy(x => x.EquipmentId).Any(g => g.Count() > 1)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipment"] = ["List each equipment item once."] });
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var facilityIds = requestedSchedules.Select(x => x.FacilityId).Distinct().ToArray();
        var facilities = await db.Facilities.Where(f => facilityIds.Contains(f.FacilityId) && f.FacilityStatus == "Active").ToListAsync(ct);
        if (facilities.Count != facilityIds.Length) return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["One of the selected facilities is unavailable."] });
        if (facilities.Any(f => request.NumberOfAttendees > f.Capacity)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["numberOfAttendees"] = ["The number of attendees exceeds the selected facility capacity."] });
        foreach (var range in requestedSchedules)
        {
            if (!await IsRangeOpenAsync(db, range, ct)) return Results.Conflict(new { message = $"{range.ScheduleDate:yyyy-MM-dd} {range.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{range.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)} is no longer available or is outside operating hours. Refresh and choose another time." });
        }

        var equipmentRows = new List<EquipmentRecord>();
        if (selectedEquipment.Count > 0)
        {
            var ids = selectedEquipment.Select(x => x.EquipmentId).Distinct().ToArray();
            equipmentRows = await db.Equipment.Where(x => ids.Contains(x.EquipmentId)).ToListAsync(ct);
            if (equipmentRows.Count != ids.Length || selectedEquipment.Any(selection => equipmentRows.SingleOrDefault(x => x.EquipmentId == selection.EquipmentId) is not { EquipmentStatus: "Active" } row || selection.QuantityRequested > row.TotalQuantity))
                return Results.Conflict(new { message = "One or more requested equipment quantities are no longer available." });

            foreach (var range in requestedSchedules)
            {
                var alreadyReserved = await (
                    from detail in db.EquipmentRequestDetails
                    join equipmentRequest in db.EquipmentRequests on detail.RequestId equals equipmentRequest.RequestId
                    join existingBooking in db.Bookings on equipmentRequest.BookingId equals existingBooking.BookingId
                    where ids.Contains(detail.EquipmentId)
                        && equipmentRequest.RequestStatus != "Cancelled"
                        && BlockingBookingStatuses.Contains(existingBooking.BookingStatus)
                        && db.BookingSchedules.Any(existingSchedule => existingSchedule.BookingId == existingBooking.BookingId
                            && existingSchedule.ScheduleDate == range.ScheduleDate
                            && existingSchedule.StartTime < range.EndTime
                            && existingSchedule.EndTime > range.StartTime)
                    group detail by detail.EquipmentId into grouped
                    select new { EquipmentId = grouped.Key, Quantity = grouped.Sum(item => item.QuantityRequested) }
                ).ToDictionaryAsync(item => item.EquipmentId, item => item.Quantity, ct);

                var unavailable = selectedEquipment.FirstOrDefault(selection =>
                {
                    var inventory = equipmentRows.Single(item => item.EquipmentId == selection.EquipmentId).TotalQuantity;
                    return alreadyReserved.GetValueOrDefault(selection.EquipmentId) + selection.QuantityRequested > inventory;
                });
                if (unavailable is not null)
                    return Results.Conflict(new { message = $"Requested equipment #{unavailable.EquipmentId} is already reserved for an overlapping schedule on {range.ScheduleDate:yyyy-MM-dd}. Reduce the quantity or choose another time." });
            }
        }
        var totalFee = CalculateBookingFee(bookingFor, normalizedRanges);
        var afterHours = await RequiresAfterHoursReviewAsync(db, requestedSchedules, ct);
        var now = DateTime.UtcNow;
        var booking = new BookingRecord
        {
            UserId = userId, OrganizationId = request.OrganizationId, BookingTitle = request.BookingTitle.Trim(), BookingFor = bookingFor,
            OrganizationDepartment = string.IsNullOrWhiteSpace(request.OrganizationDepartment) ? null : request.OrganizationDepartment.Trim(),
            RequesterName = request.RequesterName.Trim(), RequesterContactNumber = request.RequesterContactNumber.Trim(), RequesterAddress = request.RequesterAddress.Trim(),
            Purpose = request.Purpose.Trim(), NumberOfAttendees = request.NumberOfAttendees, BookingStatus = "Submitted", DateSubmitted = now,
            TotalFeeAmount = totalFee, DepositRequiredAmount = totalFee / 2m, DisclosureVersion = DisclosureVersion, DisclosureAcceptedAt = now
        };
        db.Bookings.Add(booking);
        await db.SaveChangesAsync(ct);
        foreach (var range in normalizedRanges)
            db.BookingSchedules.Add(new BookingScheduleRecord { BookingId = booking.BookingId, FacilityId = range.FacilityId, ScheduleDate = range.ScheduleDate, StartTime = range.StartTime, EndTime = range.EndTime, Remarks = range.RangePurpose == "Setup" ? "RangePurpose:Setup" : "RangePurpose:Event" });
        var submittedNote = $"Requester accepted {DisclosureVersion}.";
        if (afterHours) submittedNote += " After-hours schedule requested; requester was reminded to secure Campus Director approval.";
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = booking.BookingId, ChangedByUserId = userId, NewStatus = "Submitted", Note = submittedNote, ChangedAt = now });
        if (afterHours)
            db.Notifications.Add(new NotificationRecord { UserId = userId, NotificationTitle = "After-hours approval reminder", NotificationMessage = $"Booking #{booking.BookingId} includes use outside normal gym hours. Please secure a letter approved by the Campus Director. You do not need to upload the letter in the app; staff will review the requested schedule.", NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = booking.BookingId, DateCreated = now });
        var remarks = string.Join("; ", (request.FacilityRequests ?? []).Select(x => x.Trim()).Where(x => x.Length > 0));
        if (!string.IsNullOrWhiteSpace(request.OtherFacilityRequest)) remarks += $"; Other: {request.OtherFacilityRequest.Trim()}";
        if (equipmentRows.Count > 0) remarks += "; Equipment: " + string.Join(", ", selectedEquipment.Select(x => $"{equipmentRows.Single(e => e.EquipmentId == x.EquipmentId).EquipmentName} x{x.QuantityRequested}"));
        db.EquipmentRequests.Add(new EquipmentRequestRecord { BookingId = booking.BookingId, RequestDate = now, RequestStatus = "Pending", Remarks = remarks.Length > 0 ? remarks : null });
        await db.SaveChangesAsync(ct);
        var equipmentRequestId = await db.EquipmentRequests.Where(x => x.BookingId == booking.BookingId).Select(x => x.RequestId).SingleAsync(ct);
        foreach (var selection in selectedEquipment)
            db.EquipmentRequestDetails.Add(new EquipmentRequestDetailRecord { RequestId = equipmentRequestId, EquipmentId = selection.EquipmentId, QuantityRequested = selection.QuantityRequested });
        await db.SaveChangesAsync(ct);
        db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "BookingSubmitted", EntityName = "Booking", RecordId = booking.BookingId, ActionDescription = $"Submitted booking request '{booking.BookingTitle}' with {normalizedRanges.Count(range => range.RangePurpose == "Event")} event date(s).", ActionDate = now });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Created("/api/bookings/mine", new { booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId, booking.NumberOfAttendees, booking.BookingStatus, booking.TotalFeeAmount, booking.DepositRequiredAmount, requiresAfterHoursApproval = afterHours, schedules = requestedSchedules });
    }

    private static async Task<bool> IsRangeOpenAsync(KalampusanDbContext db, BookingScheduleSelectionRequest range, CancellationToken ct, int? excludeBookingId = null)
    {
        var weekday = (byte)range.ScheduleDate.DayOfWeek;
        var hours = await db.FacilityOperatingHours.AsNoTracking().Where(x => x.FacilityId == range.FacilityId && x.IsActive && x.DayOfWeek == weekday
                && (!x.EffectiveFrom.HasValue || x.EffectiveFrom <= range.ScheduleDate) && (!x.EffectiveTo.HasValue || x.EffectiveTo >= range.ScheduleDate))
            .Select(x => new { x.OpeningTime, x.ClosingTime }).ToListAsync(ct);
        if (hours.Count == 0) return false;
        var normalClosingTime = hours.Max(x => x.ClosingTime);
        var startsInNormalHours = hours.Any(x => x.OpeningTime <= range.StartTime && x.ClosingTime > range.StartTime);
        var startsAfterClosing = range.StartTime >= normalClosingTime;
        if (!startsInNormalHours && !startsAfterClosing) return false;
        if (await db.BookingSchedules.AnyAsync(s => (!excludeBookingId.HasValue || s.BookingId != excludeBookingId.Value) && s.FacilityId == range.FacilityId && s.ScheduleDate == range.ScheduleDate
            && s.StartTime < range.EndTime && s.EndTime > range.StartTime && BlockingBookingStatuses.Contains(s.Booking.BookingStatus), ct)) return false;
        var start = range.ScheduleDate.ToDateTime(range.StartTime);
        var end = range.ScheduleDate.ToDateTime(range.EndTime);
        return !await db.MaintenanceBlocks.AnyAsync(m => m.IsCalendarBlock && m.FacilityId == range.FacilityId
            && m.MaintenanceStatus != "Cancelled" && m.MaintenanceStatus != "Completed"
            && m.ScheduledStartAt < end && m.ScheduledEndAt > start, ct);
    }

    private static async Task<bool> RequiresAfterHoursReviewAsync(KalampusanDbContext db, IReadOnlyCollection<BookingScheduleSelectionRequest> ranges, CancellationToken ct)
    {
        foreach (var range in ranges)
        {
            var weekday = (byte)range.ScheduleDate.DayOfWeek;
            var closingTimes = await db.FacilityOperatingHours.AsNoTracking().Where(x => x.FacilityId == range.FacilityId && x.IsActive && x.DayOfWeek == weekday
                    && (!x.EffectiveFrom.HasValue || x.EffectiveFrom <= range.ScheduleDate) && (!x.EffectiveTo.HasValue || x.EffectiveTo >= range.ScheduleDate))
                .Select(x => x.ClosingTime).ToListAsync(ct);
            if (closingTimes.Count == 0 || range.EndTime > closingTimes.Max()) return true;
        }
        return false;
    }

    private static async Task<IResult> UpdateEquipmentFulfillmentAsync(int requestId, EquipmentFulfillmentRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
        if (request.Details.Select(item => item.RequestDetailId).Distinct().Count() != request.Details.Count)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["details"] = ["List each equipment request line once."] });
        var equipmentRequest = await db.EquipmentRequests.SingleOrDefaultAsync(item => item.RequestId == requestId, ct);
        if (equipmentRequest is null) return Results.NotFound(new { message = "Equipment request not found." });
        var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == equipmentRequest.BookingId, ct);
        if (booking is null || booking.BookingStatus is not ("Confirmed" or "Ready" or "Completed"))
            return Results.Conflict(new { message = "Equipment can be issued or returned after its booking is confirmed." });
        var details = await db.EquipmentRequestDetails.Where(item => item.RequestId == requestId).ToListAsync(ct);
        if (details.Count != request.Details.Count || request.Details.Any(update => details.All(detail => detail.RequestDetailId != update.RequestDetailId)))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["details"] = ["Include every equipment item in this request."] });
        foreach (var update in request.Details)
        {
            var detail = details.Single(item => item.RequestDetailId == update.RequestDetailId);
            if (update.QuantityApproved > detail.QuantityRequested || update.QuantityIssued > update.QuantityApproved || update.QuantityReturned > update.QuantityIssued)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["details"] = ["Approved, issued, and returned quantities must be within the requested amounts and in order."] });
            if (update.QuantityReturned > 0 && string.IsNullOrWhiteSpace(update.ReturnCondition))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["details"] = ["Record the condition when equipment is returned."] });
            detail.QuantityApproved = update.QuantityApproved;
            detail.QuantityIssued = update.QuantityIssued;
            detail.QuantityReturned = update.QuantityReturned;
            var damagedOrMissing = update.ReturnCondition?.Contains("damage", StringComparison.OrdinalIgnoreCase) == true
                || update.ReturnCondition?.Contains("missing", StringComparison.OrdinalIgnoreCase) == true
                || update.Remarks?.Contains("damage", StringComparison.OrdinalIgnoreCase) == true
                || update.Remarks?.Contains("missing", StringComparison.OrdinalIgnoreCase) == true;
            if (booking.BookingStatus == "Completed" && update.DamageChargeAmount != detail.DamageChargeAmount)
                return Results.Conflict(new { message = "Damage charges must be assessed before the booking is completed." });
            if (update.DamageChargeAmount > 0 && (!damagedOrMissing || booking.BookingFor != "Outsider"))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["details"] = ["Only assessed damage or missing-item costs for an outsider booking can be charged."] });
            detail.ReturnCondition = update.ReturnCondition?.Trim();
            detail.DamageChargeAmount = booking.BookingFor == "Outsider" && damagedOrMissing ? update.DamageChargeAmount : 0m;
            detail.Remarks = update.Remarks?.Trim();
        }
        var approved = details.Sum(item => item.QuantityApproved ?? 0);
        var issued = details.Sum(item => item.QuantityIssued);
        var returned = details.Sum(item => item.QuantityReturned);
        equipmentRequest.RequestStatus = approved == 0 ? "Pending" : issued == 0 ? "Approved" : issued < approved ? "PartiallyIssued" : returned >= issued ? "Returned" : "Issued";
        equipmentRequest.ReviewedByUserId = operatorId;
        equipmentRequest.ReviewedAt = DateTime.UtcNow;
        var damageReported = request.Details.Any(item => (item.ReturnCondition?.Contains("damage", StringComparison.OrdinalIgnoreCase) ?? false)
            || (item.ReturnCondition?.Contains("missing", StringComparison.OrdinalIgnoreCase) ?? false)
            || (item.Remarks?.Contains("damage", StringComparison.OrdinalIgnoreCase) ?? false)
            || (item.Remarks?.Contains("missing", StringComparison.OrdinalIgnoreCase) ?? false));
        var now = DateTime.UtcNow;
        var damageCharge = booking.BookingFor == "Outsider" ? details.Sum(item => item.DamageChargeAmount) : 0m;
        db.AuditLogs.Add(new AuditLogRecord { UserId = operatorId, ActionType = damageReported ? "EquipmentDamageReported" : "EquipmentFulfillmentUpdated", EntityName = "EquipmentRequest", RecordId = requestId, ActionDescription = $"Equipment request for booking #{booking.BookingId} was updated to {equipmentRequest.RequestStatus}.{(damageReported ? booking.BookingFor == "Outsider" ? $" Damage/missing cost assessed: PHP {damageCharge:N2}." : " CTU-affiliated requester; no damage fee is charged." : "")}", ActionDate = now });
        if (damageReported)
        {
            var admins = await db.Users.Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin").Select(user => user.UserId).ToListAsync(ct);
            foreach (var adminId in admins)
                db.Notifications.Add(new NotificationRecord { UserId = adminId, NotificationTitle = "Equipment damage reported", NotificationMessage = booking.BookingFor == "Outsider"
                    ? $"An Operator recorded damage or missing equipment for outsider booking #{booking.BookingId}. Assessed charge: PHP {damageCharge:N2}. Review the return notes and charge before completion."
                    : $"An Operator recorded damage or missing equipment for CTU booking #{booking.BookingId}. No damage fee is charged; review the return notes for repair handling.", NotificationType = "Equipment", RelatedEntityType = "Booking", RelatedEntityId = booking.BookingId, DateCreated = now });
            if (booking.BookingFor == "Outsider")
                db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = "Equipment damage assessment", NotificationMessage = damageCharge > 0
                    ? $"The assessed damage/missing-equipment charge for booking #{booking.BookingId} is PHP {damageCharge:N2}. It will be included in the balance due after the event. Contact the campus administrator if you have questions."
                    : $"Damage or missing equipment was reported for booking #{booking.BookingId}. Campus staff are reviewing the condition and will assess any applicable repair or replacement cost.", NotificationType = "Equipment", RelatedEntityType = "Booking", RelatedEntityId = booking.BookingId, DateCreated = now });
        }
        await db.SaveChangesAsync(ct);
        return Results.Ok(new { equipmentRequest.RequestId, equipmentRequest.RequestStatus, damageReported, damageChargeAmount = damageCharge });
    }

    private static string NormalizeRangePurpose(string? purpose) => purpose?.Trim().ToLowerInvariant() switch
    {
        null or "" or "event" => "Event",
        "setup" or "setup access" => "Setup",
        _ => "Invalid"
    };

    private static DateTime CampusLocalToUtc(DateOnly date, TimeOnly time)
    {
        var local = DateTime.SpecifyKind(date.ToDateTime(time), DateTimeKind.Unspecified);
        TimeZoneInfo zone;
        try { zone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Singapore"); }
        catch (TimeZoneNotFoundException) { zone = TimeZoneInfo.FindSystemTimeZoneById("Singapore Standard Time"); }
        return TimeZoneInfo.ConvertTimeToUtc(local, zone);
    }

    private static async Task<IResult> DecideBookingAsync(int bookingId, BookingDecisionRequest request, ClaimsPrincipal principal, KalampusanDbContext db, BookingDocumentService documents, RequestLetterTemplateService requestLetters, IEmailSender mailer, ILoggerFactory loggerFactory, CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var reviewerId)) return Results.Unauthorized();
        var decision = request.Decision.Trim().ToLowerInvariant();
        var status = decision switch { "approve" => "Approved", "reject" => "Rejected", "needs-correction" => "NeedsCorrection", _ => null };
        if (status is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["decision"] = ["Choose approve, reject, or needs-correction."] });
        if (status is "Rejected" or "NeedsCorrection" && string.IsNullOrWhiteSpace(request.Note)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["note"] = ["Give a reason for this decision."] });
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var booking = await db.Bookings.SingleOrDefaultAsync(x => x.BookingId == bookingId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking request not found." });
        if (booking.BookingStatus is not ("Submitted" or "UnderReview" or "NeedsCorrection")) return Results.Conflict(new { message = "This booking request has already been decided." });
        var previous = booking.BookingStatus;
        var now = DateTime.UtcNow;
        var firstEvent = await db.BookingSchedules.AsNoTracking().Where(schedule => schedule.BookingId == bookingId && schedule.Remarks != "RangePurpose:Setup")
            .OrderBy(schedule => schedule.ScheduleDate).ThenBy(schedule => schedule.StartTime)
            .Select(schedule => new { schedule.ScheduleDate, schedule.StartTime }).FirstOrDefaultAsync(ct);
        var firstUseAt = firstEvent is null ? now : CampusLocalToUtc(firstEvent.ScheduleDate, firstEvent.StartTime);
        var actionDeadline = firstUseAt < now.AddHours(24) ? firstUseAt : now.AddHours(24);
        if (status == "Approved" && booking.DepositRequiredAmount > 0)
        {
            booking.BookingStatus = "AwaitingDeposit";
            booking.DepositDeadlineAt = actionDeadline;
            booking.CorrectionDeadlineAt = null;
            db.Payments.Add(new PaymentRecord { BookingId = bookingId, PaymentType = "Deposit", AmountDue = booking.DepositRequiredAmount, PaymentStatus = "PendingVerification" });
        }
        else if (status == "Approved")
        {
            booking.BookingStatus = "Confirmed";
            booking.ConfirmedAt = now;
            booking.CorrectionDeadlineAt = null;
            booking.DepositDeadlineAt = null;
        }
        else
        {
            booking.BookingStatus = status;
            if (status == "NeedsCorrection") booking.CorrectionDeadlineAt = actionDeadline;
            else booking.CorrectionDeadlineAt = booking.DepositDeadlineAt = null;
        }
        booking.DecisionDate = now;
        booking.ApprovedByUserId = status == "Approved" ? reviewerId : null;
        booking.RejectionReason = status is "Rejected" or "NeedsCorrection" ? request.Note?.Trim() : null;
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = bookingId, ChangedByUserId = reviewerId, PreviousStatus = previous, NewStatus = booking.BookingStatus, Note = request.Note?.Trim(), ChangedAt = now });
        var message = status switch
        {
            "Approved" when booking.DepositRequiredAmount > 0 => $"Your booking request was approved. Pay the ₱{booking.DepositRequiredAmount:N2} deposit in person at the campus cashier or through the official campus GCash instructions. Submit the receipt or transaction proof in My Bookings for Admin verification. The slot is held while the deposit is reviewed.",
            "Approved" => "Your school-purpose booking is confirmed. The approved booking document is available in My Bookings.",
            "Rejected" => $"Your booking request was rejected. Reason: {request.Note!.Trim()}",
            _ => $"Your booking request needs corrections. Admin note: {request.Note!.Trim()}"
        };
        db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = booking.BookingStatus == "AwaitingDeposit" ? "Booking approved · deposit required" : status == "Approved" ? "Booking confirmed" : $"Booking {status}", NotificationMessage = status == "NeedsCorrection" ? $"{message} Reply by {actionDeadline.ToLocalTime():MMM d, yyyy h:mm tt}." : booking.BookingStatus == "AwaitingDeposit" ? $"{message} Pay by {actionDeadline.ToLocalTime():MMM d, yyyy h:mm tt}." : message, NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = now });
        if (status == "Approved")
        {
            var adminIds = await db.Users.Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin")
                .Select(user => user.UserId).ToListAsync(ct);
            var adminMessage = booking.BookingStatus == "AwaitingDeposit"
                ? $"{booking.BookingTitle} (booking #{bookingId}) was approved and is awaiting deposit verification. Once confirmed, assign an operator from Maintenance Reports."
                : $"{booking.BookingTitle} (booking #{bookingId}) was approved and confirmed. Assign an operator from Maintenance Reports.";
            foreach (var adminId in adminIds)
                db.Notifications.Add(new NotificationRecord { UserId = adminId, NotificationTitle = "Booking approved · operator assignment", NotificationMessage = adminMessage, NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = now });
        }
        db.AuditLogs.Add(new AuditLogRecord { UserId = reviewerId, ActionType = $"Booking{status}", EntityName = "Booking", RecordId = bookingId, ActionDescription = $"Booking request #{bookingId} changed from {previous} to {status}.{(string.IsNullOrWhiteSpace(request.Note) ? "" : $" Note: {request.Note.Trim()}")}" });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        var confirmationEmailSent = false;
        if (booking.BookingStatus == "Confirmed")
        {
            try
            {
                var recipient = await db.Users.AsNoTracking().Where(user => user.UserId == booking.UserId).Select(user => new { user.Email, user.FullName }).SingleAsync(ct);
                var pdf = await documents.CreateApprovedPdfAsync(bookingId, ct);
                var requestLetter = booking.BookingFor == "Organization" ? await requestLetters.CreateForBookingAsync(bookingId, booking.UserId, ct) : null;
                await mailer.SendBookingConfirmationAsync(recipient.Email, recipient.FullName, bookingId, pdf, requestLetter, ct);
                confirmationEmailSent = true;
            }
            catch (Exception exception) { loggerFactory.CreateLogger("Kalampusan.Api.Endpoints.BookingEndpoints").LogError(exception, "Could not email the approved PDF for booking {BookingId}; the booking remains confirmed.", bookingId); }
        }
        return Results.Ok(new { booking.BookingId, booking.BookingStatus, booking.DecisionDate, booking.RejectionReason, booking.TotalFeeAmount, booking.DepositRequiredAmount, confirmationEmailSent });
    }

    private static async Task<IResult> CancelBookingAsync(int bookingId, CancelBookingRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var actorId)) return Results.Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == bookingId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking not found." });
        var isAdmin = principal.IsInRole("Admin");
        if (!isAdmin && booking.UserId != actorId) return Results.Forbid();
        if (!BlockingBookingStatuses.Contains(booking.BookingStatus))
            return Results.Conflict(new { message = "This booking is no longer active and cannot be cancelled." });
        var pendingDeposit = await db.Payments.Where(payment => payment.BookingId == bookingId && payment.PaymentType == "Deposit" && payment.PaymentStatus == "PendingVerification").ToListAsync(ct);
        if (pendingDeposit.Count > 0)
            return Results.Conflict(new { message = "Your deposit receipt is still waiting for verification. Please wait for the administrator to verify or reject it before cancelling, so any payment and refund are recorded correctly." });
        var previousStatus = booking.BookingStatus;
        var now = DateTime.UtcNow;
        var deposit = await db.Payments.Where(payment => payment.BookingId == bookingId && payment.PaymentType == "Deposit" && payment.PaymentStatus == "Verified")
            .OrderByDescending(payment => payment.PaymentId).FirstOrDefaultAsync(ct);
        booking.BookingStatus = "Cancelled";
        booking.CancelledAt = now;
        booking.CancellationReason = request.Reason.Trim();
        booking.CorrectionDeadlineAt = null;
        booking.DepositDeadlineAt = null;
        var verifiedDepositAmount = deposit?.AmountPaid ?? 0m;
        var cancellationFeeAmount = Math.Min(verifiedDepositAmount, Math.Round(booking.DepositRequiredAmount / 2m, 2, MidpointRounding.AwayFromZero));
        var refundAmount = Math.Max(0m, verifiedDepositAmount - cancellationFeeAmount);
        if (refundAmount > 0)
        {
            db.Payments.Add(new PaymentRecord { BookingId = bookingId, PaymentType = "Refund", AmountDue = refundAmount, PaymentStatus = "PendingVerification", Remarks = "50% deposit refund due by cheque under the cancellation policy." });
        }
        var note = verifiedDepositAmount > 0
            ? $"Cancellation: {request.Reason.Trim()} PHP {cancellationFeeAmount:N2} (50% of the required downpayment, capped at the verified amount paid) is retained; PHP {refundAmount:N2} is due by cheque."
            : $"Cancellation: {request.Reason.Trim()} No verified deposit was paid, so no cancellation fee or refund is due.";
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = bookingId, ChangedByUserId = actorId, PreviousStatus = previousStatus, NewStatus = "Cancelled", Note = note, ChangedAt = now });
        db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = "Booking cancelled", NotificationMessage = verifiedDepositAmount > 0 ? $"Your booking was cancelled. PHP {cancellationFeeAmount:N2} was retained as the cancellation fee, and PHP {refundAmount:N2} is due by cheque. The refund is pending cashier recording." : "Your booking was cancelled. No verified deposit was paid, so no cancellation fee or refund is due.", NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = now });
        if (!isAdmin)
        {
            var adminIds = await db.Users.Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin")
                .Select(user => user.UserId).ToListAsync(ct);
            var adminMessage = verifiedDepositAmount > 0
                ? $"{booking.BookingTitle} (booking #{bookingId}) was cancelled by the user. Reason: {request.Reason.Trim()} Cancellation fee retained: PHP {cancellationFeeAmount:N2}; cheque refund due: PHP {refundAmount:N2}."
                : $"{booking.BookingTitle} (booking #{bookingId}) was cancelled by the user. Reason: {request.Reason.Trim()} No verified deposit was paid, so no cancellation fee or refund is due.";
            foreach (var adminId in adminIds)
                db.Notifications.Add(new NotificationRecord { UserId = adminId, NotificationTitle = "User cancelled a booking", NotificationMessage = adminMessage, NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = now });
        }
        db.AuditLogs.Add(new AuditLogRecord { UserId = actorId, ActionType = "BookingCancelled", EntityName = "Booking", RecordId = bookingId, ActionDescription = note });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { booking.BookingId, booking.BookingStatus, booking.CancelledAt, booking.CancellationReason, cancellationFeeAmount, refundAmount, refundMethod = refundAmount > 0 ? "Cheque" : null });
    }

    private static async Task<IResult> CompleteBookingAsync(int bookingId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == bookingId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking not found." });
        if (booking.BookingStatus is not ("Confirmed" or "Ready")) return Results.Conflict(new { message = "Only a confirmed booking can be completed." });
        var eventRanges = await db.BookingSchedules.Where(schedule => schedule.BookingId == bookingId && schedule.Remarks != "RangePurpose:Setup")
            .Select(schedule => new { schedule.ScheduleDate, schedule.EndTime }).ToListAsync(ct);
        if (eventRanges.Count == 0 || eventRanges.Any(range => CampusLocalToUtc(range.ScheduleDate, range.EndTime) > DateTime.UtcNow))
            return Results.Conflict(new { message = "The booking cannot be completed until all event times have ended." });
        if (await db.MaintenanceBlocks.AnyAsync(task => task.BookingId == bookingId && !task.IsCalendarBlock && task.MaintenanceStatus != "Completed" && task.MaintenanceStatus != "Cancelled", ct))
            return Results.Conflict(new { message = "Complete or cancel the linked Operator cleanup tasks before closing this booking." });
        var equipmentDetails = await db.EquipmentRequestDetails.Where(detail => db.EquipmentRequests.Any(request => request.RequestId == detail.RequestId && request.BookingId == bookingId))
            .Select(detail => new { detail.QuantityIssued, detail.QuantityReturned, detail.ReturnCondition }).ToListAsync(ct);
        if (equipmentDetails.Any(item => item.QuantityReturned < item.QuantityIssued && item.ReturnCondition != "Missing"))
            return Results.Conflict(new { message = "Record all issued equipment as returned or missing before closing this booking." });
        var now = DateTime.UtcNow;
        var paidDeposit = await db.Payments.Where(payment => payment.BookingId == bookingId && payment.PaymentType == "Deposit" && payment.PaymentStatus == "Verified")
            .SumAsync(payment => payment.AmountPaid ?? 0m, ct);
        var damageCharges = booking.BookingFor == "Outsider"
            ? await (from detail in db.EquipmentRequestDetails
                     join request in db.EquipmentRequests on detail.RequestId equals request.RequestId
                     where request.BookingId == bookingId
                     select detail.DamageChargeAmount).SumAsync(ct)
            : 0m;
        var balance = Math.Max(0, booking.TotalFeeAmount - paidDeposit) + damageCharges;
        if (balance > 0 && !await db.Payments.AnyAsync(payment => payment.BookingId == bookingId && payment.PaymentType == "Balance", ct))
            db.Payments.Add(new PaymentRecord { BookingId = bookingId, PaymentType = "Balance", AmountDue = balance, PaymentStatus = "PendingVerification", Remarks = damageCharges > 0 ? $"Remaining booking balance plus assessed equipment damage/missing-item costs (PHP {damageCharges:N2}) due after event completion." : "Remaining balance due after event completion." });
        var previousStatus = booking.BookingStatus;
        booking.BookingStatus = "Completed";
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = bookingId, ChangedByUserId = adminId, PreviousStatus = previousStatus, NewStatus = "Completed", Note = "Admin completed the booking closeout." , ChangedAt = now });
        db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = "Booking completed", NotificationMessage = balance > 0 ? $"Your event is marked complete. Remaining balance{(damageCharges > 0 ? " including assessed damage costs" : "")}: PHP {balance:N2}; pay at the campus cashier." : "Your event is marked complete. You can now leave feedback.", NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = now });
        db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "BookingCompleted", EntityName = "Booking", RecordId = bookingId, ActionDescription = $"Booking completed. Remaining balance due: PHP {balance:N2}." });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { booking.BookingId, booking.BookingStatus, balanceDue = balance });
    }

    private static async Task<IResult> ReportBookingCompletionAsync(int bookingId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == bookingId && item.UserId == userId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking not found on your account." });
        if (booking.BookingStatus is not ("Confirmed" or "Ready"))
            return Results.Conflict(new { message = "Only a confirmed booking can be reported as finished." });
        if (await db.AuditLogs.AnyAsync(log => log.EntityName == "Booking" && log.RecordId == bookingId && log.ActionType == "BookingCompletionReported", ct))
            return Results.Conflict(new { message = "You have already reported this event as completed. The administrator has been notified." });

        var eventRanges = await db.BookingSchedules.Where(schedule => schedule.BookingId == bookingId && schedule.Remarks != "RangePurpose:Setup")
            .Select(schedule => new { schedule.ScheduleDate, schedule.EndTime }).ToListAsync(ct);
        if (eventRanges.Count == 0 || eventRanges.Any(range => CampusLocalToUtc(range.ScheduleDate, range.EndTime) > DateTime.UtcNow))
            return Results.Conflict(new { message = "You can report the event as completed after all scheduled event times have ended." });

        var now = DateTime.UtcNow;
        var adminIds = await db.Users.Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin")
            .Select(user => user.UserId).ToListAsync(ct);
        foreach (var adminId in adminIds)
            db.Notifications.Add(new NotificationRecord
            {
                UserId = adminId,
                NotificationTitle = "User reported event completed",
                NotificationMessage = $"{booking.RequesterName} reported '{booking.BookingTitle}' (booking #{bookingId}) as completed. Review the event and finish the booking closeout.",
                NotificationType = "Booking",
                RelatedEntityType = "Booking",
                RelatedEntityId = bookingId,
                DateCreated = now
            });
        db.Notifications.Add(new NotificationRecord
        {
            UserId = userId,
            NotificationTitle = "Completion report sent",
            NotificationMessage = $"Your completion report for '{booking.BookingTitle}' was sent to the administrator. The booking remains confirmed until staff finish the closeout.",
            NotificationType = "Booking",
            RelatedEntityType = "Booking",
            RelatedEntityId = bookingId,
            DateCreated = now
        });
        db.AuditLogs.Add(new AuditLogRecord
        {
            UserId = userId,
            ActionType = "BookingCompletionReported",
            EntityName = "Booking",
            RecordId = bookingId,
            ActionDescription = $"The booking requester reported '{booking.BookingTitle}' as completed; administrator closeout is still required.",
            ActionDate = now
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { bookingId, completionReported = true, completionReportAvailable = false });
    }

    private static async Task<IResult> SubmitCorrectionResponseAsync(int bookingId, UpdateBookingCorrectionRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == bookingId && item.UserId == userId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking request not found." });
        if (booking.BookingStatus != "NeedsCorrection") return Results.Conflict(new { message = "This booking is not waiting for a correction response." });
        var now = DateTime.UtcNow;
        if (booking.CorrectionDeadlineAt is null || booking.CorrectionDeadlineAt <= now) return Results.Conflict(new { message = "The correction deadline has passed. This request is being released." });

        var requestedSchedules = request.Schedules.OrderBy(item => item.ScheduleDate).ThenBy(item => item.StartTime).ToArray();
        var normalizedRanges = requestedSchedules.Select(item => item with { RangePurpose = NormalizeRangePurpose(item.RangePurpose) }).ToArray();
        if (normalizedRanges.Any(item => item.RangePurpose == "Invalid"))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Schedule purpose must be Event or Setup."] });
        if (normalizedRanges.Where(item => item.RangePurpose == "Event").Select(item => item.ScheduleDate).Distinct().Count() > 30
            || normalizedRanges.Where(item => item.RangePurpose == "Setup").GroupBy(item => item.ScheduleDate).Any(day => day.Count() > 1)
            || normalizedRanges.All(item => item.RangePurpose != "Event")
            || normalizedRanges.Where(item => item.RangePurpose == "Event").GroupBy(item => item.ScheduleDate).Any(day => day.Count() != 1))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Include exactly one event time range for every event date and no more than one setup range per date."] });
        if (requestedSchedules.Any(item => item.EndTime <= item.StartTime))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Each end time must be later than its start time."] });
        if (normalizedRanges.GroupBy(item => new { item.FacilityId, item.ScheduleDate }).Any(day => day.OrderBy(item => item.StartTime).Zip(day.OrderBy(item => item.StartTime).Skip(1), (left, right) => left.EndTime > right.StartTime).Any(overlap => overlap)))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Event and setup ranges for the same facility cannot overlap."] });
        var earliestStart = DateTime.SpecifyKind(DateTime.UtcNow.AddHours(56), DateTimeKind.Unspecified);
        if (requestedSchedules.Any(item => item.ScheduleDate.ToDateTime(item.StartTime) < earliestStart))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["The first requested use must begin at least 48 hours from now."] });
        if (booking.BookingFor == "Outsider" && normalizedRanges.Where(item => item.RangePurpose == "Event").Any(item => (item.EndTime.ToTimeSpan() - item.StartTime.ToTimeSpan()).TotalHours < 4))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Outsider bookings must be at least four hours per event day."] });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var facilityIds = requestedSchedules.Select(item => item.FacilityId).Distinct().ToArray();
        var facilities = await db.Facilities.Where(item => facilityIds.Contains(item.FacilityId) && item.FacilityStatus == "Active").ToListAsync(ct);
        if (facilities.Count != facilityIds.Length)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["One of the selected facilities is unavailable."] });
        if (facilities.Any(item => request.NumberOfAttendees > item.Capacity))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["numberOfAttendees"] = ["The number of attendees exceeds the selected facility capacity."] });
        foreach (var range in requestedSchedules)
            if (!await IsRangeOpenAsync(db, range, ct, bookingId))
                return Results.Conflict(new { message = $"{range.ScheduleDate:yyyy-MM-dd} {range.StartTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)}–{range.EndTime.ToString("hh\\:mm tt", CultureInfo.InvariantCulture)} is no longer available or is outside operating hours. Refresh and choose another time." });

        var requestedEquipment = await (from detail in db.EquipmentRequestDetails
            join equipmentRequest in db.EquipmentRequests on detail.RequestId equals equipmentRequest.RequestId
            where equipmentRequest.BookingId == bookingId && equipmentRequest.RequestStatus != "Cancelled"
            select new { detail.EquipmentId, detail.QuantityRequested }).ToListAsync(ct);
        if (requestedEquipment.Count > 0)
        {
            var equipmentIds = requestedEquipment.Select(item => item.EquipmentId).Distinct().ToArray();
            var inventory = await db.Equipment.Where(item => equipmentIds.Contains(item.EquipmentId) && item.EquipmentStatus == "Active")
                .ToDictionaryAsync(item => item.EquipmentId, item => item.TotalQuantity, ct);
            if (inventory.Count != equipmentIds.Length)
                return Results.Conflict(new { message = "Some equipment requested for this booking is no longer active." });
            foreach (var range in requestedSchedules)
            {
                var reserved = await (from detail in db.EquipmentRequestDetails
                    join equipmentRequest in db.EquipmentRequests on detail.RequestId equals equipmentRequest.RequestId
                    join existingBooking in db.Bookings on equipmentRequest.BookingId equals existingBooking.BookingId
                    where equipmentIds.Contains(detail.EquipmentId) && existingBooking.BookingId != bookingId
                        && equipmentRequest.RequestStatus != "Cancelled" && BlockingBookingStatuses.Contains(existingBooking.BookingStatus)
                        && db.BookingSchedules.Any(schedule => schedule.BookingId == existingBooking.BookingId && schedule.ScheduleDate == range.ScheduleDate
                            && schedule.StartTime < range.EndTime && schedule.EndTime > range.StartTime)
                    group detail by detail.EquipmentId into grouped
                    select new { EquipmentId = grouped.Key, Quantity = grouped.Sum(item => item.QuantityRequested) })
                    .ToDictionaryAsync(item => item.EquipmentId, item => item.Quantity, ct);
                var unavailable = requestedEquipment.GroupBy(item => item.EquipmentId).FirstOrDefault(group => reserved.GetValueOrDefault(group.Key) + group.Sum(item => item.QuantityRequested) > inventory[group.Key]);
                if (unavailable is not null)
                    return Results.Conflict(new { message = $"Equipment #{unavailable.Key} is no longer available for the revised time on {range.ScheduleDate:yyyy-MM-dd}. Choose another time." });
            }
        }

        var currentSchedules = await db.BookingSchedules.Where(item => item.BookingId == bookingId).ToListAsync(ct);
        db.BookingSchedules.RemoveRange(currentSchedules);
        foreach (var range in normalizedRanges)
            db.BookingSchedules.Add(new BookingScheduleRecord { BookingId = bookingId, FacilityId = range.FacilityId, ScheduleDate = range.ScheduleDate, StartTime = range.StartTime, EndTime = range.EndTime, Remarks = range.RangePurpose == "Setup" ? "RangePurpose:Setup" : "RangePurpose:Event" });
        var facilityRequestRemarks = await db.EquipmentRequests.Where(item => item.BookingId == bookingId)
            .OrderBy(item => item.RequestId).Select(item => item.Remarks).FirstOrDefaultAsync(ct);
        var totalFee = CalculateBookingFee(booking.BookingFor, normalizedRanges);
        booking.BookingTitle = request.BookingTitle.Trim();
        booking.Purpose = request.Purpose.Trim();
        booking.NumberOfAttendees = request.NumberOfAttendees;
        booking.TotalFeeAmount = totalFee;
        booking.DepositRequiredAmount = totalFee / 2m;

        booking.BookingStatus = "UnderReview";
        booking.CorrectionDeadlineAt = null;
        booking.RejectionReason = null;
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord
        {
            BookingId = bookingId, ChangedByUserId = userId, PreviousStatus = "NeedsCorrection", NewStatus = "UnderReview",
            Note = $"Requester updated booking details and responded: {request.Response.Trim()}", ChangedAt = now
        });
        var adminIds = await db.Users.Where(user => user.AccountStatus == AccountStates.Active && user.Role.Name == "Admin")
            .Select(user => user.UserId).ToListAsync(ct);
        foreach (var adminId in adminIds)
            db.Notifications.Add(new NotificationRecord
            {
                UserId = adminId, NotificationTitle = "Booking correction received",
                NotificationMessage = $"Booking #{bookingId} received a requester response and is ready for review.",
                NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = now
            });
        db.AuditLogs.Add(new AuditLogRecord { UserId = userId, ActionType = "BookingCorrectionSubmitted", EntityName = "Booking", RecordId = bookingId, ActionDescription = $"Requester supplied a correction response for booking #{bookingId}." });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { booking.BookingId, booking.BookingTitle, booking.Purpose, booking.NumberOfAttendees, booking.BookingStatus, booking.TotalFeeAmount, booking.DepositRequiredAmount, schedules = normalizedRanges });
    }

    private static decimal CalculateBookingFee(string bookingFor, IReadOnlyCollection<BookingScheduleSelectionRequest> ranges)
    {
        var eventRanges = ranges.Where(item => item.RangePurpose == "Event").ToArray();
        var total = bookingFor is "Personal" or "Outsider"
            ? eventRanges.GroupBy(item => item.ScheduleDate).Sum(day => (decimal)Math.Ceiling(day.Sum(range => (range.EndTime.ToTimeSpan() - range.StartTime.ToTimeSpan()).TotalHours) / 4d) * 15000m)
            : 0m;
        return Math.Round(total, 2, MidpointRounding.AwayFromZero);
    }

    private static string NormalizeBookingFor(string value, out string? error)
    {
        error = null;
        var normalized = value.Trim().ToLowerInvariant();
        var result = normalized switch
        {
            "personal" or "personal use" => "Personal",
            "organization" or "organization / department" => "Organization",
            "facultystaff" or "faculty / staff" or "academic" or "academic / school activity" => "FacultyStaff",
            "outsider" => "Outsider",
            _ => null
        };
        if (result is null) error = "Choose Personal, Organization, FacultyStaff, or Outsider.";
        return result ?? "";
    }

    private static bool TryGetUserId(ClaimsPrincipal principal, out int userId) => int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

    private static Dictionary<string, string[]>? Validate<T>(T request) where T : class
    {
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(request, new ValidationContext(request), results, validateAllProperties: true)) return null;
        return results.SelectMany(result => result.MemberNames.DefaultIfEmpty("request"), (result, member) => (member, message: result.ErrorMessage ?? "Invalid value."))
            .GroupBy(x => x.member).ToDictionary(group => group.Key, group => group.Select(x => x.message).ToArray());
    }
}

public sealed record UpdateOperatorMaintenanceStatusRequest(string Status);
public sealed record UpdateMaintenanceChecklistItemRequest(bool IsCompleted);
public sealed record CalendarEventResponse(string Id, string Date, string Title, string Type, string Detail, string Status, bool IsSetup);
