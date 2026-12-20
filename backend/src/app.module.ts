import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { lessonCompletionSchedulerProvider } from './bookings/lesson-completion.scheduler';
import { CommonAuthModule } from './common/auth/common-auth.module';
import { DatabaseModule } from './database/database.module';
import { DisputesModule } from './disputes/disputes.module';
import { HealthModule } from './health/health.module';
import { LessonsModule } from './lessons/lessons.module';
import { MessagesModule } from './messages/messages.module';
import { RatingsModule } from './ratings/ratings.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';

@Module({
  imports: [
    DatabaseModule,
    CommonAuthModule,
    HealthModule,
    WalletModule,
    AuthModule,
    UsersModule,
    LessonsModule,
    MessagesModule,
    BookingsModule,
    DisputesModule,
    RatingsModule,
  ],
  // US-12: runs here only while data is kept in memory, else in the worker.
  providers: [lessonCompletionSchedulerProvider('api')],
})
export class AppModule {}
