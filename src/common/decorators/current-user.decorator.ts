import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface JwtPayload {
  sub: string; // user ID
  email: string;
  role: string;
  roleId?: string | null;
  adminAccess?: boolean;
  cmsAccess?: boolean;
  mobileAccess?: boolean;
  permissionsVersion?: number;
  accountId?: string | null; // Company scoping for employee/POC users
  jti?: string; // session ID — ties the token to a specific UserSession row
  iat?: number;
  exp?: number;
}

/**
 * Extract the current authenticated user from the request
 * @example
 * async getProfile(@CurrentUser() user: JwtPayload) {
 *   return user;
 * }
 */
export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;

    return data ? user?.[data] : user;
  },
);
