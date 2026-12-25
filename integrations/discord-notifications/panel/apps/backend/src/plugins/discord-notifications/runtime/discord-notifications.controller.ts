import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { DiscordNotificationsService } from './discord-notifications.service';
@Controller('plugins/discord-notifications')
@UseGuards(JwtAuthGuard)
export class DiscordNotificationsController {
  constructor(private readonly service: DiscordNotificationsService) {}
  @Get('availability') @Header('Cache-Control', 'no-store') availability(
    @Req() r: { user: { id: number } },
  ) {
    return this.service.availability(r.user.id);
  }
  @Get() @Header('Cache-Control', 'no-store') state(
    @Req() r: { user: { id: number } },
    @Query('scope') scope?: string,
    @Query('page') page?: string,
  ) {
    return this.service.state(r.user.id, scope, page ?? 1);
  }
  @Post('connections') create(
    @Req() r: { user: { id: number } },
    @Body() input: unknown,
  ) {
    return this.service.save(r.user.id, input);
  }
  @Patch('connections/:id') update(
    @Req() r: { user: { id: number } },
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.service.save(r.user.id, input, id);
  }
  @Delete('connections/:id') remove(
    @Req() r: { user: { id: number } },
    @Param('id') id: string,
  ) {
    return this.service.remove(r.user.id, id);
  }
  @Post('connections/:id/test') test(
    @Req() r: { user: { id: number } },
    @Param('id') id: string,
    @Body() input: unknown,
  ) {
    return this.service.test(r.user.id, id, input);
  }
}
