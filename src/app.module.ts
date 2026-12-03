
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CoursesModule } from './courses/courses.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { SubmissionsModule } from './submissions/submissions.module';
import { MessagesModule } from './messages/messages.module';

function validateEnvironment(config: Record<string, any>) {
  const nodeEnv = config.NODE_ENV || 'development';

  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test, or production.');
  }

  if (!config.DATABASE_URL) {
    throw new Error('DATABASE_URL is required.');
  }

  try {
    const databaseUrl = new URL(config.DATABASE_URL);

    if (
      !['postgres:', 'postgresql:'].includes(databaseUrl.protocol)
    ) {
      throw new Error();
    }
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  const secret = config.JWT_ACCESS_SECRET;

if (
  typeof secret !== 'string' ||
  !secret.trim() ||
  secret.includes('REPLACE_WITH')
) {
  throw new Error('JWT_ACCESS_SECRET is required and must not be a placeholder.');
}

if (nodeEnv === 'production' && secret.length < 32) {
  throw new Error(
    'JWT_ACCESS_SECRET must contain at least 32 characters in production.',
  );
}

  const refreshDays = Number(config.REFRESH_TOKEN_DAYS ?? 7);

  if (!Number.isInteger(refreshDays) || refreshDays <= 0) {
    throw new Error('REFRESH_TOKEN_DAYS must be a positive integer.');
  }

  const port = Number(config.PORT ?? 3000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  if (nodeEnv === 'production' && !config.CORS_ORIGIN?.trim()) {
    throw new Error('CORS_ORIGIN is required in production.');
  }

  if (config.CORS_ORIGIN) {
    const origins = config.CORS_ORIGIN.split(',').map(
      (origin: string) => origin.trim(),
    );

    for (const origin of origins) {
      try {
        const parsed = new URL(origin);

        if (
          !['http:', 'https:'].includes(parsed.protocol) ||
          parsed.origin !== origin
        ) {
          throw new Error();
        }
      } catch {
        throw new Error(`Invalid CORS origin: ${origin}`);
      }
    }
  }

  return {
    ...config,
    NODE_ENV: nodeEnv,
    PORT: String(port),
    REFRESH_TOKEN_DAYS: String(refreshDays),
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    JwtModule.register({ global: true }),
    PrismaModule,
    AuthModule,
    UsersModule,
    CoursesModule,
    EnrollmentsModule,
    AssignmentsModule,
    SubmissionsModule,
    MessagesModule,
  ],
})
export class AppModule {}
