import { isSubaddressAllowed } from './email-subaddress.validator';

describe('isSubaddressAllowed', () => {
  // ── No sub-address — any domain allowed ────────────────────────────────────
  it('allows plain email on any domain', () => {
    expect(isSubaddressAllowed('user@gmail.com')).toBe(true);
    expect(isSubaddressAllowed('user@yahoo.com')).toBe(true);
    expect(isSubaddressAllowed('user@powervisioneap.com')).toBe(true);
    expect(isSubaddressAllowed('user@company.org')).toBe(true);
  });

  // ── Sub-address on allowed domain ──────────────────────────────────────────
  it('allows + sub-address on powervisioneap.com', () => {
    expect(isSubaddressAllowed('mikee.quimson+admin@powervisioneap.com')).toBe(true);
    expect(isSubaddressAllowed('user+test@powervisioneap.com')).toBe(true);
  });

  it('is case-insensitive for the domain check', () => {
    expect(isSubaddressAllowed('user+admin@PowerVisionEAP.COM')).toBe(true);
    expect(isSubaddressAllowed('user+admin@POWERVISIONEAP.COM')).toBe(true);
    expect(isSubaddressAllowed('USER+ADMIN@powervisioneap.com')).toBe(true);
  });

  // ── Sub-address on disallowed domain ───────────────────────────────────────
  it('rejects + sub-address on external domains', () => {
    expect(isSubaddressAllowed('user+tag@gmail.com')).toBe(false);
    expect(isSubaddressAllowed('user+tag@yahoo.com')).toBe(false);
    expect(isSubaddressAllowed('user+tag@company.com')).toBe(false);
    expect(isSubaddressAllowed('user+tag@outlook.com')).toBe(false);
  });

  // ── Edge cases ─────────────────────────────────────────────────────────────
  it('rejects non-string values', () => {
    expect(isSubaddressAllowed(null as unknown as string)).toBe(false);
    expect(isSubaddressAllowed(undefined as unknown as string)).toBe(false);
    expect(isSubaddressAllowed(123 as unknown as string)).toBe(false);
  });

  it('rejects strings without @', () => {
    expect(isSubaddressAllowed('notanemail')).toBe(false);
  });
});
