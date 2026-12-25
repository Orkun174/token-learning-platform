import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { CookieOptions, Request, Response } from 'express';
import { AuthService } from './auth.service';
import type { AuthSession, LoginRequestDto } from './auth.service';
import { GithubOAuth } from './github-oauth';

/** Ties the sign-in to the browser that started it, so nobody can finish it elsewhere. */
export const STATE_COOKIE = 'tlp_oauth_state';
const STATE_COOKIE_MAX_AGE_MS = 10 * 60 * 1000;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly githubOAuth: GithubOAuth,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() body: LoginRequestDto): Promise<AuthSession> {
    return this.authService.login(body);
  }

  /** #218: opens the GitHub sign-in page. */
  @Get('github/start')
  startGithub(@Res() response: Response): void {
    const { url, state } = this.githubOAuth.start();
    if (state) {
      response.cookie(STATE_COOKIE, state, {
        ...this.cookieOptions(),
        maxAge: STATE_COOKIE_MAX_AGE_MS,
      });
    }
    response.setHeader('Cache-Control', 'no-store');
    response.redirect(HttpStatus.FOUND, url);
  }

  /** #218: the web page sends the code from GitHub and gets the same session as `login`. */
  @Post('github/callback')
  @HttpCode(HttpStatus.OK)
  async finishGithub(
    @Body() body: unknown,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSession> {
    const expectedState = readCookie(request.headers.cookie, STATE_COOKIE);
    // One attempt per sign-in, whatever the result is.
    response.clearCookie(STATE_COOKIE, this.cookieOptions());
    const token = await this.githubOAuth.exchangeCode(body, expectedState);
    return this.authService.login({ provider: 'github', token });
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.githubOAuth.secureCookies,
      path: '/api/auth/github',
    };
  }
}

function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  return header
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}
