-- AddRejectionNoteToVendorLead
-- Additive + nullable per CLAUDE.md §5 (zero-downtime migration).
ALTER TABLE `VendorLead` ADD COLUMN `rejectionNote` TEXT NULL;
