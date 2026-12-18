import type { Prisma } from '@prisma/client';
import { DEFAULT_CONFIGURATION } from '@shared/types';
import {
  assertDiscordNotificationPreferences,
  preserveDiscordOptIn,
} from '../events/discord-preferences';
import { notificationEvent } from '../events/notification-event';
import type { DiscordEvent } from '../../contracts/types';

describe('Discord respects host notification preferences and administrative visibility', () => {
  it('preserves existing enabled webhook consent when no account channel choice exists', async () => {
    preference
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ value: { channels: { discord: true } } });
    await expect(
      assertDiscordNotificationPreferences(
        database,
        7,
        event,
        ['node:read', 'system:read'],
        true,
      ),
    ).resolves.toBeUndefined();
    expect(tx.$executeRaw).toHaveBeenCalled();
  });
  it('never changes an explicit channel opt-out even when the webhook remains enabled', async () => {
    preference.mockResolvedValueOnce({
      value: { channels: { discord: false } },
    });
    await expect(
      assertDiscordNotificationPreferences(
        database,
        7,
        event,
        ['node:read', 'system:read'],
        true,
      ),
    ).rejects.toThrow('DISCORD_PREFERENCES_DISABLED');
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });
  const preference = jest.fn();
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([]),
    $executeRaw: jest.fn().mockResolvedValue(1),
    notificationPreference: { findUnique: preference },
    panelSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    systemConfiguration: { findUnique: jest.fn() },
  };
  const database = tx as unknown as Prisma.TransactionClient;
  const event: DiscordEvent = {
    key: 'system:incident-1:1',
    kind: 'system.alert',
    status: 'warning',
    occurredAt: new Date().toISOString(),
    notification: {
      audience: 'ADMIN',
      category: 'INFRASTRUCTURE',
      severity: 'warning',
      resourceType: 'NODE',
      resourceId: 'node-1',
      resourceName: 'Node One',
      eventKey: 'certificateExpiring',
    },
  };
  beforeEach(() => {
    jest.clearAllMocks();
    preference.mockResolvedValue({
      inherit: false,
      value: { channels: { discord: true } },
    });
    tx.systemConfiguration.findUnique.mockResolvedValue({
      value: { ...DEFAULT_CONFIGURATION.alerts, enabled: true },
    });
  });
  it('honors notification severity preferences without treating quiet hours as a webhook mute', async () => {
    preference.mockResolvedValueOnce({
      value: { channels: { discord: true }, severities: { warning: false } },
    });
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, [
        'node:read',
        'system:read',
      ]),
    ).rejects.toThrow('DISCORD_PREFERENCES_DISABLED');
    preference.mockResolvedValueOnce({
      value: {
        channels: { discord: true },
        quietHours: {
          enabled: true,
          start: '00:00',
          end: '00:00',
          days: [1, 2, 3, 4, 5, 6, 7],
          timeZone: 'UTC',
        },
      },
    });
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, [
        'node:read',
        'system:read',
      ]),
    ).resolves.toBeUndefined();
  });
  it('retains shared source deduplication and warning/recovery severity without exporting arbitrary payloads', () => {
    const content =
      'tyravex:system:v1:' +
      JSON.stringify({
        event: 'certificateExpiring',
        resourceId: 'node-1',
        resourceName: 'Node',
        severity: 'warning',
        password: 'NEVER_EXPORT_ME',
        sourceKey: 'certificateExpiring:node-1',
        incidentId: 'incident-1',
        revision: 1,
      });
    const first = notificationEvent({
      id: 1,
      userId: 7,
      content,
      createdAt: new Date(),
    })!;
    const second = notificationEvent({
      id: 2,
      userId: 8,
      content,
      createdAt: new Date(),
    })!;
    expect(first.key).toBe(second.key);
    expect(first.status).toBe('warning');
    expect(JSON.stringify(first)).not.toContain('NEVER_EXPORT_ME');
    const recovery = notificationEvent({
      id: 3,
      userId: 7,
      content: content
        .replace('"warning"', '"success"')
        .replace('"revision":1', '"revision":2'),
      createdAt: new Date(),
    })!;
    expect(recovery.status).toBe('success');
    expect(recovery.key).not.toBe(first.key);
  });
  it('does not broadcast a private diagnostic alert to other administrators', async () => {
    const content =
      'tyravex:system:v1:{"event":"SYSTEM_ALERT_TEST","severity":"info"}';
    expect(
      notificationEvent({ id: 1, content, createdAt: new Date() }),
    ).toBeNull();
    const test = notificationEvent({
      id: 1,
      userId: 7,
      content,
      createdAt: new Date(),
    })!;
    expect(test.recipientUserId).toBe(7);
    await expect(
      assertDiscordNotificationPreferences(database, 8, test, ['system:read']),
    ).rejects.toThrow('DISCORD_ACCESS_DENIED');
  });
  it('requires both relevant resource permission and the configured target audience', async () => {
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, ['system:read']),
    ).rejects.toThrow('DISCORD_ACCESS_DENIED');
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, ['node:read']),
    ).rejects.toThrow('DISCORD_ACCESS_DENIED');
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, [
        'node:read',
        'system:read',
      ]),
    ).resolves.toBeUndefined();
  });
  it('respects explicit account opt-out, muted categories and muted recovery', async () => {
    preference.mockResolvedValueOnce({
      value: { channels: { discord: false } },
    });
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, [
        'node:read',
        'system:read',
      ]),
    ).rejects.toThrow('DISCORD_PREFERENCES_DISABLED');
    preference.mockResolvedValueOnce({
      value: {
        channels: { discord: true },
        categories: { INFRASTRUCTURE: false },
      },
    });
    await expect(
      assertDiscordNotificationPreferences(database, 7, event, [
        'node:read',
        'system:read',
      ]),
    ).rejects.toThrow('DISCORD_PREFERENCES_DISABLED');
    preference.mockResolvedValueOnce({
      value: { channels: { discord: true }, showSuccess: false },
    });
    await expect(
      assertDiscordNotificationPreferences(
        database,
        7,
        {
          ...event,
          notification: { ...event.notification!, severity: 'success' },
        },
        ['node:read', 'system:read'],
      ),
    ).rejects.toThrow('DISCORD_PREFERENCES_DISABLED');
  });
  it("applies only this user's service override to service delivery", async () => {
    preference.mockImplementation(
      (input: { where: { userId_scopeKey: { scopeKey: string } } }) =>
        Promise.resolve(
          input.where.userId_scopeKey.scopeKey === 'account'
            ? { value: { channels: { discord: true } } }
            : { inherit: false, value: { channels: { discord: false } } },
        ),
    );
    await expect(
      assertDiscordNotificationPreferences(
        database,
        7,
        {
          key: 'job:1',
          kind: 'operation.failed',
          status: 'error',
          occurredAt: new Date().toISOString(),
          serviceId: 'service-1',
        },
        [],
      ),
    ).rejects.toThrow('DISCORD_PREFERENCES_DISABLED');
    expect(preference).toHaveBeenCalledWith({
      where: { userId_scopeKey: { userId: 7, scopeKey: 'service:service-1' } },
    });
  });
  it('stores consent under the account preference lock without overwriting an explicit channel choice', async () => {
    await preserveDiscordOptIn(database, 7);
    expect(tx.$queryRaw).toHaveBeenCalled();
    const calls = tx.$executeRaw.mock.calls as unknown as unknown[][];
    const query = calls[0][0] as string[];
    expect(query.join('')).toContain('ON CONFLICT');
    expect(query.join('')).toContain('WHERE NOT COALESCE');
  });
});
