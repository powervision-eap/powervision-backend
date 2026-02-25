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
  };

  beforeEach(async () => {
    service = {
      findAll: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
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
      expect(service.findAll).toHaveBeenCalled();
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
});
