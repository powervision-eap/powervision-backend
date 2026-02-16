import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of, throwError, Observable } from 'rxjs';
import { LoggingInterceptor } from './logging.interceptor';

describe('LoggingInterceptor', () => {
  let interceptor: LoggingInterceptor;
  let mockExecutionContext: ExecutionContext;
  let mockCallHandler: CallHandler;
  let mockRequest: any;
  let mockResponse: any;

  beforeEach(() => {
    interceptor = new LoggingInterceptor();

    mockRequest = {
      method: 'GET',
      url: '/test',
    };

    mockResponse = {
      statusCode: 200,
    };

    mockExecutionContext = {
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue(mockRequest),
        getResponse: jest.fn().mockReturnValue(mockResponse),
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
      getArgs: jest.fn(),
      getArgByIndex: jest.fn(),
      switchToRpc: jest.fn(),
      switchToWs: jest.fn(),
      getType: jest.fn(),
    } as unknown as ExecutionContext;

    mockCallHandler = {
      handle: jest.fn(),
    };
  });

  describe('intercept', () => {
    it('should log method, url, statusCode, and timing on success', (done) => {
      const logSpy = jest.spyOn(interceptor['logger'], 'log');
      mockCallHandler.handle = jest.fn().mockReturnValue(of({ data: 'test' }));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe(() => {
        expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/test 200 - \d+ms/));
        done();
      });
    });

    it('should log error information on failure', (done) => {
      const errorSpy = jest.spyOn(interceptor['logger'], 'error');
      const error = { status: 404, message: 'Not Found' };
      mockCallHandler.handle = jest.fn().mockReturnValue(throwError(() => error));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
        error: () => {
          expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/test 404 - \d+ms/));
          done();
        },
      });
    });

    it('should log 500 for errors without status', (done) => {
      const errorSpy = jest.spyOn(interceptor['logger'], 'error');
      const error = new Error('Unknown error');
      mockCallHandler.handle = jest.fn().mockReturnValue(throwError(() => error));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
        error: () => {
          expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/test 500 - \d+ms/));
          done();
        },
      });
    });

    it('should measure accurate timing', (done) => {
      const logSpy = jest.spyOn(interceptor['logger'], 'log');

      // Create a delayed observable
      mockCallHandler.handle = jest.fn().mockReturnValue(
        new Observable((subscriber: any) => {
          setTimeout(() => {
            subscriber.next({ data: 'test' });
            subscriber.complete();
          }, 100);
        }),
      );

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe(() => {
        const logCall = logSpy.mock.calls[0][0];
        const timing = parseInt(logCall.match(/(\d+)ms/)?.[1] || '0');
        expect(timing).toBeGreaterThanOrEqual(90);
        done();
      });
    });

    it('should not log request/response bodies (PII protection)', (done) => {
      const logSpy = jest.spyOn(interceptor['logger'], 'log');
      mockRequest.body = { password: 'secret', email: 'user@example.com' };
      mockCallHandler.handle = jest.fn().mockReturnValue(of({ userId: '123', token: 'jwt-token' }));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe(() => {
        const logCall = logSpy.mock.calls[0][0];
        expect(logCall).not.toContain('secret');
        expect(logCall).not.toContain('user@example.com');
        expect(logCall).not.toContain('jwt-token');
        done();
      });
    });

    it('should handle POST request', (done) => {
      const logSpy = jest.spyOn(interceptor['logger'], 'log');
      mockRequest.method = 'POST';
      mockRequest.url = '/users';
      mockResponse.statusCode = 201;
      mockCallHandler.handle = jest.fn().mockReturnValue(of({ id: '123' }));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe(() => {
        expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/POST \/users 201 - \d+ms/));
        done();
      });
    });

    it('should handle different status codes', (done) => {
      const logSpy = jest.spyOn(interceptor['logger'], 'log');
      mockResponse.statusCode = 204;
      mockCallHandler.handle = jest.fn().mockReturnValue(of(null));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe(() => {
        expect(logSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/test 204 - \d+ms/));
        done();
      });
    });

    it('should handle errors with custom status codes', (done) => {
      const errorSpy = jest.spyOn(interceptor['logger'], 'error');
      const error = { status: 403, message: 'Forbidden' };
      mockCallHandler.handle = jest.fn().mockReturnValue(throwError(() => error));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe({
        error: () => {
          expect(errorSpy).toHaveBeenCalledWith(expect.stringMatching(/GET \/test 403 - \d+ms/));
          done();
        },
      });
    });
  });
});
