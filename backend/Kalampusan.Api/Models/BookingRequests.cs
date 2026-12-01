using System.ComponentModel.DataAnnotations;

namespace Kalampusan.Api.Models;

public sealed record CreateBookingRequest(
    [property: Required, MinLength(1), MaxLength(30)] IReadOnlyList<BookingScheduleSelectionRequest> Schedules,
    [property: Required, StringLength(150, MinimumLength = 2)] string BookingTitle,
    [property: Required, StringLength(40)] string BookingFor,
    int? OrganizationId,
    [property: StringLength(150)] string? OrganizationDepartment,
    [property: Required, StringLength(1000, MinimumLength = 5)] string Purpose,
    [property: Range(1, 2000)] int NumberOfAttendees,
    [property: Required, MinLength(1), MaxLength(8)] IReadOnlyList<string> FacilityRequests,
    [property: StringLength(250)] string? OtherFacilityRequest,
    [property: Required] bool DisclosureAccepted,
    IReadOnlyList<EquipmentSelectionRequest>? Equipment);

public sealed record BookingScheduleSelectionRequest(
    [property: Range(1, int.MaxValue)] int FacilityId,
    [property: Required] DateOnly ScheduleDate,
    [property: Required] TimeOnly StartTime,
    [property: Required] TimeOnly EndTime);

public sealed record EquipmentSelectionRequest(
    [property: Range(1, int.MaxValue)] int EquipmentId,
    [property: Range(1, 2000)] int QuantityRequested);

public sealed record BookingDecisionRequest(
    [property: Required] string Decision,
    [property: StringLength(500)] string? Note);

public sealed record OperatorBookingNoteRequest(
    [property: Required, StringLength(450, MinimumLength = 5)] string Note);

public sealed record CreateFacilityRequest(
    [property: Required, StringLength(150, MinimumLength = 2)] string FacilityName,
    [property: Required, StringLength(150, MinimumLength = 2)] string CampusName,
    [property: Required, StringLength(150, MinimumLength = 2)] string BuildingOrArea,
    [property: Range(1, 10000)] int Capacity,
    [property: StringLength(255)] string? LocationNotes,
    [property: StringLength(1000)] string? Description);

public sealed record CreateScheduleRequest(
    DateOnly ScheduleDate,
    TimeOnly StartTime,
    TimeOnly EndTime,
    [property: StringLength(500)] string? Remarks);

public sealed record OperatingHoursRequest(
    [property: Range(0, 6)] byte DayOfWeek,
    [property: Required] TimeOnly OpeningTime,
    [property: Required] TimeOnly ClosingTime,
    bool IsActive = true,
    DateOnly? EffectiveFrom = null,
    DateOnly? EffectiveTo = null);

public sealed record FacilityBlockRequest(
    [property: Required] DateOnly ScheduleDate,
    [property: Required] TimeOnly StartTime,
    [property: Required] TimeOnly EndTime,
    [property: Required, StringLength(200, MinimumLength = 2)] string PublicReason,
    [property: StringLength(1000)] string? PublicDescription);
