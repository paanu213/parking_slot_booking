-- Remove `spaceType` and `operatingHours` from VendorLead. Both were added in
-- the Dec-02 full-submission migration but are not persisted into
-- ParkingLocation on approval, nor collected by the original admin/vendor
-- space-management forms. Dropping them stops collecting data we never use.
ALTER TABLE `VendorLead` DROP COLUMN `spaceType`;
ALTER TABLE `VendorLead` DROP COLUMN `operatingHours`;
