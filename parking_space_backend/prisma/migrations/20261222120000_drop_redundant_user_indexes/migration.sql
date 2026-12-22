-- Drop two redundant single-column indexes.
--
-- Each is a strict left-prefix of an existing composite/primary key that
-- already covers the same `WHERE userId = ?` lookups AND satisfies the
-- InnoDB foreign-key index requirement, so dropping them changes no query
-- behaviour and no FK is left uncovered.
--
--   SavedSpace(userId)  -> covered by PRIMARY (userId, locationId)
--   VendorLead(userId)  -> covered by VendorLead_userId_createdAt_idx (userId, createdAt)
--
-- Additive-safe: index-only change, no data touched.

DROP INDEX `SavedSpace_userId_idx` ON `SavedSpace`;
DROP INDEX `VendorLead_userId_idx` ON `VendorLead`;
