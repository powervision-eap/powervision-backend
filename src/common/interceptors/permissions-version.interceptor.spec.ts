import { CallHandler, ExecutionContext } from '@nestjs/common';
import { of } from 'rxjs';
import { PermissionsVersionInterceptor } from './permissions-version.interceptor';

describe('PermissionsVersionInterceptor', () => {
  let interceptor: PermissionsVersionInterceptor;
  let mockDataSource: any;
  let mockRoleRepo: any;

  beforeEach(() => {
    mockRoleRepo = {
      findOne: jest.fn(),
    };
    mockDataSource = {
      getRepository: jest.fn().mockReturnValue(mockRoleRepo),
    };
    interceptor = new PermissionsVersionInterceptor(mockDataSource);
  });

  function createContext(user?: any): ExecutionContext {
    const mockResponse = {
      setHeader: jest.fn(),
      headersSent: false,
    };
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
        getResponse: () => mockResponse,
      }),
      getHandler: () => jest.fn(),
      getClass: () => ({}),
    } as unknown as ExecutionContext;
  }

  function createCallHandler(data: any = { ok: true }): CallHandler {
    return { handle: () => of(data) };
  }

  it('should pass through when no user on request', (done) => {
    const ctx = createContext(undefined);
    interceptor.intercept(ctx, createCallHandler()).subscribe((data) => {
      expect(data).toEqual({ ok: true });
      expect(mockDataSource.getRepository).not.toHaveBeenCalled();
      done();
    });
  });

  it('should pass through when user has no roleId', (done) => {
    const ctx = createContext({ permissionsVersion: 100 });
    interceptor.intercept(ctx, createCallHandler()).subscribe((data) => {
      expect(data).toEqual({ ok: true });
      expect(mockDataSource.getRepository).not.toHaveBeenCalled();
      done();
    });
  });

  it('should pass through when user has no permissionsVersion', (done) => {
    const ctx = createContext({ roleId: 'role-1' });
    interceptor.intercept(ctx, createCallHandler()).subscribe((data) => {
      expect(data).toEqual({ ok: true });
      expect(mockDataSource.getRepository).not.toHaveBeenCalled();
      done();
    });
  });

  it('should set X-Permissions-Version header when DB version is newer', (done) => {
    const jwtVersion = 1000;
    const dbVersion = new Date(2000);
    const ctx = createContext({ roleId: 'role-1', permissionsVersion: jwtVersion });
    mockRoleRepo.findOne.mockResolvedValue({ permissionsVersion: dbVersion });

    interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
      const response = ctx.switchToHttp().getResponse();
      expect(response.setHeader).toHaveBeenCalledWith('X-Permissions-Version', '2000');
      done();
    });
  });

  it('should NOT set header when DB version equals JWT version', (done) => {
    const version = 1000;
    const ctx = createContext({ roleId: 'role-1', permissionsVersion: version });
    mockRoleRepo.findOne.mockResolvedValue({ permissionsVersion: new Date(version) });

    interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
      const response = ctx.switchToHttp().getResponse();
      expect(response.setHeader).not.toHaveBeenCalled();
      done();
    });
  });

  it('should NOT set header when DB version is older', (done) => {
    const ctx = createContext({ roleId: 'role-1', permissionsVersion: 5000 });
    mockRoleRepo.findOne.mockResolvedValue({ permissionsVersion: new Date(1000) });

    interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
      const response = ctx.switchToHttp().getResponse();
      expect(response.setHeader).not.toHaveBeenCalled();
      done();
    });
  });

  it('should use cache on second call for same roleId', (done) => {
    const ctx = createContext({ roleId: 'role-1', permissionsVersion: 100 });
    mockRoleRepo.findOne.mockResolvedValue({ permissionsVersion: new Date(200) });

    interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
      // Second call — should use cache
      interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
        expect(mockRoleRepo.findOne).toHaveBeenCalledTimes(1); // Only 1 DB call
        done();
      });
    });
  });

  it('should return 0 and not set header when role not found in DB', (done) => {
    const ctx = createContext({ roleId: 'missing-role', permissionsVersion: 100 });
    mockRoleRepo.findOne.mockResolvedValue(null);

    interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
      const response = ctx.switchToHttp().getResponse();
      expect(response.setHeader).not.toHaveBeenCalled();
      done();
    });
  });

  it('should swallow DB errors and still return data', (done) => {
    const ctx = createContext({ roleId: 'role-1', permissionsVersion: 100 });
    mockRoleRepo.findOne.mockRejectedValue(new Error('DB down'));

    interceptor.intercept(ctx, createCallHandler('payload')).subscribe((data) => {
      expect(data).toBe('payload');
      done();
    });
  });

  it('should not set header when headersSent is true', (done) => {
    const ctx = createContext({ roleId: 'role-1', permissionsVersion: 100 });
    mockRoleRepo.findOne.mockResolvedValue({ permissionsVersion: new Date(200) });
    // Simulate headers already sent
    ctx.switchToHttp().getResponse().headersSent = true;

    interceptor.intercept(ctx, createCallHandler()).subscribe(() => {
      const response = ctx.switchToHttp().getResponse();
      expect(response.setHeader).not.toHaveBeenCalled();
      done();
    });
  });
});
