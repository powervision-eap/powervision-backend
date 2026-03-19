import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AzureBlobService } from './azure-blob.service';
import {
  BlobServiceClient,
  ContainerClient,
  BlockBlobClient,
  BlobClient,
  generateBlobSASQueryParameters,
} from '@azure/storage-blob';
import { promises as fs } from 'fs';

jest.mock('fs', () => ({
  promises: {
    mkdir: jest.fn(),
    writeFile: jest.fn(),
    readFile: jest.fn(),
    unlink: jest.fn(),
    readdir: jest.fn(),
  },
}));

jest.mock('@azure/storage-blob');
jest.mock('@azure/identity');

const PROD_ACCOUNT_URL = 'https://testaccount.blob.core.windows.net';

describe('AzureBlobService', () => {
  let service: AzureBlobService;
  let mockConfigService: Partial<ConfigService>;
  let mockBlobServiceClient: jest.Mocked<BlobServiceClient>;
  let mockContainerClient: jest.Mocked<ContainerClient>;
  let mockBlockBlobClient: jest.Mocked<BlockBlobClient>;
  let mockBlobClient: jest.Mocked<BlobClient>;

  beforeEach(async () => {
    mockConfigService = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'development',
        };
        return config[key];
      }),
    };

    mockBlockBlobClient = {
      upload: jest.fn().mockResolvedValue({}),
      url: 'https://testaccount.blob.core.windows.net/container/file.txt',
    } as any;

    mockBlobClient = {
      url: 'https://testaccount.blob.core.windows.net/container/file.txt',
      download: jest.fn().mockResolvedValue({
        readableStreamBody: (async function* () {
          yield Buffer.from('test content');
        })(),
        contentLength: 12, // "test content" is 12 bytes
      }),
      deleteIfExists: jest.fn().mockResolvedValue({}),
    } as any;

    mockContainerClient = {
      createIfNotExists: jest.fn().mockResolvedValue({}),
      getBlockBlobClient: jest.fn().mockReturnValue(mockBlockBlobClient),
      getBlobClient: jest.fn().mockReturnValue(mockBlobClient),
      listBlobsFlat: jest.fn().mockReturnValue([{ name: 'file1.txt' }, { name: 'file2.txt' }]),
    } as any;

    mockBlobServiceClient = {
      url: PROD_ACCOUNT_URL,
      getContainerClient: jest.fn().mockReturnValue(mockContainerClient),
      getUserDelegationKey: jest.fn().mockResolvedValue({
        signedObjectId: 'oid',
        signedTenantId: 'tid',
        signedStartsOn: new Date(),
        signedExpiresOn: new Date(Date.now() + 3600000),
        signedService: 'b',
        signedVersion: '2023-01-03',
        value: 'delegation-key-value',
      }),
    } as any;

    (BlobServiceClient as unknown as jest.Mock).mockReturnValue(mockBlobServiceClient);

    (generateBlobSASQueryParameters as unknown as jest.Mock).mockReturnValue({
      toString: () => 'sas=token',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [AzureBlobService, { provide: ConfigService, useValue: mockConfigService }],
    }).compile();

    service = module.get<AzureBlobService>(AzureBlobService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Helper to create a production-mode service.
  // Pass null to test the "no account URL configured" path.
  async function createProdService(accountUrl: string | null = PROD_ACCOUNT_URL) {
    const prodConfig: Partial<ConfigService> = {
      get: jest.fn((key: string) => {
        const config: Record<string, any> = {
          'app.nodeEnv': 'production',
          'azure.blob.accountUrl': accountUrl ?? undefined,
        };
        return config[key];
      }),
    };
    const module = await Test.createTestingModule({
      providers: [AzureBlobService, { provide: ConfigService, useValue: prodConfig }],
    }).compile();
    return module.get<AzureBlobService>(AzureBlobService);
  }

  describe('constructor', () => {
    it('should initialize in development mode', async () => {
      expect(mockConfigService.get).toHaveBeenCalledWith('azure.blob.accountUrl');
      await service.onModuleInit();
      expect(fs.mkdir).toHaveBeenCalled();
      expect(BlobServiceClient).not.toHaveBeenCalled();
    });

    it('should initialize in production mode with Managed Identity', async () => {
      (BlobServiceClient as unknown as jest.Mock).mockClear();
      await createProdService(PROD_ACCOUNT_URL);
      expect(BlobServiceClient).toHaveBeenCalledWith(
        PROD_ACCOUNT_URL,
        expect.any(Object), // DefaultAzureCredential instance
      );
    });

    it('should warn when account URL is missing in production', async () => {
      (BlobServiceClient as unknown as jest.Mock).mockClear();
      await createProdService(null);
      expect(BlobServiceClient).not.toHaveBeenCalled();
    });
  });

  describe('uploadFile - development mode', () => {
    it('should write file to local filesystem', async () => {
      const fileName = 'test.txt';
      const fileContent = Buffer.from('test content');
      const containerName = 'documents';

      const result = await service.uploadFile(fileName, fileContent, containerName);

      expect(fs.mkdir).toHaveBeenCalled();
      expect(fs.writeFile).toHaveBeenCalledWith(
        expect.stringContaining(`uploads/${containerName}/${fileName}`),
        fileContent,
      );
      expect(result).toBe(`local://${containerName}/${fileName}`);
    });

    it('should handle custom content type in dev mode', async () => {
      const fileName = 'image.png';
      const fileContent = Buffer.from('png data');

      const result = await service.uploadFile(fileName, fileContent, 'images', 'image/png');

      expect(result).toBe('local://images/image.png');
    });
  });

  describe('uploadFile - production mode', () => {
    beforeEach(async () => {
      service = await createProdService();
    });

    it('should upload file to Azure Blob Storage', async () => {
      const fileName = 'test.txt';
      const fileContent = Buffer.from('test content');
      const containerName = 'documents';
      const contentType = 'text/plain';

      const result = await service.uploadFile(fileName, fileContent, containerName, contentType);

      expect(mockBlobServiceClient.getContainerClient).toHaveBeenCalledWith(containerName);
      expect(mockContainerClient.createIfNotExists).toHaveBeenCalledWith({ access: undefined });
      expect(mockContainerClient.getBlockBlobClient).toHaveBeenCalledWith(fileName);
      expect(mockBlockBlobClient.upload).toHaveBeenCalledWith(fileContent, fileContent.length, {
        blobHTTPHeaders: {
          blobContentType: contentType,
        },
      });
      expect(result).toBe(mockBlockBlobClient.url);
    });

    it('should use default content type if not provided', async () => {
      const fileName = 'file.bin';
      const fileContent = Buffer.from('binary data');

      await service.uploadFile(fileName, fileContent);

      expect(mockBlockBlobClient.upload).toHaveBeenCalledWith(fileContent, fileContent.length, {
        blobHTTPHeaders: {
          blobContentType: 'application/octet-stream',
        },
      });
    });

    it('should throw when blob service client is not configured in production', async () => {
      (service as any).isDevelopment = false;
      (service as any).blobServiceClient = null;

      await expect(
        service.uploadFile('test.pdf', Buffer.from('data'), 'documents'),
      ).rejects.toThrow('Blob Storage not configured');
    });
  });

  describe('generateSasUrl', () => {
    it('should return local URL in development mode', async () => {
      const fileName = 'test.txt';
      const containerName = 'documents';

      const result = await service.generateSasUrl(fileName, containerName);

      expect(result).toBe(`local://${containerName}/${fileName}`);
    });

    it('should generate user delegation SAS URL in production mode', async () => {
      service = await createProdService();

      const result = await service.generateSasUrl('test.txt', 'documents', 120);

      expect(mockBlobServiceClient.getUserDelegationKey).toHaveBeenCalled();
      expect(generateBlobSASQueryParameters).toHaveBeenCalledWith(
        expect.objectContaining({
          containerName: 'documents',
          blobName: 'test.txt',
          protocol: expect.any(String),
        }),
        expect.any(Object), // userDelegationKey
        'testaccount', // accountName parsed from URL
      );
      expect(result).toContain('sas=token');
      expect(result).toContain('testaccount.blob.core.windows.net');
    });

    it('should throw when blob service client is not configured in production', async () => {
      (service as any).isDevelopment = false;
      (service as any).blobServiceClient = null;

      await expect(service.generateSasUrl('test.txt', 'documents')).rejects.toThrow(
        'Blob Storage not configured',
      );
    });
  });

  describe('downloadFile', () => {
    it('should read file from local filesystem in development mode', async () => {
      const fileName = 'test.txt';
      const containerName = 'documents';
      const fileContent = Buffer.from('test content');

      (fs.readFile as jest.Mock).mockResolvedValue(fileContent);

      const result = await service.downloadFile(fileName, containerName);

      expect(fs.readFile).toHaveBeenCalledWith(
        expect.stringContaining(`uploads/${containerName}/${fileName}`),
      );
      expect(result).toEqual(fileContent);
    });

    it('should return null if file not found in development mode', async () => {
      (fs.readFile as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      const result = await service.downloadFile('missing.txt', 'documents');

      expect(result).toBeNull();
    });

    it('should use default container name when not specified', async () => {
      const fileContent = Buffer.from('default container');
      (fs.readFile as jest.Mock).mockResolvedValue(fileContent);

      const result = await service.downloadFile('test.txt');

      expect(fs.readFile).toHaveBeenCalledWith(expect.stringContaining('uploads/default/test.txt'));
      expect(result).toEqual(fileContent);
    });

    it('should download file from Azure Blob Storage in production mode', async () => {
      service = await createProdService();

      const result = await service.downloadFile('test.txt', 'documents');

      expect(mockContainerClient.getBlobClient).toHaveBeenCalledWith('test.txt');
      expect(mockBlobClient.download).toHaveBeenCalledWith(0);
      expect(result).toBeInstanceOf(Buffer);
      expect(result?.toString()).toBe('test content');
    });

    it('should return null if download fails in production mode', async () => {
      service = await createProdService();
      mockBlobClient.download = jest.fn().mockRejectedValue(new Error('Blob not found'));

      const result = await service.downloadFile('missing.txt', 'documents');

      expect(result).toBeNull();
    });

    it('should return null if readableStreamBody is falsy in production mode', async () => {
      service = await createProdService();
      mockBlobClient.download = jest.fn().mockResolvedValue({ readableStreamBody: null });

      const result = await service.downloadFile('test.txt', 'documents');

      expect(result).toBeNull();
    });

    it('should throw when blob service client is not configured in production', async () => {
      (service as any).isDevelopment = false;
      (service as any).blobServiceClient = null;

      await expect(service.downloadFile('test.txt', 'documents')).rejects.toThrow(
        'Blob Storage not configured',
      );
    });
  });

  describe('deleteFile', () => {
    it('should delete file from local filesystem in development mode', async () => {
      const fileName = 'test.txt';
      const containerName = 'documents';

      await service.deleteFile(fileName, containerName);

      expect(fs.unlink).toHaveBeenCalledWith(
        expect.stringContaining(`uploads/${containerName}/${fileName}`),
      );
    });

    it('should handle delete error gracefully in development mode', async () => {
      (fs.unlink as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      await expect(service.deleteFile('missing.txt', 'documents')).resolves.not.toThrow();
    });

    it('should use default container name when not specified for delete', async () => {
      await service.deleteFile('test.txt');

      expect(fs.unlink).toHaveBeenCalledWith(expect.stringContaining('uploads/default/test.txt'));
    });

    it('should handle ensureUploadDirectory error gracefully', async () => {
      (fs.mkdir as jest.Mock).mockRejectedValue(new Error('Permission denied'));

      const module2: TestingModule = await Test.createTestingModule({
        providers: [AzureBlobService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const service2 = module2.get<AzureBlobService>(AzureBlobService);
      expect(service2).toBeDefined();
    });

    it('should delete file from Azure Blob Storage in production mode', async () => {
      service = await createProdService();

      await service.deleteFile('test.txt', 'documents');

      expect(mockContainerClient.getBlobClient).toHaveBeenCalledWith('test.txt');
      expect(mockBlobClient.deleteIfExists).toHaveBeenCalled();
    });

    it('should handle delete error gracefully in production mode', async () => {
      service = await createProdService();
      mockBlobClient.deleteIfExists = jest.fn().mockRejectedValue(new Error('Delete failed'));

      await expect(service.deleteFile('test.txt', 'documents')).resolves.not.toThrow();
    });

    it('should throw when blob service client is not configured in production', async () => {
      (service as any).isDevelopment = false;
      (service as any).blobServiceClient = null;

      await expect(service.deleteFile('test.txt', 'documents')).rejects.toThrow(
        'Blob Storage not configured',
      );
    });
  });

  describe('listBlobs', () => {
    it('should list files from local filesystem in development mode', async () => {
      const containerName = 'documents';
      const prefix = 'folder';

      (fs.readdir as jest.Mock).mockResolvedValue(['file1.txt', 'file2.txt']);

      const result = await service.listBlobs(containerName, prefix);

      expect(fs.readdir).toHaveBeenCalledWith(
        expect.stringContaining(`uploads/${containerName}/${prefix}`),
      );
      expect(result).toEqual(['folder/file1.txt', 'folder/file2.txt']);
    });

    it('should return empty array if directory not found in development mode', async () => {
      (fs.readdir as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      const result = await service.listBlobs('documents');

      expect(result).toEqual([]);
    });

    it('should list files without prefix prepended when prefix is not provided', async () => {
      (fs.readdir as jest.Mock).mockResolvedValue(['file1.txt', 'file2.txt']);

      const result = await service.listBlobs('documents', undefined);

      expect(result).toEqual(['file1.txt', 'file2.txt']);
    });

    it('should list blobs from Azure Storage in production mode', async () => {
      service = await createProdService();

      const containerName = 'documents';
      const prefix = 'folder';

      const mockIterator = {
        [Symbol.asyncIterator]: async function* () {
          yield { name: 'folder/file1.txt' };
          yield { name: 'folder/file2.txt' };
        },
      };

      mockContainerClient.listBlobsFlat = jest.fn().mockReturnValue(mockIterator);

      const result = await service.listBlobs(containerName, prefix);

      expect(mockContainerClient.listBlobsFlat).toHaveBeenCalledWith({ prefix });
      expect(result).toEqual(['folder/file1.txt', 'folder/file2.txt']);
    });

    it('should throw when blob service client is not configured in production', async () => {
      (service as any).isDevelopment = false;
      (service as any).blobServiceClient = null;

      await expect(service.listBlobs('documents')).rejects.toThrow('Blob Storage not configured');
    });
  });

  describe('onModuleInit', () => {
    it('should handle upload directory creation error gracefully', async () => {
      (fs.mkdir as jest.Mock).mockRejectedValue(new Error('Permission denied'));

      const module: TestingModule = await Test.createTestingModule({
        providers: [AzureBlobService, { provide: ConfigService, useValue: mockConfigService }],
      }).compile();

      const service2 = module.get<AzureBlobService>(AzureBlobService);

      await expect(service2.onModuleInit()).resolves.not.toThrow();
    });
  });

  describe('downloadFile - large file handling', () => {
    it('should throw error when file exceeds 50MB in production mode', async () => {
      service = await createProdService();

      const largeFileSize = 51 * 1024 * 1024; // 51MB
      mockBlobClient.download = jest.fn().mockResolvedValue({
        readableStreamBody: (async function* () {
          yield Buffer.from('large file content');
        })(),
        contentLength: largeFileSize,
      });

      await expect(service.downloadFile('large-file.bin', 'documents')).rejects.toThrow(
        'File size (51MB) exceeds maximum buffer size (50MB). Use streaming instead.',
      );
    });
  });
});
