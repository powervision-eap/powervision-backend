import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { ServiceCode } from '@/database/entities';
import { AuditService } from '../audit/audit.service';
import { CreateServiceCodeDto, UpdateServiceCodeDto } from './dto';
import { PaginatedResponseDto } from '@/common/dto';

@Injectable()
export class ServiceCodesService {
  constructor(
    @InjectRepository(ServiceCode)
    private readonly serviceCodeRepository: Repository<ServiceCode>,
    private readonly auditService: AuditService,
  ) {}

  async findAll(page = 1, limit = 20): Promise<PaginatedResponseDto<ServiceCode>> {
    const skip = (page - 1) * limit;
    const [data, total] = await this.serviceCodeRepository.findAndCount({
      where: { deletedAt: IsNull() },
      skip,
      take: limit,
      order: { code: 'ASC' },
    });

    return new PaginatedResponseDto(data, total, page, limit);
  }

  async findById(id: string): Promise<ServiceCode> {
    const serviceCode = await this.serviceCodeRepository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!serviceCode) {
      throw new NotFoundException(`Service code ${id} not found`);
    }
    return serviceCode;
  }

  async findByCode(code: string): Promise<ServiceCode | null> {
    return this.serviceCodeRepository.findOne({ where: { code } });
  }

  async create(dto: CreateServiceCodeDto, actorId: string): Promise<ServiceCode> {
    const existing = await this.serviceCodeRepository.findOne({ where: { code: dto.code } });
    if (existing) {
      throw new ConflictException(`Service code "${dto.code}" already exists`);
    }

    const serviceCode = this.serviceCodeRepository.create({ ...dto, createdBy: actorId });
    const saved = await this.serviceCodeRepository.save(serviceCode);

    await this.auditService.log({
      action: 'CREATE',
      entityType: 'service_code',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });

    return saved;
  }

  async update(id: string, dto: UpdateServiceCodeDto, actorId: string): Promise<ServiceCode> {
    const serviceCode = await this.findById(id);

    if (dto.code && dto.code !== serviceCode.code) {
      const conflict = await this.serviceCodeRepository.findOne({ where: { code: dto.code } });
      if (conflict) {
        throw new ConflictException(`Service code "${dto.code}" already exists`);
      }
    }

    const oldValue = { ...serviceCode };

    Object.assign(serviceCode, dto, { updatedBy: actorId });
    const updated = await this.serviceCodeRepository.save(serviceCode);

    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'service_code',
      entityId: id,
      actorId,
      oldValue,
      newValue: updated,
    });

    return updated;
  }

  async softDelete(id: string, actorId: string): Promise<void> {
    const serviceCode = await this.findById(id);
    await this.serviceCodeRepository.softDelete(id);

    await this.auditService.log({
      action: 'DELETE',
      entityType: 'service_code',
      entityId: id,
      actorId,
      oldValue: serviceCode,
    });
  }
}
