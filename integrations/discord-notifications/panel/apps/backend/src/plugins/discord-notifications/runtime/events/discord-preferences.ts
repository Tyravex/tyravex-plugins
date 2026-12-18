import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  canReadNotificationMetadata,
  DEFAULT_CONFIGURATION,
  normalizeNotificationMetadata,
  normalizeNotificationPreferences,
  notificationEventEnabled,
  notificationChannelEnabled,
  mergeNotificationPreferences,
  upgradeConfiguration,
  defaultAlertManagement,
  alertRecipientDecision,
  alertChannelPolicy,
  activeMaintenance,
  type AlertSettings,
  type NotificationPreferencePatch,
} from '@shared/types';
import type { DiscordEvent } from '../../contracts/types';
import { randomUUID } from 'node:crypto';

/** Enabling a webhook is explicit consent unless the account has explicitly disabled this channel. */
export async function preserveDiscordOptIn(
  tx: Prisma.TransactionClient,
  userId: number,
  scopeKey: 'account' | 'administrative' = 'account',
) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(847202, ${userId})::text`;
  await tx.$executeRaw`INSERT INTO "NotificationPreference" (id,"userId","scopeKey",value,inherit,version,"updatedAt")
    VALUES (${`discord-optin-${randomUUID()}`},${userId},${scopeKey},'{"channels":{"discord":true}}'::jsonb,false,1,CURRENT_TIMESTAMP)
    ON CONFLICT ("userId","scopeKey") DO UPDATE SET
    value=jsonb_set("NotificationPreference".value,'{channels}',COALESCE("NotificationPreference".value->'channels','{}'::jsonb)||'{"discord":true}'::jsonb,true),
    version="NotificationPreference".version+1,"updatedAt"=CURRENT_TIMESTAMP
    WHERE NOT COALESCE(("NotificationPreference".value->'channels') ? 'discord', false)`;
}

/** Host-owned preferences and current permissions apply at enqueue AND immediately before delivery. */
export async function assertDiscordNotificationPreferences(
  tx: Prisma.TransactionClient,
  userId: number,
  event: DiscordEvent,
  permissions: readonly string[],
  enabledConnection = false,
) {
  const metadata = event.notification
    ? normalizeNotificationMetadata(event.notification)
    : normalizeNotificationMetadata({
        audience: event.kind === 'system.alert' ? 'ADMIN' : 'PERSONAL',
        category: event.kind.startsWith('backup.')
          ? 'BACKUP'
          : event.kind === 'system.alert'
            ? 'GENERAL'
            : 'SERVICE',
        severity: event.status,
      });
  if (!canReadNotificationMetadata(metadata, permissions))
    throw new ForbiddenException('DISCORD_ACCESS_DENIED');
  if (event.recipientUserId !== undefined && event.recipientUserId !== userId)
    throw new ForbiddenException('DISCORD_ACCESS_DENIED');
  let alertSettings: AlertSettings | null = null;
  if (
    event.kind === 'system.alert' &&
    metadata.eventKey !== 'SYSTEM_ALERT_TEST'
  ) {
    const stored = await tx.systemConfiguration.findUnique({
      where: { section: 'alerts' },
      select: { value: true },
    });
    const config = upgradeConfiguration(
      'alerts',
      stored?.value ?? DEFAULT_CONFIGURATION.alerts,
    );
    alertSettings = config;
    if (
      !config.enabled ||
      (!config.management &&
        !(config.recipientPermissions ?? ['system:read']).some((permission) =>
          permissions.includes(permission),
        ))
    )
      throw new ForbiddenException('DISCORD_ACCESS_DENIED');
    if (config.management) {
      const management = config.management;
      const owner = await tx.user.findUnique({
        where: { id: userId },
        select: { isActive: true, roles: { select: { roleId: true } } },
      });
      const rule = config.management.rules.find(
        (item) => item.event === metadata.eventKey,
      );
      const recipientRules = [rule];
      if (event.incidentId) {
        const incident = await tx.systemAlertIncident.findUnique({
          where: { id: event.incidentId },
          select: {
            revision: true,
            event: true,
            resourceId: true,
            active: true,
            acknowledgedAt: true,
            escalations: { select: { stepId: true } },
          },
        });
        if (
          !incident ||
          incident.revision !== event.sourceRevision ||
          incident.event !== metadata.eventKey ||
          incident.resourceId !== metadata.resourceId ||
          incident.active === (metadata.severity === 'success')
        )
          throw new ForbiddenException('DISCORD_ACCESS_DENIED');
        for (const step of rule?.escalation ?? [])
          if (
            incident.escalations.some(
              (receipt) => receipt.stepId === step.id,
            ) &&
            !(step.onlyUnacknowledged && incident.acknowledgedAt)
          )
            recipientRules.push({
              ...rule!,
              recipientMode: 'replace',
              recipients: step.recipients,
            });
      }
      if (
        !owner ||
        !recipientRules.some(
          (recipientRule) =>
            alertRecipientDecision(
              {
                id: userId,
                active: owner.isActive,
                roleIds: owner.roles.map((binding) => binding.roleId),
                permissions: [...permissions],
              },
              metadata.eventKey ?? '',
              config.recipientPermissions ?? ['system:read'],
              management,
              recipientRule,
            ).selected,
        )
      )
        throw new ForbiddenException('DISCORD_ACCESS_DENIED');
    }
  }
  const scopeKey = metadata.audience === 'ADMIN' ? 'administrative' : 'account';
  const [account, legacy, scoped] = await Promise.all([
    tx.notificationPreference.findUnique({
      where: { userId_scopeKey: { userId, scopeKey } },
    }),
    metadata.audience === 'ADMIN'
      ? Promise.resolve(null)
      : tx.panelSetting.findUnique({
          where: { key: `user:${userId}:notifications:success` },
        }),
    metadata.audience !== 'ADMIN' && event.serviceId
      ? tx.notificationPreference.findUnique({
          where: {
            userId_scopeKey: { userId, scopeKey: `service:${event.serviceId}` },
          },
        })
      : Promise.resolve(null),
  ]);
  let accountValue = account?.value;
  const raw =
    accountValue &&
    typeof accountValue === 'object' &&
    !Array.isArray(accountValue)
      ? accountValue
      : {};
  const channels = raw.channels;
  const explicitChoice =
    channels &&
    typeof channels === 'object' &&
    !Array.isArray(channels) &&
    typeof channels.discord === 'boolean';
  if (enabledConnection && !explicitChoice) {
    await preserveDiscordOptIn(tx, userId, scopeKey);
    // Re-read under the preference lock so a concurrent explicit opt-out is never bypassed.
    accountValue = (
      await tx.notificationPreference.findUnique({
        where: { userId_scopeKey: { userId, scopeKey } },
      })
    )?.value;
  }
  let preferences = normalizeNotificationPreferences(
    accountValue,
    legacy?.booleanValue ?? true,
  );
  if (
    scoped &&
    !scoped.inherit &&
    scoped.value &&
    typeof scoped.value === 'object' &&
    !Array.isArray(scoped.value)
  ) {
    const patch = scoped.value as NotificationPreferencePatch;
    preferences = mergeNotificationPreferences(preferences, patch);
  }
  if (
    !notificationChannelEnabled(preferences, metadata, 'discord') ||
    !notificationEventEnabled(preferences, metadata)
  )
    throw new ForbiddenException('DISCORD_PREFERENCES_DISABLED');
  if (alertSettings?.management) {
    const stored = await tx.systemConfiguration.findUnique({
      where: { section: 'maintenance' },
      select: { value: true },
    });
    const maintenance = upgradeConfiguration(
      'maintenance',
      stored?.value ?? DEFAULT_CONFIGURATION.maintenance,
    );
    const management = alertSettings.management ?? defaultAlertManagement();
    const policy = alertChannelPolicy(
      metadata,
      {
        ...preferences,
        capabilities: {
          ...preferences.capabilities,
          discordReady: enabledConnection,
        },
      },
      management,
      management.rules.find((rule) => rule.event === metadata.eventKey),
      new Date(),
      activeMaintenance(maintenance),
    );
    if (!policy.channels.discord)
      throw new ForbiddenException('DISCORD_PREFERENCES_DISABLED');
  }
}
