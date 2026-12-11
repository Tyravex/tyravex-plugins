import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '@/rbac/guards/permissions.guard';
import { Permissions } from '@/rbac/decorators/permissions.decorator';
import { SupportRoleManagementService } from './support-role-management.service';

class BindPluginRoleDto {
  @IsString() @MaxLength(100) roleId!: string;
  @IsString() @MaxLength(100) confirmation!: string;
}

@Controller('admin/local-plugins')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SupportRoleManagementController {
  constructor(private readonly roles: SupportRoleManagementService) {}
  @Get('tyravex.support-center/role-candidates')
  @Header('Cache-Control', 'no-store')
  @Permissions('plugin:read', 'role:read')
  roleCandidates() {
    return this.roles.candidates();
  }
  @Post('tyravex.support-center/ticket-role')
  @Permissions('plugin:read', 'plugin:manage', 'role:read', 'role:manage')
  enableTicketRole(
    @Req() req: { user: { id: number } },
    @Body() body: BindPluginRoleDto,
  ) {
    return this.roles.enableTicketManagement(
      body.roleId,
      req.user.id,
      body.confirmation,
    );
  }
  @Post('tyravex.support-center/managed-role')
  @Permissions('plugin:read', 'plugin:manage', 'role:read', 'role:manage')
  bindRole(
    @Req() req: { user: { id: number } },
    @Body() body: BindPluginRoleDto,
  ) {
    return this.roles.bind(body.roleId, req.user.id, body.confirmation);
  }
}
