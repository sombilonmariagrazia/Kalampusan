using System.Globalization;
using System.Text;
using Kalampusan.Api.Models;

namespace Kalampusan.Api.Services;

public static class BookingPdfDocument
{
    private const double PageWidth = 595.28;
    private const double PageHeight = 841.89;
    private const double Left = 44;
    private const double Right = 551;

    public static byte[] Create(BookingRecord booking, string requester, string? requesterEmail, string? organization,
        string? facilityRequests, string approver,
        IReadOnlyList<(DateOnly Date, TimeOnly Start, TimeOnly End, string Facility, string RangePurpose)> schedules,
        IReadOnlyList<(string Name, int Quantity)> equipment, PaymentRecord? deposit)
    {
        var reference = $"KAL-{booking.BookingId:D6}";
        var paid = deposit?.AmountPaid ?? 0m;
        var remaining = Math.Max(0m, booking.TotalFeeAmount - paid);
        var amountDueNow = Math.Max(0m, booking.DepositRequiredAmount - paid);
        var status = booking.TotalFeeAmount <= 0m ? "APPROVED / NO FEE" : paid > 0m ? "APPROVED / DEPOSIT VERIFIED" : "APPROVED / UNPAID";
        var pdf = new A4PdfDocument(status);

        var notice = booking.TotalFeeAmount <= 0m
            ? "This document confirms your approved reservation. No payment is due for this booking."
            : paid > 0m
                ? "This document confirms your approved reservation. Deposit payment was verified separately."
                : "Issued after booking approval, even while unpaid. This document confirms the reservation only.";
        pdf.DrawNotice("NOT PROOF OF PAYMENT", notice);

        pdf.DrawSection("REQUESTER DETAILS");
        pdf.DrawRow("Requester / organization", Join(requester, organization ?? booking.OrganizationDepartment));
        pdf.DrawRow("Classification", Classification(booking.BookingFor));
        pdf.DrawRow("Contact no. / email", Join(booking.RequesterContactNumber, requesterEmail));
        pdf.DrawRow("Address", booking.RequesterAddress);

        pdf.DrawSection("APPROVED RESERVATION");
        pdf.DrawRow("Event", booking.BookingTitle);
        foreach (var schedule in schedules.OrderBy(row => row.Date).ThenBy(row => row.Start))
        {
            var duration = schedule.End - schedule.Start;
            pdf.DrawRow(schedule.RangePurpose == "Setup" ? "Setup schedule" : "Approved schedule",
                $"{schedule.Date:MMM d, yyyy}  |  {schedule.Start:hh:mm tt}-{schedule.End:hh:mm tt}  |  {duration.Hours + (duration.Days * 24)} hours");
        }
        pdf.DrawRow("Facility", string.Join(", ", schedules.Select(row => row.Facility).Distinct(StringComparer.OrdinalIgnoreCase)));
        pdf.DrawRow("Facility requests", string.IsNullOrWhiteSpace(facilityRequests) ? "None requested" : facilityRequests);
        if (equipment.Count > 0)
            pdf.DrawRow("Equipment", string.Join(", ", equipment.Select(item => $"{item.Name} x {item.Quantity}")));
        pdf.DrawRow("Expected attendees", booking.NumberOfAttendees.ToString(CultureInfo.InvariantCulture));

        pdf.DrawSection("FEE ASSESSMENT & PAYMENT");
        if (booking.TotalFeeAmount <= 0m)
        {
            pdf.DrawRow("Fee assessment", "Recognized school or academic booking - no rental fee");
        }
        else
        {
            var blocks = (int)Math.Ceiling(booking.TotalFeeAmount / 15000m);
            pdf.DrawRow("Outside base rental", $"PHP 15,000 per 4-hour block x {blocks} block(s)");
        }
        pdf.DrawRow("Total assessed fee", Money(booking.TotalFeeAmount));
        pdf.DrawRow("Payment status", booking.TotalFeeAmount <= 0m ? "No payment required" : paid > 0m ? "Deposit paid - verified" : "Unpaid");
        if (booking.TotalFeeAmount > 0m)
        {
            pdf.DrawAmountBanner(paid > 0m ? "BALANCE AFTER EVENT" : "AMOUNT DUE", Money(paid > 0m ? remaining : amountDueNow));
            if (paid > 0m) pdf.DrawRow("Verified deposit", Money(paid));
        }

        pdf.DrawSection("CAMPUS CASHIER INSTRUCTIONS");
        var cashierText = booking.TotalFeeAmount <= 0m
            ? "No payment is due for this booking. Keep this confirmation and follow the approved schedule and facility rules."
            : paid > 0m
                ? $"Your deposit has been verified. The remaining balance of {Money(remaining)} is due after the event. Keep the cashier receipt for your records."
                : $"Bring booking reference {reference} to the campus cashier and pay {Money(amountDueNow)}. Give the cashier receipt number to the administrator for verification. This confirmation is not proof of payment.";
        pdf.DrawParagraph(cashierText, 8, 11, 95);

        pdf.DrawSection("ACCEPTANCE & POLICY ACKNOWLEDGMENT");
        var acceptedDate = booking.DisclosureAcceptedAt == default
            ? "on submission"
            : booking.DisclosureAcceptedAt.ToLocalTime().ToString("MMM d, yyyy h:mm tt", CultureInfo.InvariantCulture);
        pdf.DrawParagraph($"The requester accepted the facility disclosure and confidentiality acknowledgment ({booking.DisclosureVersion}) on {acceptedDate}. Use only the approved schedule, supervise attendees, follow campus safety instructions, return equipment, and leave the facility clean. The campus's official policies take precedence.", 7.5, 10, 100);

        pdf.DrawApprovalAndSignatures(reference, approver, requester,
            booking.DecisionDate?.ToLocalTime().ToString("MMM d, yyyy", CultureInfo.InvariantCulture) ?? "On file");
        pdf.DrawFooter(reference);
        return pdf.ToBytes();
    }

    private static string Classification(string bookingFor) => bookingFor switch
    {
        "FacultyStaff" => "Faculty / staff",
        "Organization" => "Recognized organization / department",
        "Outsider" => "Outsider / external organization",
        "Personal" => "Personal use",
        _ => bookingFor
    };

    private static string Join(string? first, string? second)
    {
        var values = new[] { first, second }.Where(value => !string.IsNullOrWhiteSpace(value));
        return string.Join("  |  ", values);
    }

    private static string Money(decimal value) => $"PHP {value:N2}";

    private sealed class A4PdfDocument(string status)
    {
        private readonly List<StringBuilder> pages = [new()];
        private StringBuilder current => pages[^1];
        private double y = 728;

        public void DrawNotice(string title, string message)
        {
            EnsureSpace(36);
            Rect(Left, y - 25, Right - Left, 27, 1f, 0.96f, 0.90f);
            Text(Left + 10, y - 9, title, 7.5, true, 0.63f, 0.29f, 0.02f);
            Text(Left + 139, y - 9, message, 7, false, 0.38f, 0.32f, 0.25f);
            y -= 39;
        }

        public void DrawSection(string title)
        {
            EnsureSpace(24);
            Text(Left, y, title, 8.2, true, 0.04f, 0.37f, 0.25f);
            Line(Left, y - 4, Right, y - 4, 0.86f, 0.90f, 0.87f, 0.6);
            y -= 16;
        }

        public void DrawRow(string label, string? value)
        {
            var lines = Wrap(value ?? "-", 77);
            var height = lines.Count * 10.5 + 2;
            EnsureSpace(height);
            Text(Left, y, label, 7.2, false, 0.42f, 0.46f, 0.44f);
            for (var index = 0; index < lines.Count; index++)
                Text(Left + 128, y - (index * 10.5), lines[index], 7.4, true, 0.13f, 0.19f, 0.16f);
            y -= height;
        }

        public void DrawParagraph(string text, double fontSize, double leading, int maxChars)
        {
            var lines = Wrap(text, maxChars);
            EnsureSpace(lines.Count * leading + 3);
            foreach (var line in lines)
            {
                Text(Left, y, line, fontSize, false, 0.28f, 0.33f, 0.30f);
                y -= leading;
            }
            y -= 3;
        }

        public void DrawAmountBanner(string label, string amount)
        {
            EnsureSpace(33);
            Rect(Left, y - 24, Right - Left, 27, 0.91f, 0.96f, 0.93f);
            Text(Left + 10, y - 8, label, 7, true, 0.64f, 0.30f, 0.06f);
            Text(Right - 116, y - 11, amount, 11, true, 0.04f, 0.37f, 0.25f);
            y -= 34;
        }

        public void DrawApprovalAndSignatures(string reference, string approver, string requester, string approvalDate)
        {
            EnsureSpace(90);
            Line(Left, y + 1, Right, y + 1, 0.86f, 0.90f, 0.87f, 0.6);
            Text(Left, y - 12, $"Approval reference: {reference}", 7, false, 0.35f, 0.39f, 0.36f);
            Text(Left + 180, y - 12, $"Approval date: {approvalDate}", 7, false, 0.35f, 0.39f, 0.36f);
            y -= 25;
            Text(Left, y, "APPROVING OFFICER", 7.2, true, 0.04f, 0.37f, 0.25f);
            Text(Left + 266, y, "REQUESTER ACKNOWLEDGMENT", 7.2, true, 0.04f, 0.37f, 0.25f);
            y -= 24;
            Line(Left, y, Left + 215, y, 0.62f, 0.67f, 0.64f, 0.6);
            Line(Left + 266, y, Right, y, 0.62f, 0.67f, 0.64f, 0.6);
            y -= 11;
            Text(Left, y, $"Name: {approver}", 6.7, false, 0.35f, 0.39f, 0.36f);
            Text(Left + 266, y, $"Name: {Shorten(requester)}", 6.7, false, 0.35f, 0.39f, 0.36f);
            y -= 10;
            Text(Left, y, "Title: __________________________", 6.7, false, 0.35f, 0.39f, 0.36f);
            Text(Left + 266, y, "Title: __________________________", 6.7, false, 0.35f, 0.39f, 0.36f);
            y -= 10;
            Text(Left, y, "Date: __________________________", 6.7, false, 0.35f, 0.39f, 0.36f);
            Text(Left + 266, y, "Date: __________________________", 6.7, false, 0.35f, 0.39f, 0.36f);
        }

        public void DrawFooter(string reference)
        {
            for (var index = 0; index < pages.Count; index++)
            {
                var page = pages[index];
                page.Append("q 0.02 0.39 0.27 rg 44 799 28 28 re f Q\n")
                    .Append("BT /F2 14 Tf 51 807 Td (K) Tj ET\n")
                    .Append("BT /F2 11 Tf 80 817 Td (KALAMPUSAN) Tj ET\n")
                    .Append("BT /F1 6 Tf 80 805 Td (CEBU TECHNOLOGICAL UNIVERSITY - ARGAO CAMPUS) Tj ET\n")
                    .Append("q 0.02 0.39 0.27 RG 1.5 w 44 790 m 551 790 l S Q\n")
                    .Append("q 0.91 0.66 0.05 rg 505 788 46 3 re f Q\n")
                    .Append("BT /F2 12 Tf 44 769 Td (BOOKING CONFIRMATION - NOT A RECEIPT) Tj ET\n")
                    .Append("BT /F1 8 Tf 44 753 Td (Reservation reference: ").Append(Escape(reference)).Append(") Tj ET\n")
                    .Append("q 1 0.95 0.87 rg 430 746 121 16 re f Q\n")
                    .Append("BT /F2 6.5 Tf 436 751 Td (").Append(Escape(status)).Append(") Tj ET\n");
                var footer = $"BOOKING CONFIRMATION - NOT PROOF OF PAYMENT / {reference}";
                var body = page.ToString();
                page.Clear();
                page.Append("0.4 0.45 0.43 rg\nBT /F1 6.5 Tf 44 35 Td (").Append(Escape(footer)).Append(") Tj ET\n")
                    .Append("BT /F1 6.5 Tf 527 35 Td (").Append(index + 1).Append(" / ").Append(pages.Count).Append(") Tj ET\n")
                    .Append("q 0.83 0.87 0.84 RG 0.6 w 44 48 m 551 48 l S Q\n")
                    .Append(body);
            }
        }

        public byte[] ToBytes()
        {
            var objects = new List<string> { "<< /Type /Catalog /Pages 2 0 R >>", "", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>" };
            var pageIds = new List<int>();
            foreach (var page in pages)
            {
                var pageId = objects.Count + 1;
                var contentId = pageId + 1;
                pageIds.Add(pageId);
                var stream = page.ToString();
                objects.Add($"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {PageWidth.ToString(CultureInfo.InvariantCulture)} {PageHeight.ToString(CultureInfo.InvariantCulture)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {contentId} 0 R >>");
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

        private void EnsureSpace(double amount)
        {
            if (y - amount >= 62) return;
            pages.Add(new StringBuilder());
            y = 728;
        }

        private void Text(double x, double baseline, string value, double size, bool bold, double red, double green, double blue)
        {
            var face = bold ? "F2" : "F1";
            var safe = Normalize(value);
            current.Append(CultureInfo.InvariantCulture, $"{red:0.###} {green:0.###} {blue:0.###} rg\nBT /{face} {size:0.##} Tf {x:0.##} {baseline:0.##} Td ({Escape(safe)}) Tj ET\n");
        }

        private void Rect(double x, double bottom, double width, double height, double red, double green, double blue) =>
            current.Append(CultureInfo.InvariantCulture, $"q {red:0.###} {green:0.###} {blue:0.###} rg {x:0.##} {bottom:0.##} {width:0.##} {height:0.##} re f Q\n");

        private void Line(double x1, double y1, double x2, double y2, double red, double green, double blue, double width) =>
            current.Append(CultureInfo.InvariantCulture, $"q {red:0.###} {green:0.###} {blue:0.###} RG {width:0.##} w {x1:0.##} {y1:0.##} m {x2:0.##} {y2:0.##} l S Q\n");

        private static List<string> Wrap(string value, int maxChars)
        {
            var words = Normalize(value).Split(' ', StringSplitOptions.RemoveEmptyEntries);
            var result = new List<string>();
            var line = new StringBuilder();
            foreach (var word in words)
            {
                if (line.Length > 0 && line.Length + word.Length + 1 > maxChars)
                {
                    result.Add(line.ToString());
                    line.Clear();
                }
                if (line.Length > 0) line.Append(' ');
                line.Append(word.Length > maxChars ? word[..maxChars] : word);
            }
            if (line.Length > 0) result.Add(line.ToString());
            if (result.Count == 0) result.Add("-");
            return result;
        }
    }

    private static string Normalize(string value)
    {
        var normalized = value.Replace('₱', 'P').Normalize(NormalizationForm.FormD);
        var result = new StringBuilder();
        foreach (var character in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(character) == UnicodeCategory.NonSpacingMark) continue;
            result.Append(character <= 127 ? character : '?');
        }
        return result.ToString();
    }

    private static string Escape(string value) => value.Replace("\\", "\\\\").Replace("(", "\\(").Replace(")", "\\)");
    private static string Shorten(string value) => value.Length <= 36 ? value : value[..33] + "...";
}
