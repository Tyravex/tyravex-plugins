import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { DiscordNotificationsController } from '../discord-notifications.controller';
import { DiscordNotificationsService } from '../discord-notifications.service';
describe('Discord HTTP authentication boundary', () => {
  let app: INestApplication<import('node:http').Server>;
  const service = {
    availability: jest.fn(),
    state: jest.fn(),
    save: jest.fn(),
    remove: jest.fn(),
    test: jest.fn(),
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DiscordNotificationsController],
      providers: [{ provide: DiscordNotificationsService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(ctx: ExecutionContext) {
          const req = ctx
            .switchToHttp()
            .getRequest<import('express').Request & { user: unknown }>();
          if (req.headers['x-fixture-auth'] !== 'yes')
            throw new UnauthorizedException();
          req.user = { id: 42 };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication();
    await app.init();
  });
  beforeEach(() => {
    jest.clearAllMocks();
    for (const method of Object.values(service))
      method.mockResolvedValue({ available: true });
  });
  afterAll(async () => {
    await app?.close();
  });
  it.each([
    ['get', ''],
    ['get', '/availability'],
    ['post', '/connections'],
    ['patch', '/connections/example'],
    ['delete', '/connections/example'],
    ['post', '/connections/example/test'],
  ] as const)('requires a JWT on %s %s', async (method, path) => {
    await request(app.getHttpServer())
      [method]('/plugins/discord-notifications' + path)
      .expect(401);
    for (const action of Object.values(service))
      expect(action).not.toHaveBeenCalled();
  });
  it('uses the authenticated actor and forwards input for strict service validation', async () => {
    await request(app.getHttpServer())
      .post('/plugins/discord-notifications/connections')
      .set('x-fixture-auth', 'yes')
      .send({ userId: 999 })
      .expect(201);
    expect(service.save).toHaveBeenCalledWith(42, { userId: 999 });
  });
  it('never caches account-specific responses', async () => {
    const response = await request(app.getHttpServer())
      .get('/plugins/discord-notifications?scope=personal&page=2')
      .set('x-fixture-auth', 'yes')
      .expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(service.state).toHaveBeenCalledWith(42, 'personal', '2');
  });
});
