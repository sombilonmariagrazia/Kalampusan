using System.Collections.Concurrent;
using System.Net;
using System.Net.Mail;

namespace Kalampusan.Api.Services;

public sealed record DevelopmentEmail(string To, string Subject, string Code, DateTime SentAtUtc);

public sealed class DevelopmentMailbox
{
    private readonly ConcurrentQueue<DevelopmentEmail> _messages = new();
    public void Add(DevelopmentEmail message)
    {
        _messages.Enqueue(message);
        while (_messages.Count > 50) _messages.TryDequeue(out _);
    }
    public IReadOnlyList<DevelopmentEmail> For(string email) => _messages
        .Where(m => string.Equals(m.To, email, StringComparison.OrdinalIgnoreCase))
        .OrderByDescending(m => m.SentAtUtc)
        .ToList();
}

public interface IEmailSender
{
    Task SendCodeAsync(string email, string name, string purpose, string code, CancellationToken cancellationToken);
    Task SendBookingConfirmationAsync(string email, string name, int bookingId, byte[] pdf, byte[]? requestLetterDocument, CancellationToken cancellationToken);
    Task SendBookingReminderAsync(string email, string name, int bookingId, string bookingTitle, DateOnly scheduleDate, string scheduleSummary, CancellationToken cancellationToken);
    Task SendBookingEventDayReminderAsync(string email, string name, int bookingId, string bookingTitle, DateOnly scheduleDate, TimeOnly startTime, string scheduleSummary, CancellationToken cancellationToken);
}

public sealed class EmailSender(IWebHostEnvironment environment, IConfiguration configuration, DevelopmentMailbox mailbox, ILogger<EmailSender> logger) : IEmailSender
{
    public async Task SendCodeAsync(string email, string name, string purpose, string code, CancellationToken cancellationToken)
    {
        var subject = purpose == "verify" ? "Verify your KALAMPUSAN account" : "Reset your KALAMPUSAN password";
        var host = configuration["Email:SmtpHost"];
        var from = configuration["Email:From"];
        var hasSmtpSettings = !string.IsNullOrWhiteSpace(host)
            || !string.IsNullOrWhiteSpace(from)
            || !string.IsNullOrWhiteSpace(configuration["Email:Username"])
            || !string.IsNullOrWhiteSpace(configuration["Email:Password"]);

        if (environment.IsDevelopment()
            && configuration.GetValue("Email:UseDevelopmentMailbox", true)
            && !hasSmtpSettings)
        {
            mailbox.Add(new DevelopmentEmail(email, subject, code, DateTime.UtcNow));
            logger.LogInformation("Development auth email for {Email}: {Subject}", email, subject);
            return;
        }

        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
            throw new InvalidOperationException("SMTP email delivery is not configured.");

        using var client = new SmtpClient(host, configuration.GetValue("Email:Port", 587))
        {
            EnableSsl = configuration.GetValue("Email:UseSsl", true),
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 15000
        };
        var username = configuration["Email:Username"];
        var password = configuration["Email:Password"];
        if (!string.IsNullOrWhiteSpace(username)) client.Credentials = new NetworkCredential(username, password);
        using var message = new MailMessage(from, email)
        {
            Subject = subject,
            Body = $"Hello {WebUtility.HtmlEncode(name)},\r\n\r\nYour KALAMPUSAN {(purpose == "verify" ? "verification" : "password reset")} code is {code}. It expires in 5 minutes.\r\n\r\nFor your security, you can request up to 3 codes within 3 minutes. After the third request, wait 10 minutes before requesting another code. If you did not request this, you can ignore this email.\r\n\r\nKALAMPUSAN",
            IsBodyHtml = false
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendBookingConfirmationAsync(string email, string name, int bookingId, byte[] pdf, byte[]? requestLetterDocument, CancellationToken cancellationToken)
    {
        var host = configuration["Email:SmtpHost"];
        var from = configuration["Email:From"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
            throw new InvalidOperationException("SMTP email delivery is not configured.");

        using var client = new SmtpClient(host, configuration.GetValue("Email:Port", 587))
        {
            EnableSsl = configuration.GetValue("Email:UseSsl", true),
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 15000
        };
        var username = configuration["Email:Username"];
        var password = configuration["Email:Password"];
        if (!string.IsNullOrWhiteSpace(username)) client.Credentials = new NetworkCredential(username, password);
        using var message = new MailMessage(from, email)
        {
            Subject = $"Your KALAMPUSAN booking is confirmed · BK-{bookingId:D5}",
            Body = $"Hello {name},\r\n\r\nYour gym booking has been confirmed. The approved booking document is attached as a PDF. Please keep it for your records and follow the approved schedule and facility conditions.{(requestLetterDocument is not null ? "\r\n\r\nAn editable organization / department request letter prefilled with this event’s details is also attached." : "")}\r\n\r\nBooking number: BK-{bookingId:D5}\r\n\r\nKALAMPUSAN Gym Booking System",
            IsBodyHtml = false
        };
        using var attachmentStream = new MemoryStream(pdf, writable: false);
        message.Attachments.Add(new Attachment(attachmentStream, $"Kalampusan-Booking-{bookingId}.pdf", "application/pdf"));
        using var requestLetterStream = requestLetterDocument is null ? null : new MemoryStream(requestLetterDocument, writable: false);
        if (requestLetterDocument is not null)
        {
            message.Attachments.Add(new Attachment(requestLetterStream!, "Organization-Department-Request-Letter.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
        }
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendBookingReminderAsync(string email, string name, int bookingId, string bookingTitle, DateOnly scheduleDate, string scheduleSummary, CancellationToken cancellationToken)
    {
        var campusToday = DateOnly.FromDateTime(DateTime.UtcNow.AddHours(8));
        var timing = scheduleDate == campusToday ? "today" : scheduleDate == campusToday.AddDays(1) ? "tomorrow" : $"on {scheduleDate:dddd, MMMM d, yyyy}";
        var host = configuration["Email:SmtpHost"];
        var from = configuration["Email:From"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
            throw new InvalidOperationException("SMTP email delivery is not configured.");

        using var client = new SmtpClient(host, configuration.GetValue("Email:Port", 587))
        {
            EnableSsl = configuration.GetValue("Email:UseSsl", true),
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 15000
        };
        var username = configuration["Email:Username"];
        var password = configuration["Email:Password"];
        if (!string.IsNullOrWhiteSpace(username)) client.Credentials = new NetworkCredential(username, password);
        using var message = new MailMessage(from, email)
        {
            Subject = $"Reminder: your KALAMPUSAN event is {timing} · BK-{bookingId:D5}",
            Body = $"Hello {name},\r\n\r\nThis is a reminder that your event, {bookingTitle}, is scheduled for {timing} ({scheduleDate:dddd, MMMM d, yyyy}).\r\n\r\n{scheduleSummary}\r\n\r\nPlease arrive on time and follow the approved facility conditions. If your plans have changed, open My Bookings to review the available options.\r\n\r\nBooking number: BK-{bookingId:D5}\r\n\r\nKALAMPUSAN Gym Booking System",
            IsBodyHtml = false
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendBookingEventDayReminderAsync(string email, string name, int bookingId, string bookingTitle, DateOnly scheduleDate, TimeOnly startTime, string scheduleSummary, CancellationToken cancellationToken)
    {
        var host = configuration["Email:SmtpHost"];
        var from = configuration["Email:From"];
        if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(from))
            throw new InvalidOperationException("SMTP email delivery is not configured.");

        using var client = new SmtpClient(host, configuration.GetValue("Email:Port", 587))
        {
            EnableSsl = configuration.GetValue("Email:UseSsl", true),
            DeliveryMethod = SmtpDeliveryMethod.Network,
            Timeout = 15000
        };
        var username = configuration["Email:Username"];
        var password = configuration["Email:Password"];
        if (!string.IsNullOrWhiteSpace(username)) client.Credentials = new NetworkCredential(username, password);
        using var message = new MailMessage(from, email)
        {
            Subject = $"Today: your KALAMPUSAN event starts soon · BK-{bookingId:D5}",
            Body = $"Hello {name},\r\n\r\nYour event, {bookingTitle}, is scheduled for today, {scheduleDate:dddd, MMMM d, yyyy}, and begins at {startTime.ToString("hh:mm tt", System.Globalization.CultureInfo.InvariantCulture)}.\r\n\r\n{scheduleSummary}\r\n\r\nPlease arrive on time and follow the approved facility conditions. If your plans have changed, open My Bookings to review the available options.\r\n\r\nBooking number: BK-{bookingId:D5}\r\n\r\nKALAMPUSAN Gym Booking System",
            IsBodyHtml = false
        };
        await client.SendMailAsync(message, cancellationToken);
    }
}
