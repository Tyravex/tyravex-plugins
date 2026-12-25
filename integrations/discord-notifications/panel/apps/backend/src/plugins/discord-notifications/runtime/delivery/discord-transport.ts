import { Injectable } from '@nestjs/common';
import { webhookUrl } from '../policy/discord-input';
import type { renderMessage } from '../../contracts/template';
export type TransportResult = {
  status: 'DELIVERED' | 'FAILED' | 'UNKNOWN' | 'PENDING';
  code: string;
  retrySeconds?: number;
};
@Injectable()
export class DiscordTransport {
  async send(
    url: string,
    payload: ReturnType<typeof renderMessage>,
  ): Promise<TransportResult> {
    const target = new URL(webhookUrl(url));
    target.searchParams.set('wait', 'true');
    try {
      const response = await fetch(target, {
        method: 'POST',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(4000),
      });
      // Bound the response stream; transport errors must never expose the URL or its token.
      const reader = response.body?.getReader();
      let text = '',
        bytes = 0;
      if (reader) {
        for (;;) {
          const part = await reader.read();
          if (part.done) break;
          bytes += part.value.byteLength;
          if (bytes > 16384) {
            await reader.cancel();
            return { status: 'UNKNOWN', code: 'RESPONSE_INVALID' };
          }
          text += new TextDecoder().decode(part.value);
        }
      }
      if (response.status === 429) {
        let delay = Number(response.headers.get('retry-after'));
        try {
          const body: unknown = JSON.parse(text);
          if (
            body &&
            typeof body === 'object' &&
            'retry_after' in body &&
            (typeof body.retry_after === 'number' ||
              typeof body.retry_after === 'string')
          )
            delay = Number(body.retry_after) || delay;
        } catch {
          /* A malformed response uses the bounded header fallback. */
        }
        return {
          status: 'PENDING',
          code: 'RATE_LIMITED',
          retrySeconds: Number.isFinite(delay)
            ? Math.max(1, Math.min(900, delay))
            : 60,
        };
      }
      if (response.status === 200) {
        try {
          const body: unknown = JSON.parse(text);
          if (
            body &&
            typeof body === 'object' &&
            'id' in body &&
            typeof body.id === 'string' &&
            /^\d{17,22}$/.test(body.id)
          )
            return { status: 'DELIVERED', code: 'DELIVERED' };
        } catch {
          // A malformed optional response does not change the transport failure classification.
        }
        return { status: 'UNKNOWN', code: 'RESPONSE_INVALID' };
      }
      if (
        response.status === 401 ||
        response.status === 403 ||
        response.status === 404
      )
        return { status: 'FAILED', code: 'WEBHOOK_UNAVAILABLE' };
      if (response.status >= 500)
        return { status: 'UNKNOWN', code: 'REMOTE_OUTCOME_UNKNOWN' };
      return { status: 'FAILED', code: 'MESSAGE_REJECTED' };
    } catch {
      return { status: 'UNKNOWN', code: 'NETWORK_OUTCOME_UNKNOWN' };
    }
  }
}
