import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { EmailTemplatesService } from './email-templates.service';
import { EmailTemplate, Account } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

// Mock @maily-to/render for unit tests — avoids loading React Email in Node test env
const mockMailyRender = jest.fn();
const mockMailySetVariableValues = jest.fn();
const mockMailyInstance = {
  setVariableValues: mockMailySetVariableValues,
  render: mockMailyRender,
};
const MockMailyClass = jest.fn(() => mockMailyInstance);

jest.mock('@maily-to/render', () => ({ Maily: MockMailyClass }), { virtual: true });

describe('EmailTemplatesService', () => {
  let service: EmailTemplatesService;
  let templateRepository: ReturnType<typeof createMockRepository>;
  let accountRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockTemplate: Partial<EmailTemplate> = {
    id: 'template-uuid',
    category: 'account',
    code: 'WELCOME_EMAIL',
    name: 'Welcome Email',
    subject: 'Welcome to PowerVision',
    bodyHtml: '<h1>Hello {{name}}</h1><p>Welcome to {{companyName}}!</p>',
    variables: ['name', 'companyName'],
    isActive: true,
    deletedAt: null,
    createdBy: 'actor-uuid',
    designJson: null,
  };

  beforeEach(async () => {
    templateRepository = createMockRepository();
    accountRepository = createMockRepository();
    auditService = createMockAuditService();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailTemplatesService,
        {
          provide: getRepositoryToken(EmailTemplate),
          useValue: templateRepository,
        },
        {
          provide: getRepositoryToken(Account),
          useValue: accountRepository,
        },
        {
          provide: AuditService,
          useValue: auditService,
        },
      ],
    }).compile();

    service = module.get<EmailTemplatesService>(EmailTemplatesService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('should return all non-deleted templates ordered by code ASC', async () => {
      const templates = [mockTemplate];
      templateRepository.find.mockResolvedValue(templates);

      const result = await service.findAll();

      expect(result).toEqual(templates);
      expect(templateRepository.find).toHaveBeenCalledWith({
        where: { deletedAt: expect.anything() },
        order: { category: 'ASC', code: 'ASC' },
      });
    });

    it('should return empty array when no templates exist', async () => {
      templateRepository.find.mockResolvedValue([]);

      const result = await service.findAll();

      expect(result).toEqual([]);
    });

    it('should not return soft-deleted templates', async () => {
      const activeTemplate = { ...mockTemplate, id: 'active-uuid' };
      const deletedTemplate = {
        ...mockTemplate,
        id: 'deleted-uuid',
        deletedAt: new Date(),
      };
      templateRepository.find.mockResolvedValue([activeTemplate]);

      const result = await service.findAll();

      expect(result).toEqual([activeTemplate]);
      expect(result).not.toContainEqual(deletedTemplate);
    });
  });

  describe('findById', () => {
    it('should return template by id', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);

      const result = await service.findById('template-uuid');

      expect(result).toEqual(mockTemplate);
      expect(templateRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'template-uuid', deletedAt: expect.anything() },
      });
    });

    it('should throw NotFoundException when template not found', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Email template invalid-uuid not found',
      );
    });

    it('should throw NotFoundException for soft-deleted template', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('deleted-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByCode', () => {
    it('should return active template by code', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);

      const result = await service.findByCode('WELCOME_EMAIL');

      expect(result).toEqual(mockTemplate);
      expect(templateRepository.findOne).toHaveBeenCalledWith({
        where: { code: 'WELCOME_EMAIL', isActive: true, deletedAt: expect.anything() },
      });
    });

    it('should throw NotFoundException when template not found by code', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.findByCode('INVALID_CODE')).rejects.toThrow(NotFoundException);
      await expect(service.findByCode('INVALID_CODE')).rejects.toThrow(
        'Email template "INVALID_CODE" not found',
      );
    });

    it('should throw NotFoundException for inactive template', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.findByCode('INACTIVE_CODE')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const createDto: CreateEmailTemplateDto = {
      category: 'account',
      code: 'NEW_TEMPLATE',
      name: 'New Template',
      subject: 'New Subject',
      bodyHtml: '<p>Hello {{user}}</p>',
      variables: ['user'],
      designJson: undefined,
    };

    it('should create a new template', async () => {
      templateRepository.findOne.mockResolvedValue(null);
      templateRepository.create.mockImplementation((dto) => dto);
      templateRepository.save.mockResolvedValue({
        id: 'new-template-uuid',
        ...createDto,
        isActive: true,
        createdBy: 'actor-uuid',
      });

      const result = await service.create(createDto, 'actor-uuid');

      expect(result.code).toBe('NEW_TEMPLATE');
      expect(result.isActive).toBe(true);
      expect(templateRepository.findOne).toHaveBeenCalledWith({
        where: { code: 'NEW_TEMPLATE' },
      });
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'email_template',
        entityId: 'new-template-uuid',
        actorId: 'actor-uuid',
        newValue: expect.any(Object),
      });
    });

    it('should throw ConflictException when code already exists', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);

      await expect(service.create(createDto, 'actor-uuid')).rejects.toThrow(ConflictException);
      await expect(service.create(createDto, 'actor-uuid')).rejects.toThrow(
        'Template code "NEW_TEMPLATE" already exists',
      );
    });

    it('should create template with multiple variables', async () => {
      const multiVarDto: CreateEmailTemplateDto = {
        ...createDto,
        bodyHtml: '<p>Hello {{firstName}} {{lastName}}, email: {{email}}</p>',
        variables: ['firstName', 'lastName', 'email'],
      };
      templateRepository.findOne.mockResolvedValue(null);
      templateRepository.create.mockImplementation((dto) => dto);
      templateRepository.save.mockResolvedValue({
        id: 'new-template-uuid',
        ...multiVarDto,
      });

      const result = await service.create(multiVarDto, 'actor-uuid');

      expect(result.variables).toEqual(['firstName', 'lastName', 'email']);
    });

    it('should include designJson in audit trail newValue when creating a Maily template', async () => {
      const designJson = { type: 'doc', content: [{ type: 'paragraph' }] };
      const mailyDto: CreateEmailTemplateDto = {
        ...createDto,
        designJson,
      };
      const savedTemplate = {
        id: 'maily-template-uuid',
        ...mailyDto,
        isActive: true,
        createdBy: 'actor-uuid',
      };
      templateRepository.findOne.mockResolvedValue(null);
      templateRepository.create.mockImplementation((dto) => dto);
      templateRepository.save.mockResolvedValue(savedTemplate);

      await service.create(mailyDto, 'actor-uuid');

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          newValue: expect.objectContaining({ designJson }),
        }),
      );
    });
  });

  describe('update', () => {
    const updateDto = {
      name: 'Updated Name',
      subject: 'Updated Subject',
      bodyHtml: '<p>Updated {{content}}</p>',
    };

    it('should update an existing template', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      templateRepository.save.mockResolvedValue({
        ...mockTemplate,
        ...updateDto,
        updatedBy: 'actor-uuid',
      });

      const result = await service.update('template-uuid', updateDto, 'actor-uuid');

      expect(result.name).toBe('Updated Name');
      expect(result.subject).toBe('Updated Subject');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'email_template',
        entityId: 'template-uuid',
        actorId: 'actor-uuid',
        newValue: expect.any(Object),
      });
    });

    it('should throw NotFoundException when template not found', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.update('invalid-uuid', updateDto, 'actor-uuid')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should update only provided fields', async () => {
      const partialUpdate = { name: 'Only Name Updated' };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      templateRepository.save.mockResolvedValue({
        ...mockTemplate,
        ...partialUpdate,
      });

      const result = await service.update('template-uuid', partialUpdate, 'actor-uuid');

      expect(result.name).toBe('Only Name Updated');
      expect(result.subject).toBe(mockTemplate.subject);
    });

    it('should update isActive status', async () => {
      const activeUpdate = { isActive: false };
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      templateRepository.save.mockResolvedValue({
        ...mockTemplate,
        isActive: false,
      });

      const result = await service.update('template-uuid', activeUpdate, 'actor-uuid');

      expect(result.isActive).toBe(false);
    });
  });

  describe('remove', () => {
    it('should soft-delete a template', async () => {
      templateRepository.findOne.mockResolvedValue(mockTemplate);
      templateRepository.softDelete.mockResolvedValue({ affected: 1 } as any);

      await service.remove('template-uuid', 'actor-uuid');

      expect(templateRepository.softDelete).toHaveBeenCalledWith('template-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'email_template',
        entityId: 'template-uuid',
        actorId: 'actor-uuid',
        oldValue: mockTemplate,
      });
    });

    it('should throw NotFoundException when template not found', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.remove('invalid-uuid', 'actor-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should not allow deleting already deleted template', async () => {
      templateRepository.findOne.mockResolvedValue(null);

      await expect(service.remove('deleted-uuid', 'actor-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('HTML sanitization', () => {
    it('should strip <script> tags from bodyHtml on create', async () => {
      const dto = {
        code: 'xss_test',
        name: 'XSS Test',
        subject: 'Test',
        bodyHtml: '<p>Hello</p><script>alert("xss")</script><p>World</p>',
      };
      templateRepository.findOne.mockResolvedValue(null);
      templateRepository.create.mockImplementation((data) => data as EmailTemplate);
      templateRepository.save.mockImplementation(
        async (data) => ({ ...data, id: 'new-id' }) as EmailTemplate,
      );

      await service.create(dto as CreateEmailTemplateDto, 'actor-1');

      expect(templateRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          bodyHtml: '<p>Hello</p><p>World</p>',
        }),
      );
    });

    it('should strip on* event handlers from bodyHtml on update', async () => {
      const existing = { id: 'tmpl-1', code: 'test' } as EmailTemplate;
      templateRepository.findOne.mockResolvedValue(existing);
      templateRepository.save.mockImplementation(async (data) => data as EmailTemplate);

      await service.update(
        'tmpl-1',
        { bodyHtml: '<img onerror="alert(1)" src="x">' } as UpdateEmailTemplateDto,
        'actor-1',
      );

      expect(templateRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          bodyHtml: '<img  src="x">',
        }),
      );
    });

    it('should NOT strip data-on* attributes from bodyHtml', async () => {
      const existing = { id: 'tmpl-1', code: 'test' } as EmailTemplate;
      templateRepository.findOne.mockResolvedValue(existing);
      templateRepository.save.mockImplementation(async (data) => data as EmailTemplate);

      await service.update(
        'tmpl-1',
        { bodyHtml: '<div data-onclick="track" onclick="bad()">x</div>' } as UpdateEmailTemplateDto,
        'actor-1',
      );

      expect(templateRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          // data-onclick preserved; onclick stripped
          bodyHtml: '<div data-onclick="track" >x</div>',
        }),
      );
    });

    it('should strip triple-stash from bodyHtml on create', async () => {
      const dto = {
        code: 'triple_stash_test',
        name: 'Triple Stash Test',
        subject: 'Test',
        bodyHtml: '<p>{{{dangerousVar}}}</p>',
      };
      templateRepository.findOne.mockResolvedValue(null);
      templateRepository.create.mockImplementation((data) => data as EmailTemplate);
      templateRepository.save.mockImplementation(
        async (data) => ({ ...data, id: 'new-id' }) as EmailTemplate,
      );

      await service.create(dto as CreateEmailTemplateDto, 'actor-1');

      expect(templateRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          bodyHtml: '<p>{{dangerousVar}}</p>',
        }),
      );
    });

    it('should not modify bodyHtml if not provided on update', async () => {
      const existing = { id: 'tmpl-1', code: 'test', name: 'Old Name' } as EmailTemplate;
      templateRepository.findOne.mockResolvedValue(existing);
      templateRepository.save.mockImplementation(async (data) => data as EmailTemplate);

      await service.update('tmpl-1', { name: 'New Name' } as UpdateEmailTemplateDto, 'actor-1');

      // bodyHtml not in the saved call's sanitized payload
      const savedArg = templateRepository.save.mock.calls[0][0] as Partial<EmailTemplate>;
      expect(savedArg.bodyHtml).toBeUndefined();
    });
  });

  describe('renderTemplate', () => {
    it('should render template with simple variables', () => {
      const bodyHtml = '<h1>Hello {{name}}</h1>';
      const variables = { name: 'John Doe' };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<h1>Hello John Doe</h1>');
    });

    it('should render template with multiple variables', () => {
      const bodyHtml = '<p>Hello {{firstName}} {{lastName}}, your email is {{email}}</p>';
      const variables = {
        firstName: 'John',
        lastName: 'Doe',
        email: 'john@example.com',
      };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>Hello John Doe, your email is john@example.com</p>');
    });

    it('should render template with nested HTML', () => {
      const bodyHtml = `
        <div>
          <h1>Welcome {{name}}</h1>
          <p>Company: {{company}}</p>
          <a href="{{link}}">Click here</a>
        </div>
      `;
      const variables = {
        name: 'Jane Smith',
        company: 'PowerVision',
        link: 'https://example.com',
      };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toContain('Welcome Jane Smith');
      expect(result).toContain('Company: PowerVision');
      expect(result).toContain('href="https://example.com"');
    });

    it('should handle missing variables gracefully', () => {
      const bodyHtml = '<p>Hello {{name}}, your role is {{role}}</p>';
      const variables = { name: 'John' };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>Hello John, your role is </p>');
    });

    it('should handle empty variables object', () => {
      const bodyHtml = '<p>Hello {{name}}</p>';
      const variables = {};

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>Hello </p>');
    });

    it('should handle template with no variables', () => {
      const bodyHtml = '<p>This is a static template</p>';
      const variables = { unused: 'value' };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>This is a static template</p>');
    });

    it('should render complex email template', () => {
      const bodyHtml = '<h1>Hello {{name}}</h1><p>Welcome to {{companyName}}!</p>';
      const variables = {
        name: 'John Doe',
        companyName: 'PowerVision EAP',
      };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<h1>Hello John Doe</h1><p>Welcome to PowerVision EAP!</p>');
    });

    it('should handle special characters in variables', () => {
      const bodyHtml = '<p>Message: {{message}}</p>';
      const variables = {
        message: 'Hello & welcome to "PowerVision"!',
      };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toContain('Hello &amp; welcome to &quot;PowerVision&quot;!');
    });

    it('should handle numeric variables', () => {
      const bodyHtml = '<p>Your account number is {{accountNumber}}</p>';
      const variables = { accountNumber: '12345' };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>Your account number is 12345</p>');
    });

    it('should handle boolean variables', () => {
      const bodyHtml = '<p>Active: {{isActive}}</p>';
      const variables = { isActive: 'true' };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>Active: true</p>');
    });

    it('should handle whitespace around variables', () => {
      const bodyHtml = '<p>Hello {{ name }}, welcome to {{ company }}</p>';
      const variables = { name: 'John', company: 'PowerVision' };

      const result = service.renderTemplate(bodyHtml, variables);

      expect(result).toBe('<p>Hello John, welcome to PowerVision</p>');
    });
  });

  describe('renderFullTemplate', () => {
    const baseTemplate: EmailTemplate = {
      id: 'tpl-full',
      code: 'FULL_TPL',
      name: 'Full Template',
      subject: 'Test',
      bodyHtml: '<p>Body: {{name}}</p>',
      bodyText: null,
      headerHtml: null,
      footerHtml: null,
      accountId: null,
      account: null,
      variables: ['name'],
      isActive: true,
      deletedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: 'actor-uuid',
      updatedBy: null,
    } as unknown as EmailTemplate;

    it('should render body-only template (no header, no footer, no accountId)', async () => {
      const result = await service.renderFullTemplate(baseTemplate, { name: 'Alice' });

      expect(result).toBe('<p>Body: Alice</p>');
      expect(accountRepository.findOne).not.toHaveBeenCalled();
    });

    it('should prepend headerHtml and append footerHtml', async () => {
      const template = {
        ...baseTemplate,
        headerHtml: '<header>HEADER</header>',
        footerHtml: '<footer>FOOTER</footer>',
      } as EmailTemplate;

      const result = await service.renderFullTemplate(template, { name: 'Bob' });

      expect(result).toBe('<header>HEADER</header>\n<p>Body: Bob</p>\n<footer>FOOTER</footer>');
    });

    it('should prepend headerHtml only (no footer)', async () => {
      const template = {
        ...baseTemplate,
        headerHtml: '<header>TOP</header>',
      } as EmailTemplate;

      const result = await service.renderFullTemplate(template, { name: 'Carol' });

      expect(result).toBe('<header>TOP</header>\n<p>Body: Carol</p>');
    });

    it('should append footerHtml only (no header)', async () => {
      const template = {
        ...baseTemplate,
        footerHtml: '<footer>BOTTOM</footer>',
      } as EmailTemplate;

      const result = await service.renderFullTemplate(template, { name: 'Dave' });

      expect(result).toBe('<p>Body: Dave</p>\n<footer>BOTTOM</footer>');
    });

    it('should auto-inject companyLogo from account when accountId is set', async () => {
      const template = {
        ...baseTemplate,
        accountId: 'account-uuid',
        bodyHtml: '<img src="{{companyLogo}}"><p>{{name}}</p>',
      } as EmailTemplate;
      accountRepository.findOne.mockResolvedValue({
        id: 'account-uuid',
        logoUrl: 'https://cdn.example.com/logo.png',
      });

      const result = await service.renderFullTemplate(template, { name: 'Eve' });

      expect(accountRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'account-uuid' },
        select: ['id', 'logoUrl'],
      });
      expect(result).toBe('<img src="https://cdn.example.com/logo.png"><p>Eve</p>');
    });

    it('should NOT overwrite companyLogo if already supplied in variables', async () => {
      const template = {
        ...baseTemplate,
        accountId: 'account-uuid',
        bodyHtml: '<img src="{{companyLogo}}">',
      } as EmailTemplate;

      const result = await service.renderFullTemplate(template, {
        companyLogo: 'https://override.example.com/logo.png',
      });

      // accountRepository should NOT be queried — caller supplied the logo
      expect(accountRepository.findOne).not.toHaveBeenCalled();
      expect(result).toBe('<img src="https://override.example.com/logo.png">');
    });

    it('should not inject companyLogo when account is not found', async () => {
      const template = {
        ...baseTemplate,
        accountId: 'missing-account-uuid',
        bodyHtml: '<p>Logo: {{companyLogo}}</p>',
      } as EmailTemplate;
      accountRepository.findOne.mockResolvedValue(null);

      const result = await service.renderFullTemplate(template, {});

      expect(accountRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'missing-account-uuid' },
        select: ['id', 'logoUrl'],
      });
      // companyLogo variable undefined → Handlebars renders empty string
      expect(result).toBe('<p>Logo: </p>');
    });

    it('should not inject companyLogo when account exists but has no logoUrl', async () => {
      const template = {
        ...baseTemplate,
        accountId: 'account-no-logo',
        bodyHtml: '<p>Logo: {{companyLogo}}</p>',
      } as EmailTemplate;
      accountRepository.findOne.mockResolvedValue({ id: 'account-no-logo', logoUrl: null });

      const result = await service.renderFullTemplate(template, {});

      expect(result).toBe('<p>Logo: </p>');
    });

    it('should interpolate variables in both header and footer', async () => {
      const template = {
        ...baseTemplate,
        headerHtml: '<header>Hello {{name}}</header>',
        bodyHtml: '<p>Body</p>',
        footerHtml: '<footer>Goodbye {{name}}</footer>',
      } as EmailTemplate;

      const result = await service.renderFullTemplate(template, { name: 'Frank' });

      expect(result).toBe(
        '<header>Hello Frank</header>\n<p>Body</p>\n<footer>Goodbye Frank</footer>',
      );
    });

    it('should sanitize XSS in combined HTML at render time', async () => {
      const template = {
        ...baseTemplate,
        headerHtml: '<header onload="bad()">HDR</header>',
        bodyHtml: '<p>{{name}}</p>',
      } as EmailTemplate;

      const result = await service.renderFullTemplate(template, { name: 'Grace' });

      expect(result).not.toContain('onload=');
      expect(result).toContain('HDR');
      expect(result).toContain('Grace');
    });

    it('should use Maily render path when designJson is present', async () => {
      const designJson = { type: 'doc', content: [{ type: 'paragraph' }] };
      const template = { ...baseTemplate, designJson } as EmailTemplate;
      mockMailyRender.mockResolvedValue('<p>Maily rendered HTML</p>');

      const result = await service.renderFullTemplate(template, { name: 'Heidi' });

      expect(MockMailyClass).toHaveBeenCalledWith(designJson);
      expect(mockMailySetVariableValues).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Heidi' }),
      );
      expect(result).toBe('<p>Maily rendered HTML</p>');
    });

    it('should fall back to Handlebars when designJson is null', async () => {
      const template = { ...baseTemplate, designJson: null } as EmailTemplate;

      const result = await service.renderFullTemplate(template, { name: 'Ivan' });

      expect(MockMailyClass).not.toHaveBeenCalled();
      expect(result).toBe('<p>Body: Ivan</p>');
    });

    it('should fall back to Handlebars and log a warning when Maily render throws', async () => {
      const designJson = { type: 'doc', content: [] };
      const template = { ...baseTemplate, designJson } as EmailTemplate;
      mockMailyRender.mockRejectedValue(new Error('Maily render crashed'));
      const warnSpy = jest
        .spyOn((service as unknown as { logger: { warn: jest.Mock } }).logger, 'warn')
        .mockImplementation(() => undefined);

      const result = await service.renderFullTemplate(template, { name: 'Judy' });

      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Maily render failed'));
      // Falls back to Handlebars bodyHtml
      expect(result).toBe('<p>Body: Judy</p>');
    });

    it('should include designJson update in audit trail when updating a Maily template', async () => {
      const newDesignJson = { type: 'doc', content: [{ type: 'heading' }] };
      templateRepository.findOne.mockResolvedValue({ ...mockTemplate });
      templateRepository.save.mockResolvedValue({
        ...mockTemplate,
        designJson: newDesignJson,
        updatedBy: 'actor-uuid',
      });

      await service.update('template-uuid', { designJson: newDesignJson }, 'actor-uuid');

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'UPDATE',
          newValue: expect.objectContaining({ designJson: newDesignJson }),
        }),
      );
    });
  });
});
