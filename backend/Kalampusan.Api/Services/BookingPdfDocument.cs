using System.Globalization;
using System.Text;
using Kalampusan.Api.Models;

namespace Kalampusan.Api.Services;

public static class BookingPdfDocument
{
    public static byte[] Create(BookingRecord booking, string requester, string? organization, string approver,
        IReadOnlyList<(DateOnly Date, TimeOnly Start, TimeOnly End, string Facility, string RangePurpose)> schedules,
        IReadOnlyList<(string Name, int Quantity)> equipment, PaymentRecord? deposit)
    {
        var lines = new List<string>
        {
            "CEBU TECHNOLOGICAL UNIVERSITY - ARGAO CAMPUS",
            "KALAMPUSAN GYMNASIUM - APPROVED BOOKING",
            $"Booking number: KAL-{booking.BookingId:D6}    Status: {booking.BookingStatus}",
            $"Requester: {requester}",
            $"Organization / department: {organization ?? booking.OrganizationDepartment ?? "Personal use"}",
            $"Event: {booking.BookingTitle}",
            "Purpose:"
        };
        lines.AddRange(Wrap(booking.Purpose, 96));
        lines.Add($"Attendees: {booking.NumberOfAttendees}");
        lines.Add("Approved schedule:");
        lines.AddRange(schedules.OrderBy(row => row.Date).ThenBy(row => row.Start).Select(row =>
            $"  {row.Date:MMM d, yyyy} | {row.Start:HH:mm}-{row.End:HH:mm} | {row.RangePurpose} | {row.Facility}"));
        lines.Add("Facility and equipment needs:");
        if (equipment.Count == 0) lines.Add("  No equipment items requested.");
        else lines.AddRange(equipment.Select(item => $"  {item.Name} x {item.Quantity}"));
        lines.Add("Conditions: Use only the approved schedule. Follow campus safety instructions, supervise attendees, return equipment, and leave the facility clean.");
        lines.Add($"Fee total: PHP {booking.TotalFeeAmount:N2}");
        lines.Add($"Deposit required: PHP {booking.DepositRequiredAmount:N2}");
        lines.Add($"Deposit recorded: PHP {(deposit?.AmountPaid ?? 0m):N2}");
        lines.Add($"Remaining balance: PHP {Math.Max(0, booking.TotalFeeAmount - (deposit?.AmountPaid ?? 0m)):N2} (due after the event)");
        lines.Add($"Approved by: {approver}");
        lines.Add($"Generated: {DateTime.Now:MMM d, yyyy h:mm tt}");
        lines.Add("This approved booking document is valid only for the schedule listed above.");

        var pages = lines.SelectMany(line => Wrap(line, 108)).Chunk(47).Select(chunk => chunk.ToArray()).ToArray();
        var objects = new List<string> { "<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>" };
        var pageIds = new List<int>();
        foreach (var page in pages)
        {
            var pageId = objects.Count + 1;
            var contentId = pageId + 1;
            pageIds.Add(pageId);
            var content = new StringBuilder("BT\n/F1 10 Tf\n50 752 Td\n14 TL\n");
            foreach (var line in page) content.Append('(').Append(Escape(line)).Append(") Tj T*\n");
            content.Append("ET\n");
            var stream = content.ToString();
            objects.Add($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents {contentId} 0 R >>");
            objects.Add($"<< /Length {Encoding.ASCII.GetByteCount(stream)} >>\nstream\n{stream}endstream");
        }
        objects[1] = $"<< /Type /Pages /Kids [{string.Join(' ', pageIds.Select(id => $"{id} 0 R"))}] /Count {pageIds.Count} >>";
        var pdf = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int> { 0 };
        for (var index = 0; index < objects.Count; index++)
        {
            offsets.Add(Encoding.ASCII.GetByteCount(pdf.ToString()));
            pdf.Append(index + 1).Append(" 0 obj\n").Append(objects[index]).Append("\nendobj\n");
        }
        var xref = Encoding.ASCII.GetByteCount(pdf.ToString());
        pdf.Append("xref\n0 ").Append(objects.Count + 1).Append("\n0000000000 65535 f \n");
        foreach (var offset in offsets.Skip(1)) pdf.Append(offset.ToString("D10", CultureInfo.InvariantCulture)).Append(" 00000 n \n");
        pdf.Append("trailer\n<< /Size ").Append(objects.Count + 1).Append(" /Root 1 0 R >>\nstartxref\n").Append(xref).Append("\n%%EOF");
        return Encoding.ASCII.GetBytes(pdf.ToString());
    }

    private static IEnumerable<string> Wrap(string? value, int max)
    {
        var normalized = (value ?? string.Empty).Replace('₱', 'P').Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder();
        foreach (var character in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark) continue;
            builder.Append(character <= 127 ? character : '?');
        }
        var words = builder.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var line = new StringBuilder();
        foreach (var word in words)
        {
            if (line.Length > 0 && line.Length + word.Length + 1 > max) { yield return line.ToString(); line.Clear(); }
            if (line.Length > 0) line.Append(' ');
            line.Append(word.Length > max ? word[..max] : word);
        }
        if (line.Length > 0) yield return line.ToString();
        if (words.Length == 0) yield return "";
    }

    private static string Escape(string value) => value.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)");
}
