import { registerAs } from '@nestjs/config';

export default registerAs('azure', () => ({
  keyVault: {
    url: process.env.AZURE_KEYVAULT_URL,
  },
  signalR: {
    connectionString: process.env.AZURE_SIGNALR_CONNECTION_STRING,
  },
  blob: {
    connectionString: process.env.AZURE_BLOB_CONNECTION_STRING,
  },
  communication: {
    connectionString: process.env.AZURE_COMMUNICATION_CONNECTION_STRING,
  },
  applicationInsights: {
    connectionString: process.env.APPLICATIONINSIGHTS_CONNECTION_STRING,
  },
}));
