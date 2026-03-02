import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { AuditQueryDto } from './audit-query.dto';

/**
 * Root cause context:
 * The controller previously used two separate @Query() bindings
 * (AuditQueryDto + AuditSortDto). With forbidNonWhitelisted:true the global
 * ValidationPipe would see page/limit as unknown fields in AuditSortDto and
 * throw 400 BadRequest on every page load.
 * Fix: sort fields were merged directly into AuditQueryDto.
 */
describe('AuditQueryDto', () => {
  function make(data: Record<string, unknown>) {
    return plainToInstance(AuditQueryDto, data);
  }

  async function errors(data: Record<string, unknown>) {
    return validate(make(data));
  }

  // ── Core fix: pagination + sort live in one DTO ───────────────────────────

  it('accepts page + limit alone (the request that caused the 400 BadRequest)', async () => {
    const errs = await errors({ page: 1, limit: 20 });
    expect(errs).toHaveLength(0);
  });

  it('accepts page + limit + sortBy + sortOrder together', async () => {
    const errs = await errors({ page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' });
    expect(errs).toHaveLength(0);
  });

  it('accepts page + limit + action filter', async () => {
    const errs = await errors({ page: 1, limit: 20, action: 'LOGIN' });
    expect(errs).toHaveLength(0);
  });

  it('accepts a fully specified request (all optional fields)', async () => {
    const errs = await errors({
      page: 2,
      limit: 50,
      action: 'CREATE',
      entityType: 'user',
      entityId: '550e8400-e29b-41d4-a716-446655440000',
      actorId: '550e8400-e29b-41d4-a716-446655440001',
      dateFrom: '2026-01-01T00:00:00.000Z',
      dateTo: '2026-12-31T23:59:59.999Z',
      sortBy: 'action',
      sortOrder: 'asc',
    });
    expect(errs).toHaveLength(0);
  });

  // ── Sort field validation ─────────────────────────────────────────────────

  it('rejects sortBy value not in allowed list', async () => {
    const errs = await errors({ sortBy: 'unknownField' });
    const field = errs.find((e) => e.property === 'sortBy');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('isIn');
  });

  it('rejects invalid sortOrder value', async () => {
    const errs = await errors({ sortOrder: 'sideways' });
    const field = errs.find((e) => e.property === 'sortOrder');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('isEnum');
  });

  it('accepts sortBy: createdAt', async () => {
    const errs = await errors({ sortBy: 'createdAt' });
    expect(errs.find((e) => e.property === 'sortBy')).toBeUndefined();
  });

  it('accepts sortBy: action', async () => {
    const errs = await errors({ sortBy: 'action' });
    expect(errs.find((e) => e.property === 'sortBy')).toBeUndefined();
  });

  it('accepts sortBy: entityType', async () => {
    const errs = await errors({ sortBy: 'entityType' });
    expect(errs.find((e) => e.property === 'sortBy')).toBeUndefined();
  });

  it('accepts sortOrder: asc and desc (case-insensitive via enum)', async () => {
    const ascErrs = await errors({ sortOrder: 'asc' });
    const descErrs = await errors({ sortOrder: 'desc' });
    expect(ascErrs.find((e) => e.property === 'sortOrder')).toBeUndefined();
    expect(descErrs.find((e) => e.property === 'sortOrder')).toBeUndefined();
  });

  // ── Filter field validation ───────────────────────────────────────────────

  it('rejects unknown action value', async () => {
    const errs = await errors({ action: 'HACK_THE_PLANET' });
    expect(errs.find((e) => e.property === 'action')).toBeDefined();
  });

  it('rejects non-UUID entityId', async () => {
    const errs = await errors({ entityId: 'not-a-uuid' });
    expect(errs.find((e) => e.property === 'entityId')).toBeDefined();
  });

  it('rejects non-UUID actorId', async () => {
    const errs = await errors({ actorId: 'not-a-uuid' });
    expect(errs.find((e) => e.property === 'actorId')).toBeDefined();
  });

  it('rejects non-ISO8601 dateFrom', async () => {
    const errs = await errors({ dateFrom: '01/01/2026' });
    expect(errs.find((e) => e.property === 'dateFrom')).toBeDefined();
  });

  it('passes with no fields (completely empty — all optional)', async () => {
    const errs = await errors({});
    expect(errs).toHaveLength(0);
  });
});
