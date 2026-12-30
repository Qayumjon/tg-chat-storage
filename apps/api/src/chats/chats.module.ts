import { Module } from '@nestjs/common';
import { ChatsController } from './chats.controller';
import { ChatsService } from './chats.service';
import { MessagesController } from './messages.controller';

@Module({
  controllers: [ChatsController, MessagesController],
  providers: [ChatsService],
  exports: [ChatsService],
})
export class ChatsModule {}
