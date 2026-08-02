import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  createParamDecorator,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Capability, TenantContext } from "@contextgate/shared";
import { hasCapability } from "@contextgate/shared";

export const CAPABILITIES_KEY = "capabilities";
export const RequireCapabilities = (...capabilities: Capability[]) =>
  SetMetadata(CAPABILITIES_KEY, capabilities);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<{ user?: TenantContext["user"] }>();
    return req.user;
  },
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const req = ctx.switchToHttp().getRequest<{ tenant?: TenantContext }>();
    return req.tenant;
  },
);

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ user?: unknown }>();
    if (!req.user) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Authentication required",
      });
    }
    return true;
  }
}

@Injectable()
export class CapabilitiesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Capability[]>(
      CAPABILITIES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<{ tenant?: TenantContext }>();
    const tenant = req.tenant;
    if (!tenant) {
      throw new ForbiddenException({
        code: "TENANT_REQUIRED",
        message: "Organization/workspace context required",
      });
    }

    const ok = required.every((cap) => hasCapability(tenant.role, cap));
    if (!ok) {
      throw new ForbiddenException({
        code: "INSUFFICIENT_CAPABILITY",
        message: `Missing required capability: ${required.join(", ")}`,
      });
    }
    return true;
  }
}
