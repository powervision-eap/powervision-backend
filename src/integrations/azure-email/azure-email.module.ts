import { Module } from '@nestjs/common';
import { AzureEmailService } from './azure-email.service';
import { EmailTemplatesModule } from '@/modules/email-templates/email-templates.module';

@Module({
  imports: [EmailTemplatesModule],
  providers: [AzureEmailService],
  exports: [AzureEmailService],
})
export class AzureEmailModule {}
