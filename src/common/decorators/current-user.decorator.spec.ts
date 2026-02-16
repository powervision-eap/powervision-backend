import { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { CurrentUser, JwtPayload } from './current-user.decorator';

// Extract the factory function from createParamDecorator
// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
function getParamDecoratorFactory(decorator: Function) {
  class TestClass {
    public test(@decorator() _value: any) {}
  }
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, TestClass, 'test');
  return args[Object.keys(args)[0]].factory;
}

describe('CurrentUser Decorator', () => {
  let factory: (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => any;
  let mockExecutionContext: ExecutionContext;
  let mockRequest: any;

  beforeEach(() => {
    factory = getParamDecoratorFactory(CurrentUser);

    mockRequest = {
      user: {
        sub: 'user-123',
        email: 'test@example.com',
        role: 'admin',
        roleId: 'role-456',
        iat: 1234567890,
        exp: 9876543210,
      } as JwtPayload,
    };

    mockExecutionContext = {
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue(mockRequest),
      }),
    } as any;
  });

  it('should be defined', () => {
    expect(CurrentUser).toBeDefined();
  });

  it('should return full user when no data key is specified', () => {
    const result = factory(undefined, mockExecutionContext);

    expect(result).toEqual(mockRequest.user);
    expect(result.sub).toBe('user-123');
    expect(result.email).toBe('test@example.com');
    expect(result.role).toBe('admin');
  });

  it('should return specific property when data key is provided', () => {
    expect(factory('sub', mockExecutionContext)).toBe('user-123');
    expect(factory('email', mockExecutionContext)).toBe('test@example.com');
    expect(factory('role', mockExecutionContext)).toBe('admin');
    expect(factory('roleId', mockExecutionContext)).toBe('role-456');
  });

  it('should return undefined when user is not present and data is specified', () => {
    mockRequest.user = undefined;

    const result = factory('email', mockExecutionContext);
    expect(result).toBeUndefined();
  });

  it('should return undefined when user is not present and no data specified', () => {
    mockRequest.user = undefined;

    const result = factory(undefined, mockExecutionContext);
    expect(result).toBeUndefined();
  });

  it('should handle null user gracefully', () => {
    mockRequest.user = null;

    const result = factory(undefined, mockExecutionContext);
    expect(result).toBeNull();
  });

  it('should return null for nullable property', () => {
    mockRequest.user = {
      sub: 'user-123',
      email: 'test@example.com',
      role: 'consultant',
      roleId: null,
    } as JwtPayload;

    const result = factory('roleId', mockExecutionContext);
    expect(result).toBeNull();
  });
});
