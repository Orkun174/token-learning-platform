import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module';
import { MessagesController } from './messages.controller';
import { repositoryProvider } from '../database/repository-provider';
import {
  InMemoryMessagesRepository,
  MESSAGES_REPOSITORY,
  PrismaMessagesRepository,
  type MessagesRepository,
} from './messages.repository';
import { MessagesService } from './messages.service';

@Module({
  imports: [BookingsModule],
  controllers: [MessagesController],
  providers: [
    repositoryProvider<MessagesRepository>(
      MESSAGES_REPOSITORY,
      () => new InMemoryMessagesRepository(),
      (prisma) => new PrismaMessagesRepository(prisma),
    ),
    MessagesService,
  ],
  exports: [MessagesService],
})
export class MessagesModule {}
