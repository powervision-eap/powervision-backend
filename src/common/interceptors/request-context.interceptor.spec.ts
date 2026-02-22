import { ExecutionContext, CallHandler } from '@nestjs/common';
import { of } from 'rxjs';
import { ClsService } from 'nestjs-cls';
import { RequestContextInterceptor } from './request-context.interceptor';
import { AppClsStore } from '@/common/cls';

describe('RequestContextInterceptor', () => {
  let interceptor: RequestContextInterceptor;
  let mockCls: jest.Mocked<ClsService<AppClsStore>>;

  beforeEach(() => {
    mockCls = {
      set: jest.fn(),
      get: jest.fn(),
    } as unknown as jest.Mocked<ClsService<AppClsStore>>;

    interceptor = new RequestContextInterceptor(mockCls);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  function buildContext(headers: Record<string, string | undefined>, ip: string): ExecutionContext {
    const request = { headers, ip };
    return {
      getType: () => 'http',
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;
  }

  function buildNextHandler(): CallHandler {
    return { handle: jest.fn().mockReturnValue(of('result')) };
  }

  it('should set ipAddress from X-Forwarded-For first entry', () => {
    const ctx = buildContext(
      { 'x-forwarded-for': '203.0.113.1, 10.0.0.1', 'user-agent': 'Mozilla/5.0' },
      '10.0.0.5',
    );
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '203.0.113.1');
  });

  it('should fall back to request.ip when X-Forwarded-For is absent', () => {
    const ctx = buildContext({ 'user-agent': 'Mozilla/5.0' }, '192.168.1.1');
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '192.168.1.1');
  });

  it('should fall back to request.ip when X-Forwarded-For is empty string', () => {
    const ctx = buildContext({ 'x-forwarded-for': '', 'user-agent': 'Test/1.0' }, '172.16.0.1');
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '172.16.0.1');
  });

  it('should fall back to request.ip when X-Forwarded-For is whitespace only', () => {
    const ctx = buildContext({ 'x-forwarded-for': '   ', 'user-agent': 'Test/1.0' }, '10.1.2.3');
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '10.1.2.3');
  });

  it('should set userAgent from user-agent header', () => {
    const ctx = buildContext(
      { 'user-agent': 'CustomAgent/2.0', 'x-forwarded-for': '1.2.3.4' },
      '10.0.0.1',
    );
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('userAgent', 'CustomAgent/2.0');
  });

  it('should set userAgent to undefined when user-agent header is missing', () => {
    const ctx = buildContext({}, '10.0.0.1');
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('userAgent', undefined);
  });

  it('should call next.handle() and pass through the observable', (done) => {
    const ctx = buildContext({ 'x-forwarded-for': '5.6.7.8' }, '10.0.0.1');
    const next = buildNextHandler();

    const result$ = interceptor.intercept(ctx, next);

    expect(next.handle).toHaveBeenCalled();
    result$.subscribe({
      next: (val) => expect(val).toBe('result'),
      complete: done,
    });
  });

  it('should skip CLS writes for non-http contexts', () => {
    const ctx = {
      getType: () => 'rpc',
      switchToHttp: jest.fn(),
    } as unknown as ExecutionContext;
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).not.toHaveBeenCalled();
    expect(ctx.switchToHttp).not.toHaveBeenCalled();
  });

  it('should trim whitespace from X-Forwarded-For first entry', () => {
    const ctx = buildContext({ 'x-forwarded-for': '  99.88.77.66 , 10.0.0.1' }, '10.0.0.5');
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '99.88.77.66');
  });

  it('should handle X-Forwarded-For with a single IP (no comma)', () => {
    const ctx = buildContext({ 'x-forwarded-for': '8.8.8.8' }, '10.0.0.5');
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '8.8.8.8');
  });

  it('should handle x-forwarded-for as an array — picks first entry', () => {
    // Covers line 28: Array.isArray(xffHeader) === true branch
    // NestJS can pass multi-value headers as string[]
    const request = {
      headers: { 'x-forwarded-for': ['11.22.33.44', '10.0.0.1'] as string[] },
      ip: '10.0.0.5',
    };
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('ipAddress', '11.22.33.44');
  });

  it('should handle user-agent as an array — picks first entry', () => {
    // Covers line 32: Array.isArray(uaHeader) === true branch
    const request = {
      headers: { 'user-agent': ['ArrayAgent/1.0', 'ArrayAgent/2.0'] as string[] },
      ip: '10.0.0.1',
    };
    const ctx = {
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    const next = buildNextHandler();

    interceptor.intercept(ctx, next);

    expect(mockCls.set).toHaveBeenCalledWith('userAgent', 'ArrayAgent/1.0');
  });
});
