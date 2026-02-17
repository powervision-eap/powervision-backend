# Code Patterns

> Quick reference for code templates. For detailed explanations, see [development.md](development.md).

## New Entity

```typescript
import { Entity, Column } from 'typeorm';
import { BaseEntity } from './base.entity';

@Entity('table_name')
export class MyEntity extends BaseEntity {
  @Column({ type: 'varchar', length: 255 })
  name: string;
  // PostgreSQL types: varchar, text, int, boolean, uuid, timestamptz, date, decimal, jsonb
}
// Add to src/database/entities/index.ts barrel export
```

## New Service

```typescript
@Injectable()
export class MyService {
  constructor(
    @InjectRepository(MyEntity)
    private readonly repository: Repository<MyEntity>,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateMyDto, actorId: string) {
    const entity = this.repository.create({ ...dto, createdBy: actorId });
    const saved = await this.repository.save(entity);
    await this.auditService.log({
      action: 'CREATE', entityType: 'my_entity',
      entityId: saved.id, actorId, newValue: saved,
    });
    return saved;
  }
}
```

## New Controller

```typescript
@Controller('my-resource')
export class MyController {
  constructor(private readonly service: MyService) {}

  @Post()
  @Roles('admin')
  create(@Body() dto: CreateMyDto, @CurrentUser('sub') actorId: string) {
    return this.service.create(dto, actorId);
  }

  @Get()
  @Roles('admin', 'manager')
  findAll(@Query() query: PaginationDto) {
    return this.service.findAll(query);
  }
}
// Guards (JWT, Roles, Throttle) are global — no @UseGuards needed
```

## New Module

```typescript
@Module({
  imports: [TypeOrmModule.forFeature([MyEntity]), AuditModule],
  controllers: [MyController],
  providers: [MyService],
  exports: [MyService],
})
export class MyModule {}
// Add to src/app.module.ts imports
```

## Tests

```typescript
const mockRepo = createMockRepository();  // jest.fn() for find, findOne, save, create, etc.
const mockAudit = createMockAuditService(); // jest.fn() for log()
// Always provide all injected dependencies in Test.createTestingModule providers
```
