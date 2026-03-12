import { registerAs } from '@nestjs/config';

export default registerAs('azure', () => ({
  keyVault: {
    url: process.env.AZURE_KEYVAULT_URL,
  },
  signalR: {
    // ✅ Azure MCP Best Practice: Use endpoint URL + DefaultAzureCredential (Managed Identity)
    // Set AZURE_SIGNALR_ENDPOINT instead of AZURE_SIGNALR_CONNECTION_STRING
    // Required RBAC role: SignalR Service Owner on the SignalR resource
    endpoint: process.env.AZURE_SIGNALR_ENDPOINT,
    // ⚠️ Legacy: connection string still supported for local dev / non-prod environments
    // where disableLocalAuth=false. Remove once all environments use Managed Identity.
    connectionString: process.env.AZURE_SIGNALR_CONNECTION_STRING,
  },
  blob: {
    // ✅ Azure MCP Best Practice: Managed Identity — no connection string / key needed
    // Required RBAC roles: Storage Blob Data Contributor, Storage Blob Delegator
    accountUrl: process.env.AZURE_STORAGE_ACCOUNT_URL,
  },
  communication: {
    // ✅ Azure MCP Best Practice: Use endpoint URL + DefaultAzureCredential (Managed Identity)
    // Set AZURE_COMMUNICATION_ENDPOINT instead of AZURE_COMMUNICATION_CONNECTION_STRING
    // Required RBAC role: Communication Services Email Sender on the ACS resource
    endpoint: process.env.AZURE_COMMUNICATION_ENDPOINT,
    // ⚠️ Legacy: connection string still supported for local dev without Managed Identity
    connectionString: process.env.AZURE_COMMUNICATION_CONNECTION_STRING,
  },
  notificationHub: {
    // ✅ Connection string kept for Notification Hubs (no Managed Identity SDK support yet)
    // Recommendation: Store in Key Vault, rotate regularly
    connectionString: process.env.AZURE_NOTIFICATION_HUB_CONNECTION_STRING,
    hubName: process.env.AZURE_NOTIFICATION_HUB_NAME,
  },
  emailSender: process.env.AZURE_EMAIL_SENDER || 'DoNotReply@powervision.com',
  graph: {
    clientId: process.env.MICROSOFT_GRAPH_CLIENT_ID,
    clientSecret: process.env.MICROSOFT_GRAPH_CLIENT_SECRET,
    tenantId: process.env.MICROSOFT_GRAPH_TENANT_ID,
  },
}));
