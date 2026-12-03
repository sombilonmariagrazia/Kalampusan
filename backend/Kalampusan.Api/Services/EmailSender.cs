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
    Task SendBookingConfirmationAsync(string email, string name, int bookingId, byte[] pdf, CancellationToken cancellationToken);
}

public sealed class EmailSender(IWebHostEnvironment environment, IConfiguration configuration, DevelopmentMailbox mailbox, ILogger<EmailSender> logger) : IEmailSender
{
    public async Task SendCodeAsync(string email, string name, string purpose, string code, CancellationToken cancellationToken)
    {
        var subject = purpose == "verify" ? "Verify your KALAMPUSAN account" : "Reset your KALAMPUSAN password";
        if (environment.IsDevelopment() && configuration.GetValue("Email:UseDevelopmentMailbox", true))
        {
            mailbox.Add(new DevelopmentEmail(email, subject, code, DateTime.UtcNow));
            logger.LogInformation("Development auth email for {Email}: {Subject}; code {Code}", email, subject, code);
            return;
        }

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
            Subject = subject,
            Body = $"Hello {WebUtility.HtmlEncode(name)},\r\n\r\nYour KALAMPUSAN verification code is {code}. It expires in 10 minutes. If you did not request this, you can ignore this email.\r\n\r\nKALAMPUSAN",
            IsBodyHtml = false
        };
        await client.SendMailAsync(message, cancellationToken);
    }

    public async Task SendBookingConfirmationAsync(string email, string name, int bookingId, byte[] pdf, CancellationToken cancellationToken)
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
            Subject = $"Your KALAMPUSAN booking is confirmed · KAL-{bookingId:D6}",
            Body = $"Hello {name},\r\n\r\nYour gym booking has been confirmed. The approved booking document is attached as a PDF. Please keep it for your records and follow the approved schedule and facility conditions.\r\n\r\nBooking number: KAL-{bookingId:D6}\r\n\r\nKALAMPUSAN Gym Booking System",
            IsBodyHtml = false
        };
        using var attachmentStream = new MemoryStream(pdf, writable: false);
        message.Attachments.Add(new Attachment(attachmentStream, $"Kalampusan-Booking-{bookingId}.pdf", "application/pdf"));
        await client.SendMailAsync(message, cancellationToken);
    }
}
