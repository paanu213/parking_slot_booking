-- Full vendor + space submission on the public "List your space" form, so admin
-- approval can create the live listing in one step. Additive and nullable;
-- existing leads keep every new column NULL and `spaceDetails` JSON.

ALTER TABLE `VendorLead` ADD COLUMN `businessPhone`   VARCHAR(15)  NULL,
                        ADD COLUMN `businessAddress` TEXT         NULL,
                        ADD COLUMN `aadharNumber`    VARCHAR(20)  NULL,
                        ADD COLUMN `aadharDocUrl`    TEXT         NULL,
                        ADD COLUMN `spaceName`       VARCHAR(150) NULL,
                        ADD COLUMN `landmark`        VARCHAR(200) NULL,
                        ADD COLUMN `description`     TEXT         NULL,
                        ADD COLUMN `mapsUrl`         TEXT         NULL,
                        ADD COLUMN `latitude`        DECIMAL(10, 7) NULL,
                        ADD COLUMN `longitude`       DECIMAL(10, 7) NULL,
                        ADD COLUMN `spaceType`       VARCHAR(20)  NULL,
                        ADD COLUMN `operatingHours`  VARCHAR(60)  NULL,
                        ADD COLUMN `photos`          JSON         NULL,
                        ADD COLUMN `amenityIds`      JSON         NULL,
                        ADD COLUMN `slotGroups`      JSON         NULL;
