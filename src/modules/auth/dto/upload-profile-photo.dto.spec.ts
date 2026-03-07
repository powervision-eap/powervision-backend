import { validate } from 'class-validator';
import { UploadProfilePhotoDto } from './upload-profile-photo.dto';

async function validateDto(dto: UploadProfilePhotoDto) {
  return validate(dto);
}

describe('UploadProfilePhotoDto', () => {
  it('should accept valid JPEG mimetype', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: 'avatar.jpg',
      mimetype: 'image/jpeg',
    });
    const errors = await validateDto(dto);
    expect(errors).toHaveLength(0);
  });

  it('should accept valid PNG mimetype', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: 'photo.png',
      mimetype: 'image/png',
    });
    const errors = await validateDto(dto);
    expect(errors).toHaveLength(0);
  });

  it('should accept valid GIF mimetype', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: 'animated.gif',
      mimetype: 'image/gif',
    });
    const errors = await validateDto(dto);
    expect(errors).toHaveLength(0);
  });

  it('should reject invalid mimetype (application/pdf)', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: 'document.pdf',
      mimetype: 'application/pdf',
    });
    const errors = await validateDto(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'mimetype')).toBe(true);
  });

  it('should reject invalid mimetype (image/webp — not allowed)', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: 'photo.webp',
      mimetype: 'image/webp',
    });
    const errors = await validateDto(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'mimetype')).toBe(true);
  });

  it('should require filename to be non-empty', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: '',
      mimetype: 'image/jpeg',
    });
    const errors = await validateDto(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'filename')).toBe(true);
  });

  it('should reject filename that exceeds 255 characters', async () => {
    const dto = Object.assign(new UploadProfilePhotoDto(), {
      filename: 'a'.repeat(256) + '.jpg',
      mimetype: 'image/jpeg',
    });
    const errors = await validateDto(dto);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.some((e) => e.property === 'filename')).toBe(true);
  });
});
