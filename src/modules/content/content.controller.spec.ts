import { Test, TestingModule } from '@nestjs/testing';
import { ContentController } from './content.controller';
import { ContentService } from './content.service';
import { CreateFaqDto, UpdateFaqDto } from './dto';
import { PermissionGuard } from '@/common/guards';

describe('ContentController', () => {
  let controller: ContentController;
  let service: jest.Mocked<ContentService>;

  const mockFaq = {
    id: 'faq-uuid',
    question: 'What is EAP?',
    answer: 'EAP stands for Employee Assistance Program',
    category: 'general',
    sortOrder: 1,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
  };

  const mockEapScope = {
    accountName: 'Acme Corp',
    companyCode: 'ACME001',
    logoUrl: null,
    brandColor: null,
    contract: {
      programType: 'Full EAP',
      sessionLimit: 6,
      dependentsIncluded: true,
      startDate: new Date(),
      endDate: new Date(),
    },
    programScopes: [],
  } as any;

  beforeEach(async () => {
    const mockService = {
      getFaqs: jest.fn(),
      getFaqsByCategory: jest.fn(),
      createFaq: jest.fn(),
      updateFaq: jest.fn(),
      deleteFaq: jest.fn(),
      getEapScope: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ContentController],
      providers: [{ provide: ContentService, useValue: mockService }],
    })
      .overrideGuard(PermissionGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ContentController>(ContentController);
    service = module.get(ContentService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getFaqs', () => {
    it('should return all active FAQs', async () => {
      const faqs = [mockFaq] as any;
      service.getFaqs.mockResolvedValue(faqs);

      const result = await controller.getFaqs();

      expect(result).toEqual(faqs);
      expect(service.getFaqs).toHaveBeenCalled();
    });
  });

  describe('getFaqsByCategory', () => {
    it('should return FAQs by category', async () => {
      const faqs = [mockFaq] as any;
      service.getFaqsByCategory.mockResolvedValue(faqs);

      const result = await controller.getFaqsByCategory('general');

      expect(result).toEqual(faqs);
      expect(service.getFaqsByCategory).toHaveBeenCalledWith('general');
    });
  });

  describe('createFaq', () => {
    it('should create a FAQ', async () => {
      const dto: CreateFaqDto = {
        question: 'What is EAP?',
        answer: 'EAP stands for Employee Assistance Program',
        category: 'general',
        sortOrder: 1,
      };

      service.createFaq.mockResolvedValue(mockFaq as any);

      const result = await controller.createFaq(dto, 'actor-uuid');

      expect(result).toEqual(mockFaq);
      expect(service.createFaq).toHaveBeenCalledWith(dto, 'actor-uuid');
    });
  });

  describe('updateFaq', () => {
    it('should update a FAQ', async () => {
      const dto: UpdateFaqDto = {
        answer: 'Updated answer',
      };

      const updatedFaq = { ...mockFaq, ...dto } as any;
      service.updateFaq.mockResolvedValue(updatedFaq);

      const result = await controller.updateFaq('faq-uuid', dto, 'actor-uuid');

      expect(result).toEqual(updatedFaq);
      expect(service.updateFaq).toHaveBeenCalledWith('faq-uuid', dto, 'actor-uuid');
    });
  });

  describe('deleteFaq', () => {
    it('should delete a FAQ', async () => {
      service.deleteFaq.mockResolvedValue({ deleted: true });

      const result = await controller.deleteFaq('faq-uuid', 'actor-uuid');

      expect(result).toEqual({ deleted: true });
      expect(service.deleteFaq).toHaveBeenCalledWith('faq-uuid', 'actor-uuid');
    });
  });

  describe('getEapScope', () => {
    it('should return EAP scope info for an account', async () => {
      service.getEapScope.mockResolvedValue(mockEapScope);

      const result = await controller.getEapScope('account-uuid');

      expect(result).toEqual(mockEapScope);
      expect(service.getEapScope).toHaveBeenCalledWith('account-uuid');
    });
  });
});
