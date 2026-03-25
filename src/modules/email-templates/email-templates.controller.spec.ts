import { Test, TestingModule } from '@nestjs/testing';
import { EmailTemplatesController } from './email-templates.controller';
import { EmailTemplatesService } from './email-templates.service';
import { PermissionGuard } from '@/common/guards';

describe('EmailTemplatesController', () => {
  let controller: EmailTemplatesController;
  let service: {
    findAll: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    remove: jest.Mock;
    renderFullTemplate: jest.Mock;
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      renderFullTemplate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [EmailTemplatesController],
      providers: [{ provide: EmailTemplatesService, useValue: service }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<EmailTemplatesController>(EmailTemplatesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('findAll', () => {
    it('should return all email templates', async () => {
      const result = [
        { id: 'template-1', name: 'Welcome Email' },
        { id: 'template-2', name: 'Password Reset' },
      ];
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll()).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith(undefined);
    });

    it('should filter by category when provided', async () => {
      const result = [{ id: 'template-1', name: 'Welcome Email', category: 'account' }];
      service.findAll.mockResolvedValue(result as any);

      expect(await controller.findAll('account')).toEqual(result);
      expect(service.findAll).toHaveBeenCalledWith('account');
    });
  });

  describe('getCategories', () => {
    it('should return all predefined categories with labels', () => {
      const cats = controller.getCategories();
      expect(cats).toEqual(
        expect.arrayContaining([
          { value: 'account', label: 'Account' },
          { value: 'otp', label: 'OTP' },
          { value: 'session', label: 'Session' },
        ]),
      );
      expect(cats.length).toBe(7);
    });
  });

  describe('findOne', () => {
    it('should return email template by ID', async () => {
      const id = 'template-uuid';
      const result = { id, name: 'Welcome Email', subject: 'Welcome!' };
      service.findById.mockResolvedValue(result as any);

      expect(await controller.findOne(id)).toEqual(result);
      expect(service.findById).toHaveBeenCalledWith(id);
    });
  });

  describe('create', () => {
    it('should create email template', async () => {
      const dto = {
        category: 'account' as const,
        name: 'Welcome Email',
        code: 'WELCOME',
        subject: 'Welcome to PowerVision',
        bodyHtml: '<h1>Welcome</h1>',
        bodyText: 'Welcome',
      };
      const actorId = 'actor-uuid';
      const result = { id: 'template-uuid', ...dto };
      service.create.mockResolvedValue(result as any);

      expect(await controller.create(dto, actorId)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, actorId);
    });
  });

  describe('update', () => {
    it('should update email template', async () => {
      const id = 'template-uuid';
      const dto = {
        subject: 'Updated Subject',
        bodyHtml: '<h1>Updated</h1>',
      };
      const actorId = 'actor-uuid';
      const result = { id, ...dto };
      service.update.mockResolvedValue(result as any);

      expect(await controller.update(id, dto, actorId)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(id, dto, actorId);
    });
  });

  describe('remove', () => {
    it('should soft delete email template', async () => {
      const id = 'template-uuid';
      const actorId = 'actor-uuid';
      service.remove.mockResolvedValue(undefined);

      await controller.remove(id, actorId);

      expect(service.remove).toHaveBeenCalledWith(id, actorId);
    });
  });

  describe('preview', () => {
    it('should return rendered HTML for a Maily template', async () => {
      const id = 'template-uuid';
      const mailyTemplate = {
        id,
        code: 'WELCOME',
        bodyHtml: '<p>fallback</p>',
        designJson: { type: 'doc', content: [] },
      };
      service.findById.mockResolvedValue(mailyTemplate);
      service.renderFullTemplate.mockResolvedValue('<p>Maily rendered</p>');

      const result = await controller.preview(id, { variables: { name: 'Test' } });

      expect(service.findById).toHaveBeenCalledWith(id);
      expect(service.renderFullTemplate).toHaveBeenCalledWith(mailyTemplate, { name: 'Test' });
      expect(result).toEqual({ html: '<p>Maily rendered</p>' });
    });

    it('should return rendered HTML for a legacy Handlebars template', async () => {
      const id = 'legacy-uuid';
      const legacyTemplate = {
        id,
        code: 'OLD_TPL',
        bodyHtml: '<p>Hello {{name}}</p>',
        designJson: null,
      };
      service.findById.mockResolvedValue(legacyTemplate);
      service.renderFullTemplate.mockResolvedValue('<p>Hello World</p>');

      const result = await controller.preview(id, {});

      expect(result).toEqual({ html: '<p>Hello World</p>' });
      expect(service.renderFullTemplate).toHaveBeenCalledWith(legacyTemplate, {});
    });
  });
});
