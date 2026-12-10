using Kalampusan.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace Kalampusan.Api.Services;

public sealed class BookingDocumentService(KalampusanDbContext db)
{
    public async Task<byte[]> CreateVerifiedDepositReceiptAsync(int bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.Bookings.AsNoTracking()
            .Include(item => item.Schedules).ThenInclude(schedule => schedule.Facility)
            .SingleOrDefaultAsync(item => item.BookingId == bookingId, cancellationToken)
            ?? throw new InvalidOperationException("Booking was not found while creating its payment receipt.");
        var payment = await db.Payments.AsNoTracking()
            .Where(item => item.BookingId == bookingId && item.PaymentType == "Deposit" && item.PaymentStatus == "Verified")
            .OrderByDescending(item => item.VerifiedAt).FirstOrDefaultAsync(cancellationToken)
            ?? throw new InvalidOperationException("A payment receipt is available only after the deposit is verified.");
        var user = await db.Users.AsNoTracking().Where(item => item.UserId == booking.UserId)
            .Select(item => new { item.Email }).SingleAsync(cancellationToken);
        var organization = booking.OrganizationId is int organizationId
            ? await db.Organizations.AsNoTracking().Where(item => item.OrganizationId == organizationId).Select(item => item.OrganizationName).SingleOrDefaultAsync(cancellationToken)
            : booking.OrganizationDepartment;
        var schedules = booking.Schedules.OrderBy(item => item.ScheduleDate).ThenBy(item => item.StartTime)
            .Select(item => (item.ScheduleDate, item.StartTime, item.EndTime, item.Facility.FacilityName,
                item.Remarks == "RangePurpose:Setup" ? "Setup" : "Event")).ToArray();
        var logoPath = Path.Combine(AppContext.BaseDirectory, "Assets", "kalampusan-logo.png");
        var logo = File.Exists(logoPath) ? await File.ReadAllBytesAsync(logoPath, cancellationToken) : null;
        return BookingPdfDocument.CreatePaymentReceipt(booking, payment, booking.RequesterName, user.Email, organization, schedules, logo);
    }

    public async Task<byte[]> CreateApprovedPdfAsync(int bookingId, CancellationToken cancellationToken)
    {
        var booking = await db.Bookings.AsNoTracking()
            .Include(item => item.Schedules).ThenInclude(schedule => schedule.Facility)
            .SingleOrDefaultAsync(item => item.BookingId == bookingId, cancellationToken)
            ?? throw new InvalidOperationException("Booking was not found while creating its approved document.");
        if (booking.BookingStatus is not ("Confirmed" or "Ready" or "Completed"))
            throw new InvalidOperationException("The approved booking document is available after the booking is confirmed.");

        var organization = booking.OrganizationId is int organizationId
            ? await db.Organizations.AsNoTracking().Where(item => item.OrganizationId == organizationId).Select(item => item.OrganizationName).SingleOrDefaultAsync(cancellationToken)
            : booking.OrganizationDepartment;
        var requesterEmail = await db.Users.AsNoTracking().Where(user => user.UserId == booking.UserId)
            .Select(user => user.Email).SingleOrDefaultAsync(cancellationToken);
        var approver = booking.ApprovedByUserId is int approverId
            ? await db.Users.AsNoTracking().Where(user => user.UserId == approverId).Select(user => user.FullName).SingleOrDefaultAsync(cancellationToken) ?? "Administrator"
            : "Administrator";
        var deposit = await db.Payments.AsNoTracking().Where(payment => payment.BookingId == bookingId && payment.PaymentType == "Deposit")
            .OrderByDescending(payment => payment.PaymentId).FirstOrDefaultAsync(cancellationToken);
        var equipment = await (from detail in db.EquipmentRequestDetails.AsNoTracking()
            join request in db.EquipmentRequests.AsNoTracking() on detail.RequestId equals request.RequestId
            join item in db.Equipment.AsNoTracking() on detail.EquipmentId equals item.EquipmentId
            where request.BookingId == bookingId
            select new { item.EquipmentName, detail.QuantityRequested }).ToListAsync(cancellationToken);
        var requestRemarks = await db.EquipmentRequests.AsNoTracking().Where(request => request.BookingId == bookingId)
            .Select(request => request.Remarks).SingleOrDefaultAsync(cancellationToken);
        var facilityRequests = requestRemarks?.Split("; Equipment:", StringSplitOptions.None)[0].Trim();
        var scheduleRows = booking.Schedules.OrderBy(schedule => schedule.ScheduleDate).ThenBy(schedule => schedule.StartTime)
            .Select(schedule => (schedule.ScheduleDate, schedule.StartTime, schedule.EndTime, schedule.Facility.FacilityName,
                schedule.Remarks == "RangePurpose:Setup" ? "Setup" : "Event")).ToArray();
        var logoPath = Path.Combine(AppContext.BaseDirectory, "Assets", "kalampusan-logo.png");
        var logo = File.Exists(logoPath) ? await File.ReadAllBytesAsync(logoPath, cancellationToken) : null;
        return BookingPdfDocument.Create(booking, booking.RequesterName, requesterEmail, organization, facilityRequests, approver, scheduleRows,
            equipment.Select(item => (item.EquipmentName, item.QuantityRequested)).ToArray(), deposit, logo);
    }
}
