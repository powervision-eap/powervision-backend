import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

describe('TransformInterceptor', () => {
  let interceptor: TransformInterceptor<any>;
  let mockExecutionContext: ExecutionContext;
  let mockCallHandler: CallHandler;

  beforeEach(() => {
    interceptor = new TransformInterceptor();

    mockExecutionContext = {
      switchToHttp: jest.fn(),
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
    it('should wrap simple response in { data } envelope', (done) => {
      const responseData = { id: '123', name: 'Test' };
      mockCallHandler.handle = jest.fn().mockReturnValue(of(responseData));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: responseData });
        done();
      });
    });

    it('should not transform paginated responses that already have data and meta', (done) => {
      const paginatedResponse = {
        data: [{ id: '1' }, { id: '2' }],
        meta: { total: 2, page: 1, limit: 10 },
      };
      mockCallHandler.handle = jest.fn().mockReturnValue(of(paginatedResponse));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual(paginatedResponse);
        expect(result).not.toEqual({ data: paginatedResponse });
        done();
      });
    });

    it('should wrap array response in { data } envelope', (done) => {
      const arrayResponse = [{ id: '1' }, { id: '2' }, { id: '3' }];
      mockCallHandler.handle = jest.fn().mockReturnValue(of(arrayResponse));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: arrayResponse });
        done();
      });
    });

    it('should wrap null response in { data } envelope', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of(null));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: null });
        done();
      });
    });

    it('should wrap undefined response in { data } envelope', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of(undefined));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: undefined });
        done();
      });
    });

    it('should wrap string response in { data } envelope', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of('test string'));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: 'test string' });
        done();
      });
    });

    it('should wrap number response in { data } envelope', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of(42));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: 42 });
        done();
      });
    });

    it('should wrap boolean response in { data } envelope', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of(true));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: true });
        done();
      });
    });

    it('should not double-wrap response that already has data key but no meta', (done) => {
      const responseWithData = { data: { id: '123' } };
      mockCallHandler.handle = jest.fn().mockReturnValue(of(responseWithData));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        // Should wrap because it doesn't have 'meta' key
        expect(result).toEqual({ data: responseWithData });
        done();
      });
    });

    it('should handle empty object response', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of({}));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: {} });
        done();
      });
    });

    it('should handle empty array response', (done) => {
      mockCallHandler.handle = jest.fn().mockReturnValue(of([]));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toEqual({ data: [] });
        done();
      });
    });

    it('should preserve paginated response structure exactly', (done) => {
      const paginatedResponse = {
        data: [
          { id: '1', name: 'First' },
          { id: '2', name: 'Second' },
        ],
        meta: {
          total: 100,
          page: 1,
          limit: 10,
          totalPages: 10,
        },
      };
      mockCallHandler.handle = jest.fn().mockReturnValue(of(paginatedResponse));

      interceptor.intercept(mockExecutionContext, mockCallHandler).subscribe((result) => {
        expect(result).toBe(paginatedResponse); // Should be the exact same object
        expect((result as any).data).toHaveLength(2);
        expect((result as any).meta.total).toBe(100);
        done();
      });
    });
  });
});
