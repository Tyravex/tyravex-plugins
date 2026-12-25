import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { DiscordFeed } from './events/discord-feed';
import { DiscordDispatcher } from './delivery/discord-dispatcher';
@Injectable()
export class DiscordWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;
  private stopped = false;
  private lastWarning = 0;
  private readonly logger = new Logger(DiscordWorker.name);
  constructor(
    private readonly feed: DiscordFeed,
    private readonly dispatcher: DiscordDispatcher,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), 5000);
    this.timer.unref();
  }
  onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }
  async tick() {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      await this.feed.ingest();
      if (!this.stopped) await this.dispatcher.deliverOne();
    } catch {
      if (Date.now() - this.lastWarning > 60000) {
        this.lastWarning = Date.now();
        this.logger.warn(
          'Discord notification worker unavailable; persisted delivery state is preserved.',
        );
      }
    } finally {
      this.busy = false;
    }
  }
}
