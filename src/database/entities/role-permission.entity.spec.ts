import {
  flagsToLegacyLevel,
  legacyLevelToFlags,
  type LegacyAccessLevel,
  type RolePermission,
} from './role-permission.entity';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Build a minimal RolePermission partial with all flags false */
function makeFlags(overrides: Partial<RolePermission> = {}): Partial<RolePermission> {
  return {
    canNavigate: false,
    canRead: false,
    canCreate: false,
    canUpdate: false,
    canDelete: false,
    isRestricted: false,
    ...overrides,
  };
}

// ── flagsToLegacyLevel ────────────────────────────────────────────────────────

describe('flagsToLegacyLevel', () => {
  it('returns "none" when all flags are false', () => {
    expect(flagsToLegacyLevel(makeFlags())).toBe('none');
  });

  it('returns "navigate" when only canNavigate is true', () => {
    expect(flagsToLegacyLevel(makeFlags({ canNavigate: true }))).toBe('navigate');
  });

  it('returns "restricted" when canRead + isRestricted are true (no create/update/delete)', () => {
    expect(
      flagsToLegacyLevel(makeFlags({ canNavigate: true, canRead: true, isRestricted: true })),
    ).toBe('restricted');
  });

  it('returns "read" when canRead is true and isRestricted is false', () => {
    expect(flagsToLegacyLevel(makeFlags({ canNavigate: true, canRead: true }))).toBe('read');
  });

  it('returns "create" when canCreate is true (no update/delete)', () => {
    expect(
      flagsToLegacyLevel(makeFlags({ canNavigate: true, canRead: true, canCreate: true })),
    ).toBe('create');
  });

  it('returns "write" when canUpdate is true (no delete)', () => {
    expect(
      flagsToLegacyLevel(
        makeFlags({ canNavigate: true, canRead: true, canCreate: true, canUpdate: true }),
      ),
    ).toBe('write');
  });

  it('returns "full" when canDelete is true', () => {
    expect(
      flagsToLegacyLevel(
        makeFlags({
          canNavigate: true,
          canRead: true,
          canCreate: true,
          canUpdate: true,
          canDelete: true,
        }),
      ),
    ).toBe('full');
  });

  it('prioritises "full" even if only canDelete is set (no other flags)', () => {
    // canDelete alone triggers 'full' — guard logic in the service ensures
    // that higher flags imply lower ones, but the entity function must handle raw DB state
    expect(flagsToLegacyLevel(makeFlags({ canDelete: true }))).toBe('full');
  });

  it('prioritises "write" over "restricted" when canUpdate is true', () => {
    expect(
      flagsToLegacyLevel(makeFlags({ canRead: true, canUpdate: true, isRestricted: true })),
    ).toBe('write');
  });

  it('handles empty object (all undefined flags) — returns "none"', () => {
    expect(flagsToLegacyLevel({})).toBe('none');
  });
});

// ── legacyLevelToFlags ────────────────────────────────────────────────────────

describe('legacyLevelToFlags', () => {
  const ALL_LEVELS: LegacyAccessLevel[] = [
    'none',
    'restricted',
    'navigate',
    'read',
    'create',
    'write',
    'full',
  ];

  it('covers all 7 legacy levels without throwing', () => {
    ALL_LEVELS.forEach((level) => {
      expect(() => legacyLevelToFlags(level)).not.toThrow();
    });
  });

  describe('"none"', () => {
    it('sets all flags to false', () => {
      const flags = legacyLevelToFlags('none');
      expect(flags).toEqual({
        canNavigate: false,
        canRead: false,
        canCreate: false,
        canUpdate: false,
        canDelete: false,
        isRestricted: false,
      });
    });
  });

  describe('"navigate"', () => {
    it('enables only canNavigate', () => {
      const flags = legacyLevelToFlags('navigate');
      expect(flags.canNavigate).toBe(true);
      expect(flags.canRead).toBe(false);
      expect(flags.canCreate).toBe(false);
      expect(flags.canUpdate).toBe(false);
      expect(flags.canDelete).toBe(false);
      expect(flags.isRestricted).toBe(false);
    });
  });

  describe('"restricted"', () => {
    it('enables canNavigate + canRead + isRestricted only', () => {
      const flags = legacyLevelToFlags('restricted');
      expect(flags.canNavigate).toBe(true);
      expect(flags.canRead).toBe(true);
      expect(flags.isRestricted).toBe(true);
      expect(flags.canCreate).toBe(false);
      expect(flags.canUpdate).toBe(false);
      expect(flags.canDelete).toBe(false);
    });
  });

  describe('"read"', () => {
    it('enables canNavigate + canRead, isRestricted false', () => {
      const flags = legacyLevelToFlags('read');
      expect(flags.canNavigate).toBe(true);
      expect(flags.canRead).toBe(true);
      expect(flags.isRestricted).toBe(false);
      expect(flags.canCreate).toBe(false);
      expect(flags.canUpdate).toBe(false);
      expect(flags.canDelete).toBe(false);
    });
  });

  describe('"create"', () => {
    it('enables canNavigate + canRead + canCreate', () => {
      const flags = legacyLevelToFlags('create');
      expect(flags.canNavigate).toBe(true);
      expect(flags.canRead).toBe(true);
      expect(flags.canCreate).toBe(true);
      expect(flags.canUpdate).toBe(false);
      expect(flags.canDelete).toBe(false);
      expect(flags.isRestricted).toBe(false);
    });
  });

  describe('"write"', () => {
    it('enables canNavigate + canRead + canCreate + canUpdate', () => {
      const flags = legacyLevelToFlags('write');
      expect(flags.canNavigate).toBe(true);
      expect(flags.canRead).toBe(true);
      expect(flags.canCreate).toBe(true);
      expect(flags.canUpdate).toBe(true);
      expect(flags.canDelete).toBe(false);
      expect(flags.isRestricted).toBe(false);
    });
  });

  describe('"full"', () => {
    it('enables all CRUD flags, isRestricted false', () => {
      const flags = legacyLevelToFlags('full');
      expect(flags.canNavigate).toBe(true);
      expect(flags.canRead).toBe(true);
      expect(flags.canCreate).toBe(true);
      expect(flags.canUpdate).toBe(true);
      expect(flags.canDelete).toBe(true);
      expect(flags.isRestricted).toBe(false);
    });
  });

  // ── Round-trip invariant: flags → level → flags should be stable ─────────
  describe('round-trip: legacyLevelToFlags → flagsToLegacyLevel', () => {
    it.each(ALL_LEVELS)('level "%s" survives a round-trip', (level) => {
      const flags = legacyLevelToFlags(level);
      const recovered = flagsToLegacyLevel(flags);
      expect(recovered).toBe(level);
    });
  });
});
