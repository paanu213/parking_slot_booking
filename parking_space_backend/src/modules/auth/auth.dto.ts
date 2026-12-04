import type { User } from '@prisma/client';
import type { UserDTO } from '@ps/types';

type UserWithAccess = Pick<User, 'id' | 'email' | 'fullName' | 'role' | 'phone' | 'avatarUrl'> & {
  vendor?:  { id: string } | null;
  _count?:  { vendorLeads: number };
};

/**
 * Single source of truth for the public user shape.
 * Matches `UserDTO` in `@ps/types` so frontends can rely on a stable contract.
 *
 * `canAccessVendorPortal` is computed when the caller selects `vendor` and
 * `_count { vendorLeads }` (see `userDtoSelect`). If those relations aren't
 * loaded (e.g. a legacy caller used a narrower select), the flag defaults to
 * false — the vendor front-end then falls back to the role check.
 */
export const toUserDTO = (user: UserWithAccess): UserDTO => ({
  id: user.id,
  email: user.email,
  fullName: user.fullName,
  role: user.role as UserDTO['role'],
  phone: user.phone ?? null,
  avatarUrl: user.avatarUrl ?? null,
  canAccessVendorPortal:
    user.role === 'VENDOR' ||
    !!user.vendor ||
    (user._count?.vendorLeads ?? 0) > 0,
});

/** The Prisma `select` clause that yields exactly the columns `toUserDTO` needs. */
export const userDtoSelect = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  phone: true,
  avatarUrl: true,
  vendor: { select: { id: true } },
  _count: { select: { vendorLeads: true } },
} as const;
