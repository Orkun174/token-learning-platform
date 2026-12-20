import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RatingsStoreModule } from '../ratings/ratings-store.module';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  imports: [AuthModule, RatingsStoreModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
