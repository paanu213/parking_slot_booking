-- AddLastEditRejectionToParkingLocation
-- Additive + nullable per CLAUDE.md §5 (zero-downtime migration).
-- Tracks the latest admin rejection of queued vendor edits so the vendor
-- panel can surface "Changes rejected" with a reason.
ALTER TABLE `ParkingLocation` ADD COLUMN `lastEditRejectionNote` TEXT NULL;
ALTER TABLE `ParkingLocation` ADD COLUMN `lastEditRejectedAt` DATETIME(3) NULL;
