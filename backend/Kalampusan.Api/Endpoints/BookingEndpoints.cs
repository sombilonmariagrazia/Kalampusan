using System.Data;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class BookingEndpoints
{
    private const string DisclosureVersion = "booking-disclosure-nda-v1";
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

        bookings.MapGet("/equipment", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Equipment.AsNoTracking()
            .Where(item => item.TotalQuantity > 0 && item.EquipmentStatus == "Active")
            .OrderBy(item => item.EquipmentName)
            .Select(item => new { item.EquipmentId, item.EquipmentName, item.Description, totalQuantity = item.TotalQuantity, item.EquipmentStatus })
            .ToListAsync(ct)));

        bookings.MapGet("/mine", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var rows = await db.Bookings.AsNoTracking().Where(booking => booking.UserId == userId)
                .OrderByDescending(booking => booking.DateSubmitted)
                .Select(booking => new
                {
                    booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId,
                    organizationName = booking.OrganizationId == null ? null : db.Organizations.Where(o => o.OrganizationId == booking.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault(),
                    organizationDepartment = booking.OrganizationId == null ? null : db.Organizations.Where(o => o.OrganizationId == booking.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault(),
                    booking.Purpose, booking.NumberOfAttendees, booking.BookingStatus, booking.DateSubmitted,
                    booking.DecisionDate, booking.RejectionReason,
                    requiresAfterHoursApproval = db.BookingStatusHistory.Any(history => history.BookingId == booking.BookingId && history.Note != null && history.Note.Contains("After-hours schedule requested")),
                    schedules = booking.Schedules.OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime).Select(s => new
                    {
                        s.ScheduleId, s.FacilityId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName
                    }).ToList(),
                    schedule = booking.Schedules.OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime).Select(s => new
                    {
                        s.ScheduleId, s.FacilityId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName
                    }).FirstOrDefault()
                }).ToListAsync(ct);
            return Results.Ok(rows);
        });

        bookings.MapPost("", CreateBookingAsync);

        var admin = endpoints.MapGroup("/api/operator").WithTags("Admin Booking Operations")
            .RequireAuthorization(policy => policy.RequireRole("Admin"));
        admin.MapGet("/bookings", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Bookings.AsNoTracking()
            .OrderBy(booking => booking.DateSubmitted)
            .Select(booking => new
            {
                booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId,
                organizationName = booking.OrganizationId == null ? null : db.Organizations.Where(o => o.OrganizationId == booking.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault(),
                organizationDepartment = booking.OrganizationId == null ? null : db.Organizations.Where(o => o.OrganizationId == booking.OrganizationId).Select(o => o.OrganizationName).FirstOrDefault(),
                booking.Purpose, booking.NumberOfAttendees, booking.BookingStatus, booking.DateSubmitted,
                requiresAfterHoursApproval = db.BookingStatusHistory.Any(history => history.BookingId == booking.BookingId && history.Note != null && history.Note.Contains("After-hours schedule requested")),
                requester = booking.User.FullName, requesterEmail = booking.User.Email,
                schedules = booking.Schedules.OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime).Select(s => new
                {
                    s.ScheduleId, s.FacilityId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName
                }).ToList(),
                schedule = booking.Schedules.OrderBy(s => s.ScheduleDate).ThenBy(s => s.StartTime).Select(s => new
                {
                    s.ScheduleId, s.FacilityId, s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName, capacity = s.Facility.Capacity
                }).FirstOrDefault()
            }).ToListAsync(ct)));
        admin.MapPost("/bookings/{bookingId:int}/decision", DecideBookingAsync);
        admin.MapGet("/facilities", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Facilities.AsNoTracking()
            .OrderBy(f => f.FacilityName).Select(f => new { f.FacilityId, f.FacilityName, f.CampusName, f.BuildingOrArea, f.Capacity, f.FacilityStatus }).ToListAsync(ct)));
        admin.MapPost("/facilities", async (CreateFacilityRequest request, KalampusanDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            var facility = new FacilityRecord { FacilityName = request.FacilityName.Trim(), CampusName = request.CampusName.Trim(), BuildingOrArea = request.BuildingOrArea.Trim(), Capacity = request.Capacity, LocationNotes = request.LocationNotes?.Trim(), Description = request.Description?.Trim(), FacilityStatus = "Active" };
            db.Facilities.Add(facility);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/operator/facilities/{facility.FacilityId}", new { facility.FacilityId, facility.FacilityName });
        });
        admin.MapGet("/facilities/{facilityId:int}/operating-hours", async (int facilityId, KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.FacilityOperatingHours.AsNoTracking()
            .Where(x => x.FacilityId == facilityId).OrderBy(x => x.DayOfWeek).Select(x => new { x.OperatingHoursId, x.FacilityId, x.DayOfWeek, x.OpeningTime, x.ClosingTime, x.IsActive, x.EffectiveFrom, x.EffectiveTo }).ToListAsync(ct)));
        admin.MapPost("/facilities/{facilityId:int}/operating-hours", async (int facilityId, OperatingHoursRequest request, KalampusanDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            if (!await db.Facilities.AnyAsync(x => x.FacilityId == facilityId && x.FacilityStatus == "Active", ct)) return Results.NotFound(new { message = "Active facility not found." });
            if (request.ClosingTime <= request.OpeningTime) return Results.ValidationProblem(new Dictionary<string, string[]> { ["closingTime"] = ["Closing time must be later than opening time."] });
            var sameDayHours = await db.FacilityOperatingHours.AsNoTracking().Where(x => x.FacilityId == facilityId && x.DayOfWeek == request.DayOfWeek && x.IsActive
                && (!request.EffectiveTo.HasValue || !x.EffectiveFrom.HasValue || x.EffectiveFrom <= request.EffectiveTo)
                && (!x.EffectiveTo.HasValue || !request.EffectiveFrom.HasValue || x.EffectiveTo >= request.EffectiveFrom)
                && x.OpeningTime < request.ClosingTime && x.ClosingTime > request.OpeningTime).AnyAsync(ct);
            if (sameDayHours) return Results.Conflict(new { message = "These hours overlap an existing active interval for that day. Edit or remove the existing interval first." });
            var row = new FacilityOperatingHoursRecord { FacilityId = facilityId, DayOfWeek = request.DayOfWeek, OpeningTime = request.OpeningTime, ClosingTime = request.ClosingTime, IsActive = request.IsActive, EffectiveFrom = request.EffectiveFrom, EffectiveTo = request.EffectiveTo };
            db.FacilityOperatingHours.Add(row);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/operator/facilities/{facilityId}/operating-hours", new { row.OperatingHoursId });
        });
        admin.MapDelete("/facilities/{facilityId:int}/operating-hours/{hoursId:int}", async (int facilityId, int hoursId, KalampusanDbContext db, CancellationToken ct) =>
        {
            var row = await db.FacilityOperatingHours.SingleOrDefaultAsync(x => x.FacilityId == facilityId && x.OperatingHoursId == hoursId, ct);
            if (row is null) return Results.NotFound();
            db.FacilityOperatingHours.Remove(row);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });
        admin.MapGet("/facilities/{facilityId:int}/blocks", async (int facilityId, KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.MaintenanceBlocks.AsNoTracking()
            .Where(x => x.FacilityId == facilityId && x.IsCalendarBlock && x.MaintenanceStatus != "Cancelled" && x.MaintenanceStatus != "Completed")
            .OrderBy(x => x.ScheduledStartAt).Select(x => new { x.MaintenanceId, x.ScheduledStartAt, x.ScheduledEndAt, x.PublicReason, x.PublicDescription, x.MaintenanceStatus }).ToListAsync(ct)));
        admin.MapPost("/facilities/{facilityId:int}/blocks", async (int facilityId, FacilityBlockRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            if (request.EndTime <= request.StartTime) return Results.ValidationProblem(new Dictionary<string, string[]> { ["endTime"] = ["End time must be later than start time."] });
            if (request.ScheduleDate < DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8))) return Results.ValidationProblem(new Dictionary<string, string[]> { ["scheduleDate"] = ["Choose today or a future date."] });
            if (!await db.Facilities.AnyAsync(x => x.FacilityId == facilityId && x.FacilityStatus == "Active", ct)) return Results.NotFound(new { message = "Active facility not found." });
            var categoryId = await db.MaintenanceCategories.Where(x => x.CategoryName == "Facility Block" && x.CategoryStatus == "Active").Select(x => (int?)x.CategoryId).SingleOrDefaultAsync(ct);
            if (categoryId is null) return Results.Problem("The Facility Block maintenance category is missing. Check that the final database seed ran.", statusCode: 409);
            var block = new MaintenanceBlockRecord
            {
                CategoryId = categoryId.Value, FacilityId = facilityId, ReportedByUserId = adminId,
                MaintenanceTitle = request.PublicReason.Trim(), Description = request.PublicDescription?.Trim() ?? request.PublicReason.Trim(),
                Priority = "Medium", MaintenanceStatus = "Blocked", DateReported = DateTime.UtcNow,
                ScheduledStartAt = request.ScheduleDate.ToDateTime(request.StartTime), ScheduledEndAt = request.ScheduleDate.ToDateTime(request.EndTime),
                IsCalendarBlock = true, PublicReason = request.PublicReason.Trim(), PublicDescription = request.PublicDescription?.Trim()
            };
            db.MaintenanceBlocks.Add(block);
            var affectedUsers = await db.Users.Where(x => x.AccountStatus == AccountStates.Active).Select(x => x.UserId).ToListAsync(ct);
            foreach (var recipientId in affectedUsers)
                db.Notifications.Add(new NotificationRecord { UserId = recipientId, NotificationTitle = "Gym schedule blocked", NotificationMessage = $"{request.PublicReason.Trim()} · {request.ScheduleDate:MMM d, yyyy}, {request.StartTime:HH:mm}–{request.EndTime:HH:mm}. {request.PublicDescription?.Trim()}", NotificationType = "ScheduleBlock", RelatedEntityType = "Maintenance", RelatedEntityId = block.MaintenanceId, DateCreated = DateTime.UtcNow });
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "CalendarBlockCreated", EntityName = "Maintenance", ActionDescription = $"Blocked facility #{facilityId} on {request.ScheduleDate:yyyy-MM-dd} from {request.StartTime:HH:mm} to {request.EndTime:HH:mm} for: {request.PublicReason.Trim()}." });
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/operator/facilities/{facilityId}/blocks", new { block.MaintenanceId, block.ScheduledStartAt, block.ScheduledEndAt, block.PublicReason, block.PublicDescription, block.MaintenanceStatus });
        });
        admin.MapDelete("/facilities/{facilityId:int}/blocks/{maintenanceId:int}", async (int facilityId, int maintenanceId, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var adminId)) return Results.Unauthorized();
            var block = await db.MaintenanceBlocks.SingleOrDefaultAsync(x => x.FacilityId == facilityId && x.MaintenanceId == maintenanceId && x.IsCalendarBlock, ct);
            if (block is null) return Results.NotFound();
            if (block.MaintenanceStatus is "Completed" or "Cancelled") return Results.Conflict(new { message = "This calendar block is already closed." });
            block.MaintenanceStatus = "Cancelled";
            db.AuditLogs.Add(new AuditLogRecord { UserId = adminId, ActionType = "CalendarBlockCancelled", EntityName = "Maintenance", RecordId = maintenanceId, ActionDescription = $"Cancelled calendar block '{block.PublicReason}'." });
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        var operations = endpoints.MapGroup("/api/operator/operations").WithTags("Operator Operations")
            .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));
        operations.MapGet("/bookings", async (KalampusanDbContext db, CancellationToken ct) => Results.Ok(await db.Bookings.AsNoTracking()
            .OrderByDescending(b => b.DateSubmitted).Select(b => new
            {
                b.BookingId, b.BookingTitle, b.BookingFor, b.Purpose, b.NumberOfAttendees, b.BookingStatus, b.DateSubmitted,
                schedule = b.Schedules.OrderBy(s => s.ScheduleDate).Select(s => new { s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName, capacity = s.Facility.Capacity }).FirstOrDefault(),
                schedules = b.Schedules.OrderBy(s => s.ScheduleDate).Select(s => new { s.ScheduleDate, s.StartTime, s.EndTime, facilityName = s.Facility.FacilityName, capacity = s.Facility.Capacity }).ToList()
            }).ToListAsync(ct)));
        operations.MapGet("/equipment", async (KalampusanDbContext db, CancellationToken ct) =>
        {
            var inventory = await db.Equipment.AsNoTracking().OrderBy(x => x.EquipmentName)
                .Select(x => new { x.EquipmentId, x.EquipmentName, x.Description, totalQuantity = x.TotalQuantity, x.Condition, x.EquipmentStatus })
                .ToListAsync(ct);
            var requests = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
                join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
                join booking in db.Bookings.AsNoTracking() on request.BookingId equals booking.BookingId
                join equipment in db.Equipment.AsNoTracking() on detail.EquipmentId equals equipment.EquipmentId
                join schedule in db.BookingSchedules.AsNoTracking() on booking.BookingId equals schedule.BookingId
                select new { request.RequestId, booking.BookingId, booking.BookingTitle, booking.BookingStatus, schedule.ScheduleDate,
                    equipment.EquipmentName, quantityRequested = detail.QuantityRequested, detail.QuantityApproved,
                    detail.QuantityIssued, detail.QuantityReturned })
                .Distinct().OrderBy(x => x.ScheduleDate).ThenBy(x => x.BookingTitle).ToListAsync(ct);
            return Results.Ok(new { inventory, requests = requests.Select(x => new { x.RequestId, x.BookingId, x.BookingTitle, x.BookingStatus, date = x.ScheduleDate, x.EquipmentName, x.quantityRequested, x.QuantityApproved, x.QuantityIssued, x.QuantityReturned }) });
        });
        operations.MapGet("/bookings/{bookingId:int}/notes", GetOperatorNotesAsync);
        operations.MapPost("/bookings/{bookingId:int}/notes", AddOperatorNoteAsync);
        operations.MapGet("/maintenance", async (ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
            return Results.Ok(await (from task in db.MaintenanceBlocks.AsNoTracking()
                join category in db.MaintenanceCategories.AsNoTracking() on task.CategoryId equals category.CategoryId
                join facility in db.Facilities.AsNoTracking() on task.FacilityId equals facility.FacilityId into facilities
                from facility in facilities.DefaultIfEmpty()
                where !task.IsCalendarBlock && task.AssignedToUserId == operatorId
                orderby task.ScheduledStartAt, task.DateReported descending
                select new { task.MaintenanceId, task.MaintenanceTitle, task.Description, task.Priority, task.MaintenanceStatus, task.ScheduledStartAt, task.ScheduledEndAt, task.DateReported, task.Remarks, category = category.CategoryName, facilityName = facility == null ? null : facility.FacilityName })
                .ToListAsync(ct));
        });
        operations.MapPut("/maintenance/{maintenanceId:int}/status", async (int maintenanceId, UpdateOperatorMaintenanceStatusRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
            if (request.Status is not ("InProgress" or "Completed")) return Results.ValidationProblem(new Dictionary<string, string[]> { ["status"] = ["Choose InProgress or Completed."] });
            var task = await db.MaintenanceBlocks.SingleOrDefaultAsync(x => x.MaintenanceId == maintenanceId && x.AssignedToUserId == operatorId && !x.IsCalendarBlock, ct);
            if (task is null) return Results.NotFound(new { message = "Assigned maintenance task not found." });
            if (task.MaintenanceStatus is "Cancelled" or "Completed") return Results.Conflict(new { message = "This maintenance task is already closed." });
            task.MaintenanceStatus = request.Status;
            task.CompletionDate = request.Status == "Completed" ? DateTime.UtcNow : null;
            await db.SaveChangesAsync(ct);
            return Results.Ok(new { task.MaintenanceId, task.MaintenanceStatus, task.CompletionDate });
        });
        return endpoints;
    }

    private static async Task<IResult> CreateBookingAsync(CreateBookingRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        if (!request.DisclosureAccepted) return Results.ValidationProblem(new Dictionary<string, string[]> { ["disclosureAccepted"] = ["Accept the facility disclosure before submitting."] });
        if (!await db.Users.AnyAsync(u => u.UserId == userId && u.AccountStatus == AccountStates.Active, ct)) return Results.Unauthorized();
        var requestedSchedules = request.Schedules.OrderBy(x => x.ScheduleDate).ThenBy(x => x.StartTime).ToArray();
        if (requestedSchedules.Select(x => x.ScheduleDate).Distinct().Count() != requestedSchedules.Length)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Add only one schedule range per date to this booking request."] });
        if (requestedSchedules.Any(x => x.EndTime <= x.StartTime)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Each end time must be later than its start time."] });
        var earliest = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)).AddDays(2);
        if (requestedSchedules.Any(x => x.ScheduleDate < earliest)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["schedules"] = ["Every event date must be at least 48 hours away."] });
        var bookingFor = NormalizeBookingFor(request.BookingFor, out var error);
        if (error is not null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = [error] });

        var user = await db.Users.AsNoTracking().SingleAsync(u => u.UserId == userId, ct);
        if ((user.AccountType == "Outsider" && bookingFor != "Outsider") || (user.AccountType != "Outsider" && bookingFor == "Outsider"))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = ["The booking type must match your account type."] });
        if (bookingFor == "Organization")
        {
            if (request.OrganizationId is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationId"] = ["Select the organization for this booking."] });
            if (user.AccountType == "Student")
            {
                var membershipAllowed = await db.OrganizationMemberships.AnyAsync(m => m.StudentUserId == userId && m.OrganizationId == request.OrganizationId
                    && m.Status == OrganizationMembershipStates.Active && (m.RequestedRole == "President" || m.RequestedRole == "Vice President")
                    && m.Organization.Adviser != null && m.Organization.Adviser.AccountType == "FacultyStaff" && m.Organization.Adviser.AccountStatus == AccountStates.Active, ct);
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
        if (facilities.Any(f => request.NumberOfAttendees > f.Capacity)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["numberOfAttendees"] = ["The number of attendees exceeds a selected facility's capacity."] });
        foreach (var range in requestedSchedules)
        {
            if (!await IsRangeOpenAsync(db, range, ct)) return Results.Conflict(new { message = $"{range.ScheduleDate:yyyy-MM-dd} {range.StartTime:HH:mm}–{range.EndTime:HH:mm} is no longer available or is outside operating hours. Refresh and choose another time." });
        }

        var equipmentRows = new List<EquipmentRecord>();
        if (selectedEquipment.Count > 0)
        {
            var ids = selectedEquipment.Select(x => x.EquipmentId).Distinct().ToArray();
            equipmentRows = await db.Equipment.Where(x => ids.Contains(x.EquipmentId)).ToListAsync(ct);
            if (equipmentRows.Count != ids.Length || selectedEquipment.Any(selection => equipmentRows.SingleOrDefault(x => x.EquipmentId == selection.EquipmentId) is not { EquipmentStatus: "Active" } row || selection.QuantityRequested > row.TotalQuantity))
                return Results.Conflict(new { message = "One or more requested equipment quantities are no longer available." });
        }
        var totalFee = bookingFor is "Personal" or "Outsider"
            ? requestedSchedules.Sum(x => (decimal)Math.Ceiling((x.EndTime.ToTimeSpan() - x.StartTime.ToTimeSpan()).TotalHours / 4d) * 15000m)
            : 0m;
        var afterHours = await RequiresAfterHoursReviewAsync(db, requestedSchedules, ct);
        var now = DateTime.UtcNow;
        var booking = new BookingRecord
        {
            UserId = userId, OrganizationId = request.OrganizationId, BookingTitle = request.BookingTitle.Trim(), BookingFor = bookingFor,
            Purpose = request.Purpose.Trim(), NumberOfAttendees = request.NumberOfAttendees, BookingStatus = "Submitted", DateSubmitted = now,
            TotalFeeAmount = totalFee, DepositRequiredAmount = 0m, DisclosureVersion = DisclosureVersion, DisclosureAcceptedAt = now
        };
        db.Bookings.Add(booking);
        await db.SaveChangesAsync(ct);
        foreach (var range in requestedSchedules)
            db.BookingSchedules.Add(new BookingScheduleRecord { BookingId = booking.BookingId, FacilityId = range.FacilityId, ScheduleDate = range.ScheduleDate, StartTime = range.StartTime, EndTime = range.EndTime });
        var submittedNote = $"Requester accepted {DisclosureVersion}.";
        if (afterHours) submittedNote += " After-hours schedule requested; administrator approval is required.";
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = booking.BookingId, ChangedByUserId = userId, NewStatus = "Submitted", Note = submittedNote, ChangedAt = now });
        var remarks = string.Join("; ", (request.FacilityRequests ?? []).Select(x => x.Trim()).Where(x => x.Length > 0));
        if (!string.IsNullOrWhiteSpace(request.OtherFacilityRequest)) remarks += $"; Other: {request.OtherFacilityRequest.Trim()}";
        if (equipmentRows.Count > 0) remarks += "; Equipment: " + string.Join(", ", selectedEquipment.Select(x => $"{equipmentRows.Single(e => e.EquipmentId == x.EquipmentId).EquipmentName} x{x.QuantityRequested}"));
        db.EquipmentRequests.Add(new EquipmentRequestRecord { BookingId = booking.BookingId, RequestDate = now, RequestStatus = "Pending", Remarks = remarks.Length > 0 ? remarks : null });
        await db.SaveChangesAsync(ct);
        var equipmentRequestId = await db.EquipmentRequests.Where(x => x.BookingId == booking.BookingId).Select(x => x.RequestId).SingleAsync(ct);
        foreach (var selection in selectedEquipment)
            db.EquipmentRequestDetails.Add(new EquipmentRequestDetailRecord { RequestId = equipmentRequestId, EquipmentId = selection.EquipmentId, QuantityRequested = selection.QuantityRequested });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Created("/api/bookings/mine", new { booking.BookingId, booking.BookingTitle, booking.BookingFor, booking.OrganizationId, booking.NumberOfAttendees, booking.BookingStatus, booking.TotalFeeAmount, booking.DepositRequiredAmount, requiresAfterHoursApproval = afterHours, schedules = requestedSchedules });
    }

    private static async Task<bool> IsRangeOpenAsync(KalampusanDbContext db, BookingScheduleSelectionRequest range, CancellationToken ct)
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
        if (await db.BookingSchedules.AnyAsync(s => s.FacilityId == range.FacilityId && s.ScheduleDate == range.ScheduleDate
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

    private static async Task<IResult> DecideBookingAsync(int bookingId, BookingDecisionRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var reviewerId)) return Results.Unauthorized();
        var status = request.Decision.Trim().ToLowerInvariant() switch { "approve" => "Approved", "reject" => "Rejected", "needs-correction" => "NeedsCorrection", _ => null };
        if (status is null) return Results.ValidationProblem(new Dictionary<string, string[]> { ["decision"] = ["Choose approve, reject, or needs-correction."] });
        if (status is "Rejected" or "NeedsCorrection" && string.IsNullOrWhiteSpace(request.Note)) return Results.ValidationProblem(new Dictionary<string, string[]> { ["note"] = ["Give a reason for this decision."] });
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var booking = await db.Bookings.SingleOrDefaultAsync(x => x.BookingId == bookingId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking request not found." });
        if (booking.BookingStatus is not ("Submitted" or "UnderReview" or "NeedsCorrection")) return Results.Conflict(new { message = "This booking request has already been decided." });
        var previous = booking.BookingStatus;
        booking.BookingStatus = status;
        booking.DecisionDate = DateTime.UtcNow;
        booking.ApprovedByUserId = status == "Approved" ? reviewerId : null;
        booking.RejectionReason = status is "Rejected" or "NeedsCorrection" ? request.Note?.Trim() : null;
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = bookingId, ChangedByUserId = reviewerId, PreviousStatus = previous, NewStatus = status, Note = request.Note?.Trim(), ChangedAt = DateTime.UtcNow });
        var message = status switch
        {
            "Approved" => "Your booking request was approved. Check My Bookings for the next steps and payment details, if a fee applies.",
            "Rejected" => $"Your booking request was rejected. Reason: {request.Note!.Trim()}",
            _ => $"Your booking request needs corrections. Admin note: {request.Note!.Trim()}"
        };
        db.Notifications.Add(new NotificationRecord { UserId = booking.UserId, NotificationTitle = $"Booking {status}", NotificationMessage = message, NotificationType = "Booking", RelatedEntityType = "Booking", RelatedEntityId = bookingId, DateCreated = DateTime.UtcNow });
        db.AuditLogs.Add(new AuditLogRecord { UserId = reviewerId, ActionType = $"Booking{status}", EntityName = "Booking", RecordId = bookingId, ActionDescription = $"Booking request #{bookingId} changed from {previous} to {status}.{(string.IsNullOrWhiteSpace(request.Note) ? "" : $" Note: {request.Note.Trim()}")}" });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { booking.BookingId, booking.BookingStatus, booking.DecisionDate, booking.RejectionReason });
    }

    private static async Task<IResult> GetOperatorNotesAsync(int bookingId, KalampusanDbContext db, CancellationToken ct)
    {
        if (!await db.Bookings.AnyAsync(x => x.BookingId == bookingId, ct)) return Results.NotFound(new { message = "Booking not found." });
        const string prefix = "Operator feasibility note: ";
        return Results.Ok(await db.BookingStatusHistory.AsNoTracking().Where(x => x.BookingId == bookingId && x.Note != null && x.Note.StartsWith(prefix))
            .OrderBy(x => x.ChangedAt).Select(x => new { note = x.Note!.Substring(prefix.Length), x.ChangedAt }).ToListAsync(ct));
    }

    private static async Task<IResult> AddOperatorNoteAsync(int bookingId, OperatorBookingNoteRequest request, ClaimsPrincipal principal, KalampusanDbContext db, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
        var booking = await db.Bookings.SingleOrDefaultAsync(x => x.BookingId == bookingId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking not found." });
        if (booking.BookingStatus is not ("Submitted" or "UnderReview")) return Results.Conflict(new { message = "Notes can only be added while a booking is awaiting review." });
        const string prefix = "Operator feasibility note: ";
        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord { BookingId = bookingId, ChangedByUserId = operatorId, PreviousStatus = booking.BookingStatus, NewStatus = booking.BookingStatus, Note = prefix + request.Note.Trim(), ChangedAt = DateTime.UtcNow });
        await db.SaveChangesAsync(ct);
        return Results.Created($"/api/operator/operations/bookings/{bookingId}/notes", new { note = request.Note.Trim() });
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
