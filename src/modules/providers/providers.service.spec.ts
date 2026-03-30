import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { ProvidersService } from './providers.service';
import { Provider, ProviderAvailability, Session, User } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';

describe('ProvidersService', () => {
  let service: ProvidersService;
  let providerRepository: ReturnType<typeof createMockRepository>;
  let availabilityRepository: ReturnType<typeof createMockRepository>;
  let sessionRepository: ReturnType<typeof createMockRepository>;
  let userRepository: ReturnType<typeof createMockRepository>;
  let auditService: ReturnType<typeof createMockAuditService>;

  const mockProvider = {
    id: 'provider-uuid',
    userId: 'user-uuid',
    firstName: 'Dr. Test',
    lastName: 'Provider',
    email: 'provider@test.com',
    phone: '+639170000001',
    specializations: ['Clinical Psychology'],
    licenseNumber: 'LIC001',
    isActive: true,
    maxCaseload: 20,
    createdBy: 'actor-uuid',
    updatedBy: null,
    deletedAt: null,
  };

  const mockAvailability = {
    id: 'availability-uuid',
    providerId: 'provider-uuid',
    dayOfWeek: 1,
    startTime: '09:00',
    endTime: '17:00',
    isRecurring: true,
    isBlocked: false,
    specificDate: null,
    reason: null,
    createdBy: 'actor-uuid',
    deletedAt: null,
  };

  const actorId = 'actor-uuid';

  beforeEach(async () => {
    providerRepository = createMockRepository();
    availabilityRepository = createMockRepository();
    sessionRepository = createMockRepository();
    userRepository = createMockRepository();
    auditService = createMockAuditService();

    // Default: user lookup returns a non-EAP role (no license required)
    userRepository.findOne.mockResolvedValue({
      id: 'user-uuid',
      roleEntity: { name: 'SystemAdmin' },
    });

    // Default: availability find returns empty array (no existing slots)
    availabilityRepository.find.mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProvidersService,
        { provide: getRepositoryToken(Provider), useValue: providerRepository },
        { provide: getRepositoryToken(ProviderAvailability), useValue: availabilityRepository },
        { provide: getRepositoryToken(Session), useValue: sessionRepository },
        { provide: getRepositoryToken(User), useValue: userRepository },
        { provide: AuditService, useValue: auditService },
      ],
    }).compile();

    service = module.get<ProvidersService>(ProvidersService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a provider and log audit', async () => {
      const dto = {
        userId: 'user-uuid',
        firstName: 'Dr. Test',
        lastName: 'Provider',
        email: 'provider@test.com',
        phone: '+639170000001',
        specializations: ['Clinical Psychology'],
        licenseNumber: 'LIC001',
        maxCaseload: 20,
      };

      providerRepository.save.mockResolvedValue({
        id: 'provider-uuid',
        ...dto,
        createdBy: actorId,
      });

      const result = await service.create(dto, actorId);

      expect(providerRepository.create).toHaveBeenCalledWith({
        ...dto,
        createdBy: actorId,
      });
      expect(providerRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'provider',
        entityId: 'provider-uuid',
        actorId,
        newValue: expect.objectContaining({ id: 'provider-uuid' }),
      });
      expect(result.id).toBe('provider-uuid');
    });

    it('should normalize email to lowercase and trimmed on create', async () => {
      const dto = {
        userId: 'user-uuid',
        firstName: 'Dr. Test',
        lastName: 'Provider',
        email: '  Provider@Test.COM  ',
        specializations: ['Clinical Psychology'],
        licenseNumber: 'LIC001',
        maxCaseload: 20,
      };

      providerRepository.save.mockResolvedValue({
        id: 'provider-uuid',
        ...dto,
        email: 'provider@test.com',
        createdBy: actorId,
      });

      await service.create(dto as any, actorId);

      expect(providerRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'provider@test.com' }),
      );
    });

    it('should handle undefined email in create', async () => {
      const dto = {
        userId: 'user-uuid',
        firstName: 'Dr. Test',
        lastName: 'Provider',
        specializations: ['Clinical Psychology'],
        licenseNumber: 'LIC001',
        maxCaseload: 20,
      };

      providerRepository.save.mockResolvedValue({
        id: 'provider-uuid',
        ...dto,
        email: undefined,
        createdBy: actorId,
      });

      await service.create(dto as any, actorId);

      expect(providerRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ email: undefined }),
      );
    });

    it('should throw ConflictException with email message on duplicate email (23505)', async () => {
      providerRepository.save.mockRejectedValue({
        code: '23505',
        detail: 'Key (email)=(dup@test.com) already exists.',
      });
      await expect(
        service.create({ firstName: 'A', lastName: 'B', email: 'dup@test.com' } as any, actorId),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException with license message on duplicate license_number (23505)', async () => {
      providerRepository.save.mockRejectedValue({
        code: '23505',
        detail: 'Key (license_number)=(LIC001) already exists.',
      });
      await expect(
        service.create(
          { firstName: 'A', lastName: 'B', email: 'x@test.com', licenseNumber: 'LIC001' } as any,
          actorId,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ConflictException with personnelId message on duplicate personnel_id (23505)', async () => {
      providerRepository.save.mockRejectedValue({
        code: '23505',
        detail: 'Key (personnel_id)=(EMP001) already exists.',
      });
      await expect(
        service.create(
          { firstName: 'A', lastName: 'B', email: 'x@test.com', personnelId: 'EMP001' } as any,
          actorId,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw generic ConflictException for other 23505 violations', async () => {
      providerRepository.save.mockRejectedValue({
        code: '23505',
        detail: 'Key (some_other_field)=(value) already exists.',
      });
      await expect(
        service.create({ firstName: 'A', lastName: 'B', email: 'x@test.com' } as any, actorId),
      ).rejects.toThrow(ConflictException);
    });

    it('should rethrow non-23505 DB errors', async () => {
      const dbError = new Error('Connection lost');
      providerRepository.save.mockRejectedValue(dbError);
      await expect(
        service.create({ firstName: 'A', lastName: 'B', email: 'x@test.com' } as any, actorId),
      ).rejects.toThrow('Connection lost');
    });

    it('should throw BadRequestException when part_time providerStatus has no serviceTypes', async () => {
      await expect(
        service.create(
          {
            firstName: 'A',
            lastName: 'B',
            email: 'pt@test.com',
            providerStatus: 'part_time',
            serviceTypes: [],
          } as any,
          actorId,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when consultant providerStatus has no serviceTypes', async () => {
      await expect(
        service.create(
          {
            firstName: 'A',
            lastName: 'B',
            email: 'c@test.com',
            providerStatus: 'consultant',
          } as any,
          actorId,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow part_time providerStatus with serviceTypes', async () => {
      providerRepository.save.mockResolvedValue({
        id: 'new-uuid',
        firstName: 'A',
        lastName: 'B',
        email: 'pt@test.com',
        providerStatus: 'part_time',
        serviceTypes: ['sc-1'],
        createdBy: actorId,
      });
      const result = await service.create(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'pt@test.com',
          providerStatus: 'part_time',
          serviceTypes: ['sc-1'],
        } as any,
        actorId,
      );
      expect(result.id).toBe('new-uuid');
    });

    it('should allow full_time providerStatus without serviceTypes', async () => {
      const license = [
        { licenseNumber: 'LIC-001', licenseType: 'rpy', licenseExpiration: '2026-12-31' },
      ];
      providerRepository.save.mockResolvedValue({
        id: 'new-uuid',
        firstName: 'A',
        lastName: 'B',
        email: 'ft@test.com',
        providerStatus: 'full_time',
        licenses: license,
        createdBy: actorId,
      });
      const result = await service.create(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'ft@test.com',
          providerStatus: 'full_time',
          licenses: license,
        } as any,
        actorId,
      );
      expect(result.id).toBe('new-uuid');
    });
  });

  describe('findAll', () => {
    it('should return paginated providers', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      const result = await service.findAll(1, 20);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: [{ deletedAt: IsNull() }],
        skip: 0,
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.meta.total).toBe(1);
    });

    it('should handle page 2 with correct offset', async () => {
      providerRepository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll(2, 20);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 20, take: 20 }),
      );
    });

    it('should use default page 1 when page is undefined', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      const result = await service.findAll(undefined, 20);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: [{ deletedAt: IsNull() }],
        skip: 0, // (1-1)*20 = 0
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result.meta.page).toBe(1);
    });

    it('should use default limit 20 when limit is undefined', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      const result = await service.findAll(1, undefined);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: [{ deletedAt: IsNull() }],
        skip: 0,
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result.meta.limit).toBe(20);
    });

    it('should apply JSONB specialization filter when specialization is provided', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      await service.findAll(1, 20, 'grief_counseling');

      const [callArgs] = providerRepository.findAndCount.mock.calls;
      // where is a single-element array (no search term) with the JSONB Raw expression set
      expect(callArgs[0].where).toHaveLength(1);
      expect(callArgs[0].where[0]).toHaveProperty('specializations');
      expect(callArgs[0].where[0]).toMatchObject({ deletedAt: IsNull() });
    });

    it('should throw BadRequestException when specialization exceeds 100 characters', async () => {
      await expect(service.findAll(1, 20, 'a'.repeat(101))).rejects.toThrow(BadRequestException);
      await expect(service.findAll(1, 20, 'a'.repeat(101))).rejects.toThrow(
        'specialization query param must be ≤ 100 characters',
      );
    });

    it('should build a 4-field ILike OR where clause when search is provided', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      await service.findAll(1, 20, undefined, 'john');

      const [callArgs] = providerRepository.findAndCount.mock.calls;
      expect(callArgs[0].where).toHaveLength(4);
      expect(callArgs[0].where[0]).toHaveProperty('firstName');
      expect(callArgs[0].where[1]).toHaveProperty('lastName');
      expect(callArgs[0].where[2]).toHaveProperty('email');
      expect(callArgs[0].where[3]).toHaveProperty('licenseNumber');
      // Every branch must also carry the base deletedAt guard
      for (const branch of callArgs[0].where) {
        expect(branch).toMatchObject({ deletedAt: IsNull() });
      }
    });

    it('should throw BadRequestException when search exceeds 100 characters', async () => {
      await expect(service.findAll(1, 20, undefined, 'a'.repeat(101))).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.findAll(1, 20, undefined, 'a'.repeat(101))).rejects.toThrow(
        'search query param must be ≤ 100 characters',
      );
    });

    it('should collapse whitespace-only search to the no-filter base case', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      await service.findAll(1, 20, undefined, '   ');

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: [{ deletedAt: IsNull() }],
        skip: 0,
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
    });

    it('should apply JSONB language filter when language is provided', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      await service.findAll(1, 20, undefined, undefined, 'fil');

      const [callArgs] = providerRepository.findAndCount.mock.calls;
      expect(callArgs[0].where).toHaveLength(1);
      expect(callArgs[0].where[0]).toHaveProperty('languages');
      expect(callArgs[0].where[0]).toMatchObject({ deletedAt: IsNull() });
    });

    it('should throw BadRequestException when language exceeds 20 characters', async () => {
      await expect(service.findAll(1, 20, undefined, undefined, 'a'.repeat(21))).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.findAll(1, 20, undefined, undefined, 'a'.repeat(21))).rejects.toThrow(
        'language query param must be ≤ 20 characters',
      );
    });

    it('should ignore whitespace-only language and use no-filter base case', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      await service.findAll(1, 20, undefined, undefined, '   ');

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: [{ deletedAt: IsNull() }],
        skip: 0,
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
    });

    it('should combine specialization and language filters in the base condition', async () => {
      providerRepository.findAndCount.mockResolvedValue([[mockProvider], 1]);

      await service.findAll(1, 20, 'anxiety', undefined, 'fil');

      const [callArgs] = providerRepository.findAndCount.mock.calls;
      expect(callArgs[0].where).toHaveLength(1);
      expect(callArgs[0].where[0]).toHaveProperty('specializations');
      expect(callArgs[0].where[0]).toHaveProperty('languages');
    });
  });

  describe('suggest', () => {
    it('should return matching providers for a valid term (≥ 2 chars)', async () => {
      const suggestions = [
        {
          id: 'p1',
          firstName: 'John',
          lastName: 'Doe',
          email: 'john@test.com',
          licenseNumber: 'L001',
          specializations: [],
        },
      ];
      providerRepository.find.mockResolvedValue(suggestions);

      const result = await service.suggest('jo');

      expect(result).toEqual(suggestions);
      expect(providerRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          take: 8,
          order: { lastName: 'ASC', firstName: 'ASC' },
          select: expect.arrayContaining([
            'id',
            'firstName',
            'lastName',
            'email',
            'licenseNumber',
            'specializations',
          ]),
        }),
      );
      // where array must have 4 OR branches (firstName, lastName, email, licenseNumber)
      const [callArgs] = providerRepository.find.mock.calls;
      expect(callArgs[0].where).toHaveLength(4);
    });

    it('should return [] when q is an empty string', async () => {
      const result = await service.suggest('');

      expect(result).toEqual([]);
      expect(providerRepository.find).not.toHaveBeenCalled();
    });

    it('should return [] when q is whitespace only', async () => {
      const result = await service.suggest('   ');

      expect(result).toEqual([]);
      expect(providerRepository.find).not.toHaveBeenCalled();
    });

    it('should return [] when q exceeds 100 characters', async () => {
      const result = await service.suggest('a'.repeat(101));

      expect(result).toEqual([]);
      expect(providerRepository.find).not.toHaveBeenCalled();
    });

    it('should return [] for a single-character term (min 2 chars enforced)', async () => {
      const result = await service.suggest('a');

      expect(result).toEqual([]);
      expect(providerRepository.find).not.toHaveBeenCalled();
    });

    it('should hit the DB when q is exactly 2 characters', async () => {
      providerRepository.find.mockResolvedValue([]);

      const result = await service.suggest('ab');

      expect(providerRepository.find).toHaveBeenCalled();
      expect(result).toEqual([]);
    });

    it('should pass a custom limit to the repository', async () => {
      providerRepository.find.mockResolvedValue([]);

      await service.suggest('john', 5);

      expect(providerRepository.find).toHaveBeenCalledWith(expect.objectContaining({ take: 5 }));
    });
  });

  describe('findById', () => {
    it('should return a provider by id', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);

      const result = await service.findById('provider-uuid');

      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'provider-uuid', deletedAt: IsNull() },
      });
      expect(result).toEqual(mockProvider);
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('invalid-uuid')).rejects.toThrow(NotFoundException);
      await expect(service.findById('invalid-uuid')).rejects.toThrow(
        'Provider invalid-uuid not found',
      );
    });
  });

  describe('findByUserId', () => {
    it('should return a provider by userId', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);

      const result = await service.findByUserId('user-uuid');

      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { userId: 'user-uuid', deletedAt: IsNull() },
      });
      expect(result).toEqual(mockProvider);
    });

    it('should return null if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      const result = await service.findByUserId('invalid-user-uuid');

      expect(result).toBeNull();
    });
  });

  describe('findActive', () => {
    it('should return paginated active providers', async () => {
      const activeProvider = { ...mockProvider, isActive: true };
      providerRepository.findAndCount.mockResolvedValue([[activeProvider], 1]);

      const result = await service.findActive(1, 20);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: { isActive: true, deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].isActive).toBe(true);
    });

    it('should exclude inactive providers', async () => {
      providerRepository.findAndCount.mockResolvedValue([[], 0]);

      const result = await service.findActive(1, 20);

      expect(result.data).toHaveLength(0);
    });

    it('should use default page 1 when page is undefined', async () => {
      const activeProvider = { ...mockProvider, isActive: true };
      providerRepository.findAndCount.mockResolvedValue([[activeProvider], 1]);

      const result = await service.findActive(undefined, 20);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: { isActive: true, deletedAt: IsNull() },
        skip: 0, // (1-1)*20 = 0
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result.meta.page).toBe(1);
    });

    it('should use default limit 20 when limit is undefined', async () => {
      const activeProvider = { ...mockProvider, isActive: true };
      providerRepository.findAndCount.mockResolvedValue([[activeProvider], 1]);

      const result = await service.findActive(1, undefined);

      expect(providerRepository.findAndCount).toHaveBeenCalledWith({
        where: { isActive: true, deletedAt: IsNull() },
        skip: 0,
        take: 20,
        order: { lastName: 'ASC', firstName: 'ASC' },
      });
      expect(result.meta.limit).toBe(20);
    });
  });

  describe('update', () => {
    it('should update a provider and log audit', async () => {
      const dto = { specializations: ['Psychiatry'], maxCaseload: 30 };
      const originalProvider = { ...mockProvider };
      providerRepository.findOne.mockResolvedValue({ ...mockProvider });
      providerRepository.save.mockResolvedValue({ ...mockProvider, ...dto, updatedBy: actorId });

      const result = await service.update('provider-uuid', dto, actorId);

      expect(providerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ ...dto, updatedBy: actorId }),
      );
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'provider',
        entityId: 'provider-uuid',
        actorId,
        oldValue: expect.objectContaining({
          specializations: originalProvider.specializations,
          maxCaseload: originalProvider.maxCaseload,
        }),
        newValue: expect.objectContaining(dto),
      });
      expect(result.specializations).toEqual(['Psychiatry']);
      expect(result.maxCaseload).toBe(30);
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.update('invalid-uuid', {}, actorId)).rejects.toThrow(NotFoundException);
    });

    it('should normalize email to lowercase on update', async () => {
      const dto = { email: '  NEW@Email.COM  ' };
      providerRepository.findOne.mockResolvedValue(mockProvider);
      providerRepository.save.mockResolvedValue({
        ...mockProvider,
        email: 'new@email.com',
        updatedBy: actorId,
      });

      const result = await service.update('provider-uuid', dto as any, actorId);

      expect(providerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'new@email.com', updatedBy: actorId }),
      );
      expect(result.email).toBe('new@email.com');
    });

    it('should not normalize email when email is not in dto', async () => {
      const dto = { specializations: ['Psychiatry'] };
      providerRepository.findOne.mockResolvedValue(mockProvider);
      providerRepository.save.mockResolvedValue({
        ...mockProvider,
        specializations: ['Psychiatry'],
        updatedBy: actorId,
      });

      await service.update('provider-uuid', dto as any, actorId);

      // email in the saved call should remain the original value (not modified)
      expect(providerRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ email: mockProvider.email }),
      );
    });

    it('should capture oldValue BEFORE mutation (audit trail integrity)', async () => {
      const dto = { firstName: 'Updated Name', maxCaseload: 99 };
      providerRepository.findOne.mockResolvedValue({ ...mockProvider });
      providerRepository.save.mockResolvedValue({ ...mockProvider, ...dto, updatedBy: actorId });

      await service.update('provider-uuid', dto, actorId);

      const logCall = auditService.log.mock.calls[0][0];
      // oldValue must contain the ORIGINAL values, not the updated ones
      expect(logCall.oldValue.firstName).toBe('Dr. Test');
      expect(logCall.oldValue.maxCaseload).toBe(20);
      // newValue must contain the updated values
      expect(logCall.newValue.firstName).toBe('Updated Name');
      expect(logCall.newValue.maxCaseload).toBe(99);
    });

    it('should throw BadRequestException when updating providerStatus to consultant without serviceTypes', async () => {
      providerRepository.findOne.mockResolvedValue({
        ...mockProvider,
        providerStatus: 'full_time',
        serviceTypes: null,
      });
      await expect(
        service.update('provider-uuid', { providerStatus: 'consultant' } as any, actorId),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when clearing serviceTypes on a part_time providerStatus', async () => {
      providerRepository.findOne.mockResolvedValue({
        ...mockProvider,
        providerStatus: 'part_time',
        serviceTypes: ['sc-1'],
      });
      await expect(
        service.update('provider-uuid', { serviceTypes: [] } as any, actorId),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow updating providerStatus to full_time without serviceTypes', async () => {
      const license = [
        { licenseNumber: 'LIC-001', licenseType: 'rpy', licenseExpiration: '2026-12-31' },
      ];
      const existing = {
        ...mockProvider,
        providerStatus: 'consultant',
        serviceTypes: ['sc-1'],
        licenses: license,
      };
      providerRepository.findOne.mockResolvedValue({ ...existing });
      providerRepository.save.mockResolvedValue({
        ...existing,
        providerStatus: 'full_time',
        serviceTypes: null,
        updatedBy: actorId,
      });
      const result = await service.update(
        'provider-uuid',
        { providerStatus: 'full_time', serviceTypes: null } as any,
        actorId,
      );
      expect(result.providerStatus).toBe('full_time');
    });
  });

  describe('softDelete', () => {
    it('should soft delete a provider and log audit', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);

      await service.softDelete('provider-uuid', actorId);

      expect(providerRepository.softDelete).toHaveBeenCalledWith('provider-uuid');
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'DELETE',
        entityType: 'provider',
        entityId: 'provider-uuid',
        actorId,
        oldValue: mockProvider,
      });
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.softDelete('invalid-uuid', actorId)).rejects.toThrow(NotFoundException);
    });
  });

  describe('getAvailability', () => {
    it('should return provider availability ordered by dayOfWeek and startTime', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.find.mockResolvedValue([mockAvailability]);

      const result = await service.getAvailability('provider-uuid');

      expect(providerRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'provider-uuid', deletedAt: IsNull() },
      });
      expect(availabilityRepository.find).toHaveBeenCalledWith({
        where: { providerId: 'provider-uuid', deletedAt: IsNull() },
        order: { dayOfWeek: 'ASC', startTime: 'ASC' },
      });
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(mockAvailability);
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.getAvailability('invalid-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should return empty array if no availability slots', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.find.mockResolvedValue([]);

      const result = await service.getAvailability('provider-uuid');

      expect(result).toHaveLength(0);
    });
  });

  describe('setAvailability', () => {
    it('should soft delete existing recurring slots and create new ones', async () => {
      const slots = [
        { dayOfWeek: 1, startTime: '09:00', endTime: '12:00', isRecurring: true },
        { dayOfWeek: 2, startTime: '14:00', endTime: '17:00', isRecurring: true },
      ];

      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.save.mockResolvedValue([
        { id: 'slot-1', providerId: 'provider-uuid', ...slots[0], createdBy: actorId },
        { id: 'slot-2', providerId: 'provider-uuid', ...slots[1], createdBy: actorId },
      ]);

      const result = await service.setAvailability('provider-uuid', slots, actorId);

      expect(availabilityRepository.softDelete).toHaveBeenCalledWith({
        providerId: 'provider-uuid',
        isRecurring: true,
      });
      expect(availabilityRepository.create).toHaveBeenCalledTimes(2);
      expect(availabilityRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'UPDATE',
        entityType: 'provider_availability',
        entityId: 'provider-uuid',
        actorId,
        newValue: { count: 2 },
      });
      expect(result).toHaveLength(2);
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.setAvailability('invalid-uuid', [], actorId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should handle empty slots array', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.save.mockResolvedValue([]);

      const result = await service.setAvailability('provider-uuid', [], actorId);

      expect(availabilityRepository.softDelete).toHaveBeenCalledWith({
        providerId: 'provider-uuid',
        isRecurring: true,
      });
      expect(availabilityRepository.create).not.toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ newValue: { count: 0 } }),
      );
      expect(result).toHaveLength(0);
    });
  });

  describe('addBlockedDate', () => {
    it('should create blocked availability with specific date', async () => {
      const date = new Date('2025-12-25');
      const reason = 'Christmas Holiday';

      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.save.mockResolvedValue({
        id: 'blocked-uuid',
        providerId: 'provider-uuid',
        specificDate: date,
        startTime: '00:00',
        endTime: '23:59',
        isRecurring: false,
        isBlocked: true,
        reason,
        createdBy: actorId,
      });

      const result = await service.addBlockedDate('provider-uuid', date, reason, actorId);

      expect(availabilityRepository.create).toHaveBeenCalledWith({
        providerId: 'provider-uuid',
        specificDate: date,
        startTime: '00:00',
        endTime: '23:59',
        isRecurring: false,
        isBlocked: true,
        reason,
        createdBy: actorId,
      });
      expect(result.isBlocked).toBe(true);
      expect(result.specificDate).toEqual(date);
      expect(result.reason).toBe(reason);
    });

    it('should handle null reason', async () => {
      const date = new Date('2025-12-25');

      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.save.mockResolvedValue({
        id: 'blocked-uuid',
        providerId: 'provider-uuid',
        specificDate: date,
        startTime: '00:00',
        endTime: '23:59',
        isRecurring: false,
        isBlocked: true,
        reason: null,
        createdBy: actorId,
      });

      const result = await service.addBlockedDate('provider-uuid', date, null, actorId);

      expect(availabilityRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({ reason: null }),
      );
      expect(result.reason).toBeNull();
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(
        service.addBlockedDate('invalid-uuid', new Date(), 'reason', actorId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── createAvailability ─────────────────────────────────────────────────────

  describe('createAvailability', () => {
    it('should create slot via availabilityRepository.create/save and log audit', async () => {
      const dto = {
        startTime: '09:00',
        endTime: '17:00',
        dayOfWeek: 1,
        isRecurring: true,
        isBlocked: false,
      };

      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.save.mockResolvedValue({
        id: 'new-av-uuid',
        providerId: 'provider-uuid',
        ...dto,
        specificDate: null,
        reason: null,
        createdBy: actorId,
      });

      const result = await service.createAvailability('provider-uuid', dto as any, actorId);

      expect(availabilityRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          providerId: 'provider-uuid',
          startTime: '09:00',
          endTime: '17:00',
          dayOfWeek: 1,
          createdBy: actorId,
        }),
      );
      expect(availabilityRepository.save).toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith({
        action: 'CREATE',
        entityType: 'provider_availability',
        entityId: 'new-av-uuid',
        actorId,
        newValue: { providerId: 'provider-uuid', dayOfWeek: 1, startTime: '09:00' },
      });
      expect(result.id).toBe('new-av-uuid');
    });

    it('should convert specificDate string to Date object', async () => {
      const dto = {
        startTime: '09:00',
        endTime: '17:00',
        specificDate: '2026-04-15',
        isRecurring: false,
        isBlocked: false,
      };

      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.save.mockResolvedValue({
        id: 'new-av-uuid',
        providerId: 'provider-uuid',
        ...dto,
        specificDate: new Date('2026-04-15'),
        createdBy: actorId,
      });

      await service.createAvailability('provider-uuid', dto as any, actorId);

      expect(availabilityRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          specificDate: new Date('2026-04-15'),
        }),
      );
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(
        service.createAvailability(
          'invalid-uuid',
          { startTime: '09:00', endTime: '17:00' } as any,
          actorId,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  // ─── getAvailabilities ──────────────────────────────────────────────────────

  describe('getAvailabilities', () => {
    it('should return availabilityRepository.find result with correct where/order', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.find.mockResolvedValue([mockAvailability]);

      const result = await service.getAvailabilities('provider-uuid');

      expect(availabilityRepository.find).toHaveBeenCalledWith({
        where: { providerId: 'provider-uuid', deletedAt: IsNull() },
        order: { dayOfWeek: 'ASC', startTime: 'ASC' },
      });
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(mockAvailability);
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.getAvailabilities('invalid-uuid')).rejects.toThrow(NotFoundException);
    });

    it('should return empty array if no availability slots', async () => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.find.mockResolvedValue([]);

      const result = await service.getAvailabilities('provider-uuid');

      expect(result).toHaveLength(0);
    });
  });

  describe('getAvailableSlots', () => {
    const date = '2026-04-01';

    beforeEach(() => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
    });

    it('should return available slots based on provider availability', async () => {
      availabilityRepository.find
        .mockResolvedValueOnce([mockAvailability]) // recurring availability
        .mockResolvedValueOnce([]); // no blocked dates
      sessionRepository.find.mockResolvedValue([]); // no booked sessions

      const result = await service.getAvailableSlots('provider-uuid', date);

      expect(result.date).toBe(date);
      expect(result.providerId).toBe('provider-uuid');
      expect(result.slots.length).toBe(8); // 09:00-17:00 = 8 one-hour slots
      expect(result.slots.every((s) => s.available)).toBe(true);
    });

    it('should return empty slots with message when date is blocked', async () => {
      availabilityRepository.find
        .mockResolvedValueOnce([mockAvailability]) // recurring
        .mockResolvedValueOnce([{ ...mockAvailability, isBlocked: true, reason: 'Training Day' }]); // blocked

      const result = await service.getAvailableSlots('provider-uuid', date);

      expect(result.slots).toHaveLength(0);
      expect(result.message).toContain('Training Day');
    });

    it('should mark booked slots as unavailable', async () => {
      availabilityRepository.find
        .mockResolvedValueOnce([mockAvailability])
        .mockResolvedValueOnce([]); // no blocked dates

      const bookedTime = new Date(`${date}T10:00:00Z`);
      sessionRepository.find.mockResolvedValue([{ scheduledAt: bookedTime, status: 'scheduled' }]);

      const result = await service.getAvailableSlots('provider-uuid', date);

      const bookedSlot = result.slots.find((s) => s.startTime === bookedTime.toISOString());
      expect(bookedSlot?.available).toBe(false);

      const availableCount = result.slots.filter((s) => s.available).length;
      expect(availableCount).toBe(7); // 8 total - 1 booked
    });

    it('should return empty slots when no availability configured', async () => {
      availabilityRepository.find
        .mockResolvedValueOnce([]) // no recurring
        .mockResolvedValueOnce([]); // no blocked
      sessionRepository.find.mockResolvedValue([]);

      const result = await service.getAvailableSlots('provider-uuid', date);

      expect(result.slots).toHaveLength(0);
      expect(result.message).toBeUndefined();
    });

    it('should throw NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(service.getAvailableSlots('invalid-uuid', date)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  // ─── validateNoOverlap ──────────────────────────────────────────────────────

  describe('validateNoOverlap (via createAvailability)', () => {
    beforeEach(() => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.create.mockImplementation((data) => ({ id: 'new-av', ...data }));
      availabilityRepository.save.mockResolvedValue({
        ...mockAvailability,
        id: 'new-av-uuid',
      });
    });

    it('allows non-overlapping slot on the same day (adjacent times)', async () => {
      availabilityRepository.find.mockResolvedValue([
        { ...mockAvailability, id: 'existing-id', startTime: '09:00', endTime: '12:00' },
      ]);

      await expect(
        service.createAvailability(
          'provider-uuid',
          { dayOfWeek: 1, startTime: '13:00', endTime: '17:00', isRecurring: true } as any,
          actorId,
        ),
      ).resolves.toBeDefined();
    });

    it('throws ConflictException when new slot fully overlaps an existing slot', async () => {
      availabilityRepository.find.mockResolvedValue([
        { ...mockAvailability, id: 'existing-id', startTime: '09:00', endTime: '17:00' },
      ]);

      await expect(
        service.createAvailability(
          'provider-uuid',
          { dayOfWeek: 1, startTime: '10:00', endTime: '12:00', isRecurring: true } as any,
          actorId,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('throws ConflictException for partial overlap (new slot starts before existing ends)', async () => {
      availabilityRepository.find.mockResolvedValue([
        { ...mockAvailability, id: 'existing-id', startTime: '09:00', endTime: '13:00' },
      ]);

      await expect(
        service.createAvailability(
          'provider-uuid',
          { dayOfWeek: 1, startTime: '12:00', endTime: '15:00', isRecurring: true } as any,
          actorId,
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('allows overlapping times on different days of week', async () => {
      // existing slot is dayOfWeek: 2 (Tuesday), new slot is dayOfWeek: 1 (Monday)
      availabilityRepository.find.mockResolvedValue([]); // no conflict on Monday

      await expect(
        service.createAvailability(
          'provider-uuid',
          { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', isRecurring: true } as any,
          actorId,
        ),
      ).resolves.toBeDefined();
    });
  });

  // ─── populateAvailabilityForNextMonths ──────────────────────────────────────

  describe('populateAvailabilityForNextMonths', () => {
    const mondayRule = {
      ...mockAvailability,
      id: 'rule-mon',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '17:00',
      isRecurring: true,
      isBlocked: false,
      specificDate: null,
    };

    const wednesdayRule = {
      ...mockAvailability,
      id: 'rule-wed',
      dayOfWeek: 3,
      startTime: '09:00',
      endTime: '17:00',
      isRecurring: true,
      isBlocked: false,
      specificDate: null,
    };

    beforeEach(() => {
      providerRepository.findOne.mockResolvedValue(mockProvider);
      availabilityRepository.create.mockImplementation((data) => ({
        id: `slot-${Math.random()}`,
        ...data,
      }));
      availabilityRepository.save.mockImplementation((entities: unknown[]) =>
        Promise.resolve(entities),
      );
    });

    it('returns { created: 0 } when provider has no recurring rules', async () => {
      // First find (recurring rules) returns empty
      availabilityRepository.find.mockResolvedValueOnce([]);

      const result = await service.populateAvailabilityForNextMonths('provider-uuid', 2, actorId);

      expect(result).toEqual({ created: 0 });
      expect(availabilityRepository.save).not.toHaveBeenCalled();
    });

    it('creates slots for each matching weekday over the specified months', async () => {
      availabilityRepository.find
        .mockResolvedValueOnce([mondayRule]) // recurring rules
        .mockResolvedValueOnce([]) // existing specific slots
        .mockResolvedValueOnce([]); // blocked dates

      const result = await service.populateAvailabilityForNextMonths('provider-uuid', 2, actorId);

      // 2 months ≈ 8–9 Mondays; just verify slots were created and saved
      expect(result.created).toBeGreaterThan(0);
      expect(availabilityRepository.save).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            providerId: 'provider-uuid',
            startTime: '09:00',
            endTime: '17:00',
            isRecurring: false,
            isBlocked: false,
          }),
        ]),
      );
    });

    it('creates slots for multiple recurring rules', async () => {
      availabilityRepository.find
        .mockResolvedValueOnce([mondayRule, wednesdayRule]) // recurring rules
        .mockResolvedValueOnce([]) // existing specific slots
        .mockResolvedValueOnce([]); // blocked dates

      const result = await service.populateAvailabilityForNextMonths('provider-uuid', 2, actorId);

      // Should have slots for both Mon and Wed
      expect(result.created).toBeGreaterThan(8);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'CREATE', entityType: 'provider_availability' }),
      );
    });

    it('skips blocked dates', async () => {
      // Get the next Monday from today
      const today = new Date();
      const nextMonday = new Date(today);
      nextMonday.setDate(today.getDate() + ((1 - today.getDay() + 7) % 7 || 7));

      const blockedEntry = {
        ...mockAvailability,
        id: 'blocked-id',
        specificDate: nextMonday,
        isBlocked: true,
        isRecurring: false,
      };

      availabilityRepository.find
        .mockResolvedValueOnce([mondayRule]) // recurring rules
        .mockResolvedValueOnce([]) // existing specific slots
        .mockResolvedValueOnce([blockedEntry]); // blocked dates

      const resultWithBlocked = await service.populateAvailabilityForNextMonths(
        'provider-uuid',
        2,
        actorId,
      );

      // Without blocked
      availabilityRepository.find
        .mockResolvedValueOnce([mondayRule])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const resultWithout = await service.populateAvailabilityForNextMonths(
        'provider-uuid',
        2,
        actorId,
      );

      expect(resultWithBlocked.created).toBeLessThan(resultWithout.created);
    });

    it('skips existing specific-date overrides (idempotent — second call creates 0)', async () => {
      // Build existing slots matching what mondayRule would create
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const endDate = new Date(today);
      endDate.setMonth(endDate.getMonth() + 2);

      // Simulate all Mondays already existing
      const allMondayDates: { specificDate: Date; startTime: string; endTime: string }[] = [];
      const cur = new Date(today);
      cur.setDate(cur.getDate() + ((1 - cur.getDay() + 7) % 7));
      while (cur <= endDate) {
        allMondayDates.push({
          specificDate: new Date(cur.getTime()),
          startTime: '09:00',
          endTime: '17:00',
        });
        cur.setDate(cur.getDate() + 7);
      }

      const existingSlots = allMondayDates.map((d, i) => ({
        ...mockAvailability,
        id: `existing-${i}`,
        specificDate: d.specificDate,
        startTime: d.startTime,
        endTime: d.endTime,
        isRecurring: false,
        isBlocked: false,
      }));

      availabilityRepository.find
        .mockResolvedValueOnce([mondayRule]) // recurring rules
        .mockResolvedValueOnce(existingSlots) // existing specific slots
        .mockResolvedValueOnce([]); // blocked dates

      const result = await service.populateAvailabilityForNextMonths('provider-uuid', 2, actorId);

      expect(result).toEqual({ created: 0 });
    });

    it('soft-deletes stale specific-date slots when recurring rule times change', async () => {
      providerRepository.findOne.mockResolvedValue({ id: 'provider-uuid' });

      // Old recurring rule was Mon 09:00-17:00, now updated to Mon 10:00-18:00
      const newRule = {
        id: 'rule-1',
        dayOfWeek: 1,
        startTime: '10:00',
        endTime: '18:00',
        isRecurring: true,
        isBlocked: false,
      };

      // Stale slot: generated from old rule (09:00-17:00) — should be soft-deleted
      const staleSlot = {
        id: 'stale-slot-1',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '17:00',
        specificDate: '2026-04-06',
        isRecurring: false,
        isBlocked: false,
      };

      availabilityRepository.find
        .mockResolvedValueOnce([newRule]) // recurring rules
        .mockResolvedValueOnce([staleSlot]) // existing specific slots
        .mockResolvedValueOnce([]); // blocked dates

      availabilityRepository.save.mockResolvedValue([]);

      await service.populateAvailabilityForNextMonths('provider-uuid', 2, actorId);

      // Stale slot should be soft-deleted
      expect(availabilityRepository.softDelete).toHaveBeenCalledWith(
        expect.objectContaining({ id: expect.anything() }),
      );
    });

    it('throws NotFoundException if provider not found', async () => {
      providerRepository.findOne.mockResolvedValue(null);

      await expect(
        service.populateAvailabilityForNextMonths('invalid-uuid', 2, actorId),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('validateLicenseForStatus', () => {
    const completeLicense = [
      { licenseNumber: 'LIC-001', licenseType: 'rpy', licenseExpiration: '2026-12-31' },
    ];

    it('should throw BadRequestException when full_time status has no licenses', async () => {
      await expect(
        service.create(
          {
            firstName: 'A',
            lastName: 'B',
            email: 'ft@test.com',
            providerStatus: 'full_time',
          } as any,
          actorId,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw when full_time status has incomplete license (missing expiration)', async () => {
      await expect(
        service.create(
          {
            firstName: 'A',
            lastName: 'B',
            email: 'ft@test.com',
            providerStatus: 'full_time',
            licenses: [{ licenseNumber: 'LIC-001', licenseType: 'rpy' }],
          } as any,
          actorId,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw when full_time status has incomplete license (missing license type)', async () => {
      await expect(
        service.create(
          {
            firstName: 'A',
            lastName: 'B',
            email: 'ft@test.com',
            providerStatus: 'full_time',
            licenses: [{ licenseNumber: 'LIC-001', licenseExpiration: '2026-12-31' }],
          } as any,
          actorId,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should pass when full_time status has complete license (number + type + expiration)', async () => {
      providerRepository.save.mockResolvedValue({
        id: 'new-uuid',
        firstName: 'A',
        lastName: 'B',
        email: 'ft@test.com',
        providerStatus: 'full_time',
        licenses: completeLicense,
        createdBy: actorId,
      });

      const result = await service.create(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'ft@test.com',
          providerStatus: 'full_time',
          licenses: completeLicense,
        } as any,
        actorId,
      );
      expect(result.id).toBe('new-uuid');
    });

    it('should pass when non-full_time status has no licenses', async () => {
      providerRepository.save.mockResolvedValue({
        id: 'new-uuid',
        firstName: 'A',
        lastName: 'B',
        email: 'pt@test.com',
        providerStatus: 'part_time',
        serviceTypes: ['sc-1'],
        createdBy: actorId,
      });

      const result = await service.create(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'pt@test.com',
          providerStatus: 'part_time',
          serviceTypes: ['sc-1'],
        } as any,
        actorId,
      );
      expect(result.id).toBe('new-uuid');
    });

    it('should pass when providerStatus is undefined (backward compat)', async () => {
      providerRepository.save.mockResolvedValue({
        id: 'new-uuid',
        firstName: 'A',
        lastName: 'B',
        email: 'nostat@test.com',
        createdBy: actorId,
      });

      const result = await service.create(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'nostat@test.com',
        } as any,
        actorId,
      );
      expect(result.id).toBe('new-uuid');
    });

    it('should throw on update when effective status becomes full_time with incomplete license', async () => {
      const existingProvider = {
        ...mockProvider,
        providerStatus: 'part_time',
        licenses: null,
        licenseNumber: null,
      };
      providerRepository.findOne.mockResolvedValue(existingProvider);

      await expect(
        service.update('provider-uuid', { providerStatus: 'full_time' } as any, actorId),
      ).rejects.toThrow(BadRequestException);
    });

    it('should pass on update when effective status becomes full_time with complete license', async () => {
      const existingProvider = {
        ...mockProvider,
        providerStatus: 'part_time',
        licenses: completeLicense,
        licenseNumber: null,
      };
      providerRepository.findOne.mockResolvedValue(existingProvider);
      providerRepository.save.mockResolvedValue({
        ...existingProvider,
        providerStatus: 'full_time',
        updatedBy: actorId,
      });

      const result = await service.update(
        'provider-uuid',
        { providerStatus: 'full_time' } as any,
        actorId,
      );
      expect(result.providerStatus).toBe('full_time');
    });
  });
});
