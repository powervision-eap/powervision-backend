/**
 * ProfileResponseDto — Explicit allowlist for GET /auth/me (getProfile)
 *
 * Why this exists:
 * The User entity uses @Exclude() on sensitive fields (mfaEnabled, failedLoginAttempts,
 * lockedUntil, entraId, refreshToken, passwordHash) as a defense-in-depth measure so
 * ClassSerializerInterceptor never accidentally exposes them on serialization.
 *
 * However, mfaEnabled IS intentionally returned to the owning user — they need to know
 * whether their own MFA is enabled. Rather than fighting @Exclude() with rest-spread
 * destructuring (which is fragile: any new entity column lands in the response silently),
 * we use this DTO as an explicit field allowlist.
 *
 * Security rule: any new column added to User entity must be consciously added here to
 * appear in the profile response. Omission = exclusion by default (safe by default).
 *
 * Fields intentionally EXCLUDED (not in this DTO):
 *   - passwordHash        (never expose, not even hashed)
 *   - refreshToken        (never expose)
 *   - failedLoginAttempts (internal security metric)
 *   - lockedUntil         (internal security metric)
 *   - entraId             (Azure AD internal identifier)
 *   - deletedAt / deletedBy (soft-delete internals)
 */
export class ProfileResponseDto {
  id: string;
  email: string;
  firstName: string;
  lastName: string;

  /** String role name (legacy field, kept for backward compat) */
  role: string | null;

  /** FK to the roles table */
  roleId: string | null;

  isActive: boolean;

  /**
   * Intentionally included despite @Exclude() on User entity.
   * The owning user MUST be able to see their own MFA status (HIPAA-aligned).
   * Defense-in-depth is provided by ClassSerializerInterceptor (@Exclude on entity) —
   * this DTO layer is the explicit opt-in for getProfile only.
   */
  mfaEnabled: boolean;

  isFirstLogin: boolean;
  passwordChangedAt: Date | null;
  avatarUrl: string | null;
  createdAt: Date;
  updatedAt: Date;

  /** Whether this user is a provider (counselor) */
  isProvider: boolean;

  /** Whether this user is an HR Point of Contact for a client company */
  isHrPoc: boolean;

  /**
   * Account (company) scoping — non-null for employee and HR POC users.
   * Null for admin/consultant users who have cross-account access.
   * Frontend uses this to scope navigation, data fetching, and UI visibility.
   */
  accountId: string | null;

  /** Role metadata joined from the roles table. Null if role is unassigned. */
  roleEntity: {
    name: string;
    displayName: string;
    adminAccess: boolean;
    cmsAccess: boolean;
    mobileAccess: boolean;
    permissionsVersion: number;
  } | null;

  /**
   * Per-module permission map for the user's role.
   * Keyed by module name (e.g. 'settings_management', 'assessments').
   * Each entry has canNavigate/canRead/canCreate/canUpdate/canDelete flags
   * plus a computed accessLevel for legacy compatibility.
   *
   * Used by SSR layout guards (assertPermission) for per-role page access
   * without a second API call. Admin users (adminAccess=true) bypass this
   * map entirely — it only matters for non-admin roles.
   */
  modulePermissions: Record<
    string,
    {
      canNavigate: boolean;
      canRead: boolean;
      canCreate: boolean;
      canUpdate: boolean;
      canDelete: boolean;
      accessLevel: string;
    }
  >;
}
