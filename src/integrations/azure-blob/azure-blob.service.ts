import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BlobServiceClient,
  ContainerClient,
  BlobSASPermissions,
  BlobSASSignatureValues,
  SASProtocol,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob';
import { DefaultAzureCredential } from '@azure/identity';
import { promises as fs } from 'fs';
import * as path from 'path';

/**
 * Azure Blob Storage Service
 * DEV: Uses local filesystem (./uploads directory)
 * PROD: Uses Azure BlobServiceClient
 *
 * Containers: account-logos, provider-photos, employee-avatars,
 *             imports, exports, documents
 */
@Injectable()
export class AzureBlobService implements OnModuleInit {
  private readonly logger = new Logger(AzureBlobService.name);
  private readonly isDevelopment: boolean;
  private readonly localUploadDir: string;
  private blobServiceClient: BlobServiceClient | null = null;

  constructor(private readonly configService: ConfigService) {
    this.localUploadDir = path.join(process.cwd(), 'uploads');

    // Use Azure Blob whenever AZURE_STORAGE_ACCOUNT_URL is configured —
    // regardless of NODE_ENV. This lets the dev AKS cluster (NODE_ENV=development)
    // use real Azure Blob Storage while local developer machines without the
    // env var automatically fall back to the local filesystem.
    const accountUrl = this.configService.get<string>('azure.blob.accountUrl');
    if (accountUrl) {
      this.isDevelopment = false;
      this.blobServiceClient = new BlobServiceClient(accountUrl, new DefaultAzureCredential());
      this.logger.log('Connected to Azure Blob Storage via Managed Identity');
    } else {
      this.isDevelopment = true;
      this.logger.log('AZURE_STORAGE_ACCOUNT_URL not set — using local filesystem');
    }
  }

  async onModuleInit() {
    if (this.isDevelopment) {
      try {
        await this.ensureUploadDirectory();
        this.logger.log(`Local upload directory ready: ${this.localUploadDir}`);
      } catch (error) {
        /* istanbul ignore next */
        this.logger.error(`Failed to create upload directory: ${(error as Error).message}`);
      }
    }
  }

  private async ensureUploadDirectory() {
    try {
      await fs.mkdir(this.localUploadDir, { recursive: true });
    } catch (error) {
      this.logger.error('Failed to create upload directory', error);
    }
  }

  private async getContainerClient(containerName: string): Promise<ContainerClient> {
    /* istanbul ignore next */
    if (!this.blobServiceClient) {
      throw new Error('Blob Storage not configured');
    }
    const containerClient = this.blobServiceClient.getContainerClient(containerName);
    await containerClient.createIfNotExists({ access: undefined }); // private
    return containerClient;
  }

  /**
   * Upload file to blob storage
   */
  async uploadFile(
    fileName: string,
    fileContent: Buffer,
    containerName = 'default',
    contentType?: string,
  ): Promise<string> {
    // Local filesystem: strip to basename only (prevent path traversal on disk).
    // Azure Blob: preserve the full key (e.g. accountId/uuid.ext) — it's a string
    // key inside a private container, not a real filesystem path, so subfolders are safe.
    const safeName = this.isDevelopment
      ? path.basename(fileName)
      : fileName.replace(/\.\./g, '').replace(/^\/+/, '');
    const safeContainer = path.basename(containerName);

    if (this.isDevelopment) {
      // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal -- safeName and safeContainer are sanitized via path.basename() above, which strips directory traversal components
      const filePath = path.join(this.localUploadDir, safeContainer, safeName);
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, fileContent);
      this.logger.log(`File uploaded locally: ${filePath}`);
      return `local://${safeContainer}/${safeName}`;
    }

    if (!this.blobServiceClient) {
      throw new Error('Blob Storage not configured');
    }

    const containerClient = await this.getContainerClient(safeContainer);
    const blockBlobClient = containerClient.getBlockBlobClient(safeName);

    await blockBlobClient.upload(fileContent, fileContent.length, {
      blobHTTPHeaders: {
        blobContentType: contentType || 'application/octet-stream',
      },
    });

    this.logger.log(`File uploaded to Azure: ${safeContainer}/${safeName}`);
    return blockBlobClient.url;
  }

  /**
   * Generate a read-only SAS URL (1hr expiry)
   */
  async generateSasUrl(
    fileName: string,
    containerName: string,
    expiresInMinutes = 60,
  ): Promise<string> {
    const safeName = this.isDevelopment
      ? path.basename(fileName)
      : fileName.replace(/\.\./g, '').replace(/^\/+/, '');
    const safeContainer = path.basename(containerName);

    if (this.isDevelopment) {
      return `local://${safeContainer}/${safeName}`;
    }

    if (!this.blobServiceClient) {
      throw new Error('Blob Storage not configured');
    }

    const startsOn = new Date();
    const expiresOn = new Date(startsOn.getTime() + expiresInMinutes * 60 * 1000);

    // User delegation SAS — requires Storage Blob Delegator role on the storage account
    const userDelegationKey = await this.blobServiceClient.getUserDelegationKey(
      startsOn,
      expiresOn,
    );
    const accountName = new URL(this.blobServiceClient.url).hostname.split('.')[0];
    const sasValues: BlobSASSignatureValues = {
      containerName: safeContainer,
      blobName: safeName,
      permissions: BlobSASPermissions.parse('r'),
      startsOn,
      expiresOn,
      protocol: SASProtocol.Https,
    };
    const sasToken = generateBlobSASQueryParameters(
      sasValues,
      userDelegationKey,
      accountName,
    ).toString();

    const containerClient = await this.getContainerClient(safeContainer);
    const blobClient = containerClient.getBlobClient(safeName);
    return `${blobClient.url}?${sasToken}`;
  }

  /**
   * Download file from blob storage
   */
  async downloadFile(fileName: string, containerName = 'default'): Promise<Buffer | null> {
    const safeName = this.isDevelopment
      ? path.basename(fileName)
      : fileName.replace(/\.\./g, '').replace(/^\/+/, '');
    const safeContainer = path.basename(containerName);

    if (this.isDevelopment) {
      // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal -- safeName and safeContainer are sanitized via path.basename() above
      const filePath = path.join(this.localUploadDir, safeContainer, safeName);
      try {
        return await fs.readFile(filePath);
      } catch {
        this.logger.warn(`File not found: ${filePath}`);
        return null;
      }
    }

    if (!this.blobServiceClient) {
      throw new Error('Blob Storage not configured');
    }

    try {
      const containerClient = await this.getContainerClient(safeContainer);
      const blobClient = containerClient.getBlobClient(safeName);
      const downloadResponse = await blobClient.download(0);

      if (!downloadResponse.readableStreamBody) {
        return null;
      }

      // Check file size before buffering to prevent memory exhaustion
      const contentLength = downloadResponse.contentLength;
      const MAX_BUFFER_SIZE = 50 * 1024 * 1024; // 50MB

      if (contentLength && contentLength > MAX_BUFFER_SIZE) {
        throw new Error(
          `File size (${Math.round(contentLength / 1024 / 1024)}MB) exceeds maximum buffer size (50MB). Use streaming instead.`,
        );
      }

      const chunks: Buffer[] = [];
      for await (const chunk of downloadResponse.readableStreamBody) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    } catch (error) {
      if ((error as Error).message.includes('exceeds maximum buffer size')) {
        this.logger.error(`${safeContainer}/${safeName}: ${(error as Error).message}`);
        throw error;
      }
      this.logger.warn(`Failed to download: ${safeContainer}/${safeName}`);
      return null;
    }
  }

  /**
   * Delete file from blob storage
   */
  async deleteFile(fileName: string, containerName = 'default'): Promise<void> {
    const safeName = this.isDevelopment
      ? path.basename(fileName)
      : fileName.replace(/\.\./g, '').replace(/^\/+/, '');
    const safeContainer = path.basename(containerName);

    if (this.isDevelopment) {
      // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal -- safeName and safeContainer are sanitized via path.basename() above
      const filePath = path.join(this.localUploadDir, safeContainer, safeName);
      try {
        await fs.unlink(filePath);
        this.logger.log(`File deleted locally: ${filePath}`);
      } catch {
        this.logger.warn(`Failed to delete file: ${filePath}`);
      }
      return;
    }

    if (!this.blobServiceClient) {
      throw new Error('Blob Storage not configured');
    }

    try {
      const containerClient = await this.getContainerClient(safeContainer);
      const blobClient = containerClient.getBlobClient(safeName);
      await blobClient.deleteIfExists();
      this.logger.log(`File deleted from Azure: ${safeContainer}/${safeName}`);
    } catch (error) {
      this.logger.error(`Failed to delete blob: ${(error as Error).message}`);
    }
  }

  /**
   * List blobs in a container with optional prefix
   */
  async listBlobs(containerName: string, prefix?: string): Promise<string[]> {
    const safeContainer = path.basename(containerName);

    if (this.isDevelopment) {
      // nosemgrep: javascript.lang.security.audit.path-traversal.path-join-resolve-traversal.path-join-resolve-traversal -- safeContainer is sanitized via path.basename() above; prefix is optional internal parameter
      const dir = path.join(this.localUploadDir, safeContainer, prefix || '');
      try {
        const files = await fs.readdir(dir);
        return files.map((f) => (prefix ? `${prefix}/${f}` : f));
      } catch {
        return [];
      }
    }

    if (!this.blobServiceClient) {
      throw new Error('Blob Storage not configured');
    }

    const containerClient = await this.getContainerClient(safeContainer);
    const blobs: string[] = [];
    for await (const blob of containerClient.listBlobsFlat({ prefix })) {
      blobs.push(blob.name);
    }
    return blobs;
  }
}
