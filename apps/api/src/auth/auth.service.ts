import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import {
  OrganizationRole,
  capabilitiesForRole,
  type OrganizationRole as Role,
  type TenantContext,
} from "@contextgate/shared";
import { loadEnv } from "@contextgate/config";
import { PrismaService } from "../prisma/prisma.module";
import { AuditService } from "../audit/audit.service";

export type SessionPayload = {
  sub: string;
  email: string;
  name: string;
};

@Injectable()
export class AuthService {
  private readonly secret: Uint8Array;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {
    const env = loadEnv(process.env);
    this.secret = new TextEncoder().encode(env.AUTH_SECRET);
  }

  async signup(input: { email: string; password: string; name: string }) {
    const existing = await this.prisma.client.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    if (existing) {
      throw new ForbiddenException({
        code: "EMAIL_EXISTS",
        message: "An account with this email already exists",
      });
    }
    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await this.prisma.client.user.create({
      data: {
        email: input.email.toLowerCase(),
        name: input.name,
        passwordHash,
      },
    });
    const token = await this.signToken(user);
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name },
    };
  }

  async login(input: { email: string; password: string }) {
    const user = await this.prisma.client.user.findUnique({
      where: { email: input.email.toLowerCase() },
    });
    if (!user) {
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    }
    const ok = await bcrypt.compare(input.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException({
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password",
      });
    }
    const token = await this.signToken(user);
    return {
      token,
      user: { id: user.id, email: user.email, name: user.name },
    };
  }

  async verifyToken(token: string): Promise<SessionPayload> {
    try {
      const { payload } = await jwtVerify(token, this.secret);
      return {
        sub: String(payload.sub),
        email: String(payload.email),
        name: String(payload.name),
      };
    } catch {
      throw new UnauthorizedException({
        code: "INVALID_TOKEN",
        message: "Session expired or invalid",
      });
    }
  }

  async resolveTenant(input: {
    userId: string;
    orgSlug: string;
    workspaceSlug: string;
  }): Promise<TenantContext> {
    const org = await this.prisma.client.organization.findUnique({
      where: { slug: input.orgSlug },
    });
    if (!org) {
      throw new NotFoundException({
        code: "ORG_NOT_FOUND",
        message: "Organization not found",
      });
    }

    const membership = await this.prisma.client.organizationMembership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: org.id,
          userId: input.userId,
        },
      },
      include: { user: true },
    });
    if (!membership) {
      throw new ForbiddenException({
        code: "NOT_A_MEMBER",
        message: "You are not a member of this organization",
      });
    }

    const workspace = await this.prisma.client.workspace.findUnique({
      where: {
        organizationId_slug: {
          organizationId: org.id,
          slug: input.workspaceSlug,
        },
      },
    });
    if (!workspace) {
      throw new NotFoundException({
        code: "WORKSPACE_NOT_FOUND",
        message: "Workspace not found",
      });
    }

    const role = membership.role as Role;
    if (!Object.values(OrganizationRole).includes(role)) {
      throw new ForbiddenException({
        code: "INVALID_ROLE",
        message: "Membership role is invalid",
      });
    }

    return {
      user: {
        id: membership.user.id,
        email: membership.user.email,
        name: membership.user.name,
      },
      organizationId: org.id,
      organizationSlug: org.slug,
      organizationName: org.name,
      workspaceId: workspace.id,
      workspaceSlug: workspace.slug,
      workspaceName: workspace.name,
      role,
      capabilities: capabilitiesForRole(role),
    };
  }

  async listMemberships(userId: string) {
    return this.prisma.client.organizationMembership.findMany({
      where: { userId },
      include: {
        organization: {
          include: { workspaces: { orderBy: { name: "asc" } } },
        },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  async getUser(userId: string) {
    const user = await this.prisma.client.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException({
        code: "USER_NOT_FOUND",
        message: "User not found",
      });
    }
    return { id: user.id, email: user.email, name: user.name };
  }

  private async signToken(user: {
    id: string;
    email: string;
    name: string;
  }): Promise<string> {
    return new SignJWT({ email: user.email, name: user.name })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime("7d")
      .sign(this.secret);
  }
}
