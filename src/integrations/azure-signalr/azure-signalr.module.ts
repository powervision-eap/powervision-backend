import { Module } from '@nestjs/common';
import { AzureSignalRService } from './azure-signalr.service';

@Module({
  providers: [AzureSignalRService],
  exports: [AzureSignalRService],
})
export class AzureSignalRModule {}
