import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateCaseNoteDto } from './create-case-note.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateCaseNoteDto {
  return plainToInstance(CreateCaseNoteDto, {
    content: 'Employee expressed stress related to workload.',
    ...overrides,
  });
}

describe('CreateCaseNoteDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  describe('content', () => {
    it('should fail when content is missing', async () => {
      const errors = await validate(makeDto({ content: undefined }));
      expect(errors.filter((e) => e.property === 'content').length).toBeGreaterThan(0);
    });

    it('should fail when content is not a string', async () => {
      const errors = await validate(makeDto({ content: 12345 }));
      expect(errors.filter((e) => e.property === 'content').length).toBeGreaterThan(0);
    });
  });
});
