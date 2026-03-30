import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { UpdateBrandColorDto } from './update-brand-color.dto';

describe('UpdateBrandColorDto', () => {
  const toDto = (plain: object) => plainToInstance(UpdateBrandColorDto, plain);

  it('should pass for valid hex "#12722E"', async () => {
    const dto = toDto({ brandColor: '#12722E' });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('should fail for "not-a-color"', async () => {
    const dto = toDto({ brandColor: 'not-a-color' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].property).toBe('brandColor');
  });

  it('should fail for "#GGG" (invalid hex chars)', async () => {
    const dto = toDto({ brandColor: '#GGG' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].property).toBe('brandColor');
  });

  it('should fail for "#12722E00" (8 chars instead of 6)', async () => {
    const dto = toDto({ brandColor: '#12722E00' });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].property).toBe('brandColor');
  });
});
