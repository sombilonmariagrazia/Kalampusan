/*
   One-time seed for the single known facility. Safe to rerun.
   Adds KALAMPUSAN Gym only when dbo.Facility is empty; refuses to create a
   duplicate if multiple facility rows already exist. Existing hours are kept.

   Provisional project settings: capacity 1,000; open daily 06:00-22:00.
   Adjust the weekly hours in Admin > Calendar if actual campus hours differ.
*/
USE [KalampusanDB];
GO
SET XACT_ABORT ON;
GO

BEGIN TRY
    SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'dbo.Facility', N'U') IS NULL
       OR OBJECT_ID(N'dbo.FacilityOperatingHours', N'U') IS NULL
    BEGIN
        ;THROW 51400, 'Facility tables are missing. Run KalampusanDB_Final.sql first.', 1;
    END;

    DECLARE @FacilityCount int = (SELECT COUNT(*) FROM dbo.Facility WITH (UPDLOCK, HOLDLOCK));
    DECLARE @FacilityId int;

    IF @FacilityCount > 1
    BEGIN
        ;THROW 51401, 'More than one facility row exists. No facility data was changed.', 1;
    END;

    IF @FacilityCount = 0
    BEGIN
        INSERT INTO dbo.Facility (FacilityName, CampusName, BuildingOrArea, Capacity, Description, FacilityStatus)
        VALUES (N'KALAMPUSAN Gym', N'CTU Argao', N'Gymnasium', 1000,
                N'Single campus gym used for school and personal booking requests.', N'Active');
        SET @FacilityId = CONVERT(int, SCOPE_IDENTITY());
    END
    ELSE
    BEGIN
        SELECT @FacilityId = FacilityId FROM dbo.Facility;
        UPDATE dbo.Facility
        SET FacilityName = N'KALAMPUSAN Gym',
            CampusName = N'CTU Argao',
            BuildingOrArea = N'Gymnasium',
            FacilityStatus = N'Active'
        WHERE FacilityId = @FacilityId;
    END;

    IF NOT EXISTS (SELECT 1 FROM dbo.FacilityOperatingHours WHERE FacilityId = @FacilityId)
    BEGIN
        INSERT INTO dbo.FacilityOperatingHours (FacilityId, DayOfWeek, OpeningTime, ClosingTime, IsActive)
        VALUES (@FacilityId, 0, '06:00', '22:00', 1),
               (@FacilityId, 1, '06:00', '22:00', 1),
               (@FacilityId, 2, '06:00', '22:00', 1),
               (@FacilityId, 3, '06:00', '22:00', 1),
               (@FacilityId, 4, '06:00', '22:00', 1),
               (@FacilityId, 5, '06:00', '22:00', 1),
               (@FacilityId, 6, '06:00', '22:00', 1);
    END;

    COMMIT TRANSACTION;

    SELECT facility.FacilityId, facility.FacilityName, facility.CampusName,
           facility.BuildingOrArea, facility.Capacity, facility.FacilityStatus,
           (SELECT COUNT(*) FROM dbo.FacilityOperatingHours AS hours
            WHERE hours.FacilityId = facility.FacilityId AND hours.IsActive = 1) AS ActiveOperatingDays
    FROM dbo.Facility AS facility
    WHERE facility.FacilityId = @FacilityId;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
