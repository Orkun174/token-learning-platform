import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  USERS_REPOSITORY,
  type AvailabilitySlot,
  type ProfileChanges,
  type UserRecord,
  type UsersRepository,
} from '../auth/users.repository';
import type { UserRole } from '../common/auth/auth-token.service';
import { ProblemException } from '../common/problem.exception';
import { RatingsSummaryService } from '../ratings/ratings-summary.service';

/** `components.schemas.UserProfile` of openapi.yaml. */
export interface UserProfile {
  userId: string;
  displayName: string;
  bio?: string;
  skills: string[];
  interests: string[];
  availability: AvailabilitySlot[];
  ratingAverage: number;
  ratingCount: number;
  role: UserRole;
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly ratings: RatingsSummaryService,
  ) {}

  async getProfile(userId: string): Promise<UserProfile> {
    const user = await this.users.findById(userId);
    if (!user) {
      throw this.notFound();
    }
    return this.toProfile(user);
  }

  async updateProfile(
    userId: string,
    changes: ProfileChanges,
  ): Promise<UserProfile> {
    const user = await this.users.updateProfile(userId, changes);
    if (!user) {
      throw this.notFound();
    }
    return this.toProfile(user);
  }

  private async toProfile(user: UserRecord): Promise<UserProfile> {
    const summary = await this.ratings.getUserRatingSummary(user.id);
    return {
      userId: user.id,
      displayName: user.displayName,
      ...(user.bio !== null ? { bio: user.bio } : {}),
      skills: user.skills,
      interests: user.interests,
      availability: user.availability,
      ratingAverage: summary.ratingAverage,
      ratingCount: summary.ratingCount,
      role: user.role,
    };
  }

  private notFound(): ProblemException {
    return new ProblemException(
      HttpStatus.NOT_FOUND,
      'User not found',
      'USER_NOT_FOUND',
    );
  }
}
