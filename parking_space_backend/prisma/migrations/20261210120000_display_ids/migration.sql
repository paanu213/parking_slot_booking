-- AddDisplayIdsAndCounter
-- Per-entity short IDs (SP0001, VN0001, …) alongside the existing CUIDs.
-- Additive + nullable per CLAUDE.md §5. Backfill runs as a separate script
-- (scripts/backfill-display-ids.ts) after migrate deploy — the column stays
-- nullable so zero-downtime holds even before the backfill runs.

ALTER TABLE `User`            ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `Vendor`          ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `VendorLead`      ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `ParkingLocation` ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `Slot`            ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `Booking`         ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `Payment`         ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `QrOrder`         ADD COLUMN `displayId` VARCHAR(191) NULL;
ALTER TABLE `QrBatch`         ADD COLUMN `displayId` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `User_displayId_key`            ON `User`            (`displayId`);
CREATE UNIQUE INDEX `Vendor_displayId_key`          ON `Vendor`          (`displayId`);
CREATE UNIQUE INDEX `VendorLead_displayId_key`      ON `VendorLead`      (`displayId`);
CREATE UNIQUE INDEX `ParkingLocation_displayId_key` ON `ParkingLocation` (`displayId`);
CREATE UNIQUE INDEX `Slot_displayId_key`            ON `Slot`            (`displayId`);
CREATE UNIQUE INDEX `Booking_displayId_key`         ON `Booking`         (`displayId`);
CREATE UNIQUE INDEX `Payment_displayId_key`         ON `Payment`         (`displayId`);
CREATE UNIQUE INDEX `QrOrder_displayId_key`         ON `QrOrder`         (`displayId`);
CREATE UNIQUE INDEX `QrBatch_displayId_key`         ON `QrBatch`         (`displayId`);

CREATE TABLE `DisplayIdCounter` (
  `prefix`    VARCHAR(191) NOT NULL,
  `nextSeq`   INT          NOT NULL DEFAULT 1,
  `updatedAt` DATETIME(3)  NOT NULL,
  PRIMARY KEY (`prefix`)
);
