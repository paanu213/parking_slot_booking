# AutoSahay — Database Audit & Architecture Reference

> Generated 2026-12-22 from the live production database (`u577205845_autosahay` on Hostinger, srv1749.hstgr.io). Read-only audit via `information_schema`. This document is a point-in-time snapshot for handover.

## 1. Executive summary

- **Engine:** MySQL / InnoDB for every table. **Collation:** `utf8mb4_unicode_ci` throughout (fully consistent).
- **Size:** ~0.7 MB data + ~1.2 MB indexes across **27 application tables** (plus `_prisma_migrations`). Largest table: `RefreshToken` (482 rows).
- **Verdict:** The schema is clean and well-normalised. Every foreign key has a covering index, primary keys are consistent CUIDs, and there is no drift between the Prisma schema and the live database.
- **At this data volume there is no query-performance problem.** Indexing choices affect microseconds. The database is correct, not slow.

### Actions taken in this audit
- Dropped two genuinely redundant single-column indexes (migration `20261222120000_drop_redundant_user_indexes`):
  - `SavedSpace.SavedSpace_userId_idx` — covered by PK `(userId, locationId)`.
  - `VendorLead.VendorLead_userId_idx` — covered by composite `(userId, createdAt)`.
  - Both FKs remain covered (InnoDB requirement satisfied by the leftmost column of the surviving indexes). Verified against the live DB after applying.

## 2. Table inventory

| Table | Rows (approx) | Columns | Indexes | Foreign keys |
|---|--:|--:|--:|--:|
| `Amenity` | 10 | 5 | 2 | 0 |
| `AuditLog` | 269 | 8 | 4 | 1 |
| `BlockedNumber` | 0 | 7 | 3 | 0 |
| `Booking` | 14 | 28 | 7 | 2 |
| `CallSession` | 12 | 20 | 7 | 1 |
| `DisplayIdCounter` | 8 | 3 | 1 | 0 |
| `EmergencyContact` | 4 | 8 | 2 | 1 |
| `LocationImage` | 26 | 7 | 2 | 1 |
| `LookupAttempt` | 37 | 5 | 2 | 0 |
| `ParkingLocation` | 18 | 24 | 5 | 1 |
| `ParkingLocationAmenity` | 75 | 2 | 2 | 2 |
| `Payment` | 34 | 21 | 7 | 2 |
| `QrBatch` | 6 | 9 | 3 | 0 |
| `QrOrder` | 29 | 31 | 8 | 3 |
| `QrOrderStatusEvent` | 56 | 6 | 3 | 2 |
| `QrSticker` | 65 | 11 | 5 | 2 |
| `RefreshToken` | 482 | 8 | 3 | 1 |
| `SavedSpace` | 2 | 3 | 2 | 2 |
| `Setting` | 7 | 3 | 1 | 0 |
| `Slot` | 39 | 11 | 4 | 1 |
| `User` | 36 | 14 | 5 | 0 |
| `UserKyc` | 0 | 7 | 2 | 1 |
| `VehicleRegistration` | 22 | 20 | 4 | 1 |
| `Vendor` | 15 | 19 | 4 | 1 |
| `VendorKyc` | 8 | 12 | 3 | 1 |
| `VendorLead` | 20 | 37 | 4 | 1 |
| `VirtualNumber` | 3 | 5 | 2 | 0 |

## 3. Per-table detail

### `Amenity`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `name` | varchar(191) | N |  | UNI |
| 3 | `icon` | varchar(191) | N | '✓' |  |
| 4 | `description` | varchar(191) | Y | NULL |  |
| 5 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- **UNIQUE** `Amenity_name_key` (name)
- **UNIQUE** `PRIMARY` (id)

### `AuditLog`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `actorId` | varchar(191) | Y | NULL | MUL |
| 3 | `action` | varchar(191) | N |  |  |
| 4 | `entity` | varchar(191) | N |  | MUL |
| 5 | `entityId` | varchar(191) | Y | NULL |  |
| 6 | `metadata` | text | Y | NULL |  |
| 7 | `ip` | varchar(191) | Y | NULL |  |
| 8 | `createdAt` | datetime(3) | N | current_timestamp(3) | MUL |

**Indexes**

- `AuditLog_actorId_idx` (actorId)
- `AuditLog_createdAt_idx` (createdAt)
- `AuditLog_entity_entityId_idx` (entity, entityId)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `actorId` -> `User.id` (ON DELETE SET NULL)

### `BlockedNumber`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `phoneHash` | varchar(191) | N |  | MUL |
| 3 | `scope` | enum('REGISTRATION','GLOBAL') | N | 'REGISTRATION' |  |
| 4 | `registrationId` | varchar(191) | Y | NULL | MUL |
| 5 | `reason` | varchar(191) | Y | NULL |  |
| 6 | `createdById` | varchar(191) | Y | NULL |  |
| 7 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- `BlockedNumber_phoneHash_idx` (phoneHash)
- `BlockedNumber_registrationId_idx` (registrationId)
- **UNIQUE** `PRIMARY` (id)

### `Booking`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `reference` | varchar(191) | N |  | UNI |
| 3 | `userId` | varchar(191) | Y | NULL | MUL |
| 4 | `slotId` | varchar(191) | N |  | MUL |
| 5 | `startAt` | datetime(3) | N |  |  |
| 6 | `endAt` | datetime(3) | N |  |  |
| 7 | `totalAmount` | decimal(10,2) | N |  |  |
| 8 | `currency` | varchar(191) | N | 'INR' |  |
| 9 | `status` | enum('PENDING_PAYMENT','CONFIRMED','CANCELLED','COMPLETED','FAILED') | N | 'PENDING_PAYMENT' | MUL |
| 10 | `cancelReason` | text | Y | NULL |  |
| 11 | `createdAt` | datetime(3) | N | current_timestamp(3) | MUL |
| 12 | `updatedAt` | datetime(3) | N |  |  |
| 13 | `guestName` | varchar(191) | Y | NULL |  |
| 14 | `guestPhone` | varchar(191) | Y | NULL |  |
| 15 | `guestVehicleNumber` | varchar(191) | Y | NULL |  |
| 16 | `isDirectBooking` | tinyint(1) | N | 0 |  |
| 17 | `paymentMethod` | varchar(191) | Y | NULL |  |
| 18 | `refundAmount` | decimal(10,2) | Y | NULL |  |
| 19 | `refundNote` | text | Y | NULL |  |
| 20 | `refundedAt` | datetime(3) | Y | NULL |  |
| 21 | `guestVehicleModel` | varchar(191) | Y | NULL |  |
| 22 | `bookingType` | enum('HOURLY','MONTHLY') | N | 'HOURLY' |  |
| 23 | `commissionAmount` | decimal(10,2) | N | 0.00 |  |
| 24 | `commissionPaidAt` | datetime(3) | Y | NULL |  |
| 25 | `commissionRate` | decimal(5,2) | N | 10.00 |  |
| 26 | `commissionStatus` | enum('PENDING','PAID') | N | 'PENDING' |  |
| 27 | `guestEmail` | varchar(191) | Y | NULL |  |
| 28 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- `Booking_createdAt_idx` (createdAt)
- **UNIQUE** `Booking_displayId_key` (displayId)
- **UNIQUE** `Booking_reference_key` (reference)
- `Booking_slotId_startAt_endAt_idx` (slotId, startAt, endAt)
- `Booking_status_createdAt_idx` (status, createdAt)
- `Booking_userId_status_idx` (userId, status)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `slotId` -> `Slot.id` (ON DELETE CASCADE)
- `userId` -> `User.id` (ON DELETE SET NULL)

### `CallSession`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `registrationId` | varchar(191) | N |  | MUL |
| 3 | `provider` | varchar(191) | N |  |  |
| 4 | `providerCallId` | varchar(191) | Y | NULL | MUL |
| 5 | `virtualNumber` | varchar(191) | Y | NULL |  |
| 6 | `callerPhone` | text | N |  |  |
| 7 | `callerPhoneHash` | varchar(191) | Y | NULL | MUL |
| 8 | `callerIpHash` | varchar(191) | Y | NULL |  |
| 9 | `status` | enum('INITIATED','RINGING_CALLER','CALLER_ANSWERED','RINGING_OWNER','BRIDGED','COMPLETED','NO_ANSWER','BUSY','OWNER_REJECTED','FAILED','BLOCKED','CANCELLED') | N | 'INITIATED' | MUL |
| 10 | `hangupCause` | varchar(191) | Y | NULL |  |
| 11 | `idempotencyKey` | varchar(191) | Y | NULL | UNI |
| 12 | `initiatedAt` | datetime(3) | N | current_timestamp(3) |  |
| 13 | `answeredAt` | datetime(3) | Y | NULL |  |
| 14 | `endedAt` | datetime(3) | Y | NULL |  |
| 15 | `durationSec` | int(11) | Y | NULL |  |
| 16 | `recordingUrl` | text | Y | NULL |  |
| 17 | `costPaise` | int(11) | Y | NULL |  |
| 18 | `rawPayload` | text | Y | NULL |  |
| 19 | `createdAt` | datetime(3) | N | current_timestamp(3) | MUL |
| 20 | `updatedAt` | datetime(3) | N |  |  |

**Indexes**

- `CallSession_callerPhoneHash_idx` (callerPhoneHash)
- `CallSession_createdAt_idx` (createdAt)
- **UNIQUE** `CallSession_idempotencyKey_key` (idempotencyKey)
- `CallSession_providerCallId_idx` (providerCallId)
- `CallSession_registrationId_idx` (registrationId)
- `CallSession_status_idx` (status)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `registrationId` -> `VehicleRegistration.id` (ON DELETE CASCADE)

### `DisplayIdCounter`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `prefix` | varchar(191) | N |  | PRI |
| 2 | `nextSeq` | int(11) | N | 1 |  |
| 3 | `updatedAt` | datetime(3) | N |  |  |

**Indexes**

- **UNIQUE** `PRIMARY` (prefix)

### `EmergencyContact`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `registrationId` | varchar(191) | N |  | MUL |
| 3 | `name` | varchar(191) | N |  |  |
| 4 | `relation` | varchar(191) | Y | NULL |  |
| 5 | `phone` | text | N |  |  |
| 6 | `showPublic` | tinyint(1) | N | 1 |  |
| 7 | `sortOrder` | int(11) | N | 0 |  |
| 8 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- `EmergencyContact_registrationId_idx` (registrationId)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `registrationId` -> `VehicleRegistration.id` (ON DELETE CASCADE)

### `LocationImage`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `locationId` | varchar(191) | N |  | MUL |
| 3 | `url` | varchar(191) | N |  |  |
| 4 | `width` | int(11) | Y | NULL |  |
| 5 | `height` | int(11) | Y | NULL |  |
| 6 | `sortOrder` | int(11) | N | 0 |  |
| 7 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- `LocationImage_locationId_idx` (locationId)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `locationId` -> `ParkingLocation.id` (ON DELETE CASCADE)

### `LookupAttempt`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `plateHash` | varchar(191) | Y | NULL |  |
| 3 | `ipHash` | varchar(191) | N |  | MUL |
| 4 | `outcome` | enum('FOUND','NOT_FOUND','RATE_LIMITED','BOT_BLOCKED') | N |  |  |
| 5 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- `LookupAttempt_ipHash_createdAt_idx` (ipHash, createdAt)
- **UNIQUE** `PRIMARY` (id)

### `ParkingLocation`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `vendorId` | varchar(191) | N |  | MUL |
| 3 | `name` | varchar(191) | N |  |  |
| 4 | `description` | text | Y | NULL |  |
| 5 | `addressLine` | varchar(191) | N |  |  |
| 6 | `city` | varchar(191) | N |  | MUL |
| 7 | `state` | varchar(191) | N |  |  |
| 8 | `pincode` | varchar(191) | N |  |  |
| 9 | `latitude` | decimal(10,7) | N |  | MUL |
| 10 | `longitude` | decimal(10,7) | N |  |  |
| 11 | `isActive` | tinyint(1) | N | 0 |  |
| 12 | `approvalStatus` | enum('PENDING_REVIEW','APPROVED','REJECTED') | N | 'PENDING_REVIEW' |  |
| 13 | `approvalNote` | text | Y | NULL |  |
| 14 | `approvedById` | varchar(191) | Y | NULL |  |
| 15 | `approvedAt` | datetime(3) | Y | NULL |  |
| 16 | `pendingData` | text | Y | NULL |  |
| 17 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 18 | `updatedAt` | datetime(3) | N |  |  |
| 19 | `area` | varchar(191) | Y | NULL |  |
| 20 | `landmark` | varchar(191) | Y | NULL |  |
| 21 | `district` | varchar(191) | Y | NULL |  |
| 22 | `lastEditRejectionNote` | text | Y | NULL |  |
| 23 | `lastEditRejectedAt` | datetime(3) | Y | NULL |  |
| 24 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- `ParkingLocation_city_isActive_idx` (city, isActive)
- **UNIQUE** `ParkingLocation_displayId_key` (displayId)
- `ParkingLocation_latitude_longitude_idx` (latitude, longitude)
- `ParkingLocation_vendorId_fkey` (vendorId)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `vendorId` -> `Vendor.id` (ON DELETE CASCADE)

### `ParkingLocationAmenity`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `locationId` | varchar(191) | N |  | PRI |
| 2 | `amenityId` | varchar(191) | N |  | PRI |

**Indexes**

- `ParkingLocationAmenity_amenityId_fkey` (amenityId)
- **UNIQUE** `PRIMARY` (locationId, amenityId)

**Foreign keys**

- `amenityId` -> `Amenity.id` (ON DELETE CASCADE)
- `locationId` -> `ParkingLocation.id` (ON DELETE CASCADE)

### `Payment`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `bookingId` | varchar(191) | Y | NULL | MUL |
| 3 | `provider` | varchar(191) | N | 'razorpay' |  |
| 4 | `providerOrderId` | varchar(191) | Y | NULL | MUL |
| 5 | `providerPaymentId` | varchar(191) | Y | NULL | MUL |
| 6 | `amount` | decimal(10,2) | N |  |  |
| 7 | `currency` | varchar(191) | N | 'INR' |  |
| 8 | `status` | enum('CREATED','PAID','FAILED','REFUNDED') | N | 'CREATED' | MUL |
| 9 | `rawResponse` | text | Y | NULL |  |
| 10 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 11 | `updatedAt` | datetime(3) | N |  |  |
| 12 | `refundAmount` | decimal(10,2) | Y | NULL |  |
| 13 | `refundNote` | text | Y | NULL |  |
| 14 | `refundedAt` | datetime(3) | Y | NULL |  |
| 15 | `failureCode` | varchar(191) | Y | NULL |  |
| 16 | `failureReason` | text | Y | NULL |  |
| 17 | `ipHash` | varchar(191) | Y | NULL |  |
| 18 | `qrOrderId` | varchar(191) | Y | NULL | MUL |
| 19 | `userAgent` | text | Y | NULL |  |
| 20 | `providerRefundId` | varchar(191) | Y | NULL |  |
| 21 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- `Payment_bookingId_idx` (bookingId)
- **UNIQUE** `Payment_displayId_key` (displayId)
- `Payment_providerOrderId_idx` (providerOrderId)
- `Payment_providerPaymentId_idx` (providerPaymentId)
- `Payment_qrOrderId_idx` (qrOrderId)
- `Payment_status_createdAt_idx` (status, createdAt)
- **UNIQUE** `PRIMARY` (id)

**Foreign keys**

- `bookingId` -> `Booking.id` (ON DELETE CASCADE)
- `qrOrderId` -> `QrOrder.id` (ON DELETE CASCADE)

### `QrBatch`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `label` | varchar(191) | N |  |  |
| 3 | `quantity` | int(11) | N |  |  |
| 4 | `note` | text | Y | NULL |  |
| 5 | `createdById` | varchar(191) | Y | NULL |  |
| 6 | `printedAt` | datetime(3) | Y | NULL |  |
| 7 | `createdAt` | datetime(3) | N | current_timestamp(3) | MUL |
| 8 | `updatedAt` | datetime(3) | N |  |  |
| 9 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- `QrBatch_createdAt_idx` (createdAt)
- **UNIQUE** `QrBatch_displayId_key` (displayId)

### `QrOrder`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `userId` | varchar(191) | N |  | MUL |
| 3 | `registrationId` | varchar(191) | Y | NULL | MUL |
| 4 | `stickerPricePaise` | int(11) | N |  |  |
| 5 | `monthlyPricePaise` | int(11) | N |  |  |
| 6 | `status` | enum('PENDING','CONFIRMED','PICKED_UP','OUT_FOR_DELIVERY','DELIVERED','RETURNED','CANCELLED') | N | 'PENDING' | MUL |
| 7 | `shippingName` | varchar(191) | N |  |  |
| 8 | `shippingPhone` | varchar(191) | N |  |  |
| 9 | `addressLine` | text | N |  |  |
| 10 | `city` | varchar(191) | N |  |  |
| 11 | `state` | varchar(191) | N |  |  |
| 12 | `pincode` | varchar(191) | N |  |  |
| 13 | `note` | text | Y | NULL |  |
| 14 | `confirmedAt` | datetime(3) | Y | NULL |  |
| 15 | `outForDeliveryAt` | datetime(3) | Y | NULL |  |
| 16 | `deliveredAt` | datetime(3) | Y | NULL |  |
| 17 | `createdAt` | datetime(3) | N | current_timestamp(3) | MUL |
| 18 | `updatedAt` | datetime(3) | N |  |  |
| 19 | `paidAt` | datetime(3) | Y | NULL |  |
| 20 | `paymentRef` | varchar(191) | Y | NULL |  |
| 21 | `paymentStatus` | enum('PENDING','PAID','FAILED','REFUNDED') | N | 'PENDING' | MUL |
| 22 | `pickedUpAt` | datetime(3) | Y | NULL |  |
| 23 | `returnedAt` | datetime(3) | Y | NULL |  |
| 24 | `deliveryAttempt` | int(11) | N | 1 |  |
| 25 | `dispatchedStickerId` | varchar(191) | Y | NULL | UNI |
| 26 | `dispatchedAt` | datetime(3) | Y | NULL |  |
| 27 | `source` | enum('WEBSITE','ADMIN') | N | 'WEBSITE' |  |
| 28 | `channel` | enum('WEBSITE','INFLUENCER','CAMPAIGN','SUPPORT','OFFLINE_SALE','OTHER') | N | 'WEBSITE' |  |
| 29 | `paymentMode` | enum('ONLINE','OFFLINE','COMPLIMENTARY') | N | 'ONLINE' |  |
| 30 | `createdById` | varchar(191) | Y | NULL |  |
| 31 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- `QrOrder_createdAt_idx` (createdAt)
- **UNIQUE** `QrOrder_dispatchedStickerId_key` (dispatchedStickerId)
- **UNIQUE** `QrOrder_displayId_key` (displayId)
- `QrOrder_paymentStatus_createdAt_idx` (paymentStatus, createdAt)
- `QrOrder_registrationId_idx` (registrationId)
- `QrOrder_status_idx` (status)
- `QrOrder_userId_idx` (userId)

**Foreign keys**

- `dispatchedStickerId` -> `QrSticker.id` (ON DELETE SET NULL)
- `registrationId` -> `VehicleRegistration.id` (ON DELETE SET NULL)
- `userId` -> `User.id` (ON DELETE CASCADE)

### `QrOrderStatusEvent`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `qrOrderId` | varchar(191) | N |  | MUL |
| 3 | `status` | enum('PENDING','CONFIRMED','PICKED_UP','OUT_FOR_DELIVERY','DELIVERED','RETURNED','CANCELLED') | N |  |  |
| 4 | `note` | text | Y | NULL |  |
| 5 | `actorId` | varchar(191) | Y | NULL | MUL |
| 6 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- `QrOrderStatusEvent_actorId_idx` (actorId)
- `QrOrderStatusEvent_qrOrderId_idx` (qrOrderId)

**Foreign keys**

- `actorId` -> `User.id` (ON DELETE SET NULL)
- `qrOrderId` -> `QrOrder.id` (ON DELETE CASCADE)

### `QrSticker`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `batchId` | varchar(191) | N |  | MUL |
| 3 | `token` | varchar(191) | N |  | UNI |
| 4 | `status` | enum('UNCLAIMED','CLAIMED','DISABLED') | N | 'UNCLAIMED' | MUL |
| 5 | `registrationId` | varchar(191) | Y | NULL | MUL |
| 6 | `claimedByUserId` | varchar(191) | Y | NULL |  |
| 7 | `claimedAt` | datetime(3) | Y | NULL |  |
| 8 | `disabledAt` | datetime(3) | Y | NULL |  |
| 9 | `disabledReason` | varchar(191) | Y | NULL |  |
| 10 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 11 | `updatedAt` | datetime(3) | N |  |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- `QrSticker_batchId_idx` (batchId)
- `QrSticker_registrationId_idx` (registrationId)
- `QrSticker_status_idx` (status)
- **UNIQUE** `QrSticker_token_key` (token)

**Foreign keys**

- `batchId` -> `QrBatch.id` (ON DELETE CASCADE)
- `registrationId` -> `VehicleRegistration.id` (ON DELETE SET NULL)

### `RefreshToken`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `userId` | varchar(191) | N |  | MUL |
| 3 | `tokenHash` | varchar(191) | N |  | UNI |
| 4 | `userAgent` | varchar(191) | Y | NULL |  |
| 5 | `ip` | varchar(191) | Y | NULL |  |
| 6 | `expiresAt` | datetime(3) | N |  |  |
| 7 | `revokedAt` | datetime(3) | Y | NULL |  |
| 8 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `RefreshToken_tokenHash_key` (tokenHash)
- `RefreshToken_userId_idx` (userId)

**Foreign keys**

- `userId` -> `User.id` (ON DELETE CASCADE)

### `SavedSpace`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `userId` | varchar(191) | N |  | PRI |
| 2 | `locationId` | varchar(191) | N |  | PRI |
| 3 | `savedAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- **UNIQUE** `PRIMARY` (userId, locationId)
- `SavedSpace_locationId_fkey` (locationId)

**Foreign keys**

- `locationId` -> `ParkingLocation.id` (ON DELETE CASCADE)
- `userId` -> `User.id` (ON DELETE CASCADE)

### `Setting`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `key` | varchar(191) | N |  | PRI |
| 2 | `value` | varchar(191) | N |  |  |
| 3 | `updatedAt` | datetime(3) | N |  |  |

**Indexes**

- **UNIQUE** `PRIMARY` (key)

### `Slot`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `locationId` | varchar(191) | N |  | MUL |
| 3 | `code` | varchar(191) | N |  |  |
| 4 | `vehicleType` | varchar(191) | N | 'CAR' |  |
| 5 | `hourlyPrice` | decimal(10,2) | N |  |  |
| 6 | `dailyPrice` | decimal(10,2) | N |  |  |
| 7 | `monthlyPrice` | decimal(10,2) | Y | NULL |  |
| 8 | `status` | enum('ACTIVE','INACTIVE') | N | 'ACTIVE' | MUL |
| 9 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 10 | `updatedAt` | datetime(3) | N |  |  |
| 11 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `Slot_displayId_key` (displayId)
- **UNIQUE** `Slot_locationId_code_key` (locationId, code)
- `Slot_status_idx` (status)

**Foreign keys**

- `locationId` -> `ParkingLocation.id` (ON DELETE CASCADE)

### `User`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `email` | varchar(191) | N |  | UNI |
| 3 | `passwordHash` | varchar(191) | Y | NULL |  |
| 4 | `phone` | varchar(191) | Y | NULL | UNI |
| 5 | `fullName` | varchar(191) | N |  |  |
| 6 | `role` | enum('SUPER_ADMIN','ADMIN','SUB_ADMIN','VENDOR','CUSTOMER') | N | 'CUSTOMER' | MUL |
| 7 | `status` | enum('ACTIVE','INACTIVE','SUSPENDED','PENDING') | N | 'ACTIVE' |  |
| 8 | `emailVerified` | tinyint(1) | N | 0 |  |
| 9 | `avatarUrl` | varchar(191) | Y | NULL |  |
| 10 | `provider` | enum('EMAIL','GOOGLE','FACEBOOK','APPLE') | N | 'EMAIL' |  |
| 11 | `providerId` | varchar(191) | Y | NULL |  |
| 12 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 13 | `updatedAt` | datetime(3) | N |  |  |
| 14 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `User_displayId_key` (displayId)
- **UNIQUE** `User_email_key` (email)
- **UNIQUE** `User_phone_key` (phone)
- `User_role_status_idx` (role, status)

### `UserKyc`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `userId` | varchar(191) | N |  | UNI |
| 3 | `aadharNumber` | varchar(20) | Y | NULL |  |
| 4 | `aadharDocUrl` | text | Y | NULL |  |
| 5 | `verifiedAt` | datetime(3) | Y | NULL |  |
| 6 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 7 | `updatedAt` | datetime(3) | N |  |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `UserKyc_userId_key` (userId)

**Foreign keys**

- `userId` -> `User.id` (ON DELETE CASCADE)

### `VehicleRegistration`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `userId` | varchar(191) | N |  | MUL |
| 3 | `plateHash` | varchar(191) | N |  | UNI |
| 4 | `plateNumber` | text | N |  |  |
| 5 | `contactPhone` | text | N |  |  |
| 6 | `contactVerified` | tinyint(1) | N | 0 |  |
| 7 | `status` | enum('ACTIVE','PAUSED','TRANSFERRED','DELETED') | N | 'ACTIVE' | MUL |
| 8 | `isActive` | tinyint(1) | N | 1 |  |
| 9 | `dailyReceiveCap` | int(11) | N | 15 |  |
| 10 | `silentFrom` | varchar(191) | Y | NULL |  |
| 11 | `silentTo` | varchar(191) | Y | NULL |  |
| 12 | `emergencyPublic` | tinyint(1) | N | 0 |  |
| 13 | `ownerName` | varchar(191) | Y | NULL |  |
| 14 | `bloodGroup` | varchar(191) | Y | NULL |  |
| 15 | `medicalNotes` | text | Y | NULL |  |
| 16 | `deactivatedAt` | datetime(3) | Y | NULL |  |
| 17 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 18 | `updatedAt` | datetime(3) | N |  |  |
| 19 | `validUntil` | datetime(3) | Y | NULL |  |
| 20 | `vehicleType` | enum('CAR','BIKE') | N | 'CAR' |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `VehicleRegistration_plateHash_key` (plateHash)
- `VehicleRegistration_status_idx` (status)
- `VehicleRegistration_userId_idx` (userId)

**Foreign keys**

- `userId` -> `User.id` (ON DELETE CASCADE)

### `Vendor`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `userId` | varchar(191) | N |  | UNI |
| 3 | `businessName` | varchar(191) | N |  |  |
| 4 | `contactPhone` | varchar(191) | N |  |  |
| 5 | `address` | varchar(191) | N |  |  |
| 6 | `status` | enum('PENDING','APPROVED','REJECTED','INACTIVE') | N | 'PENDING' | MUL |
| 7 | `approvedAt` | datetime(3) | Y | NULL |  |
| 8 | `approvedById` | varchar(191) | Y | NULL |  |
| 9 | `rejectionNote` | text | Y | NULL |  |
| 10 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 11 | `updatedAt` | datetime(3) | N |  |  |
| 12 | `pendingProfileData` | text | Y | NULL |  |
| 13 | `deactivatedAt` | datetime(3) | Y | NULL |  |
| 14 | `deactivatedById` | varchar(191) | Y | NULL |  |
| 15 | `rejectedAt` | datetime(3) | Y | NULL |  |
| 16 | `rejectedById` | varchar(191) | Y | NULL |  |
| 17 | `createdById` | varchar(191) | Y | NULL |  |
| 18 | `createdVia` | enum('SELF_REGISTRATION','ADMIN') | N | 'SELF_REGISTRATION' |  |
| 19 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `Vendor_displayId_key` (displayId)
- `Vendor_status_idx` (status)
- **UNIQUE** `Vendor_userId_key` (userId)

**Foreign keys**

- `userId` -> `User.id` (ON DELETE CASCADE)

### `VendorKyc`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `vendorId` | varchar(191) | N |  | UNI |
| 3 | `aadharNumber` | varchar(20) | Y | NULL |  |
| 4 | `aadharDocUrl` | text | Y | NULL |  |
| 5 | `status` | enum('PENDING_REVIEW','VERIFIED','REJECTED') | N | 'PENDING_REVIEW' | MUL |
| 6 | `verifiedAt` | datetime(3) | Y | NULL |  |
| 7 | `verifiedById` | varchar(191) | Y | NULL |  |
| 8 | `rejectedAt` | datetime(3) | Y | NULL |  |
| 9 | `rejectedById` | varchar(191) | Y | NULL |  |
| 10 | `rejectionNote` | text | Y | NULL |  |
| 11 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 12 | `updatedAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- `VendorKyc_status_idx` (status)
- **UNIQUE** `VendorKyc_vendorId_key` (vendorId)

**Foreign keys**

- `vendorId` -> `Vendor.id` (ON DELETE CASCADE)

### `VendorLead`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `businessName` | varchar(191) | N |  |  |
| 3 | `fullName` | varchar(191) | Y | NULL |  |
| 4 | `email` | varchar(191) | Y | NULL |  |
| 5 | `phone` | varchar(191) | Y | NULL |  |
| 6 | `city` | varchar(191) | N |  |  |
| 7 | `slotsApprox` | int(11) | Y | NULL |  |
| 8 | `notes` | text | Y | NULL |  |
| 9 | `status` | enum('PENDING','APPROVED','REJECTED') | N | 'PENDING' | MUL |
| 10 | `reviewedAt` | datetime(3) | Y | NULL |  |
| 11 | `reviewedById` | varchar(191) | Y | NULL |  |
| 12 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |
| 13 | `updatedAt` | datetime(3) | N |  |  |
| 14 | `leadType` | varchar(191) | N | 'PARKING' |  |
| 15 | `serviceCategory` | varchar(191) | Y | NULL |  |
| 16 | `userId` | varchar(191) | Y | NULL | MUL |
| 17 | `pincode` | varchar(10) | Y | NULL |  |
| 18 | `state` | varchar(80) | Y | NULL |  |
| 19 | `district` | varchar(80) | Y | NULL |  |
| 20 | `area` | varchar(120) | Y | NULL |  |
| 21 | `addressLine` | text | Y | NULL |  |
| 22 | `spaceDetails` | longtext | Y | NULL |  |
| 23 | `businessPhone` | varchar(15) | Y | NULL |  |
| 24 | `businessAddress` | text | Y | NULL |  |
| 25 | `aadharNumber` | varchar(20) | Y | NULL |  |
| 26 | `aadharDocUrl` | text | Y | NULL |  |
| 27 | `spaceName` | varchar(150) | Y | NULL |  |
| 28 | `landmark` | varchar(200) | Y | NULL |  |
| 29 | `description` | text | Y | NULL |  |
| 30 | `mapsUrl` | text | Y | NULL |  |
| 31 | `latitude` | decimal(10,7) | Y | NULL |  |
| 32 | `longitude` | decimal(10,7) | Y | NULL |  |
| 33 | `photos` | longtext | Y | NULL |  |
| 34 | `amenityIds` | longtext | Y | NULL |  |
| 35 | `slotGroups` | longtext | Y | NULL |  |
| 36 | `rejectionNote` | text | Y | NULL |  |
| 37 | `displayId` | varchar(191) | Y | NULL | UNI |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `VendorLead_displayId_key` (displayId)
- `VendorLead_status_idx` (status)
- `VendorLead_userId_createdAt_idx` (userId, createdAt)

**Foreign keys**

- `userId` -> `User.id` (ON DELETE SET NULL)

### `VirtualNumber`

**Columns**

| # | Column | Type | Null | Default | Key |
|--:|---|---|:--:|---|---|
| 1 | `id` | varchar(191) | N |  | PRI |
| 2 | `e164` | varchar(191) | N |  | UNI |
| 3 | `provider` | varchar(191) | N |  |  |
| 4 | `isActive` | tinyint(1) | N | 1 |  |
| 5 | `createdAt` | datetime(3) | N | current_timestamp(3) |  |

**Indexes**

- **UNIQUE** `PRIMARY` (id)
- **UNIQUE** `VirtualNumber_e164_key` (e164)

## 4. Entity relationships (how the tables connect)

```
User 1─┬─1  Vendor ───1─< ParkingLocation ─┬─1─< Slot ───1─< Booking >─1─ Payment
       │                                    ├─1─< LocationImage
       │                                    └─<>─ Amenity (via ParkingLocationAmenity)
       ├─1─1 UserKyc
       ├─1─< RefreshToken
       ├─1─< SavedSpace >─1─ ParkingLocation
       ├─1─< VendorLead            (list-your-space intake, pre-account)
       ├─1─< VehicleRegistration ─┬─1─< EmergencyContact
       │                          ├─1─< CallSession
       │                          └─1─< QrSticker / QrOrder
       └─1─< QrOrder ──1─< QrOrderStatusEvent

Vendor 1─1 VendorKyc        QrBatch 1─< QrSticker        Payment: bookingId XOR qrOrderId
```

The core booking chain is `Vendor -> ParkingLocation -> Slot -> Booking -> Payment`.
The QR-calling product is a parallel subsystem rooted at `VehicleRegistration`.
`Payment` is deliberately shared by both the booking and QR-order flows (exactly one
of `bookingId` / `qrOrderId` is set per row), so the gateway/signature-verification
code is written once.

## 5. Design observations

These are **design notes, not defects**. None carries a measurable performance cost at
the current data volume (largest table 482 rows). They are recorded for future reference
and should only be acted on with care because this is a shared production database.

### 5.1 Redundant indexes — FIXED in this audit
Two single-column indexes were strict left-prefixes of a wider key and have been dropped
(see §1). No further index redundancy exists: `Booking_createdAt_idx` and
`QrOrder_createdAt_idx` look similar to their `(status/paymentStatus, createdAt)`
composites but are **not** redundant — the composite leads with the status column, so it
cannot serve a plain date-sorted list without that predicate. Both are justified and were kept.

### 5.2 `VendorLead` is a wide, mixed-purpose table (37 columns)
It is the "list your space" / service-partner intake table. It mixes two lead types
(`leadType` = PARKING vs SERVICE) and carries four JSON blobs
(`photos`, `amenityIds`, `slotGroups`, plus a legacy `spaceDetails` container).
This was a deliberate choice ("kept as JSON so adding fields later doesn't need a
migration"). It is a 20-row staging table whose rows map onto real tables
(`Vendor` / `ParkingLocation` / `Slot`) on approval.
- **Recommendation:** leave as-is. Normalising it would be significant work for no
  functional or performance gain. If it ever grows unwieldy, the clean split would be a
  thin `VendorLead` core + a typed `VendorLeadSpace` child, but that is not warranted now.

### 5.3 Aadhaar identity lives in three places
`UserKyc.aadharNumber`, `VendorKyc.aadharNumber`, and a snapshot on
`VendorLead.aadharNumber`. This is intentional and documented in the schema:
- `UserKyc` — reusable per-owner identity, so a future lead need not re-upload.
- `VendorKyc` — the source of truth for an **approved** vendor's verification.
- `VendorLead` — a frozen **pre-approval audit** snapshot of what was submitted.
- **Recommendation:** keep. The three serve distinct lifecycle stages. Ensure any future
  "delete my data" / KYC-purge routine clears all three.

### 5.4 `VehicleRegistration` has both `status` and `isActive`
`status` (ACTIVE / PAUSED / TRANSFERRED / DELETED) overlaps with the boolean
`isActive`. This is a mild redundancy smell: the two can drift if code updates one but
not the other.
- **Recommendation:** optional. Before removing `isActive`, audit every read of it in
  the backend and treat `status = ACTIVE` as the single source of truth. Low priority,
  and any change must be additive + backfilled to stay zero-downtime. Not done in this pass.

### 5.5 Denormalised address columns (expected, not duplication)
`ParkingLocation`, `QrOrder`, and `VendorLead` each carry their own
city/state/pincode/addressLine. These describe **different entities' addresses**
(a parking site vs a shipping destination vs a prospect's property), so they are not
duplicates and should stay independent.

### 5.6 `String` / `varchar(191)` default width
Prisma maps unqualified `String` to `varchar(191)` (the utf8mb4 index-safe width).
A few columns that will never approach 191 chars (enum-like `provider`, `paymentMethod`,
currency, pincode) use it harmlessly. No action needed.

## 6. Recommendations summary

| # | Item | Action | Risk | Status |
|---|---|---|---|---|
| 1 | Redundant `SavedSpace`/`VendorLead` userId indexes | Drop | Low | **Done** |
| 2 | `VendorLead` width / JSON blobs | Leave as-is | n/a | Decided: keep |
| 3 | Aadhaar in 3 tables | Leave as-is (lifecycle-distinct) | n/a | Decided: keep |
| 4 | `VehicleRegistration.status` + `isActive` overlap | Optional future consolidation | Medium | Not done |
| 5 | Per-entity address columns | Leave as-is (not duplication) | n/a | Decided: keep |

**Bottom line:** the database is correct, consistent, and appropriately indexed for its
workload. No re-architecture is warranted. The only change made was dropping two provably
redundant indexes.

## 7. How this audit was run / how to re-run it

- Read-only introspection via `information_schema` (tables, columns, `STATISTICS`,
  `KEY_COLUMN_USAGE`, `REFERENTIAL_CONSTRAINTS`). No application rows were read or written.
- Source of truth for the schema: `parking_space_backend/prisma/schema.prisma`.
- Index change shipped as migration
  `prisma/migrations/20261222120000_drop_redundant_user_indexes`, applied with
  `npx prisma migrate deploy` (production-safe; see project `CLAUDE.md` §5), then verified
  against the live DB.
