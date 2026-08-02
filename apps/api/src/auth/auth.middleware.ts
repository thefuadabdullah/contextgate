import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { AuthService } from "./auth.service";

@Injectable()
export class JwtAuthMiddleware implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      cookies?: Record<string, string>;
      user?: { id: string; email: string; name: string };
    }>();

    const header = req.headers.authorization;
    const bearer = header?.startsWith("Bearer ")
      ? header.slice("Bearer ".length)
      : undefined;
    const token = bearer ?? req.cookies?.cg_token;
    if (!token) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Authentication required",
      });
    }

    const payload = await this.auth.verifyToken(token);
    const user = await this.auth.getUser(payload.sub);
    req.user = user;
    return true;
  }
}

@Injectable()
export class TenantMiddleware implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{
      params: Record<string, string>;
      headers: Record<string, string | undefined>;
      user?: { id: string; email: string; name: string };
      tenant?: unknown;
    }>();

    if (!req.user) {
      throw new UnauthorizedException({
        code: "UNAUTHORIZED",
        message: "Authentication required",
      });
    }

    const orgSlug =
      req.params.orgSlug ??
      req.headers["x-org-slug"] ??
      req.params.organizationId;
    const workspaceSlug =
      req.params.workspaceSlug ??
      req.headers["x-workspace-slug"] ??
      req.params.workspaceId;

    // Some routes resolve tenant later by resource id; allow through.
    if (!orgSlug || !workspaceSlug) {
      return true;
    }

    // If values look like cuid ids, skip slug resolution here.
    if (orgSlug.startsWith("cl") || workspaceSlug.startsWith("cl")) {
      return true;
    }

    req.tenant = await this.auth.resolveTenant({
      userId: req.user.id,
      orgSlug,
      workspaceSlug,
    });
    return true;
  }
}
