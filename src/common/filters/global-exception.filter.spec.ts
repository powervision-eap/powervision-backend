import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GlobalExceptionFilter } from './global-exception.filter';

interface MockRequest {
  method: string;
  url: string;
  id: string;
}

interface MockResponse {
  status: jest.Mock;
  send: jest.Mock;
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  let configService: ConfigService;
  let mockResponse: MockResponse;
  let mockRequest: MockRequest;
  let mockArgumentsHost: ArgumentsHost;

  beforeEach(() => {
    configService = {
      get: jest.fn((key: string) => {
        if (key === 'app.nodeEnv') return 'development';
        return undefined;
      }),
    } as unknown as ConfigService;

    filter = new GlobalExceptionFilter(configService);

    mockResponse = {
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    };

    mockRequest = {
      method: 'GET',
      url: '/test',
      id: 'request-123',
    };

    mockArgumentsHost = {
      switchToHttp: jest.fn().mockReturnValue({
        getResponse: jest.fn().mockReturnValue(mockResponse),
        getRequest: jest.fn().mockReturnValue(mockRequest),
      }),
      getArgs: jest.fn(),
      getArgByIndex: jest.fn(),
      switchToRpc: jest.fn(),
      switchToWs: jest.fn(),
      getType: jest.fn(),
    } as unknown as ArgumentsHost;
  });

  describe('catch', () => {
    it('should handle HttpException and extract status and message', async () => {
      const exception = new HttpException('Bad Request', HttpStatus.BAD_REQUEST);

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Bad Request',
          timestamp: expect.any(String) as string,
          path: '/test',
          requestId: 'request-123',
        }),
      );
    });

    it('should handle unknown exception and return 500', async () => {
      const exception = new Error('Unknown error');

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
          timestamp: expect.any(String) as string,
          path: '/test',
          requestId: 'request-123',
        }),
      );
    });

    it('should sanitize error message in production for 5xx errors', async () => {
      // Mock production environment
      (configService.get as jest.Mock).mockImplementation((key: string) => {
        if (key === 'app.nodeEnv') return 'production';
        return undefined;
      });

      const exception = new HttpException(
        'Internal database error with sensitive data',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Internal server error',
        }),
      );

      // Reset mock
      (configService.get as jest.Mock).mockImplementation((key: string) => {
        if (key === 'app.nodeEnv') return 'development';
        return undefined;
      });
    });

    it('should not sanitize error message in production for 4xx errors', async () => {
      // Mock production environment
      (configService.get as jest.Mock).mockImplementation((key: string) => {
        if (key === 'app.nodeEnv') return 'production';
        return undefined;
      });

      const exception = new HttpException('Invalid input', HttpStatus.BAD_REQUEST);

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Invalid input',
        }),
      );

      // Reset mock
      (configService.get as jest.Mock).mockImplementation((key: string) => {
        if (key === 'app.nodeEnv') return 'development';
        return undefined;
      });
    });

    it('should include error details in development mode', async () => {
      // Development is already the default in beforeEach
      const exception = new HttpException(
        'Detailed error message',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'Detailed error message',
        }),
      );
    });

    it('should include error response object when available', async () => {
      const errorResponse = { field: 'email', error: 'Invalid format' };
      const exception = new HttpException(errorResponse, HttpStatus.BAD_REQUEST);

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          error: errorResponse,
        }),
      );
    });

    it('should handle non-Error exceptions', async () => {
      const exception = 'string exception';

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        }),
      );
    });

    it('should include timestamp in ISO format', async () => {
      const exception = new HttpException('Error', HttpStatus.BAD_REQUEST);

      await filter.catch(exception, mockArgumentsHost);

      const sentData = mockResponse.send.mock.calls[0][0] as { timestamp: string };
      expect(sentData.timestamp).toBeDefined();
      expect(new Date(sentData.timestamp).toISOString()).toBe(sentData.timestamp);
    });

    it('should include request path from request URL', async () => {
      mockRequest.url = '/users/123';
      const exception = new HttpException('Error', HttpStatus.NOT_FOUND);

      await filter.catch(exception, mockArgumentsHost);

      expect(mockResponse.send).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '/users/123',
        }),
      );
    });

    it('should handle undefined error response from HttpException', async () => {
      const exception = new HttpException('Simple message', HttpStatus.BAD_REQUEST);

      await filter.catch(exception, mockArgumentsHost);

      const sentData = mockResponse.send.mock.calls[0][0] as { error: unknown };
      expect(sentData.error).toBeUndefined();
    });
  });
});
