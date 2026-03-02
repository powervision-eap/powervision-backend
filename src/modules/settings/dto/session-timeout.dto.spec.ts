import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateSessionTimeoutDto } from './session-timeout.dto';

describe('UpdateSessionTimeoutDto', () => {
  function make(data: Record<string, unknown>) {
    return plainToInstance(UpdateSessionTimeoutDto, data);
  }

  async function errors(data: Record<string, unknown>) {
    return validate(make(data));
  }

  // ── Valid payloads ─────────────────────────────────────────────────────────

  it('passes with valid admin=15 and default=30', async () => {
    const errs = await errors({ adminTimeoutMinutes: 15, defaultTimeoutMinutes: 30 });
    expect(errs).toHaveLength(0);
  });

  it('passes at the minimum boundary (both = 5)', async () => {
    const errs = await errors({ adminTimeoutMinutes: 5, defaultTimeoutMinutes: 5 });
    expect(errs).toHaveLength(0);
  });

  it('passes at the maximum boundary (both = 60)', async () => {
    const errs = await errors({ adminTimeoutMinutes: 60, defaultTimeoutMinutes: 60 });
    expect(errs).toHaveLength(0);
  });

  // ── adminTimeoutMinutes violations ─────────────────────────────────────────

  it('fails when adminTimeoutMinutes is below minimum (4)', async () => {
    const errs = await errors({ adminTimeoutMinutes: 4, defaultTimeoutMinutes: 30 });
    const field = errs.find((e) => e.property === 'adminTimeoutMinutes');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('min');
  });

  it('fails when adminTimeoutMinutes exceeds maximum (61)', async () => {
    const errs = await errors({ adminTimeoutMinutes: 61, defaultTimeoutMinutes: 30 });
    const field = errs.find((e) => e.property === 'adminTimeoutMinutes');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('max');
  });

  it('fails when adminTimeoutMinutes is a float', async () => {
    const errs = await errors({ adminTimeoutMinutes: 15.5, defaultTimeoutMinutes: 30 });
    const field = errs.find((e) => e.property === 'adminTimeoutMinutes');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('isInt');
  });

  it('fails when adminTimeoutMinutes is missing', async () => {
    const errs = await errors({ defaultTimeoutMinutes: 30 });
    expect(errs.some((e) => e.property === 'adminTimeoutMinutes')).toBe(true);
  });

  // ── defaultTimeoutMinutes violations ───────────────────────────────────────

  it('fails when defaultTimeoutMinutes is below minimum (4)', async () => {
    const errs = await errors({ adminTimeoutMinutes: 15, defaultTimeoutMinutes: 4 });
    const field = errs.find((e) => e.property === 'defaultTimeoutMinutes');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('min');
  });

  it('fails when defaultTimeoutMinutes exceeds maximum (61)', async () => {
    const errs = await errors({ adminTimeoutMinutes: 15, defaultTimeoutMinutes: 61 });
    const field = errs.find((e) => e.property === 'defaultTimeoutMinutes');
    expect(field).toBeDefined();
    expect(field!.constraints).toHaveProperty('max');
  });

  it('fails when defaultTimeoutMinutes is missing', async () => {
    const errs = await errors({ adminTimeoutMinutes: 15 });
    expect(errs.some((e) => e.property === 'defaultTimeoutMinutes')).toBe(true);
  });

  it('fails when both fields are missing', async () => {
    const errs = await errors({});
    expect(errs.length).toBeGreaterThanOrEqual(2);
  });
});
