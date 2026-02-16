# Development Guide

## Development Workflow

### 1. Create Feature Branch

```bash
git checkout -b feature/PV-123-your-feature-name
```

### 2. Develop with Patterns Below

Follow CLAUDE.md for critical rules. Key principles:
- TypeScript strict mode (no `any`)
- SOLID principles enforced by NestJS DI
- Soft delete only (never hard delete)
- Audit logging on all mutations
- 100% test coverage maintained

### 3. Test and Lint

```bash
npm test                         # Must pass all 1,180+ tests
npm run test:cov                 # Must maintain 100% coverage
npm run lint                     # ESLint
npm run typecheck                # tsc --noEmit
```

### 4. Commit and PR

```bash
git add .
git commit -m "feat(module): add new feature"
git push origin feature/PV-123-your-feature-name
```

Commit message format: `type(scope): description`
- Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`

## Module Structure

Every feature module follows this pattern:

```
src/modules/my-feature/
├── my-feature.module.ts          # Module definition
├── my-feature.controller.ts      # HTTP endpoints
├── my-feature.service.ts         # Business logic
├── my-feature.controller.spec.ts # Controller tests
├── my-feature.service.spec.ts    # Service tests
└── dto/
    ├── index.ts                  # Barrel export
    ├── create-my-feature.dto.ts  # Create validation
    └── update-my-feature.dto.ts  # Update validation (PartialType)
```

## Entity Pattern (TypeORM + PostgreSQL)

All entities extend `BaseEntity` which provides: `id` (UUID), `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `deletedAt` (soft delete).

```typescript
// src/database/entities/my-entity.entity.ts
import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('my_entities')
export class MyEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'uuid' })
  accountId: string;

  @ManyToOne(() => Account)
  @JoinColumn({ name: 'accountId' })
  account: Account;
}
```

Add to `src/database/entities/index.ts` barrel export.

**PostgreSQL column types used in this project:**
`varchar(N)`, `text`, `int`, `boolean`, `uuid`, `timestamptz`, `date`, `decimal`, `jsonb`

## Service Pattern (TypeORM Repository)

```typescript
// src/modules/my-feature/my-feature.service.ts
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { MyEntity } from '@/database/entities';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class MyFeatureService {
  constructor(
    @InjectRepository(MyEntity)
    private readonly repository: Repository<MyEntity>,
    private readonly auditService: AuditService,
  ) {}

  async findAll() {
    return this.repository.find({
      where: { deletedAt: IsNull() },
      order: { createdAt: 'DESC' },
    });
  }

  async findById(id: string) {
    const entity = await this.repository.findOne({
      where: { id, deletedAt: IsNull() },
    });
    if (!entity) {
      throw new NotFoundException(`MyEntity ${id} not found`);
    }
    return entity;
  }

  async create(dto: CreateMyFeatureDto, actorId: string) {
    const entity = this.repository.create({ ...dto, createdBy: actorId });
    const saved = await this.repository.save(entity);
    await this.auditService.log({
      action: 'CREATE',
      entityType: 'my_entity',
      entityId: saved.id,
      actorId,
      newValue: saved,
    });
    return saved;
  }

  async update(id: string, dto: UpdateMyFeatureDto, actorId: string) {
    const existing = await this.findById(id);
    const oldValue = { ...existing };
    Object.assign(existing, dto, { updatedBy: actorId });
    const saved = await this.repository.save(existing);
    await this.auditService.log({
      action: 'UPDATE',
      entityType: 'my_entity',
      entityId: saved.id,
      actorId,
      oldValue,
      newValue: saved,
    });
    return saved;
  }

  async softDelete(id: string, actorId: string) {
    const entity = await this.findById(id);
    entity.deletedAt = new Date();
    entity.updatedBy = actorId;
    await this.repository.save(entity);
    await this.auditService.log({
      action: 'DELETE',
      entityType: 'my_entity',
      entityId: id,
      actorId,
      oldValue: entity,
    });
  }
}
```

## Controller Pattern

```typescript
// src/modules/my-feature/my-feature.controller.ts
import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { PaginationDto } from '@/common/dto/pagination.dto';

@ApiTags('my-feature')
@Controller('my-feature')
@UseGuards(JwtAuthGuard, RolesGuard)
export class MyFeatureController {
  constructor(private readonly service: MyFeatureService) {}

  @Post()
  @Roles('admin')
  create(@Body() dto: CreateMyFeatureDto, @CurrentUser('sub') actorId: string) {
    return this.service.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager')
  findAll(@Query() query: PaginationDto) {
    return this.service.findAll(query);
  }

  @Get(':id')
  @Roles('admin', 'manager')
  findOne(@Param('id') id: string) {
    return this.service.findById(id);
  }

  @Patch(':id')
  @Roles('admin')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateMyFeatureDto,
    @CurrentUser('sub') actorId: string,
  ) {
    return this.service.update(id, dto, actorId);
  }

  @Delete(':id')
  @Roles('admin')
  remove(@Param('id') id: string, @CurrentUser('sub') actorId: string) {
    return this.service.softDelete(id, actorId);
  }
}
```

## DTO Pattern

```typescript
// dto/create-my-feature.dto.ts
import { IsString, IsOptional, IsBoolean, IsUUID, MinLength, MaxLength } from 'class-validator';

export class CreateMyFeatureDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsUUID()
  accountId: string;
}

// dto/update-my-feature.dto.ts
import { PartialType } from '@nestjs/swagger';
import { CreateMyFeatureDto } from './create-my-feature.dto';

export class UpdateMyFeatureDto extends PartialType(CreateMyFeatureDto) {}
```

## Module Pattern

```typescript
// my-feature.module.ts
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MyEntity } from '@/database/entities';
import { MyFeatureController } from './my-feature.controller';
import { MyFeatureService } from './my-feature.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([MyEntity]), AuditModule],
  controllers: [MyFeatureController],
  providers: [MyFeatureService],
  exports: [MyFeatureService],
})
export class MyFeatureModule {}
// Add to src/app.module.ts imports
```

## Testing Pattern

Every service and controller has a `.spec.ts` file. Use the shared test utilities:

```typescript
// my-feature.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { MyEntity } from '@/database/entities';
import { MyFeatureService } from './my-feature.service';
import { AuditService } from '../audit/audit.service';
import { createMockRepository, createMockAuditService } from '../../../test/utils/test-helpers';
import { createMyEntity } from '../../../test/utils/fixtures';

describe('MyFeatureService', () => {
  let service: MyFeatureService;
  const mockRepo = createMockRepository();
  const mockAudit = createMockAuditService();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MyFeatureService,
        { provide: getRepositoryToken(MyEntity), useValue: mockRepo },
        { provide: AuditService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<MyFeatureService>(MyFeatureService);
    jest.clearAllMocks();
  });

  it('should find all entities', async () => {
    const entities = [createMyEntity(), createMyEntity()];
    mockRepo.find.mockResolvedValue(entities);

    const result = await service.findAll();
    expect(result).toEqual(entities);
    expect(mockRepo.find).toHaveBeenCalled();
  });

  it('should create and audit log', async () => {
    const dto = { name: 'Test', accountId: 'uuid' };
    const entity = createMyEntity(dto);
    mockRepo.create.mockReturnValue(entity);
    mockRepo.save.mockResolvedValue(entity);

    const result = await service.create(dto, 'actor-id');
    expect(result).toEqual(entity);
    expect(mockAudit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE' }),
    );
  });
});
```

**Test helpers** (`test/utils/`):
- `test-helpers.ts` — `createMockRepository()`, `createMockAuditService()`, and other mock factories
- `fixtures.ts` — Entity factory functions (`createUser()`, `createAccount()`, etc.)

## Config Namespace Pattern

All env vars flow through `src/config/*.config.ts` using `registerAs()`:

```typescript
// Access in services via ConfigService
this.configService.get('app.jwtSecret')      // from app.config.ts
this.configService.get('database.host')      // from database.config.ts
this.configService.get('redis.host')         // from redis.config.ts
this.configService.get('azure.blob.connectionString') // from azure.config.ts
```

Never use `process.env.X` directly in services — always go through config namespaces.

## Secrets Management

```typescript
// WRONG - hardcoded or direct env access in service
const apiKey = 'sk-xxx';
const secret = process.env.JWT_SECRET;

// CORRECT - config namespace
const secret = this.configService.get('app.jwtSecret');
```

In production, all secrets come from Azure Key Vault. In dev, they come from `.env`.

## SQL Injection Prevention

TypeORM handles parameterization automatically:

```typescript
// Safe - parameterized by TypeORM
this.repository.find({ where: { email: userEmail } });

// Safe - query builder
this.repository.createQueryBuilder('u')
  .where('u.email = :email', { email: userEmail })
  .getOne();

// NEVER do this
this.repository.query(`SELECT * FROM users WHERE email = '${userEmail}'`);
```

## Database Connection Pooling

Configured in `src/config/database.config.ts`:

```typescript
export default registerAs('database', () => ({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'powervision',
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  ssl: process.env.DB_SSL === 'true',
  pool: {
    max: parseInt(process.env.DB_POOL_MAX || '10', 10),
    min: parseInt(process.env.DB_POOL_MIN || '2', 10),
  },
}));
```

## Debugging

### VS Code Launch Config

```json
{
  "type": "node",
  "request": "launch",
  "name": "Debug NestJS",
  "runtimeExecutable": "npm",
  "runtimeArgs": ["run", "start:debug"],
  "console": "integratedTerminal"
}
```

### NestJS Logger

```typescript
import { Logger } from '@nestjs/common';

export class MyService {
  private readonly logger = new Logger(MyService.name);

  async findAll() {
    this.logger.log('Finding all entities');
    // No PII in logs (SOC 2 / HIPAA requirement)
  }
}
```

## Related Docs

- [Setup Guide](./setup.md) - Installation and configuration
- [Architecture](../CODEMAPS/INDEX.md) - System architecture and entity map
- [API Reference](../API/endpoints.md) - All endpoints
