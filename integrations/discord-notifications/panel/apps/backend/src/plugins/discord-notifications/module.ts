import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { PrismaModule } from '@/prisma/prisma.module';
import { DiscordStore } from './runtime/storage/discord-store';
import { DiscordNotificationsService } from './runtime/discord-notifications.service';
import { DiscordNotificationsController } from './runtime/discord-notifications.controller';
import { DiscordTransport } from './runtime/delivery/discord-transport';
import { DiscordDispatcher } from './runtime/delivery/discord-dispatcher';
import { DiscordFeed } from './runtime/events/discord-feed';
import { DiscordWorker } from './runtime/discord-worker';
@Module({
  imports: [AuthModule, PrismaModule],
  controllers: [DiscordNotificationsController],
  providers: [
    DiscordStore,
    DiscordNotificationsService,
    DiscordTransport,
    DiscordDispatcher,
    DiscordFeed,
    DiscordWorker,
  ],
})
export class backendPluginModule {}
