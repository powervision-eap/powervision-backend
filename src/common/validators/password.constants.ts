/**
 * Shared password validation constants.
 * Single source of truth used by all DTOs and service-layer checks.
 *
 * Canonical strong-password regex: 12–128 chars, must include uppercase,
 * lowercase, digit, and special char (@$!%*?&#). No other characters allowed.
 * The +$ anchoring prevents injection payloads (<script>, ' OR 1=1, etc.)
 * from passing validation by ensuring the ENTIRE string matches the allowlist.
 */
export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#])[A-Za-z\d@$!%*?&#]+$/;

export const STRONG_PASSWORD_MESSAGE =
  'Password must contain uppercase, lowercase, number, and special character (@$!%*?&#), with no other characters allowed';

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;
