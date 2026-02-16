import { Module } from '@nestjs/common';
import { AzureKeyVaultService } from './azure-keyvault.service';

@Module({
  providers: [AzureKeyVaultService],
  exports: [AzureKeyVaultService],
})
export class AzureKeyVaultModule {}
