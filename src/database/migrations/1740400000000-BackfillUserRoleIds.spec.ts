import { BackfillUserRoleIds1740400000000 } from './1740400000000-BackfillUserRoleIds';
import { QueryRunner } from 'typeorm';

describe('BackfillUserRoleIds1740400000000', () => {
  let migration: BackfillUserRoleIds1740400000000;
  let queryRunner: jest.Mocked<QueryRunner>;

  beforeEach(() => {
    migration = new BackfillUserRoleIds1740400000000();
    queryRunner = {
      query: jest.fn(),
    } as unknown as jest.Mocked<QueryRunner>;
  });

  describe('up', () => {
    it('should add role_id column if not exists', async () => {
      await migration.up(queryRunner);

      expect(queryRunner.query).toHaveBeenCalledWith(
        expect.stringContaining('ADD COLUMN IF NOT EXISTS role_id UUID'),
      );
    });

    it('should map legacy "counselor" to "EAPCounseling_Counselor"', async () => {
      await migration.up(queryRunner);

      const mapCounselorCall = (queryRunner.query as jest.Mock).mock.calls.find(
        (call) =>
          call[0].includes('UPDATE users') &&
          call[1] &&
          call[1][0] === 'EAPCounseling_Counselor' &&
          call[1][1] === 'counselor',
      );

      expect(mapCounselorCall).toBeDefined();
      expect(mapCounselorCall[1]).toEqual(['EAPCounseling_Counselor', 'counselor']);
    });

    it('should map legacy "super_admin" to "Super_Admin"', async () => {
      await migration.up(queryRunner);

      const mapSuperAdminCall = (queryRunner.query as jest.Mock).mock.calls.find(
        (call) =>
          call[0].includes('UPDATE users') &&
          call[1] &&
          call[1][0] === 'Super_Admin' &&
          call[1][1] === 'super_admin',
      );

      expect(mapSuperAdminCall).toBeDefined();
      expect(mapSuperAdminCall[1]).toEqual(['Super_Admin', 'super_admin']);
    });

    it('should map legacy "consultant" to "EAPCounseling_Counselor"', async () => {
      await migration.up(queryRunner);

      const mapConsultantCall = (queryRunner.query as jest.Mock).mock.calls.find(
        (call) =>
          call[0].includes('UPDATE users') &&
          call[1] &&
          call[1][0] === 'EAPCounseling_Counselor' &&
          call[1][1] === 'consultant',
      );

      expect(mapConsultantCall).toBeDefined();
      expect(mapConsultantCall[1]).toEqual(['EAPCounseling_Counselor', 'consultant']);
    });

    it('should map legacy "hr_poc" to "AccountManagement_Staff"', async () => {
      await migration.up(queryRunner);

      const mapHrPocCall = (queryRunner.query as jest.Mock).mock.calls.find(
        (call) =>
          call[0].includes('UPDATE users') &&
          call[1] &&
          call[1][0] === 'AccountManagement_Staff' &&
          call[1][1] === 'hr_poc',
      );

      expect(mapHrPocCall).toBeDefined();
      expect(mapHrPocCall[1]).toEqual(['AccountManagement_Staff', 'hr_poc']);
    });

    it('should assign "Regular_User" to users with unrecognized roles', async () => {
      await migration.up(queryRunner);

      const fallbackCall = (queryRunner.query as jest.Mock).mock.calls.find(
        (call) =>
          call[0].includes('UPDATE users') &&
          call[0].includes('WHERE role_id IS NULL') &&
          call[0].includes("'Regular_User'"),
      );

      expect(fallbackCall).toBeDefined();
      expect(fallbackCall[0]).toContain('Regular_User');
    });

    it('should not re-migrate users that already have role_id set', async () => {
      await migration.up(queryRunner);

      // All UPDATE queries should include "AND role_id IS NULL" condition
      const updateCalls = (queryRunner.query as jest.Mock).mock.calls.filter(
        (call) => call[0].includes('UPDATE users') && !call[0].includes('ADD COLUMN'),
      );

      updateCalls.forEach((call) => {
        expect(call[0]).toContain('role_id IS NULL');
      });
    });

    it('should execute all role mappings', async () => {
      await migration.up(queryRunner);

      const expectedMappings = [
        'Super_Admin',
        'InformationSystems_Admin',
        'EAPCounseling_Manager',
        'EAPCounseling_Counselor',
        'AccountManagement_Staff',
        'AccountManagement_Manager',
        'EAPIntakeSupport_Staff',
        'EAPIntakeSupport_Manager',
        'Regular_User',
      ];

      const updateCalls = (queryRunner.query as jest.Mock).mock.calls.filter(
        (call) => call[0].includes('UPDATE users') && call[1],
      );

      expectedMappings.forEach((roleName) => {
        const found = updateCalls.some((call) => call[1] && call[1][0] === roleName);
        expect(found).toBe(true);
      });
    });

    it('should handle case-insensitive role matching', async () => {
      await migration.up(queryRunner);

      // Check that the WHERE clause uses LOWER(role) comparison
      const updateWithLowerCalls = (queryRunner.query as jest.Mock).mock.calls.filter((call) =>
        call[0].includes('LOWER(role)'),
      );

      expect(updateWithLowerCalls.length).toBeGreaterThan(0);
    });

    it('should not crash when roles table is empty (SELECT returns null)', async () => {
      // Simulate: roles table has no matching rows → UPDATE sets role_id = NULL (sub-select returns null)
      // The migration should still complete without throwing
      queryRunner.query.mockResolvedValue(undefined);

      await expect(migration.up(queryRunner)).resolves.not.toThrow();
    });

    it('should handle users that already have role_id set (idempotency)', async () => {
      // First run
      queryRunner.query.mockResolvedValue(undefined);
      await migration.up(queryRunner);

      const firstRunCallCount = (queryRunner.query as jest.Mock).mock.calls.length;

      // Second run — same queries execute, but "AND role_id IS NULL" prevents overwrites
      queryRunner.query.mockClear();
      queryRunner.query.mockResolvedValue(undefined);
      await migration.up(queryRunner);

      const secondRunCallCount = (queryRunner.query as jest.Mock).mock.calls.length;

      // Same number of queries (idempotent — no short-circuit, but WHERE clause is safe)
      expect(secondRunCallCount).toBe(firstRunCallCount);

      // All update queries still include the IS NULL guard
      // Note: this verifies SQL structure only — real idempotency comes from
      // the WHERE role_id IS NULL clause in the actual Postgres execution.
      const updateCalls = (queryRunner.query as jest.Mock).mock.calls.filter(
        (call: string[]) => call[0].includes('UPDATE users') && !call[0].includes('ADD COLUMN'),
      );
      updateCalls.forEach((call: string[]) => {
        expect(call[0]).toContain('role_id IS NULL');
      });
    });

    it('should assign Regular_User as fallback for any unrecognized legacy role string', async () => {
      queryRunner.query.mockResolvedValue(undefined);
      await migration.up(queryRunner);

      // The final UPDATE (no $2 param) catches all remaining NULL role_ids
      const fallbackCall = (queryRunner.query as jest.Mock).mock.calls.find(
        (call: string[]) =>
          call[0].includes('UPDATE users') &&
          call[0].includes("'Regular_User'") &&
          call[0].includes('WHERE role_id IS NULL') &&
          !call[1], // no params = the catch-all query
      );

      expect(fallbackCall).toBeDefined();
    });
  });

  describe('down', () => {
    it('should nullify all role_id values on rollback', async () => {
      await migration.down(queryRunner);

      expect(queryRunner.query).toHaveBeenCalledWith('UPDATE users SET role_id = NULL');
    });
  });
});
