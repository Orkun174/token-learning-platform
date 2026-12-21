import { Module } from '@nestjs/common';
import { RatingsStoreModule } from '../ratings/ratings-store.module';
import { UsersController } from './users.controller';
import { UsersStoreModule } from './users-store.module';
import { UsersService } from './users.service';

@Module({
  imports: [UsersStoreModule, RatingsStoreModule],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
