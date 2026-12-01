using System.Data;
using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Endpoints;

public static class BookingEndpoints
{
    private const string Submitted = "Submitted";
    private const string Held = "Held";
    private const string Available = "Available";
    private const string DisclosureVersion = "booking-disclosure-nda-v1";

    public static IEndpointRouteBuilder MapBookingEndpoints(this IEndpointRouteBuilder endpoints)
    {
        var bookings = endpoints.MapGroup("/api/bookings")
            .WithTags("Bookings")
            .RequireAuthorization(policy => policy.RequireRole("Member"));

        bookings.MapGet("/availability", async (DateOnly? date, AuthDbContext db, CancellationToken ct) =>
        {
            var earliestDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)).AddDays(2);
            var targetDate = date ?? earliestDate;
            if (targetDate < earliestDate)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["date"] = ["Choose a date at least two days from today."] });

            var slots = await db.BookingSchedules.AsNoTracking()
                .Where(schedule => schedule.ScheduleDate == targetDate
                    && schedule.AvailabilityStatus == Available
                    && schedule.Facility.FacilityStatus == "Active")
                .OrderBy(schedule => schedule.StartTime)
                .Select(schedule => new
                {
                    schedule.ScheduleId,
                    schedule.FacilityId,
                    facilityName = schedule.Facility.FacilityName,
                    capacity = schedule.Facility.Capacity,
                    schedule.ScheduleDate,
                    schedule.StartTime,
                    schedule.EndTime
                })
                .ToListAsync(ct);
            return Results.Ok(slots.Select(slot => new
            {
                slot.ScheduleId,
                slot.FacilityId,
                slot.facilityName,
                slot.capacity,
                date = slot.ScheduleDate.ToString("yyyy-MM-dd"),
                startTime = slot.StartTime.ToString("HH:mm"),
                endTime = slot.EndTime.ToString("HH:mm")
            }));
        });

        bookings.MapGet("/equipment", async (AuthDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Equipment.AsNoTracking()
                .Where(item => item.TotalQuantity > 0
                    && item.EquipmentStatus != "Inactive"
                    && item.EquipmentStatus != "Unavailable")
                .OrderBy(item => item.EquipmentName)
                .Select(item => new { item.EquipmentId, item.EquipmentName, item.Description, item.TotalQuantity, item.EquipmentStatus })
                .ToListAsync(ct)));

        bookings.MapGet("/mine", async (ClaimsPrincipal principal, AuthDbContext db, CancellationToken ct) =>
        {
            if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
            var result = await db.Bookings.AsNoTracking()
                .Where(booking => booking.UserId == userId)
                .OrderByDescending(booking => booking.DateSubmitted)
                .Select(booking => new
                {
                    booking.BookingId,
                    booking.BookingTitle,
                    booking.BookingFor,
                    booking.OrganizationDepartment,
                    booking.Purpose,
                    booking.NumberOfAttendees,
                    booking.BookingStatus,
                    booking.DateSubmitted,
                    booking.DecisionDate,
                    booking.RejectionReason,
                    schedule = new
                    {
                        booking.Schedule.ScheduleId,
                        booking.Schedule.ScheduleDate,
                        booking.Schedule.StartTime,
                        booking.Schedule.EndTime,
                        facilityName = booking.Schedule.Facility.FacilityName
                    }
                })
                .ToListAsync(ct);
            return Results.Ok(result);
        });

        bookings.MapPost("", CreateBookingAsync);

        var operatorBookings = endpoints.MapGroup("/api/operator/bookings")
            .WithTags("Booking Review")
            .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));

        operatorBookings.MapGet("", async (AuthDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Bookings.AsNoTracking()
                .OrderBy(booking => booking.BookingFor == "Organization / Department" ? 0 : 1)
                .ThenBy(booking => booking.DateSubmitted)
                .Select(booking => new
                {
                    booking.BookingId,
                    booking.BookingTitle,
                    booking.BookingFor,
                    booking.OrganizationId,
                    booking.OrganizationDepartment,
                    booking.Purpose,
                    booking.NumberOfAttendees,
                    booking.BookingStatus,
                    booking.DateSubmitted,
                    requester = booking.User.FullName,
                    requesterEmail = booking.User.Email,
                    schedule = new
                    {
                        booking.Schedule.ScheduleId,
                        booking.Schedule.ScheduleDate,
                        booking.Schedule.StartTime,
                        booking.Schedule.EndTime,
                        booking.Schedule.AvailabilityStatus,
                        facilityName = booking.Schedule.Facility.FacilityName
                    }
                })
                .ToListAsync(ct)))
            .RequireAuthorization(policy => policy.RequireRole("Admin"));

        operatorBookings.MapPost("/{bookingId:int}/decision", DecideBookingAsync)
            .RequireAuthorization(policy => policy.RequireRole("Admin"));

        var operatorOperations = endpoints.MapGroup("/api/operator/operations")
            .WithTags("Operator Operations")
            .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));

        operatorOperations.MapGet("/bookings", async (AuthDbContext db, CancellationToken ct) =>
        {
            var bookings = await db.Bookings.AsNoTracking()
                .OrderByDescending(booking => booking.DateSubmitted)
                .Select(booking => new
                {
                    booking.BookingId,
                    booking.BookingTitle,
                    booking.BookingFor,
                    booking.OrganizationDepartment,
                    booking.Purpose,
                    booking.NumberOfAttendees,
                    booking.BookingStatus,
                    booking.DateSubmitted,
                    schedule = new
                    {
                        booking.Schedule.ScheduleId,
                        booking.Schedule.ScheduleDate,
                        booking.Schedule.StartTime,
                        booking.Schedule.EndTime,
                        booking.Schedule.AvailabilityStatus,
                        facilityName = booking.Schedule.Facility.FacilityName,
                        capacity = booking.Schedule.Facility.Capacity
                    }
                })
                .ToListAsync(ct);

            var bookingIds = bookings.Select(booking => booking.BookingId).ToArray();
            var facilityRequests = await db.EquipmentRequests.AsNoTracking()
                .Where(request => bookingIds.Contains(request.BookingId))
                .Select(request => new { request.BookingId, request.Remarks })
                .ToListAsync(ct);
            var equipmentRequests = await (
                from request in db.EquipmentRequests.AsNoTracking()
                join detail in db.EquipmentRequestDetails.AsNoTracking() on request.RequestId equals detail.RequestId
                join equipment in db.Equipment.AsNoTracking() on detail.EquipmentId equals equipment.EquipmentId
                where bookingIds.Contains(request.BookingId)
                select new { request.BookingId, equipment.EquipmentName, detail.QuantityRequested }
            ).ToListAsync(ct);
            var facilityNotesByBooking = facilityRequests.GroupBy(item => item.BookingId).ToDictionary(group => group.Key, group => group.First().Remarks);
            var requestsByBooking = equipmentRequests.GroupBy(item => item.BookingId).ToDictionary(group => group.Key, group => group.ToArray());

            return Results.Ok(bookings.Select(booking =>
            {
                var requestedItems = requestsByBooking.GetValueOrDefault(booking.BookingId) ?? [];
                return new
                {
                    booking.BookingId,
                    booking.BookingTitle,
                    booking.BookingFor,
                    booking.OrganizationDepartment,
                    booking.Purpose,
                    booking.NumberOfAttendees,
                    booking.BookingStatus,
                    booking.DateSubmitted,
                    booking.Schedule,
                    facilityAndEquipmentNotes = facilityNotesByBooking.GetValueOrDefault(booking.BookingId),
                    requestedEquipment = requestedItems.Select(item => new { item.EquipmentName, item.QuantityRequested })
                };
            }));
        });

        operatorOperations.MapGet("/equipment", async (AuthDbContext db, CancellationToken ct) =>
        {
            var inventory = await db.Equipment.AsNoTracking()
                .OrderBy(item => item.EquipmentName)
                .Select(item => new { item.EquipmentId, item.EquipmentName, item.Description, item.TotalQuantity, item.Condition, item.EquipmentStatus, item.DateAdded })
                .ToListAsync(ct);
            var requests = await (
                from request in db.EquipmentRequests.AsNoTracking()
                join detail in db.EquipmentRequestDetails.AsNoTracking() on request.RequestId equals detail.RequestId
                join equipment in db.Equipment.AsNoTracking() on detail.EquipmentId equals equipment.EquipmentId
                join booking in db.Bookings.AsNoTracking() on request.BookingId equals booking.BookingId
                select new
                {
                    request.RequestId,
                    booking.BookingId,
                    booking.BookingTitle,
                    booking.BookingStatus,
                    request.RequestStatus,
                    scheduleDate = booking.Schedule.ScheduleDate,
                    equipment.EquipmentName,
                    detail.QuantityRequested,
                    detail.QuantityApproved,
                    detail.QuantityIssued,
                    detail.QuantityReturned
                }
            ).OrderBy(item => item.scheduleDate).ToListAsync(ct);

            return Results.Ok(new
            {
                inventory = inventory.Select(item => new { item.EquipmentId, item.EquipmentName, item.Description, item.TotalQuantity, item.Condition, item.EquipmentStatus, item.DateAdded }),
                requests = requests.Select(item => new
                {
                    item.RequestId,
                    item.BookingId,
                    item.BookingTitle,
                    item.BookingStatus,
                    item.RequestStatus,
                    date = item.scheduleDate.ToString("yyyy-MM-dd"),
                    item.EquipmentName,
                    item.QuantityRequested,
                    item.QuantityApproved,
                    item.QuantityIssued,
                    item.QuantityReturned
                })
            });
        });

        operatorOperations.MapGet("/bookings/{bookingId:int}/notes", async (int bookingId, AuthDbContext db, CancellationToken ct) =>
        {
            if (!await db.Bookings.AnyAsync(booking => booking.BookingId == bookingId, ct))
                return Results.NotFound(new { message = "Booking request not found." });

            const string notePrefix = "Operator feasibility note: ";
            var notes = await db.BookingStatusHistory.AsNoTracking()
                .Where(history => history.BookingId == bookingId && history.Note != null && history.Note.StartsWith(notePrefix))
                .OrderBy(history => history.ChangedAt)
                .Select(history => new
                {
                    note = history.Note!.Substring(notePrefix.Length),
                    history.ChangedAt,
                    author = history.ChangedByUserId == null ? "Operations" : db.Users.Where(user => user.UserId == history.ChangedByUserId).Select(user => user.FullName).FirstOrDefault()
                })
                .ToListAsync(ct);
            return Results.Ok(notes);
        });

        operatorOperations.MapPost("/bookings/{bookingId:int}/notes", async (int bookingId, OperatorBookingNoteRequest request, ClaimsPrincipal principal, AuthDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            if (!TryGetUserId(principal, out var operatorId)) return Results.Unauthorized();
            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var booking = await db.Bookings.SingleOrDefaultAsync(item => item.BookingId == bookingId, ct);
            if (booking is null) return Results.NotFound(new { message = "Booking request not found." });
            if (booking.BookingStatus is not (Submitted or "UnderReview"))
                return Results.Conflict(new { message = "Feasibility notes can only be added while a request is awaiting Admin review." });
            var trimmedNote = request.Note.Trim();
            const string notePrefix = "Operator feasibility note: ";
            db.BookingStatusHistory.Add(new BookingStatusHistoryRecord
            {
                BookingId = bookingId,
                ChangedByUserId = operatorId,
                PreviousStatus = booking.BookingStatus,
                NewStatus = booking.BookingStatus,
                Note = notePrefix + trimmedNote,
                ChangedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/operator/operations/bookings/{bookingId}/notes", new { note = trimmedNote });
        });

        var operatorFacilities = endpoints.MapGroup("/api/operator/facilities")
            .WithTags("Facility Scheduling")
            .RequireAuthorization(policy => policy.RequireRole("Operator", "Admin"));

        operatorFacilities.MapGet("", async (AuthDbContext db, CancellationToken ct) =>
            Results.Ok(await db.Facilities.AsNoTracking()
                .OrderBy(facility => facility.FacilityName)
                .Select(facility => new { facility.FacilityId, facility.FacilityName, facility.CampusName, facility.BuildingOrArea, facility.Capacity, facility.FacilityStatus })
                .ToListAsync(ct)));

        operatorFacilities.MapPost("", async (CreateFacilityRequest request, AuthDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            var name = request.FacilityName.Trim();
            var campus = request.CampusName.Trim();
            var area = request.BuildingOrArea.Trim();
            if (await db.Facilities.AnyAsync(facility => facility.FacilityName == name && facility.CampusName == campus && facility.BuildingOrArea == area, ct))
                return Results.Conflict(new { message = "That facility is already listed." });

            var facility = new FacilityRecord
            {
                FacilityName = name,
                CampusName = campus,
                BuildingOrArea = area,
                Capacity = request.Capacity,
                LocationNotes = request.LocationNotes?.Trim(),
                Description = request.Description?.Trim(),
                FacilityStatus = "Active"
            };
            db.Facilities.Add(facility);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/operator/facilities/{facility.FacilityId}", new { facility.FacilityId, facility.FacilityName, facility.CampusName, facility.BuildingOrArea, facility.Capacity, facility.FacilityStatus });
        }).RequireAuthorization(policy => policy.RequireRole("Admin"));

        operatorFacilities.MapGet("/{facilityId:int}/schedules", async (int facilityId, AuthDbContext db, CancellationToken ct) =>
        {
            if (!await db.Facilities.AnyAsync(facility => facility.FacilityId == facilityId, ct))
                return Results.NotFound(new { message = "Facility not found." });
            var rows = await db.BookingSchedules.AsNoTracking()
                .Where(schedule => schedule.FacilityId == facilityId)
                .OrderBy(schedule => schedule.ScheduleDate).ThenBy(schedule => schedule.StartTime)
                .Select(schedule => new { schedule.ScheduleId, schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, schedule.AvailabilityStatus, schedule.Remarks })
                .ToListAsync(ct);
            return Results.Ok(rows.Select(row => new
            {
                row.ScheduleId,
                date = row.ScheduleDate.ToString("yyyy-MM-dd"),
                startTime = row.StartTime.ToString("HH:mm"),
                endTime = row.EndTime.ToString("HH:mm"),
                row.AvailabilityStatus,
                row.Remarks
            }));
        });

        operatorFacilities.MapPost("/{facilityId:int}/schedules", async (int facilityId, CreateScheduleRequest request, AuthDbContext db, CancellationToken ct) =>
        {
            var errors = Validate(request);
            if (errors is not null) return Results.ValidationProblem(errors);
            var facility = await db.Facilities.SingleOrDefaultAsync(item => item.FacilityId == facilityId && item.FacilityStatus == "Active", ct);
            if (facility is null) return Results.NotFound(new { message = "Active facility not found." });
            var duration = request.EndTime.ToTimeSpan() - request.StartTime.ToTimeSpan();
            if (duration <= TimeSpan.Zero || duration > TimeSpan.FromHours(4))
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["endTime"] = ["Schedule duration must be after the start time and no longer than four hours."] });
            var earliestDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)).AddDays(2);
            if (request.ScheduleDate < earliestDate)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["scheduleDate"] = ["Add available slots at least two days in advance, matching the booking notice rule."] });

            await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
            var overlaps = await db.BookingSchedules.AnyAsync(schedule =>
                schedule.FacilityId == facilityId
                && schedule.ScheduleDate == request.ScheduleDate
                && schedule.StartTime < request.EndTime
                && schedule.EndTime > request.StartTime, ct);
            if (overlaps) return Results.Conflict(new { message = "This schedule overlaps an existing facility slot." });

            var schedule = new BookingScheduleRecord
            {
                FacilityId = facilityId,
                ScheduleDate = request.ScheduleDate,
                StartTime = request.StartTime,
                EndTime = request.EndTime,
                AvailabilityStatus = Available,
                Remarks = request.Remarks?.Trim()
            };
            db.BookingSchedules.Add(schedule);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return Results.Created($"/api/operator/facilities/{facilityId}/schedules/{schedule.ScheduleId}", new { schedule.ScheduleId, schedule.FacilityId, schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, schedule.AvailabilityStatus });
        }).RequireAuthorization(policy => policy.RequireRole("Admin"));
        return endpoints;
    }

    private static async Task<IResult> CreateBookingAsync(
        CreateBookingRequest request,
        ClaimsPrincipal principal,
        AuthDbContext db,
        CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors is not null) return Results.ValidationProblem(errors);
        if (!TryGetUserId(principal, out var userId)) return Results.Unauthorized();
        if (!request.DisclosureAccepted)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["disclosureAccepted"] = ["Accept the facility disclosure before submitting the request."] });

        var user = await db.Users.AsNoTracking()
            .SingleOrDefaultAsync(item => item.UserId == userId && item.AccountStatus == AccountStates.Active, ct);
        if (user is null) return Results.Unauthorized();

        var bookingFor = request.BookingFor.Trim();
        var isOrganizationBooking = string.Equals(bookingFor, "Organization / Department", StringComparison.OrdinalIgnoreCase);
        var isOutsiderBooking = string.Equals(bookingFor, "Outsider", StringComparison.OrdinalIgnoreCase);
        var isPersonalBooking = string.Equals(bookingFor, "Personal Use", StringComparison.OrdinalIgnoreCase);
        if (!isOrganizationBooking && !isOutsiderBooking && !isPersonalBooking)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = ["Choose an available booking type."] });

        if (user.AccountType == "Outsider" && !isOutsiderBooking)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = ["Outsider accounts must submit as an outsider."] });
        if (user.AccountType != "Outsider" && isOutsiderBooking)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["bookingFor"] = ["Only outsider accounts can submit as an outsider."] });

        if (isOrganizationBooking && string.IsNullOrWhiteSpace(request.OrganizationDepartment))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationDepartment"] = ["Choose an organization or department."] });
        if (!isOrganizationBooking && request.OrganizationId is not null)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationId"] = ["Personal and outsider requests cannot be submitted for an organization."] });

        if (isOrganizationBooking && user.AccountType == "Student")
        {
            if (request.OrganizationId is null)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["organizationId"] = ["Choose the organization where your adviser-approved role is active."] });
            var eligible = await db.OrganizationMembershipApprovals.AnyAsync(membership =>
                membership.StudentUserId == userId
                && membership.OrganizationId == request.OrganizationId
                && membership.Status == OrganizationMembershipStates.Active
                && (membership.RequestedRole == "President" || membership.RequestedRole == "Vice President")
                && membership.Organization.Adviser != null
                && membership.Organization.Adviser.AccountType == "FacultyStaff"
                && membership.Organization.Adviser.AccountStatus == AccountStates.Active, ct);
            if (!eligible)
                return Results.Forbid();
        }
        else if (isOrganizationBooking && user.AccountType is not ("FacultyStaff" or "Student"))
            return Results.Forbid();

        var requestedEquipment = request.Equipment ?? Array.Empty<EquipmentSelectionRequest>();
        if (requestedEquipment.GroupBy(item => item.EquipmentId).Any(group => group.Count() > 1))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipment"] = ["List each equipment item only once."] });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var schedule = await db.BookingSchedules.Include(item => item.Facility)
            .SingleOrDefaultAsync(item => item.ScheduleId == request.ScheduleId, ct);
        if (schedule is null || schedule.Facility.FacilityStatus != "Active")
            return Results.NotFound(new { message = "The selected gym schedule is not available." });

        if (schedule.AvailabilityStatus != Available)
            return Results.Conflict(new { message = "That time slot is no longer available. Refresh the schedule and choose another slot." });

        var earliestDate = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)).AddDays(2);
        if (schedule.ScheduleDate < earliestDate)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["scheduleId"] = ["Submit booking requests at least two days before the activity."] });

        var duration = schedule.EndTime.ToTimeSpan() - schedule.StartTime.ToTimeSpan();
        if (duration <= TimeSpan.Zero || duration > TimeSpan.FromHours(4))
            return Results.Conflict(new { message = "The selected schedule is invalid. Gym requests may be up to four hours long." });
        if (request.NumberOfAttendees > schedule.Facility.Capacity)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["numberOfAttendees"] = [$"The selected facility capacity is {schedule.Facility.Capacity}."] });

        var equipmentRows = new List<EquipmentRecord>();
        if (requestedEquipment.Count > 0)
        {
            var ids = requestedEquipment.Select(item => item.EquipmentId).Distinct().ToArray();
            equipmentRows = await db.Equipment.Where(item => ids.Contains(item.EquipmentId)).ToListAsync(ct);
            if (equipmentRows.Count != ids.Length)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["equipment"] = ["One or more selected equipment items are no longer available."] });
            foreach (var selection in requestedEquipment)
            {
                var item = equipmentRows.Single(row => row.EquipmentId == selection.EquipmentId);
                if (item.TotalQuantity <= 0 || item.EquipmentStatus is "Inactive" or "Unavailable" || selection.QuantityRequested > item.TotalQuantity)
                    return Results.Conflict(new { message = $"The requested quantity for {item.EquipmentName} exceeds its listed inventory." });
            }
        }

        var now = DateTime.UtcNow;
        var booking = new BookingRecord
        {
            UserId = userId,
            ScheduleId = schedule.ScheduleId,
            OrganizationId = isOrganizationBooking && user.AccountType == "Student" ? request.OrganizationId : null,
            BookingTitle = request.BookingTitle.Trim(),
            BookingFor = bookingFor,
            OrganizationDepartment = isOrganizationBooking ? request.OrganizationDepartment?.Trim() : null,
            Purpose = request.Purpose.Trim(),
            NumberOfAttendees = request.NumberOfAttendees,
            BookingStatus = Submitted,
            DateSubmitted = now
        };
        db.Bookings.Add(booking);
        schedule.AvailabilityStatus = Held;
        await db.SaveChangesAsync(ct);

        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord
        {
            BookingId = booking.BookingId,
            ChangedByUserId = userId,
            PreviousStatus = null,
            NewStatus = Submitted,
            Note = $"Requester accepted {DisclosureVersion}.",
            ChangedAt = now
        });

        var facilityRequests = string.Join(", ", request.FacilityRequests.Select(value => value.Trim()).Where(value => value.Length > 0));
        var equipmentNotes = equipmentRows.Count == 0
            ? "No inventory equipment requested."
            : string.Join("; ", requestedEquipment.Select(selection => $"{equipmentRows.Single(item => item.EquipmentId == selection.EquipmentId).EquipmentName}: {selection.QuantityRequested}"));
        var remarks = $"Facility options: {facilityRequests}. {equipmentNotes}";
        if (!string.IsNullOrWhiteSpace(request.OtherFacilityRequest)) remarks += $" Other: {request.OtherFacilityRequest.Trim()}";
        if (remarks.Length > 500) remarks = remarks[..500];

        var equipmentRequest = new EquipmentRequestRecord
        {
            BookingId = booking.BookingId,
            RequestDate = now,
            RequestStatus = "Pending",
            Remarks = remarks
        };
        db.EquipmentRequests.Add(equipmentRequest);
        await db.SaveChangesAsync(ct);

        foreach (var selection in requestedEquipment)
        {
            db.EquipmentRequestDetails.Add(new EquipmentRequestDetailRecord
            {
                RequestId = equipmentRequest.RequestId,
                EquipmentId = selection.EquipmentId,
                QuantityRequested = selection.QuantityRequested,
                QuantityApproved = null,
                QuantityIssued = 0,
                QuantityReturned = 0
            });
        }
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return Results.Created($"/api/bookings/mine", new
        {
            booking.BookingId,
            booking.BookingTitle,
            booking.BookingFor,
            booking.OrganizationDepartment,
            booking.NumberOfAttendees,
            booking.BookingStatus,
            booking.DateSubmitted,
            schedule = new { schedule.ScheduleId, schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, facilityName = schedule.Facility.FacilityName }
        });
    }

    private static async Task<IResult> DecideBookingAsync(
        int bookingId,
        BookingDecisionRequest request,
        ClaimsPrincipal principal,
        AuthDbContext db,
        CancellationToken ct)
    {
        if (!TryGetUserId(principal, out var reviewerId)) return Results.Unauthorized();
        var decision = request.Decision.Trim().ToLowerInvariant();
        var nextStatus = decision switch
        {
            "approve" => "Approved",
            "reject" => "Rejected",
            "needs-correction" => "NeedsCorrection",
            _ => null
        };
        if (nextStatus is null)
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["decision"] = ["Choose approve, reject, or needs-correction."] });
        if (nextStatus is "Rejected" or "NeedsCorrection" && string.IsNullOrWhiteSpace(request.Note))
            return Results.ValidationProblem(new Dictionary<string, string[]> { ["note"] = ["Provide a reason when rejecting a request or asking for corrections."] });

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var booking = await db.Bookings.Include(item => item.Schedule)
            .SingleOrDefaultAsync(item => item.BookingId == bookingId, ct);
        if (booking is null) return Results.NotFound(new { message = "Booking request not found." });
        if (booking.BookingStatus is not (Submitted or "UnderReview" or "NeedsCorrection"))
            return Results.Conflict(new { message = "This booking request has already been decided." });

        var previousStatus = booking.BookingStatus;
        var now = DateTime.UtcNow;
        booking.BookingStatus = nextStatus;
        booking.DecisionDate = now;
        booking.ApprovedByUserId = nextStatus == "Approved" ? reviewerId : null;
        booking.RejectionReason = nextStatus is "Rejected" or "NeedsCorrection" ? request.Note?.Trim() : null;
        if (nextStatus == "Approved") booking.Schedule.AvailabilityStatus = "Booked";
        else if (nextStatus == "Rejected") booking.Schedule.AvailabilityStatus = Available;

        db.BookingStatusHistory.Add(new BookingStatusHistoryRecord
        {
            BookingId = booking.BookingId,
            ChangedByUserId = reviewerId,
            PreviousStatus = previousStatus,
            NewStatus = nextStatus,
            Note = request.Note?.Trim(),
            ChangedAt = now
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return Results.Ok(new { booking.BookingId, booking.BookingStatus, booking.DecisionDate });
    }

    private static bool TryGetUserId(ClaimsPrincipal principal, out int userId) =>
        int.TryParse(principal.FindFirstValue(ClaimTypes.NameIdentifier), out userId);

    private static Dictionary<string, string[]>? Validate(CreateBookingRequest request)
    {
        var context = new ValidationContext(request);
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(request, context, results, validateAllProperties: true)) return null;
        return results.SelectMany(result => result.MemberNames.DefaultIfEmpty("request"), (result, member) => (member, message: result.ErrorMessage ?? "Invalid value."))
            .GroupBy(item => item.member)
            .ToDictionary(group => group.Key, group => group.Select(item => item.message).ToArray());
    }

    private static Dictionary<string, string[]>? Validate<T>(T request) where T : class
    {
        var context = new ValidationContext(request);
        var results = new List<ValidationResult>();
        if (Validator.TryValidateObject(request, context, results, validateAllProperties: true)) return null;
        return results.SelectMany(result => result.MemberNames.DefaultIfEmpty("request"), (result, member) => (member, message: result.ErrorMessage ?? "Invalid value."))
            .GroupBy(item => item.member)
            .ToDictionary(group => group.Key, group => group.Select(item => item.message).ToArray());
    }
}
