USE [KalampusanDB];
SET XACT_ABORT ON;

BEGIN TRANSACTION;

DECLARE @GymnasiumEquipment TABLE
(
    EquipmentName nvarchar(150) NOT NULL,
    Description nvarchar(max) NULL,
    AvailableQuantity int NOT NULL
);

INSERT INTO @GymnasiumEquipment (EquipmentName, Description, AvailableQuantity)
VALUES
    (N'Monoblocks / Plastic chair', N'Plastic chairs available for gymnasium bookings.', 500),
    (N'Wireless Microphones', N'Wireless microphones available for gymnasium bookings.', 4),
    (N'Industrial Floor Fans', N'Industrial floor fans available for gymnasium bookings.', 4),
    (N'Air Conditioners', N'Air conditioners available for gymnasium bookings.', 4);

INSERT INTO dbo.Equipment (EquipmentName, Description, AvailableQuantity, Condition, EquipmentStatus, DateAdded)
SELECT requested.EquipmentName, requested.Description, requested.AvailableQuantity, N'Good', N'Active', SYSUTCDATETIME()
FROM @GymnasiumEquipment AS requested
WHERE NOT EXISTS
(
    SELECT 1
    FROM dbo.Equipment AS existing
    WHERE existing.EquipmentName = requested.EquipmentName
);

COMMIT TRANSACTION;

SELECT EquipmentId, EquipmentName, AvailableQuantity, Condition, EquipmentStatus
FROM dbo.Equipment
WHERE EquipmentName IN
(
    N'Monoblocks / Plastic chair',
    N'Wireless Microphones',
    N'Industrial Floor Fans',
    N'Air Conditioners'
)
ORDER BY EquipmentId;
