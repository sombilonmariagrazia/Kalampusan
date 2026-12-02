/*
   Read-only preflight for KalampusanDB booking and related records.
   Run after AddBookingRequesterSnapshot.sql. This query makes no changes.
*/
USE [KalampusanDB];
GO

SELECT DB_NAME() AS ConnectedDatabase, @@SERVERNAME AS ConnectedServer;

SELECT expected.TableName,
       CASE WHEN OBJECT_ID(N'dbo.' + expected.TableName, N'U') IS NULL THEN N'MISSING' ELSE N'Present' END AS TableStatus
FROM (VALUES
    (N'Booking'), (N'BookingSchedule'), (N'BookingStatusHistory'),
    (N'EquipmentRequest'), (N'EquipmentRequestDetail'), (N'Equipment'),
    (N'Payment'), (N'Notification'), (N'AuditLog'), (N'Facility'),
    (N'FacilityOperatingHours'), (N'Maintenance'), (N'Organization'),
    (N'OrganizationMembership'), (N'User'), (N'Role')
) AS expected(TableName)
ORDER BY expected.TableName;

SELECT expected.ColumnName,
       CASE WHEN columnInfo.column_id IS NULL THEN N'MISSING' ELSE N'Present' END AS ColumnStatus
FROM (VALUES
    (N'OrganizationDepartment'), (N'RequesterName'),
    (N'RequesterContactNumber'), (N'RequesterAddress'),
    (N'TotalFeeAmount'), (N'DepositRequiredAmount')
) AS expected(ColumnName)
LEFT JOIN sys.columns AS columnInfo
    ON columnInfo.object_id = OBJECT_ID(N'dbo.Booking')
   AND columnInfo.name = expected.ColumnName
ORDER BY expected.ColumnName;

SELECT
    (SELECT COUNT_BIG(*) FROM dbo.Facility WHERE FacilityStatus = N'Active') AS ActiveFacilities,
    (SELECT COUNT_BIG(*) FROM dbo.FacilityOperatingHours AS hours
     JOIN dbo.Facility AS facility ON facility.FacilityId = hours.FacilityId
     WHERE hours.IsActive = 1 AND facility.FacilityStatus = N'Active') AS ActiveOperatingHourRows,
    (SELECT COUNT_BIG(*) FROM dbo.Equipment WHERE EquipmentStatus = N'Active' AND AvailableQuantity > 0) AS ActiveEquipmentItems,
    (SELECT COUNT_BIG(*) FROM dbo.Organization WHERE OrganizationStatus = N'Active') AS ActiveOrganizations,
    (SELECT COUNT_BIG(*) FROM dbo.[User] AS account
     JOIN dbo.[Role] AS role ON role.RoleId = account.RoleId
     WHERE role.RoleName = N'Admin' AND account.AccountStatus = N'Active') AS ActiveAdmins;

WITH LatestBooking AS
(
    SELECT TOP (1) BookingId, BookingTitle, BookingStatus, DateSubmitted
    FROM dbo.Booking
    ORDER BY BookingId DESC
)
SELECT booking.BookingId, booking.BookingTitle, booking.BookingStatus, booking.DateSubmitted,
       (SELECT COUNT_BIG(*) FROM dbo.BookingSchedule AS schedule WHERE schedule.BookingId = booking.BookingId) AS ScheduleRows,
       (SELECT COUNT_BIG(*) FROM dbo.BookingStatusHistory AS history WHERE history.BookingId = booking.BookingId) AS StatusHistoryRows,
       (SELECT COUNT_BIG(*) FROM dbo.EquipmentRequest AS request WHERE request.BookingId = booking.BookingId) AS EquipmentRequestRows,
       (SELECT COUNT_BIG(*) FROM dbo.EquipmentRequest AS request
        JOIN dbo.EquipmentRequestDetail AS detail ON detail.RequestId = request.RequestId
        WHERE request.BookingId = booking.BookingId) AS EquipmentDetailRows,
       (SELECT COUNT_BIG(*) FROM dbo.Payment AS payment WHERE payment.BookingId = booking.BookingId) AS PaymentRows
FROM LatestBooking AS booking;
GO
