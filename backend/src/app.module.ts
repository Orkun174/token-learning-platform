import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module';
import { BookingsModule } from './bookings/bookings.module';
import { CommonAuthModule } from './common/auth/common-auth.module';
import { HealthModule } from './health/health.module';
import { LessonsModule } from './lessons/lessons.module';
import { RatingsModule } from './ratings/ratings.module';
import { WalletModule } from './wallet/wallet.module';

@Module({
  imports: [
    CommonAuthModule,
    HealthModule,
    WalletModule,
    AuthModule,
    LessonsModule,
    BookingsModule,
    RatingsModule,
  ],
})
export class AppModule {}
