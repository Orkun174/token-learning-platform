import { Module } from '@nestjs/common';
import { repositoryProvider } from '../database/repository-provider';
import {
  InMemoryUsersRepository,
  PrismaUsersRepository,
  USERS_REPOSITORY,
  type UsersRepository,
} from './users.repository';

/**
 * Owns the users repository (ADR-01). Sign-in, the profile and the lesson
 * search import this module instead of each other's modules, as
 * RatingsStoreModule does for ratings.
 */
@Module({
  providers: [
    repositoryProvider<UsersRepository>(
      USERS_REPOSITORY,
      () => new InMemoryUsersRepository(),
      (prisma) => new PrismaUsersRepository(prisma),
    ),
  ],
  exports: [USERS_REPOSITORY],
})
export class UsersStoreModule {}
