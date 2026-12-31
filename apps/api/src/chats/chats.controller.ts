import { Controller, Delete, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AuthUser, CurrentUser } from '../auth/current-user.decorator';
import { ChatsService } from './chats.service';

@Controller('chats')
@UseGuards(AuthGuard)
export class ChatsController {
  constructor(private readonly chatsService: ChatsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.chatsService.listChats(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.chatsService.getChat(user.id, id);
  }

  @Get(':id/media')
  media(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('kind') kind?: string,
    @Query('limit') limit?: string,
  ) {
    return this.chatsService.getChatMedia(user.id, id, {
      kind,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.chatsService.deleteChat(user.id, id);
  }
}
