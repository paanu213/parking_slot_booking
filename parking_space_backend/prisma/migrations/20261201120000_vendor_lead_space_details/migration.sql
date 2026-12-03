-- Capture the property's address, slot count, pricing and operating hours
-- on the lead itself so admin can approve everything in one review.
-- Additive, nullable — existing leads keep spaceDetails = NULL.
ALTER TABLE `VendorLead` ADD COLUMN `pincode`      VARCHAR(10)  NULL,
                        ADD COLUMN `state`        VARCHAR(80)  NULL,
                        ADD COLUMN `district`     VARCHAR(80)  NULL,
                        ADD COLUMN `area`         VARCHAR(120) NULL,
                        ADD COLUMN `addressLine`  TEXT         NULL,
                        ADD COLUMN `spaceDetails` JSON         NULL;
