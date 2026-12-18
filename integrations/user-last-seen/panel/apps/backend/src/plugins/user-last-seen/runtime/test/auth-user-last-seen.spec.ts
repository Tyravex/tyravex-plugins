import { Logger, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { JwtService } from '@nestjs/jwt';
import { type UserDTO } from '@shared/types';
import {
  USER_LAST_SEEN_PERMISSION,
  USER_LAST_SEEN_PLUGIN_ID,
} from '@/plugins/user-last-seen/contracts';
import type { PrismaService } from '@/prisma/prisma.service';
import type { NotificationsGateway } from '@/modules/notifications/notifications.gateway';
import { PluginRuntimeService } from '@/modules/plugins/sdk/plugin-runtime.service';
import { backendPlugin } from '@/plugins/user-last-seen/entry';
import { AuthService } from '@/modules/auth/auth.service';
import { AuthController } from '@/modules/auth/auth.controller';
import { MfaLoginController } from '@/modules/auth/security/mfa.controller';
import type { MfaService } from '@/modules/auth/security/mfa.service';
import { JwtStrategy } from '@/modules/auth/strategies/jwt.strategy';

describe('successful login recording for User Last Seen', () => {
  const previousRefreshSecret = process.env.JWT_REFRESH_SECRET;
  const previousAccessSecret = process.env.JWT_SECRET;
  const actor: UserDTO = {
    id: 21,
    username: 'login-test',
    email: 'login@example.invalid',
    roles: [],
    permissions: [],
    createdAt: new Date('2026-01-01'),
  };
  let auth: AuthService;
  let createSession: jest.Mock;
  let updateSession: jest.Mock;
  let record: jest.Mock;
  let sign: jest.Mock;
  let warn: jest.SpyInstance;

  beforeEach(() => {
    process.env.JWT_REFRESH_SECRET = 'test-only-last-seen-refresh-secret';
    process.env.JWT_SECRET = 'test-only-last-seen-access-secret';
    createSession = jest.fn().mockResolvedValue({
      id: 'login-session',
      userId: actor.id,
      revokedAt: null,
      expiresAt: new Date(Date.now() + 3600000),
    });
    updateSession = jest.fn().mockResolvedValue({});
    record = jest.fn().mockResolvedValue(undefined);
    sign = jest.fn().mockReturnValue('test-token');
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    auth = new AuthService(
      {
        session: {
          create: createSession,
          update: updateSession,
          findUnique: jest.fn().mockResolvedValue({
            id: 'login-session',
            userId: actor.id,
            revokedAt: null,
            expiresAt: new Date(Date.now() + 3600000),
          }),
        },
        user: { findUnique: jest.fn().mockResolvedValue({ isActive: true }) },
      } as unknown as PrismaService,
      {
        sign,
        verify: jest.fn().mockReturnValue({
          sub: actor.id,
          sid: 'login-session',
          tokenType: 'refresh',
        }),
      } as unknown as JwtService,
      { disconnectSession: jest.fn() } as unknown as NotificationsGateway,
      undefined,
      undefined,
      new PluginRuntimeService({} as PrismaService, [
        { ...backendPlugin, hooks: () => ({ loginSuccess: record }) },
      ]),
    );
  });

  afterEach(() => warn.mockRestore());
  afterAll(() => {
    if (previousRefreshSecret === undefined)
      delete process.env.JWT_REFRESH_SECRET;
    else process.env.JWT_REFRESH_SECRET = previousRefreshSecret;
    if (previousAccessSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousAccessSecret;
  });

  it('records once only after the session and both tokens have been issued', async () => {
    await auth.login(actor);
    expect(record).toHaveBeenCalledTimes(1);
    expect(record).toHaveBeenCalledWith(actor.id, expect.any(Date));
    expect(record.mock.invocationCallOrder[0]).toBeGreaterThan(
      sign.mock.invocationCallOrder[1],
    );
  });

  it('does not record a login if token issuance fails', async () => {
    sign.mockImplementationOnce(() => {
      throw new Error('test token failure');
    });
    await expect(auth.login(actor)).rejects.toThrow('test token failure');
    expect(record).not.toHaveBeenCalled();
  });

  it('keeps authentication successful if the optional plugin fails', async () => {
    record.mockRejectedValue(new Error('private database details'));
    await expect(auth.login(actor)).resolves.toMatchObject({
      access_token: 'test-token',
    });
    expect(warn).toHaveBeenCalledWith({
      event: 'optional_plugin_hook_unavailable',
      pluginId: USER_LAST_SEEN_PLUGIN_ID,
      hook: 'login',
      code: 'PLUGIN_HOOK_FAILED',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toContain(
      'private database details',
    );
  });

  it('does not treat a token refresh as a new login', async () => {
    await auth.refreshToken('existing-refresh-token');
    expect(sign).toHaveBeenCalledTimes(1);
    expect(record).not.toHaveBeenCalled();
  });

  it('does not record invalid password attempts', async () => {
    jest.spyOn(auth, 'validateUser').mockResolvedValue(null);
    const controller = new AuthController(auth);
    await expect(
      controller.login(
        { usernameOrEmail: actor.username, password: 'wrong-password' },
        { cookie: jest.fn() } as unknown as Response,
      ),
    ).rejects.toThrow(UnauthorizedException);
    expect(createSession).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('does not record a password-only success while MFA is pending', async () => {
    jest.spyOn(auth, 'validateUser').mockResolvedValue(actor);
    const challenge = { mfaRequired: true, challengeToken: 'test-challenge' };
    const controller = new AuthController(auth, undefined, {
      beginLogin: jest.fn().mockResolvedValue(challenge),
    } as unknown as MfaService);
    await expect(
      controller.login(
        { usernameOrEmail: actor.username, password: 'valid-test-password' },
        { cookie: jest.fn() } as unknown as Response,
      ),
    ).resolves.toEqual(challenge);
    expect(createSession).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('records after MFA verification and after the refresh token has been bound', async () => {
    jest.spyOn(auth, 'authenticatedUser').mockResolvedValue(actor);
    const controller = new MfaLoginController(
      {
        completeLogin: jest.fn().mockResolvedValue(actor.id),
      } as unknown as MfaService,
      auth,
    );
    const response = { cookie: jest.fn() } as unknown as Response;
    await expect(
      controller.login(
        { challengeToken: 'test-challenge', code: '123456' },
        { ip: '127.0.0.1', get: () => 'test-client' } as unknown as Request,
        response,
      ),
    ).resolves.toEqual({ success: true });
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.invocationCallOrder[0]).toBeGreaterThan(
      updateSession.mock.invocationCallOrder[0],
    );
  });

  it('does not record a failed MFA challenge', async () => {
    const controller = new MfaLoginController(
      {
        completeLogin: jest.fn().mockRejectedValue(new UnauthorizedException()),
      } as unknown as MfaService,
      auth,
    );
    await expect(
      controller.login(
        { challengeToken: 'invalid-test-challenge', code: '000000' },
        {} as Request,
        { cookie: jest.fn() } as unknown as Response,
      ),
    ).rejects.toThrow(UnauthorizedException);
    expect(record).not.toHaveBeenCalled();
    expect(createSession).not.toHaveBeenCalled();
  });

  it('suspends the plugin grant immediately in JWT requests and account DTOs', async () => {
    const storedPermissions = [
      { name: 'user:read' },
      { name: USER_LAST_SEEN_PERMISSION },
    ];
    const findMany = jest
      .fn()
      .mockResolvedValueOnce([{ id: USER_LAST_SEEN_PLUGIN_ID }])
      .mockResolvedValue([]);
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({
          ...actor,
          isActive: true,
          roles: [{ role: { name: 'Staff', permissions: storedPermissions } }],
        }),
      },
      session: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'login-session',
          userId: actor.id,
          revokedAt: null,
          expiresAt: new Date(Date.now() + 3600000),
        }),
      },
      plugin: { findMany },
    } as unknown as PrismaService;
    const strategy = new JwtStrategy(prisma);
    const payload = {
      sub: actor.id,
      sid: 'login-session',
      tokenType: 'access' as const,
    };
    expect((await strategy.validate(payload)).permissions).toContain(
      USER_LAST_SEEN_PERMISSION,
    );
    expect((await strategy.validate(payload)).permissions).toEqual([
      'user:read',
    ]);
    const accountAuth = new AuthService(
      prisma,
      {} as JwtService,
      {} as NotificationsGateway,
    );
    expect((await accountAuth.authenticatedUser(actor.id)).permissions).toEqual(
      ['user:read'],
    );
    expect(storedPermissions.map((permission) => permission.name)).toContain(
      USER_LAST_SEEN_PERMISSION,
    );
  });
});
