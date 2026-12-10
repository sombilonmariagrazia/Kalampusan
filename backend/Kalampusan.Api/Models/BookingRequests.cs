using System.ComponentModel.DataAnnotations;

namespace Kalampusan.Api.Models;

public sealed record CreateBookingRequest(
    [property: Required, MinLength(1), MaxLength(60)] IReadOnlyList<BookingScheduleSelectionRequest> Schedules,
    [property: Required, StringLength(150, MinimumLength = 2)] string BookingTitle,
    [property: Required, StringLength(150, MinimumLength = 2)] string RequesterName,
    [property: Required, StringLength(30, MinimumLength = 7)] string RequesterContactNumber,
    [property: Required, StringLength(255, MinimumLength = 3)] string RequesterAddress,
    [property: Required, StringLength(40)] string BookingFor,
    int? OrganizationId,
    [property: StringLength(150)] string? OrganizationDepartment,
    [property: Required, StringLength(1000, MinimumLength = 5)] string Purpose,
    [property: Range(1, 1000)] int NumberOfAttendees,
    [property: Required, MinLength(1), MaxLength(8)] IReadOnlyList<string> FacilityRequests,
    [property: StringLength(250)] string? OtherFacilityRequest,
    [property: Required] bool DisclosureAccepted,
    IReadOnlyList<EquipmentSelectionRequest>? Equipment);

public sealed record RequestLetterTemplateDraftRequest(
    [property: Required, StringLength(150, MinimumLength = 2)] string BookingTitle,
    [property: Required, StringLength(150, MinimumLength = 2)] string OrganizationDepartment,
    int? OrganizationId,
    [property: Required, StringLength(1000, MinimumLength = 5)] string Purpose,
    [property: Range(1, 1000)] int NumberOfAttendees,
    [property: Required, MinLength(1), MaxLength(60)] IReadOnlyList<BookingScheduleSelectionRequest> Schedules,
    [property: MaxLength(100)] IReadOnlyList<EquipmentSelectionRequest>? Equipment,
    [property: Required, MinLength(1), MaxLength(8)] IReadOnlyList<string> FacilityRequests,
    [property: StringLength(250)] string? OtherFacilityRequest,
    [property: Required, StringLength(150, MinimumLength = 2)] string RequesterName,
    [property: Required, StringLength(30, MinimumLength = 7)] string RequesterContactNumber);

public sealed record VerifyPaymentRequest(
    [property: Required, StringLength(100, MinimumLength = 1)] string ReceiptNumber,
    decimal VerifiedAmount);

public sealed record DepositSubmissionRequest(string? ReceiptNumber, string? PaymentMethod, string? ContentType, string? DataBase64);

public sealed record BookingScheduleSelectionRequest(
    [property: Range(1, int.MaxValue)] int FacilityId,
    [property: Required] DateOnly ScheduleDate,
    [property: Required] TimeOnly StartTime,
    [property: Required] TimeOnly EndTime,
    string RangePurpose = "Event");

public sealed record EquipmentSelectionRequest(
    [property: Range(1, int.MaxValue)] int EquipmentId,
    [property: Range(1, 2000)] int QuantityRequested);

public sealed record CreateEquipmentRequest(
    [property: Required, StringLength(150, MinimumLength = 1)] string EquipmentName,
    [property: StringLength(1000)] string? Description,
    [property: Range(0, 2000)] int TotalQuantity,
    [property: StringLength(100)] string? Condition,
    [property: Required, StringLength(20)] string EquipmentStatus);

public sealed record UpdateEquipmentRequest(
    [property: Required, StringLength(150, MinimumLength = 1)] string EquipmentName,
    [property: StringLength(1000)] string? Description,
    [property: Range(0, 2000)] int TotalQuantity,
    [property: StringLength(100)] string? Condition,
    [property: Required, StringLength(20)] string EquipmentStatus);

public sealed record BookingDecisionRequest(
    [property: Required] string Decision,
    [property: StringLength(500)] string? Note);

public sealed record UpdateBookingCorrectionRequest(
    [property: Required, StringLength(150, MinimumLength = 2)] string BookingTitle,
    [property: Required, StringLength(1000, MinimumLength = 5)] string Purpose,
    [property: Range(1, 1000)] int NumberOfAttendees,
    [property: Required, MinLength(1), MaxLength(60)] IReadOnlyList<BookingScheduleSelectionRequest> Schedules,
    [property: Required, StringLength(1000, MinimumLength = 5)] string Response);
public sealed record CancelBookingRequest([property: Required, StringLength(1000, MinimumLength = 5)] string Reason);
public sealed record EquipmentFulfillmentRequest([property: Required, MinLength(1), MaxLength(100)] IReadOnlyList<EquipmentFulfillmentLineRequest> Details);
public sealed record EquipmentFulfillmentLineRequest([property: Range(1, int.MaxValue)] int RequestDetailId, [property: Range(0, 2000)] int QuantityApproved, [property: Range(0, 2000)] int QuantityIssued, [property: Range(0, 2000)] int QuantityReturned, [property: StringLength(30)] string? ReturnCondition, [property: StringLength(500)] string? Remarks, [property: Range(typeof(decimal), "0", "1000000")] decimal DamageChargeAmount = 0);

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

public sealed record UpdateFacilityCapacityRequest([property: Range(1, 1000)] int Capacity);

public sealed record FacilityBlockRequest(
    [property: Required] DateOnly ScheduleDate,
    [property: Required] TimeOnly StartTime,
    [property: Required] TimeOnly EndTime,
    [property: Required, StringLength(200, MinimumLength = 2)] string PublicReason,
    [property: StringLength(1000)] string? PublicDescription);
