import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SystemSetting } from '@/database/entities';
import { AuditService } from '@/modules/audit/audit.service';
import { UpdateSessionTimeoutDto } from './dto/session-timeout.dto';

const KEYS = {
  ADMIN_TIMEOUT: 'session.timeout.admin_minutes',
  DEFAULT_TIMEOUT: 'session.timeout.default_minutes',
} as const;

const DEFAULTS = {
  adminTimeoutMinutes: 15,
  defaultTimeoutMinutes: 30,
} as const;

export interface SessionTimeoutConfig {
  adminTimeoutMinutes: number;
  defaultTimeoutMinutes: number;
}

@Injectable()
export class SettingsService {
  constructor(
    @InjectRepository(SystemSetting)
    private readonly repo: Repository<SystemSetting>,
    private readonly auditService: AuditService,
  ) {}

  async getSessionTimeoutConfig(): Promise<SessionTimeoutConfig> {
    const rows = await this.repo.find({
      where: { key: In([KEYS.ADMIN_TIMEOUT, KEYS.DEFAULT_TIMEOUT]) },
    });
    const map = Object.fromEntries(rows.map((r) => [r.key, parseInt(r.value, 10)]));
    return {
      adminTimeoutMinutes: map[KEYS.ADMIN_TIMEOUT] ?? DEFAULTS.adminTimeoutMinutes,
      defaultTimeoutMinutes: map[KEYS.DEFAULT_TIMEOUT] ?? DEFAULTS.defaultTimeoutMinutes,
    };
  }

  async updateSessionTimeoutConfig(
    dto: UpdateSessionTimeoutDto,
    actorId: string,
  ): Promise<SessionTimeoutConfig> {
    await this.upsert(
      KEYS.ADMIN_TIMEOUT,
      String(dto.adminTimeoutMinutes),
      actorId,
      'Inactivity timeout (minutes) for Admin roles',
    );
    await this.upsert(
      KEYS.DEFAULT_TIMEOUT,
      String(dto.defaultTimeoutMinutes),
      actorId,
      'Inactivity timeout (minutes) for all other roles',
    );
    return {
      adminTimeoutMinutes: dto.adminTimeoutMinutes,
      defaultTimeoutMinutes: dto.defaultTimeoutMinutes,
    };
  }

  private async upsert(
    key: string,
    value: string,
    actorId: string,
    description: string,
  ): Promise<void> {
    // Pre-read for audit trail (old value / entity id) — write path is atomic via upsert below
    const existing = await this.repo.findOne({ where: { key } });

    // Atomic INSERT ... ON CONFLICT (key) DO UPDATE — prevents duplicate-key errors under
    // concurrent admin requests (TOCTOU-safe; TypeORM 0.3 maps to PG ON CONFLICT DO UPDATE)
    const result = await this.repo.upsert(
      {
        key,
        value,
        description,
        updatedBy: actorId,
        ...(existing ? {} : { createdBy: actorId }),
      },
      ['key'],
    );

    const entityId = existing?.id ?? (result.identifiers[0]?.id as string);

    await this.auditService.log({
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'system_setting',
      entityId,
      actorId,
      oldValue: existing ? { key, value: existing.value } : undefined,
      newValue: { key, value },
    });
  }
}
