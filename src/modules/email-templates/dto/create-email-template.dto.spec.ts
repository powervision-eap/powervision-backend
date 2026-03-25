import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateEmailTemplateDto } from './create-email-template.dto';

function makeDto(overrides: Record<string, unknown> = {}): CreateEmailTemplateDto {
  return plainToInstance(CreateEmailTemplateDto, {
    category: 'account',
    code: 'WELCOME_EMAIL',
    name: 'Welcome Email',
    subject: 'Welcome to EAP',
    bodyHtml: '<p>Welcome!</p>',
    ...overrides,
  });
}

describe('CreateEmailTemplateDto', () => {
  it('should pass with all required fields', async () => {
    const errors = await validate(makeDto());
    expect(errors).toHaveLength(0);
  });

  it('should pass with all optional fields populated', async () => {
    const errors = await validate(
      makeDto({
        accountId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        bodyText: 'Welcome!',
        variables: ['firstName', 'lastName'],
        isActive: true,
      }),
    );
    expect(errors).toHaveLength(0);
  });

  describe('category', () => {
    it('should fail when category is missing', async () => {
      const errors = await validate(makeDto({ category: undefined }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });

    it('should accept all valid categories', async () => {
      for (const cat of [
        'account',
        'otp',
        'password',
        'session',
        'contract',
        'license',
        'critical_case',
      ]) {
        const errors = await validate(makeDto({ category: cat }));
        expect(errors.filter((e) => e.property === 'category')).toHaveLength(0);
      }
    });

    it('should reject invalid category values', async () => {
      const errors = await validate(makeDto({ category: 'invalid_category' }));
      expect(errors.filter((e) => e.property === 'category').length).toBeGreaterThan(0);
    });
  });

  describe('code', () => {
    it('should fail when code is missing', async () => {
      const errors = await validate(makeDto({ code: undefined }));
      expect(errors.filter((e) => e.property === 'code').length).toBeGreaterThan(0);
    });

    it('should accept code at exactly 50 characters', async () => {
      const errors = await validate(makeDto({ code: 'A'.repeat(50) }));
      expect(errors.filter((e) => e.property === 'code')).toHaveLength(0);
    });

    it('should reject code longer than 50 characters', async () => {
      const errors = await validate(makeDto({ code: 'A'.repeat(51) }));
      expect(errors.filter((e) => e.property === 'code').length).toBeGreaterThan(0);
    });
  });

  describe('name', () => {
    it('should fail when name is missing', async () => {
      const errors = await validate(makeDto({ name: undefined }));
      expect(errors.filter((e) => e.property === 'name').length).toBeGreaterThan(0);
    });
  });

  describe('subject', () => {
    it('should fail when subject is missing', async () => {
      const errors = await validate(makeDto({ subject: undefined }));
      expect(errors.filter((e) => e.property === 'subject').length).toBeGreaterThan(0);
    });
  });

  describe('bodyHtml', () => {
    it('should fail when bodyHtml is missing', async () => {
      const errors = await validate(makeDto({ bodyHtml: undefined }));
      expect(errors.filter((e) => e.property === 'bodyHtml').length).toBeGreaterThan(0);
    });
  });

  describe('accountId', () => {
    it('should reject an invalid UUID', async () => {
      const errors = await validate(makeDto({ accountId: 'not-a-uuid' }));
      expect(errors.filter((e) => e.property === 'accountId').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'accountId')).toHaveLength(0);
    });
  });

  describe('variables', () => {
    it('should accept a string array', async () => {
      const errors = await validate(makeDto({ variables: ['firstName', 'companyName'] }));
      expect(errors.filter((e) => e.property === 'variables')).toHaveLength(0);
    });

    it('should reject array with non-string elements', async () => {
      const errors = await validate(makeDto({ variables: [1, 2, 3] }));
      expect(errors.filter((e) => e.property === 'variables').length).toBeGreaterThan(0);
    });

    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'variables')).toHaveLength(0);
    });
  });

  describe('bodyText', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'bodyText')).toHaveLength(0);
    });
  });

  describe('isActive', () => {
    it('should be optional', async () => {
      const errors = await validate(makeDto());
      expect(errors.filter((e) => e.property === 'isActive')).toHaveLength(0);
    });
  });

  describe('designJson', () => {
    it('should be optional (undefined accepted)', async () => {
      const errors = await validate(makeDto({ designJson: undefined }));
      expect(errors.filter((e) => e.property === 'designJson')).toHaveLength(0);
    });

    it('should accept a valid TipTap doc object', async () => {
      const validJson = {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Hello' }] }],
      };
      const errors = await validate(makeDto({ designJson: validJson }));
      expect(errors.filter((e) => e.property === 'designJson')).toHaveLength(0);
    });

    it('should reject a non-object value (string)', async () => {
      const errors = await validate(makeDto({ designJson: 'not-an-object' }));
      expect(errors.filter((e) => e.property === 'designJson').length).toBeGreaterThan(0);
    });

    it('should reject an array', async () => {
      const errors = await validate(makeDto({ designJson: [{ type: 'doc' }] }));
      expect(errors.filter((e) => e.property === 'designJson').length).toBeGreaterThan(0);
    });

    it('should reject objects missing root type "doc"', async () => {
      const errors = await validate(makeDto({ designJson: { type: 'paragraph', content: [] } }));
      expect(errors.filter((e) => e.property === 'designJson').length).toBeGreaterThan(0);
    });

    it('should reject objects with disallowed node types in content', async () => {
      const maliciousJson = {
        type: 'doc',
        content: [{ type: 'script', content: [] }],
      };
      const errors = await validate(makeDto({ designJson: maliciousJson }));
      expect(errors.filter((e) => e.property === 'designJson').length).toBeGreaterThan(0);
    });

    it('should reject nested disallowed node types', async () => {
      const maliciousJson = {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [{ type: 'iframe', content: [] }],
          },
        ],
      };
      const errors = await validate(makeDto({ designJson: maliciousJson }));
      expect(errors.filter((e) => e.property === 'designJson').length).toBeGreaterThan(0);
    });
  });
});
