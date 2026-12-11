import { Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import { UserLastSeenService } from './user-last-seen.service';

@Module({
  imports: [PrismaModule],
  providers: [UserLastSeenService],
  exports: [UserLastSeenService],
})
export class UserLastSeenModule {}
