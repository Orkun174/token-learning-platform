import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { MessagesController } from './messages.controller';
import {
  InMemoryMessagesRepository,
  MESSAGES_REPOSITORY,
} from './messages.repository';
import { MessagesService } from './messages.service';

@Module({
  imports: [BookingsModule],
  controllers: [MessagesController],
  providers: [
    { provide: MESSAGES_REPOSITORY, useClass: InMemoryMessagesRepository },
    MessagesService,
  ],
  exports: [MessagesService],
})
export class MessagesModule {}
