import { IsBoolean, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateNotificationPreferencesDto {
  @ApiPropertyOptional({ description: 'Receive push notifications for new messages' })
  @IsOptional()
  @IsBoolean()
  chatMessages?: boolean;

  @ApiPropertyOptional({ description: 'Receive push notifications for booking reminders' })
  @IsOptional()
  @IsBoolean()
  bookingReminders?: boolean;

  @ApiPropertyOptional({ description: 'Receive push notifications for session updates' })
  @IsOptional()
  @IsBoolean()
  sessionUpdates?: boolean;

  @ApiPropertyOptional({ description: 'Receive push notifications for assessment reminders' })
  @IsOptional()
  @IsBoolean()
  assessmentReminders?: boolean;

  @ApiPropertyOptional({ description: 'Receive general announcements' })
  @IsOptional()
  @IsBoolean()
  generalAnnouncements?: boolean;
}
