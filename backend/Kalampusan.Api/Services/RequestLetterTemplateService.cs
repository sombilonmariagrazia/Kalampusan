using System.Globalization;
using System.IO.Compression;
using System.Text;
using System.Xml.Linq;
using Kalampusan.Api.Data;
using Kalampusan.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Services;

public sealed class RequestLetterTemplateService(KalampusanDbContext db)
{
    private const string TemplateResource = "Kalampusan.Api.EmailTemplates.OrganizationDepartmentRequestLetterTemplate.docx";
    private const string WordDocumentPart = "word/document.xml";
    private const string WordMimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    public async Task<byte[]> CreateDraftAsync(RequestLetterTemplateDraftRequest request, string requesterEmail, CancellationToken ct)
    {
        var facilityIds = request.Schedules.Select(schedule => schedule.FacilityId).Distinct().ToArray();
        var facilityNames = await db.Facilities.AsNoTracking().Where(facility => facilityIds.Contains(facility.FacilityId))
            .ToDictionaryAsync(facility => facility.FacilityId, facility => facility.FacilityName, ct);
        if (facilityNames.Count != facilityIds.Length) throw new InvalidDataException("A selected facility could not be found.");

        var equipmentIds = (request.Equipment ?? []).Select(item => item.EquipmentId).Distinct().ToArray();
        var equipmentNames = equipmentIds.Length == 0
            ? new Dictionary<int, string>()
            : await db.Equipment.AsNoTracking().Where(item => equipmentIds.Contains(item.EquipmentId))
                .ToDictionaryAsync(item => item.EquipmentId, item => item.EquipmentName, ct);
        if (equipmentNames.Count != equipmentIds.Length) throw new InvalidDataException("A selected equipment item could not be found.");

        var equipment = (request.Equipment ?? []).Where(item => item.QuantityRequested > 0)
            .Select(item => $"{equipmentNames[item.EquipmentId]} x {item.QuantityRequested}");
        var requests = request.FacilityRequests.Where(item => !string.IsNullOrWhiteSpace(item)).Select(CleanLine).ToList();
        if (!string.IsNullOrWhiteSpace(request.OtherFacilityRequest)) requests.Add(CleanLine(request.OtherFacilityRequest));
        requests.AddRange(equipment);
        var scheduleRows = request.Schedules.Select(schedule => new LetterSchedule(
            schedule.ScheduleDate, schedule.StartTime, schedule.EndTime,
            facilityNames[schedule.FacilityId], schedule.RangePurpose == "Setup" ? "Setup" : "Event")).ToArray();
        var data = new LetterData(
            request.BookingTitle, request.OrganizationDepartment, request.Purpose,
            request.NumberOfAttendees, request.RequesterName, request.RequesterContactNumber,
            requesterEmail, requests, scheduleRows);
        return CreateDocument(data);
    }

    public async Task<byte[]?> CreateForBookingAsync(int bookingId, int userId, CancellationToken ct)
    {
        var booking = await db.Bookings.AsNoTracking().SingleOrDefaultAsync(item => item.BookingId == bookingId && item.UserId == userId, ct);
        if (booking is null || booking.BookingFor != "Organization") return null;

        var schedules = await (from schedule in db.BookingSchedules.AsNoTracking()
            join facility in db.Facilities.AsNoTracking() on schedule.FacilityId equals facility.FacilityId
            where schedule.BookingId == bookingId
            orderby schedule.ScheduleDate, schedule.StartTime
            select new LetterSchedule(schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, facility.FacilityName,
                schedule.Remarks == "RangePurpose:Setup" ? "Setup" : "Event")).ToListAsync(ct);
        var equipment = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
            join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
            join item in db.Equipment.AsNoTracking() on detail.EquipmentId equals item.EquipmentId
            where request.BookingId == bookingId && request.RequestStatus != "Cancelled"
            select $"{item.EquipmentName} x {detail.QuantityRequested}").ToListAsync(ct);
        var facilityRequests = await db.EquipmentRequests.AsNoTracking().Where(request => request.BookingId == bookingId)
            .Select(request => request.Remarks).SingleOrDefaultAsync(ct);
        var requests = facilityRequests?.Split("; Equipment:", StringSplitOptions.None)[0]
            .Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
            .Where(item => !string.IsNullOrWhiteSpace(item)).Select(CleanLine).ToList() ?? [];
        requests.AddRange(equipment);
        var email = await db.Users.AsNoTracking().Where(user => user.UserId == userId).Select(user => user.Email).SingleOrDefaultAsync(ct) ?? "";
        var data = new LetterData(
            booking.BookingTitle, booking.OrganizationDepartment ?? "Organization / Department", booking.Purpose,
            booking.NumberOfAttendees, booking.RequesterName, booking.RequesterContactNumber,
            email, requests, schedules);
        return CreateDocument(data);
    }

    private static byte[] CreateDocument(LetterData data)
    {
        var assembly = typeof(RequestLetterTemplateService).Assembly;
        using var template = assembly.GetManifestResourceStream(TemplateResource)
            ?? throw new InvalidOperationException("The organization / department request-letter template is missing from the API build.");
        using var output = new MemoryStream();
        using (var sourceArchive = new ZipArchive(template, ZipArchiveMode.Read, leaveOpen: true))
        using (var resultArchive = new ZipArchive(output, ZipArchiveMode.Create, leaveOpen: true))
        {
            foreach (var entry in sourceArchive.Entries)
            {
                var target = resultArchive.CreateEntry(entry.FullName, CompressionLevel.Optimal);
                using var entryStream = entry.Open();
                using var targetStream = target.Open();
                if (!string.Equals(entry.FullName, WordDocumentPart, StringComparison.Ordinal))
                {
                    entryStream.CopyTo(targetStream);
                    continue;
                }

                var document = XDocument.Load(entryStream, LoadOptions.PreserveWhitespace);
                var replacements = BuildReplacements(data);
                foreach (var textNode in document.DescendantNodes().OfType<XText>())
                    foreach (var (placeholder, value) in replacements)
                        if (textNode.Value.Contains(placeholder, StringComparison.Ordinal))
                            textNode.Value = textNode.Value.Replace(placeholder, value, StringComparison.Ordinal);
                document.Save(targetStream, SaveOptions.DisableFormatting);
            }
        }
        return output.ToArray();
    }

    private static Dictionary<string, string> BuildReplacements(LetterData data)
    {
        var events = data.Schedules.Where(item => item.Purpose == "Event").OrderBy(item => item.Date).ThenBy(item => item.Start).ToArray();
        var setup = data.Schedules.Where(item => item.Purpose == "Setup").OrderBy(item => item.Date).ThenBy(item => item.Start).ToArray();
        var scheduleDates = events.Select(item => item.Date.ToString("dddd, MMMM d, yyyy", CultureInfo.InvariantCulture)).Distinct().ToArray();
        var scheduleTimes = events.Select(item => $"{item.Date.ToString("MMM d, yyyy", CultureInfo.InvariantCulture)}: {item.Start.ToString("h:mm tt", CultureInfo.InvariantCulture)} to {item.End.ToString("h:mm tt", CultureInfo.InvariantCulture)}")
            .Concat(setup.Select(item => $"Setup access on {item.Date.ToString("MMM d, yyyy", CultureInfo.InvariantCulture)}: {item.Start.ToString("h:mm tt", CultureInfo.InvariantCulture)} to {item.End.ToString("h:mm tt", CultureInfo.InvariantCulture)}"));
        var facilities = data.Schedules.Select(item => item.Facility).Distinct(StringComparer.OrdinalIgnoreCase).ToArray();
        var support = data.Requests.Count == 0 ? "Gym reservation only; no additional equipment or assistance requested." : string.Join("; ", data.Requests);
        var today = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8)).ToString("MMMM d, yyyy", CultureInfo.InvariantCulture);

        return new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["[Date]"] = today,
            ["[Event Name]"] = CleanLine(data.Title),
            ["[Organization / Department]"] = CleanLine(data.Organization),
            ["[venue]"] = facilities.Length == 0 ? "KALAMPUSAN Gymnasium" : string.Join(", ", facilities),
            ["[purpose or objective]"] = CleanLine(data.Purpose),
            ["[number of participants]"] = data.Attendees.ToString(CultureInfo.InvariantCulture),
            ["[List each event date]"] = scheduleDates.Length == 0 ? "Date to be confirmed" : string.Join("; ", scheduleDates),
            ["[Start and end time for each date; include setup access if needed]"] = string.Join("; ", scheduleTimes),
            ["[Requested facility]"] = facilities.Length == 0 ? "KALAMPUSAN Gymnasium" : string.Join(", ", facilities),
            ["[Number and audience]"] = $"{data.Attendees.ToString(CultureInfo.InvariantCulture)} participants",
            ["[List items, quantities, services, or other support needed]"] = support,
            ["[Contact Person]"] = CleanLine(data.RequesterName),
            ["[Phone Number]"] = CleanLine(data.RequesterPhone),
            ["[Email Address]"] = CleanLine(data.RequesterEmail)
        };
    }

    private static string CleanLine(string? value) => string.Join(" ", (value ?? "").Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries));

    private sealed record LetterData(string Title, string Organization, string Purpose, int Attendees,
        string RequesterName, string RequesterPhone, string RequesterEmail, IReadOnlyList<string> Requests,
        IReadOnlyList<LetterSchedule> Schedules);

    private sealed record LetterSchedule(DateOnly Date, TimeOnly Start, TimeOnly End, string Facility, string Purpose);
}
