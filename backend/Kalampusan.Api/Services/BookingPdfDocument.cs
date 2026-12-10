using System.Globalization;
using System.Buffers.Binary;
using System.IO.Compression;
using System.Text;
using Kalampusan.Api.Models;

namespace Kalampusan.Api.Services;

public static class BookingPdfDocument
{
    private const double PageWidth = 595.28;
    private const double PageHeight = 841.89;
    private const double Left = 72;
    private const double Right = PageWidth - 72;

    public static byte[] Create(BookingRecord booking, string requester, string? requesterEmail, string? organization,
        string? facilityRequests, string approver,
        IReadOnlyList<(DateOnly Date, TimeOnly Start, TimeOnly End, string Facility, string RangePurpose)> schedules,
        IReadOnlyList<(string Name, int Quantity)> equipment, PaymentRecord? deposit, byte[]? logoPng = null)
    {
        var reference = $"BK-{booking.BookingId:D5}";
        var paid = deposit?.AmountPaid ?? 0m;
        var remaining = Math.Max(0m, booking.TotalFeeAmount - paid);
        var amountDueNow = Math.Max(0m, booking.DepositRequiredAmount - paid);
        var baseRentalFee = booking.BookingFor is "Personal" or "Outsider"
            ? schedules.Where(item => item.RangePurpose == "Event").GroupBy(item => item.Date).Sum(day => (decimal)Math.Ceiling(day.Sum(item => (item.End - item.Start).TotalHours) / 4d) * 15000m)
            : 0m;
        var status = booking.TotalFeeAmount <= 0m ? "APPROVED / NO FEE" : paid > 0m ? "APPROVED / DEPOSIT VERIFIED" : "APPROVED / UNPAID";
        var pdf = new A4PdfDocument(status, logoPng is { Length: > 0 } ? CreateInlineLogo(logoPng) : null);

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
            var blocks = (int)Math.Ceiling(baseRentalFee / 15000m);
            pdf.DrawRow("Outside base rental", $"PHP 15,000 per 4-hour block x {blocks} block(s)");
        }
        pdf.DrawRow("Total assessed fee", Money(booking.TotalFeeAmount));
        pdf.DrawRow("Payment status", booking.TotalFeeAmount <= 0m ? "No payment required" : paid > 0m ? "Deposit paid - verified" : "Unpaid");
        if (booking.TotalFeeAmount > 0m)
        {
            pdf.DrawAmountBanner(paid > 0m ? "BALANCE AFTER EVENT" : "AMOUNT DUE", Money(paid > 0m ? remaining : amountDueNow));
            if (paid > 0m) pdf.DrawRow("Verified deposit", Money(paid));
        }

        pdf.DrawSection("PAYMENT RECORD");
        var cashierText = booking.TotalFeeAmount <= 0m
            ? "No payment is due for this booking. Keep this confirmation and follow the approved schedule and facility rules."
            : paid > 0m
                ? $"Your deposit has been verified. The remaining balance of {Money(remaining)} is due after the event. Keep your cashier receipt or GCash transaction confirmation for your records."
                : $"Pay {Money(amountDueNow)} in person at the campus cashier or through the official campus GCash instructions. Submit the receipt or transaction reference and proof in My Bookings for Admin verification. This confirmation is not proof of payment.";
        pdf.DrawParagraph(cashierText, 11, 14, 74);

        pdf.DrawSection("ACCEPTANCE & POLICY ACKNOWLEDGMENT");
        var acceptedDate = booking.DisclosureAcceptedAt == default
            ? "on submission"
            : booking.DisclosureAcceptedAt.ToLocalTime().ToString("MMM d, yyyy h:mm tt", CultureInfo.InvariantCulture);
        pdf.DrawParagraph($"The requester accepted the facility rules, privacy, payment, cancellation, and damage responsibility terms ({booking.DisclosureVersion}) on {acceptedDate}. CTU-affiliated students, faculty, staff, and recognized organizations are not charged for damage. For outsider bookings, campus staff assess repair or replacement costs for damaged or missing items; air-conditioning use itself has no additional fee, and the PHP 400 per hour air-conditioning damage rate applies only when damage is reported and assessed. Assessed charges are payable through the campus cashier. If a verified deposit was paid and the booking is cancelled, 50% is retained and the remaining 50% is refunded by cheque after campus staff record it. The campus's official policies take precedence.", 11, 14, 74);

        pdf.DrawApprovalAndSignatures(reference, approver, requester,
            booking.DecisionDate?.ToLocalTime().ToString("MMM d, yyyy", CultureInfo.InvariantCulture) ?? "On file");
        pdf.DrawFooter(reference);
        return pdf.ToBytes();
    }

    public static byte[] CreatePaymentReceipt(BookingRecord booking, PaymentRecord payment, string requester,
        string? requesterEmail, string? organization, IReadOnlyList<(DateOnly Date, TimeOnly Start, TimeOnly End, string Facility, string RangePurpose)> schedules,
        byte[]? logoPng = null)
    {
        var reference = $"BK-{booking.BookingId:D5}";
        var pdf = new A4PdfDocument("PAYMENT VERIFIED", logoPng is { Length: > 0 } ? CreateInlineLogo(logoPng) : null, "OFFICIAL PAYMENT RECEIPT");
        pdf.DrawSection("OFFICIAL PAYMENT RECEIPT");
        pdf.DrawRow("Receipt reference", payment.ReceiptNumber);
        pdf.DrawRow("Booking reference", reference);
        pdf.DrawRow("Issued", payment.VerifiedAt?.ToLocalTime().ToString("MMM d, yyyy h:mm tt", CultureInfo.InvariantCulture));
        pdf.DrawRow("Payment method", payment.PaymentMethod == "GCash" ? "GCash" : "In person at campus cashier");
        pdf.DrawSection("PAYER & BOOKING");
        pdf.DrawRow("Payer", requester);
        pdf.DrawRow("Email", requesterEmail);
        pdf.DrawRow("Organization", organization ?? booking.OrganizationDepartment);
        pdf.DrawRow("Event", booking.BookingTitle);
        pdf.DrawRow("Event date(s)", string.Join(", ", schedules.Where(row => row.RangePurpose != "Setup").Select(row => row.Date.ToString("MMM d, yyyy", CultureInfo.InvariantCulture)).Distinct()));
        pdf.DrawSection("PAYMENT DETAILS");
        pdf.DrawRow("Payment type", payment.PaymentType);
        pdf.DrawAmountBanner("AMOUNT RECEIVED", Money(payment.AmountPaid ?? 0m));
        pdf.DrawParagraph("Payment was reviewed and recorded by an administrator against the submitted cashier receipt or GCash transaction proof. Keep this receipt with your booking confirmation.", 10, 14, 82);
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

    private static string? CreateInlineLogo(byte[] png)
    {
        if (png.Length < 33 || !png.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 })) return null;
        var width = checked((int)BinaryPrimitives.ReadUInt32BigEndian(png.AsSpan(16, 4)));
        var height = checked((int)BinaryPrimitives.ReadUInt32BigEndian(png.AsSpan(20, 4)));
        var bitDepth = png[24];
        var colorType = png[25];
        var channels = colorType == 6 ? 4 : colorType == 2 ? 3 : 0;
        if (width < 1 || height < 1 || width > 4096 || height > 4096 || bitDepth != 8 || channels == 0) return null;
        using var compressed = new MemoryStream();
        for (var offset = 8; offset + 12 <= png.Length;)
        {
            var length = checked((int)BinaryPrimitives.ReadUInt32BigEndian(png.AsSpan(offset, 4)));
            if (length < 0 || offset + 12L + length > png.Length) return null;
            var type = Encoding.ASCII.GetString(png, offset + 4, 4);
            if (type == "IDAT") compressed.Write(png, offset + 8, length);
            offset += length + 12;
            if (type == "IEND") break;
        }
        compressed.Position = 0;
        using var inflater = new ZLibStream(compressed, CompressionMode.Decompress);
        var stride = checked(width * channels);
        var decoded = new byte[checked(height * stride)];
        var scanline = new byte[stride + 1];
        var previous = new byte[stride];
        for (var row = 0; row < height; row++)
        {
            inflater.ReadExactly(scanline);
            var filter = scanline[0];
            var current = decoded.AsSpan(row * stride, stride);
            var filtered = scanline.AsSpan(1);
            for (var index = 0; index < stride; index++)
            {
                var left = index >= channels ? current[index - channels] : 0;
                var above = previous[index];
                var upperLeft = index >= channels ? previous[index - channels] : 0;
                var predictor = filter switch
                {
                    0 => 0,
                    1 => left,
                    2 => above,
                    3 => (left + above) / 2,
                    4 => Paeth(left, above, upperLeft),
                    _ => throw new InvalidDataException("Unsupported PNG filter.")
                };
                current[index] = unchecked((byte)(filtered[index] + predictor));
            }
            current.CopyTo(previous);
        }
        const int targetWidth = 120;
        var targetHeight = Math.Max(1, (int)Math.Round((double)height * targetWidth / width));
        var rgb = new byte[targetWidth * targetHeight * 3];
        for (var y = 0; y < targetHeight; y++)
        for (var x = 0; x < targetWidth; x++)
        {
            var source = ((Math.Min(height - 1, y * height / targetHeight) * width) + Math.Min(width - 1, x * width / targetWidth)) * channels;
            var target = (y * targetWidth + x) * 3;
            var alpha = channels == 4 ? decoded[source + 3] : 255;
            for (var color = 0; color < 3; color++) rgb[target + color] = (byte)((decoded[source + color] * alpha + 255 * (255 - alpha)) / 255);
        }
        return Convert.ToHexString(rgb);
    }

    private static int Paeth(int left, int above, int upperLeft)
    {
        var estimate = left + above - upperLeft;
        var leftDistance = Math.Abs(estimate - left);
        var aboveDistance = Math.Abs(estimate - above);
        var upperLeftDistance = Math.Abs(estimate - upperLeft);
        return leftDistance <= aboveDistance && leftDistance <= upperLeftDistance ? left : aboveDistance <= upperLeftDistance ? above : upperLeft;
    }

    private sealed class A4PdfDocument(string status, string? inlineLogo, string documentTitle = "BOOKING CONFIRMATION - NOT A RECEIPT")
    {
        private readonly List<StringBuilder> pages = [new()];
        private StringBuilder current => pages[^1];
        private double y = 678;

        public void DrawNotice(string title, string message)
        {
            EnsureSpace(56);
            Rect(Left, y - 51, Right - Left, 49, 1f, 0.96f, 0.90f);
            Text(Left + 12, y - 16, title, 10, true, 0.63f, 0.29f, 0.02f);
            var lines = Wrap(message, 82);
            for (var index = 0; index < lines.Count; index++)
                Text(Left + 12, y - 31 - (index * 12), lines[index], 9.5, false, 0.38f, 0.32f, 0.25f);
            y -= 67;
        }

        public void DrawSection(string title)
        {
            EnsureSpace(27);
            Text(Left, y, title, 12, true, 0.04f, 0.37f, 0.25f);
            Line(Left, y - 6, Right, y - 6, 0.86f, 0.90f, 0.87f, 0.7);
            y -= 18;
        }

        public void DrawRow(string label, string? value)
        {
            var lines = Wrap(value ?? "-", 55);
            var height = lines.Count * 14 + 1;
            EnsureSpace(height);
            Text(Left, y, label, 9.5, false, 0.42f, 0.46f, 0.44f);
            for (var index = 0; index < lines.Count; index++)
                Text(Left + 132, y - (index * 14), lines[index], 10.5, true, 0.13f, 0.19f, 0.16f);
            y -= height;
        }

        public void DrawParagraph(string text, double fontSize, double leading, int maxChars)
        {
            var lines = Wrap(text, maxChars);
            EnsureSpace(lines.Count * leading + 6);
            foreach (var line in lines)
            {
                Text(Left, y, line, fontSize, false, 0.28f, 0.33f, 0.30f);
                y -= leading;
            }
            y -= 3;
        }

        public void DrawAmountBanner(string label, string amount)
        {
            EnsureSpace(39);
            Rect(Left, y - 29, Right - Left, 33, 0.91f, 0.96f, 0.93f);
            Text(Left + 12, y - 12, label, 9, true, 0.64f, 0.30f, 0.06f);
            Text(Right - 136, y - 16, amount, 14, true, 0.04f, 0.37f, 0.25f);
            y -= 40;
        }

        public void DrawApprovalAndSignatures(string reference, string approver, string requester, string approvalDate)
        {
            EnsureSpace(96);
            Line(Left, y + 1, Right, y + 1, 0.86f, 0.90f, 0.87f, 0.6);
            Text(Left, y - 14, $"Approval reference: {reference}", 8.5, false, 0.35f, 0.39f, 0.36f);
            Text(Left + 210, y - 14, $"Approval date: {approvalDate}", 8.5, false, 0.35f, 0.39f, 0.36f);
            y -= 25;
            var secondColumn = Left + 237;
            Text(Left, y, "APPROVING OFFICER", 9, true, 0.04f, 0.37f, 0.25f);
            Text(secondColumn, y, "REQUESTER ACKNOWLEDGMENT", 9, true, 0.04f, 0.37f, 0.25f);
            y -= 24;
            Line(Left, y, Left + 213, y, 0.62f, 0.67f, 0.64f, 0.7);
            Line(secondColumn, y, Right, y, 0.62f, 0.67f, 0.64f, 0.7);
            y -= 12;
            Text(Left, y, $"Name: {approver}", 8.5, false, 0.35f, 0.39f, 0.36f);
            Text(secondColumn, y, $"Name: {Shorten(requester)}", 8.5, false, 0.35f, 0.39f, 0.36f);
            y -= 12;
            Text(Left, y, "Title: __________________________", 8.5, false, 0.35f, 0.39f, 0.36f);
            Text(secondColumn, y, "Title: __________________________", 8.5, false, 0.35f, 0.39f, 0.36f);
            y -= 12;
            Text(Left, y, "Date: __________________________", 8.5, false, 0.35f, 0.39f, 0.36f);
            Text(secondColumn, y, "Date: __________________________", 8.5, false, 0.35f, 0.39f, 0.36f);
        }

        public void DrawFooter(string reference)
        {
            for (var index = 0; index < pages.Count; index++)
            {
                var page = pages[index];
                if (inlineLogo is not null)
                    page.Append("q 28 0 0 25 72 758 cm BI /W 120 /H 107 /CS /RGB /BPC 8 /F /AHx ID\n").Append(inlineLogo).Append(">\nEI Q\n");
                else
                    page.Append("q 0.02 0.39 0.27 rg 72 758 28 25 re f Q\nBT /F2 14 Tf 79 766 Td (K) Tj ET\n");
                page.Append("BT /F2 12 Tf 108 778 Td (KALAMPUSAN) Tj ET\n")
                    .Append("BT /F1 7.5 Tf 108 764 Td (CEBU TECHNOLOGICAL UNIVERSITY - ARGAO CAMPUS) Tj ET\n")
                    .Append("q 0.02 0.39 0.27 RG 1.5 w 72 750 m 523.28 750 l S Q\n")
                    .Append("q 0.91 0.66 0.05 rg 477 748 46 3 re f Q\n")
                    .Append("BT /F2 16 Tf 72 728 Td (").Append(Escape(documentTitle)).Append(") Tj ET\n")
                    .Append("BT /F1 10 Tf 72 708 Td (Reservation reference: ").Append(Escape(reference)).Append(") Tj ET\n")
                    .Append("q 1 0.95 0.87 rg 402 697 121 18 re f Q\n")
                    .Append("BT /F2 7.5 Tf 408 703 Td (").Append(Escape(status)).Append(") Tj ET\n");
                var footer = documentTitle == "OFFICIAL PAYMENT RECEIPT"
                    ? $"OFFICIAL PAYMENT RECEIPT / {reference}"
                    : $"BOOKING CONFIRMATION - NOT PROOF OF PAYMENT / {reference}";
                var body = page.ToString();
                page.Clear();
                page.Append("0.4 0.45 0.43 rg\nBT /F1 8 Tf 72 51 Td (").Append(Escape(footer)).Append(") Tj ET\n")
                    .Append("BT /F1 8 Tf 484 51 Td (").Append(index + 1).Append(" / ").Append(pages.Count).Append(") Tj ET\n")
                    .Append("q 0.83 0.87 0.84 RG 0.7 w 72 72 m 523.28 72 l S Q\n")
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
            if (y - amount >= 84) return;
            pages.Add(new StringBuilder());
            y = 678;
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
