import { registerAs } from '@nestjs/config';

export default registerAs('azure', () => ({
  keyVault: {
    url: process.env.AZURE_KEYVAULT_URL,
  },
  signalR: {
    connectionString: process.env.AZURE_SIGNALR_CONNECTION_STRING,
  },
  blob: {
    // Managed Identity: no connection string — uses DefaultAzureCredential + account URL
    // Required RBAC roles on storage account: Storage Blob Data Contributor, Storage Blob Delegator
    accountUrl: process.env.AZURE_STORAGE_ACCOUNT_URL,
  },
  communication: {
    connectionString: process.env.AZURE_COMMUNICATION_CONNECTION_STRING,
  },
}));
