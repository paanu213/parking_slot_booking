-- Migration: introduce VendorKyc as the single source of truth for vendor
-- Aadhaar KYC data, replacing the inline aadhar* columns on the Vendor table.
--
-- Steps:
--   1. Create the VendorKyc table with KycStatus enum
--   2. Migrate all existing Vendor aadhaar data into VendorKyc
--   3. Drop the now-redundant columns from Vendor
--
-- Safe: additive first (create + populate), then destructive (drop columns).
-- Reviewed: touches the live Hostinger DB — column drops are irreversible.

-- ── 1. Create VendorKyc table ─────────────────────────────────────────────────
CREATE TABLE `VendorKyc` (
  `id`             VARCHAR(191)                            NOT NULL,
  `vendorId`       VARCHAR(191)                            NOT NULL,
  `aadharNumber`   VARCHAR(20)                             NULL,
  `aadharDocUrl`   TEXT                                    NULL,
  `status`         ENUM('PENDING_REVIEW','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING_REVIEW',
  `verifiedAt`     DATETIME(3)                             NULL,
  `verifiedById`   VARCHAR(191)                            NULL,
  `rejectedAt`     DATETIME(3)                             NULL,
  `rejectedById`   VARCHAR(191)                            NULL,
  `rejectionNote`  TEXT                                    NULL,
  `createdAt`      DATETIME(3)                             NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt`      DATETIME(3)                             NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `VendorKyc`
  ADD UNIQUE INDEX `VendorKyc_vendorId_key` (`vendorId`),
  ADD INDEX `VendorKyc_status_idx` (`status`);

ALTER TABLE `VendorKyc`
  ADD CONSTRAINT `VendorKyc_vendorId_fkey`
  FOREIGN KEY (`vendorId`) REFERENCES `Vendor` (`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

-- ── 2. Migrate existing Vendor aadhaar data ───────────────────────────────────
-- Only create a row when at least one aadhaar field is present. UUID() is
-- per-row in MySQL SELECT, so each inserted row gets a distinct id.
INSERT INTO `VendorKyc` (
  `id`, `vendorId`, `aadharNumber`, `aadharDocUrl`,
  `status`, `verifiedAt`, `verifiedById`,
  `createdAt`, `updatedAt`
)
SELECT
  UUID()                                                              AS `id`,
  `id`                                                               AS `vendorId`,
  `aadharNumber`,
  `aadharDocUrl`,
  CASE
    WHEN `aadharVerifiedAt` IS NOT NULL THEN 'VERIFIED'
    ELSE 'PENDING_REVIEW'
  END                                                                AS `status`,
  `aadharVerifiedAt`                                                 AS `verifiedAt`,
  `aadharVerifiedById`                                               AS `verifiedById`,
  `createdAt`,
  NOW(3)                                                             AS `updatedAt`
FROM `Vendor`
WHERE `aadharNumber` IS NOT NULL
   OR `aadharDocUrl` IS NOT NULL;

-- ── 3. Drop inline aadhaar columns from Vendor ────────────────────────────────
ALTER TABLE `Vendor`
  DROP COLUMN `aadharNumber`,
  DROP COLUMN `aadharDocUrl`,
  DROP COLUMN `aadharVerifiedAt`,
  DROP COLUMN `aadharVerifiedById`;
