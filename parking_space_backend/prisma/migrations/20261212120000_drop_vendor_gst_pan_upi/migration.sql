-- Drop unused tax / payout columns from Vendor. These were captured in an
-- earlier UI pass but never actually used downstream (no invoicing, no
-- payouts), so the product decided to remove them entirely rather than
-- carry them along.
ALTER TABLE `Vendor` DROP COLUMN `gstNumber`;
ALTER TABLE `Vendor` DROP COLUMN `panNumber`;
ALTER TABLE `Vendor` DROP COLUMN `payoutUpiId`;
