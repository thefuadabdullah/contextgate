import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { AuthService } from "./auth.service";
import { JwtAuthMiddleware } from "./auth.middleware";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("signup")
  async signup(
    @Body() body: { email: string; password: string; name: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.signup(body);
    this.setCookie(res, result.token);
    return result;
  }

  @Post("login")
  async login(
    @Body() body: { email: string; password: string },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body);
    this.setCookie(res, result.token);
    return result;
  }

  @Post("logout")
  logout(@Res({ passthrough: true }) res: Response) {
    res.clearCookie("cg_token");
    return { ok: true };
  }

  @Get("me")
  @UseGuards(JwtAuthMiddleware)
  async me(@Req() req: Request & { user: { id: string } }) {
    const user = await this.auth.getUser(req.user.id);
    const memberships = await this.auth.listMemberships(user.id);
    return {
      user,
      memberships: memberships.map((m) => ({
        role: m.role,
        organization: {
          id: m.organization.id,
          name: m.organization.name,
          slug: m.organization.slug,
          workspaces: m.organization.workspaces.map((w) => ({
            id: w.id,
            name: w.name,
            slug: w.slug,
          })),
        },
      })),
    };
  }

  private setCookie(res: Response, token: string) {
    res.cookie("cg_token", token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }
}
