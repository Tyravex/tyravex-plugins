import {
  defaultTemplate,
  renderMessage,
  sampleEvent,
  validateTemplate,
} from '../../contracts/template';
import { connectionInput, webhookUrl } from '../policy/discord-input';
import { notificationEvent } from '../events/notification-event';
import { DiscordTransport } from '../delivery/discord-transport';

const url =
  'https://discord.com/api/webhooks/123456789012345678/' + 'a'.repeat(68);
describe('Discord template and transport boundary', () => {
  afterEach(() => jest.restoreAllMocks());
  it.each(['en', 'pl', 'de'] as const)(
    'renders a localized %s template without executable expressions or mentions',
    (language) => {
      const template = defaultTemplate(language);
      expect(validateTemplate(template)).toBe(true);
      const message = renderMessage(
        template,
        {
          ...sampleEvent('schedule.completed'),
          serviceName: '@everyone <script>alert(1)</script>',
        },
        language,
      );
      expect(message.allowed_mentions).toEqual({ parse: [] });
      expect(message.embeds[0].title).toContain('\\@everyone');
      expect(message.embeds[0].title).not.toContain('<script>');
      expect(message.embeds[0].fields?.length).toBe(3);
      expect(
        validateTemplate({ ...template, title: '{{user.password}}' }),
      ).toBe(false);
      expect(
        validateTemplate({ ...template, fields: ['service.id', 'service.id'] }),
      ).toBe(false);
      expect(
        validateTemplate({ ...template, imageUrl: 'http://127.0.0.1/secret' }),
      ).toBe(false);
    },
  );
  it.each([
    'http://discord.com/api/webhooks/123/a',
    url + '?wait=true',
    url.replace('discord.com', 'discord.com.example.org'),
    url.replace('discord.com', '127.0.0.1'),
    url.replace('https://', 'https://user:password@'),
    url.replace('/api/', '/other/'),
  ])('rejects untrusted destinations', (value) =>
    expect(() => webhookUrl(value)).toThrow('DISCORD_URL_INVALID'),
  );
  it('accepts only a bounded, typed configuration and keeps administrative events out of personal connections', () => {
    const value = {
      name: 'My notifications',
      scope: 'personal',
      enabled: true,
      language: 'en',
      serviceIds: ['service-01'],
      events: ['schedule.completed'],
      template: defaultTemplate('en'),
      version: 0,
      webhookUrl: url,
    };
    expect(connectionInput(value)).toEqual(value);
    expect(() =>
      connectionInput({ ...value, events: ['system.alert'] }),
    ).toThrow();
    expect(() => connectionInput({ ...value, serviceIds: [] })).toThrow();
    expect(() => connectionInput({ ...value, ownerId: 123 })).toThrow();
    expect(() => connectionInput({ ...value, version: -1 })).toThrow();
  });
  it('projects only recognized event metadata and discards untrusted error payloads', () => {
    const event = notificationEvent({
      id: 1,
      createdAt: new Date(),
      content:
        'tyravex:schedule:v1:' +
        JSON.stringify({
          serviceId: 'service-01',
          scheduleName: 'Night backup',
          status: 'FAILED',
          action: 'BACKUP',
          errorCode: 'password=secret',
          token: 'secret',
        }),
    });
    expect(event).toMatchObject({
      kind: 'schedule.failed',
      status: 'error',
      scheduleName: 'Night backup',
    });
    expect(JSON.stringify(event)).not.toContain('secret');
    expect(
      notificationEvent({
        id: 2,
        createdAt: new Date(),
        content: 'ordinary notification',
      }),
    ).toBeNull();
    expect(
      notificationEvent({
        id: 2,
        createdAt: new Date(),
        content: 'tyravex:runtime:v1:[]',
      }),
    ).toBeNull();
  });
  it('requires Discord acknowledgement and requests wait=true with redirects disabled', async () => {
    const fetcher = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: '123456789012345678' }), {
        status: 200,
      }),
    );
    expect(
      await new DiscordTransport().send(
        url,
        renderMessage(defaultTemplate('en'), sampleEvent('test'), 'en'),
      ),
    ).toEqual({ status: 'DELIVERED', code: 'DELIVERED' });
    const target = fetcher.mock.calls[0][0];
    expect(target).toBeInstanceOf(URL);
    expect((target as URL).href).toBe(url + '?wait=true');
    expect(fetcher.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      redirect: 'error',
    });
  });
  it.each([
    [429, '{"retry_after":99999}', 'PENDING', 'RATE_LIMITED'],
    [404, '{}', 'FAILED', 'WEBHOOK_UNAVAILABLE'],
    [500, '{}', 'UNKNOWN', 'REMOTE_OUTCOME_UNKNOWN'],
    [200, '{}', 'UNKNOWN', 'RESPONSE_INVALID'],
  ] as const)(
    'classifies HTTP %s without inventing success',
    async (status, body, expected, code) => {
      jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response(body, { status }));
      const result = await new DiscordTransport().send(
        url,
        renderMessage(defaultTemplate('en'), sampleEvent('test'), 'en'),
      );
      expect(result).toMatchObject({ status: expected, code });
      if (status === 429) expect(result.retrySeconds).toBe(900);
    },
  );
  it('does not retry or expose a token after an uncertain network failure', async () => {
    const fetcher = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error(url));
    const result = await new DiscordTransport().send(
      url,
      renderMessage(defaultTemplate('en'), sampleEvent('test'), 'en'),
    );
    expect(result).toEqual({
      status: 'UNKNOWN',
      code: 'NETWORK_OUTCOME_UNKNOWN',
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(result)).not.toContain(url);
  });
});
