import { randomUUID } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import type {
  CreateLessonInput,
  LessonLevel,
  LessonRecord,
} from './lessons.service';

export const LESSONS_REPOSITORY = Symbol('LESSONS_REPOSITORY');

export interface ActiveLessonFilters {
  level?: LessonLevel;
  maxPrice?: number;
}

/** Lesson listings of educators (US-07, US-08). */
export interface LessonsRepository {
  create(input: CreateLessonInput): Promise<LessonRecord>;
  /** Returns the listing whether or not it is active. */
  findById(lessonId: string): Promise<LessonRecord | undefined>;
  /** Active listings, oldest first. */
  listActive(filters?: ActiveLessonFilters): Promise<LessonRecord[]>;
}

export class InMemoryLessonsRepository implements LessonsRepository {
  private readonly lessonsById = new Map<string, LessonRecord>();
  private counter = 0;

  create(input: CreateLessonInput): Promise<LessonRecord> {
    this.counter += 1;
    const record: LessonRecord = {
      id: input.id ?? `lsn-${this.counter}`,
      educatorId: input.educatorId,
      subject: input.subject,
      level: input.level,
      durationMinutes: input.durationMinutes,
      price: input.price,
      description: input.description,
      active: input.active ?? true,
    };
    this.lessonsById.set(record.id, record);
    return Promise.resolve({ ...record });
  }

  findById(lessonId: string): Promise<LessonRecord | undefined> {
    const lesson = this.lessonsById.get(lessonId);
    return Promise.resolve(lesson ? { ...lesson } : undefined);
  }

  listActive(filters: ActiveLessonFilters = {}): Promise<LessonRecord[]> {
    return Promise.resolve(
      [...this.lessonsById.values()]
        .filter(
          (lesson) =>
            lesson.active &&
            (filters.level === undefined || lesson.level === filters.level) &&
            (filters.maxPrice === undefined ||
              lesson.price <= filters.maxPrice),
        )
        .map((lesson) => ({ ...lesson })),
    );
  }
}

type LessonRow = {
  id: string;
  educatorId: string;
  subject: string;
  level: string;
  durationMinutes: number;
  price: number;
  description: string | null;
  active: boolean;
};

function toRecord(row: LessonRow): LessonRecord {
  return {
    id: row.id,
    educatorId: row.educatorId,
    subject: row.subject,
    level: row.level as LessonLevel,
    durationMinutes: row.durationMinutes,
    price: row.price,
    description: row.description ?? undefined,
    active: row.active,
  };
}

export class PrismaLessonsRepository implements LessonsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateLessonInput): Promise<LessonRecord> {
    const row = await this.prisma.db.lesson.create({
      data: {
        id: input.id ?? randomUUID(),
        educatorId: input.educatorId,
        subject: input.subject,
        level: input.level,
        durationMinutes: input.durationMinutes,
        price: input.price,
        description: input.description ?? null,
        active: input.active ?? true,
      },
    });
    return toRecord(row);
  }

  async findById(lessonId: string): Promise<LessonRecord | undefined> {
    const row = await this.prisma.db.lesson.findUnique({
      where: { id: lessonId },
    });
    return row ? toRecord(row) : undefined;
  }

  async listActive(filters: ActiveLessonFilters = {}): Promise<LessonRecord[]> {
    const rows = await this.prisma.db.lesson.findMany({
      where: {
        active: true,
        ...(filters.level !== undefined ? { level: filters.level } : {}),
        ...(filters.maxPrice !== undefined
          ? { price: { lte: filters.maxPrice } }
          : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toRecord);
  }
}
