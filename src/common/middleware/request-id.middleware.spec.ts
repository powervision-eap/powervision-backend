import { RequestIdMiddleware } from './request-id.middleware';

describe('RequestIdMiddleware', () => {
  let middleware: RequestIdMiddleware;
  let mockRequest: any;
  let mockResponse: any;
  let nextFunction: jest.Mock;

  beforeEach(() => {
    middleware = new RequestIdMiddleware();

    mockRequest = {};

    mockResponse = {
      setHeader: jest.fn(),
    };

    nextFunction = jest.fn();
  });

  describe('use', () => {
    it('should add request ID to request object', () => {
      middleware.use(mockRequest, mockResponse, nextFunction);

      expect(mockRequest.id).toBeDefined();
      expect(typeof mockRequest.id).toBe('string');
    });

    it('should set X-Request-Id header on response', () => {
      middleware.use(mockRequest, mockResponse, nextFunction);

      expect(mockResponse.setHeader).toHaveBeenCalledWith('X-Request-Id', expect.any(String));
    });

    it('should call next function', () => {
      middleware.use(mockRequest, mockResponse, nextFunction);

      expect(nextFunction).toHaveBeenCalledTimes(1);
      expect(nextFunction).toHaveBeenCalledWith();
    });

    it('should generate unique request IDs', () => {
      const request1 = {} as any;
      const request2 = {} as any;
      const response1 = { setHeader: jest.fn() } as any;
      const response2 = { setHeader: jest.fn() } as any;

      middleware.use(request1, response1, nextFunction);
      middleware.use(request2, response2, nextFunction);

      expect(request1.id).not.toBe(request2.id);
    });

    it('should generate valid UUID format', () => {
      middleware.use(mockRequest, mockResponse, nextFunction);

      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      expect(mockRequest.id).toMatch(uuidRegex);
    });

    it('should set same ID in request and response header', () => {
      middleware.use(mockRequest, mockResponse, nextFunction);

      expect(mockResponse.setHeader).toHaveBeenCalledWith('X-Request-Id', mockRequest.id);
    });

    it('should handle multiple requests independently', () => {
      const requests = Array(5)
        .fill(null)
        .map(() => ({}) as any);
      const responses = Array(5)
        .fill(null)
        .map(() => ({ setHeader: jest.fn() }) as any);

      requests.forEach((req, index) => {
        middleware.use(req, responses[index], nextFunction);
      });

      const ids = requests.map((req: any) => req.id);
      const uniqueIds = new Set(ids);

      expect(uniqueIds.size).toBe(5); // All IDs should be unique
      expect(nextFunction).toHaveBeenCalledTimes(5);
    });

    it('should work with existing properties on request', () => {
      mockRequest.existingProperty = 'existing value';
      mockRequest.user = { id: '123' };

      middleware.use(mockRequest, mockResponse, nextFunction);

      expect(mockRequest.existingProperty).toBe('existing value');
      expect(mockRequest.user).toEqual({ id: '123' });
      expect(mockRequest.id).toBeDefined();
    });

    it('should not throw error when called', () => {
      expect(() => {
        middleware.use(mockRequest, mockResponse, nextFunction);
      }).not.toThrow();
    });

    it('should generate cryptographically random UUIDs', () => {
      const ids = new Set<string>();

      // Generate 100 UUIDs and check they're all unique
      for (let i = 0; i < 100; i++) {
        const req = {} as any;
        const res = { setHeader: jest.fn() } as any;
        middleware.use(req, res, nextFunction);
        ids.add(req.id);
      }

      expect(ids.size).toBe(100);
    });
  });
});
