import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateContractStatusDto } from './update-contract-status.dto';

describe('UpdateContractStatusDto', () => {
  const toDto = (plain: object) => plainToInstance(UpdateContractStatusDto, plain);

  it('should pass for valid status "draft"', async () => {
    const dto = toDto({ status: 'draft' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass for valid status "active"', async () => {
    const dto = toDto({ status: 'active' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass for valid status "expired"', async () => {
    const dto = toDto({ status: 'expired' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should pass for valid status "terminated"', async () => {
    const dto = toDto({ status: 'terminated' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should fail for invalid status "pending"', async () => {
    const dto = toDto({ status: 'pending' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].property).toBe('status');
  });
});
