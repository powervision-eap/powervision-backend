import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { SystemSetting } from '@/database/entities';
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
    const existing = await this.repo.findOne({ where: { key } });
    if (existing) {
      await this.repo.update(existing.id, { value, updatedBy: actorId });
    } else {
      await this.repo.save(this.repo.create({ key, value, description, createdBy: actorId }));
    }
  }
}
