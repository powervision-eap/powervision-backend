import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AppCacheInterceptor } from './app-cache.interceptor';
import { NO_CACHE_KEY } from '../decorators/no-cache.decorator';

describe('AppCacheInterceptor', () => {
  let interceptor: AppCacheInterceptor;
  let reflector: Reflector;

  beforeEach(() => {
    reflector = new Reflector();
    // AppCacheInterceptor extends CacheInterceptor which needs these injected
    interceptor = Object.create(AppCacheInterceptor.prototype);
    (interceptor as any).reflector = reflector;
  });

  function createContext(handler = jest.fn()): ExecutionContext {
    return {
      getHandler: () => handler,
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ url: '/test', method: 'GET' }),
      }),
    } as unknown as ExecutionContext;
  }

  it('should return undefined (skip cache) when @NoCache() is set', () => {
    const handler = jest.fn();
    jest.spyOn(reflector, 'get').mockReturnValue(true);

    const result = (interceptor as any).trackBy(createContext(handler));

    expect(reflector.get).toHaveBeenCalledWith(NO_CACHE_KEY, handler);
    expect(result).toBeUndefined();
  });

  it('should delegate to super.trackBy when @NoCache() is not set', () => {
    jest.spyOn(reflector, 'get').mockReturnValue(false);
    // Mock the parent class's trackBy
    const superTrackBy = jest.fn().mockReturnValue('/test');
    Object.getPrototypeOf(Object.getPrototypeOf(interceptor)).trackBy = superTrackBy;

    const ctx = createContext();
    const result = (interceptor as any).trackBy(ctx);

    expect(result).toBe('/test');
  });
});
