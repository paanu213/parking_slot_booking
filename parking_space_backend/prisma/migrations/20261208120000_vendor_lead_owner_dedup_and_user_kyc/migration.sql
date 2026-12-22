-- Dedup owner identity on VendorLead + move KYC to a 1:1 UserKyc table.
--
-- Why:
--   Every "List your space" submission from an authenticated vendor was
--   re-storing fullName/email/phone/aadharNumber/aadharDocUrl on a fresh
--   VendorLead row. For a vendor who lists 10 spaces, that's 10x the same
--   personal data duplicated across rows. The owner identity already lives
--   on the User row (via VendorLead.userId), and KYC is one-per-owner, so
--   we:
--     1. Relax fullName/email/phone on VendorLead to NULL. Authenticated
--        submissions no longer need to re-send them; the backend reads them
--        from the User row at write time (and still snapshots them into the
--        lead for audit). Guest SERVICE leads keep sending them inline.
--     2. Create UserKyc — one row per User (enforced by a UNIQUE userId),
--        so Aadhaar is stored once and reused across every future lead.
--     3. Add a composite index (userId, createdAt) on VendorLead to make
--        "latest lead for prefill" and "my requests, newest first" lookups
--        hit an index directly instead of filtering then sorting.
--
-- Zero-downtime: every change is additive or relaxes a constraint — no
-- existing row is rewritten, no NOT NULL is added, no column is dropped.
-- Older clients that still POST these columns continue to work.

-- 1. Relax owner identity columns to NULL.
ALTER TABLE `VendorLead` MODIFY `fullName` VARCHAR(191) NULL;
ALTER TABLE `VendorLead` MODIFY `email`    VARCHAR(191) NULL;
ALTER TABLE `VendorLead` MODIFY `phone`    VARCHAR(191) NULL;

-- 2. Composite index for "last lead by this user" prefill + "my requests"
--    paging (ORDER BY createdAt DESC WHERE userId = ?).
CREATE INDEX `VendorLead_userId_createdAt_idx` ON `VendorLead`(`userId`, `createdAt`);

-- 3. One-per-user KYC store. UNIQUE on userId both enforces 1:1 and
--    doubles as the lookup index, so no extra @@index is needed.
CREATE TABLE `UserKyc` (
  `id`           VARCHAR(191) NOT NULL,
  `userId`      VARCHAR(191) NOT NULL,
  `aadharNumber` VARCHAR(20)  NULL,
  `aadharDocUrl` TEXT         NULL,
  `verifiedAt`   DATETIME(3)  NULL,
  `createdAt`    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt`    DATETIME(3)  NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE INDEX `UserKyc_userId_key` (`userId`),
  CONSTRAINT `UserKyc_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
