import { BadRequestException } from '@nestjs/common';
import { EVENTS, type Connection } from '../../contracts/types';
import { validateTemplate } from '../../contracts/template';
export const uuid = (id: unknown): id is string =>
  typeof id === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
    id,
  );
export function webhookUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 500)
    throw new BadRequestException('DISCORD_URL_INVALID');
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'discord.com' ||
      url.port ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      !/^\/api\/(?:v10\/)?webhooks\/\d{17,22}\/[A-Za-z0-9_-]{50,200}$/.test(
        url.pathname,
      )
    )
      throw Error();
    return url.href;
  } catch {
    throw new BadRequestException('DISCORD_URL_INVALID');
  }
}
export function connectionInput(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('DISCORD_INPUT_INVALID');
  const v = input as Connection & { webhookUrl?: string };
  if (
    Object.keys(v).some(
      (k) =>
        ![
          'name',
          'scope',
          'enabled',
          'language',
          'serviceIds',
          'events',
          'template',
          'version',
          'webhookUrl',
        ].includes(k),
    ) ||
    typeof v.name !== 'string' ||
    !v.name.trim() ||
    v.name.length > 64 ||
    // eslint-disable-next-line no-control-regex -- Reject control bytes in untrusted input.
    /[\x00-\x1f\x7f]/.test(v.name) ||
    !['personal', 'admin'].includes(v.scope) ||
    typeof v.enabled !== 'boolean' ||
    !['en', 'pl', 'de'].includes(v.language) ||
    !Array.isArray(v.serviceIds) ||
    v.serviceIds.length > 50 ||
    new Set(v.serviceIds).size !== v.serviceIds.length ||
    v.serviceIds.some(
      (id) => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id),
    ) ||
    !Array.isArray(v.events) ||
    !v.events.length ||
    new Set(v.events).size !== v.events.length ||
    v.events.some((event) => !(EVENTS as readonly string[]).includes(event)) ||
    !validateTemplate(v.template) ||
    !Number.isSafeInteger(v.version) ||
    v.version < 0
  )
    throw new BadRequestException('DISCORD_INPUT_INVALID');
  if (
    v.scope === 'personal' &&
    (!v.serviceIds.length || v.events.includes('system.alert'))
  )
    throw new BadRequestException('DISCORD_SERVICE_REQUIRED');
  if (v.webhookUrl !== undefined && v.webhookUrl !== '')
    webhookUrl(v.webhookUrl);
  return v;
}
