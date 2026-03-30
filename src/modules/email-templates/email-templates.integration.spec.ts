import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { EmailTemplatesService } from './email-templates.service';
import { EmailTemplate, Account } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockAuditService } from '../../../test/utils/test-helpers';

// Mock @maily-to/render — avoids loading React Email in Node test env
const mockMailyRender = jest.fn();
const mockMailySetVariableValues = jest.fn();
jest.mock(
  '@maily-to/render',
  () => ({
    Maily: jest.fn(() => ({
      setVariableValues: mockMailySetVariableValues,
      render: mockMailyRender,
    })),
  }),
  { virtual: true },
);

/** Minimal factory so individual tests only override what they care about */
const buildTemplate = (overrides: Partial<EmailTemplate> = {}): EmailTemplate =>
  ({
    id: 'tmpl-1',
    code: 'TEST',
    name: 'Test Template',
    subject: 'Test Subject',
    bodyHtml: '<p>Hello {{firstName}}</p>',
    bodyText: 'Hello {{firstName}}',
    headerHtml: null,
    footerHtml: null,
    variables: ['firstName'],
    isActive: true,
    accountId: null,
    deletedAt: null,
    designJson: null,
    ...overrides,
  }) as EmailTemplate;

describe('EmailTemplatesService — integration', () => {
  let service: EmailTemplatesService;
  let templateRepo: {
    findOne: jest.Mock;
    find: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    softDelete: jest.Mock;
  };
  let accountRepo: { findOne: jest.Mock };

  beforeEach(async () => {
    templateRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
      create: jest.fn(),
      softDelete: jest.fn(),
    };
    accountRepo = { findOne: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailTemplatesService,
        { provide: getRepositoryToken(EmailTemplate), useValue: templateRepo },
        { provide: getRepositoryToken(Account), useValue: accountRepo },
        { provide: AuditService, useValue: createMockAuditService() },
      ],
    }).compile();

    service = module.get<EmailTemplatesService>(EmailTemplatesService);
  });

  describe('renderTemplate', () => {
    it('substitutes all provided variables', () => {
      const result = service.renderTemplate(
        '<h1>Welcome, {{firstName}}!</h1><p>Password: {{tempPassword}}</p><a href="{{loginUrl}}">Login</a>',
        { firstName: 'Alice', tempPassword: 'Temp@123', loginUrl: 'https://app.example.com' },
      );

      expect(result).toContain('Alice');
      expect(result).toContain('Temp@123');
      expect(result).toContain('https://app.example.com');
    });

    it('HTML-escapes potentially dangerous variable values (XSS protection)', () => {
      const result = service.renderTemplate('<p>{{name}}</p>', {
        name: '<script>alert("xss")</script>',
      });

      expect(result).not.toContain('<script>');
      expect(result).toContain('&lt;script&gt;');
    });

    it('strips triple-stash raw blocks that bypass escaping', () => {
      // The sanitizeHtml step converts {{{raw}}} → {{raw}} so Handlebars escapes it
      const result = service.renderTemplate('<p>{{{raw}}}</p>', {
        raw: '<img src=x onerror=alert(1)>',
      });

      expect(result).not.toContain('<img');
    });

    it('leaves un-used placeholders as empty string (Handlebars default)', () => {
      const result = service.renderTemplate('<p>{{missing}}</p>', {});
      expect(result).toBe('<p></p>');
    });
  });

  describe('renderFullTemplate', () => {
    it('concatenates header + body + footer in correct order', async () => {
      const template = buildTemplate({
        headerHtml: '<header>HEADER</header>',
        bodyHtml: '<main>BODY {{firstName}}</main>',
        footerHtml: '<footer>FOOTER</footer>',
      });

      const result = await service.renderFullTemplate(template, { firstName: 'Bob' });

      const headerPos = result.indexOf('HEADER');
      const bodyPos = result.indexOf('BODY Bob');
      const footerPos = result.indexOf('FOOTER');

      expect(headerPos).toBeGreaterThanOrEqual(0);
      expect(bodyPos).toBeGreaterThan(headerPos);
      expect(footerPos).toBeGreaterThan(bodyPos);
    });

    it('renders body only when no header or footer', async () => {
      const template = buildTemplate({ bodyHtml: '<p>{{greeting}}</p>' });
      const result = await service.renderFullTemplate(template, { greeting: 'Hello World' });

      expect(result).toBe('<p>Hello World</p>');
    });

    it('auto-injects companyLogo from account when accountId is set', async () => {
      const template = buildTemplate({
        accountId: 'acct-1',
        bodyHtml: '<img src="{{companyLogo}}" alt="logo">',
      });
      accountRepo.findOne.mockResolvedValue({
        id: 'acct-1',
        logoUrl: 'https://cdn.example.com/logo.png',
      });

      const result = await service.renderFullTemplate(template, {});

      expect(result).toContain('https://cdn.example.com/logo.png');
    });

    it('renders without error when accountId is set but account has no logo', async () => {
      const template = buildTemplate({
        accountId: 'acct-2',
        bodyHtml: '<p>{{companyLogo}}</p>',
      });
      accountRepo.findOne.mockResolvedValue({ id: 'acct-2', logoUrl: null });

      const result = await service.renderFullTemplate(template, {});

      expect(result).toBe('<p></p>');
    });

    it('renders APPOINTMENT_CONFIRMATION variables correctly', async () => {
      const template = buildTemplate({
        code: 'APPOINTMENT_CONFIRMATION',
        subject: 'Your Screening Session is Confirmed',
        bodyHtml:
          '<p>Dear {{firstName}},</p>' +
          '<p>Session with {{providerName}} on {{scheduledAt}} ({{sessionType}}).</p>',
      });

      const result = await service.renderFullTemplate(template, {
        firstName: 'Maria',
        providerName: 'Dr. Santos',
        scheduledAt: '01/15/2025, 10:00 AM',
        sessionType: 'EAP Session',
        location: '',
      });

      expect(result).toContain('Maria');
      expect(result).toContain('Dr. Santos');
      expect(result).toContain('01/15/2025, 10:00 AM');
      expect(result).toContain('EAP Session');
    });
  });

  describe('renderFullTemplate — Maily path', () => {
    beforeEach(() => {
      mockMailyRender.mockReset();
      mockMailySetVariableValues.mockReset();
    });

    it('uses Maily renderer when designJson is set', async () => {
      const designJson = { type: 'doc', content: [{ type: 'paragraph' }] };
      const template = buildTemplate({
        designJson,
        bodyHtml: '<p>fallback {{name}}</p>',
      });
      mockMailyRender.mockResolvedValue('<p>Maily output for Alice</p>');

      const result = await service.renderFullTemplate(template, { name: 'Alice' });

      expect(mockMailySetVariableValues).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Alice' }),
      );
      expect(result).toBe('<p>Maily output for Alice</p>');
    });

    it('falls back to Handlebars on bodyHtml when Maily render throws', async () => {
      const template = buildTemplate({
        designJson: { type: 'doc', content: [] },
        bodyHtml: '<p>Fallback {{name}}</p>',
      });
      mockMailyRender.mockRejectedValue(new Error('Render failed'));

      const result = await service.renderFullTemplate(template, { name: 'Bob' });

      expect(result).toBe('<p>Fallback Bob</p>');
    });

    it('auto-injects companyLogo before passing variables to Maily renderer', async () => {
      const template = buildTemplate({
        accountId: 'acct-maily',
        designJson: { type: 'doc', content: [] },
        bodyHtml: '<p>Logo: {{companyLogo}}</p>',
      });
      accountRepo.findOne.mockResolvedValue({
        id: 'acct-maily',
        logoUrl: 'https://cdn.example.com/logo.png',
      });
      mockMailyRender.mockResolvedValue('<p>Maily with logo</p>');

      await service.renderFullTemplate(template, {});

      expect(mockMailySetVariableValues).toHaveBeenCalledWith(
        expect.objectContaining({ companyLogo: 'https://cdn.example.com/logo.png' }),
      );
    });
  });

  describe('findByCode', () => {
    it('returns an active template by code', async () => {
      const template = buildTemplate({ code: 'WELCOME' });
      templateRepo.findOne.mockResolvedValue(template);

      const result = await service.findByCode('WELCOME');

      expect(result.code).toBe('WELCOME');
      expect(templateRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ code: 'WELCOME', isActive: true }),
        }),
      );
    });

    it('throws NotFoundException when template does not exist', async () => {
      templateRepo.findOne.mockResolvedValue(null);

      await expect(service.findByCode('MISSING')).rejects.toThrow(NotFoundException);
    });

    it('throws NotFoundException when template is inactive (isActive: false)', async () => {
      // findByCode filters by isActive: true — repo returns null for inactive templates
      templateRepo.findOne.mockResolvedValue(null);

      await expect(service.findByCode('CRITICAL_CASE_ALERT')).rejects.toThrow(NotFoundException);
    });
  });
});
