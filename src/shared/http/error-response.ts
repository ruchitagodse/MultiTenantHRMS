import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { AppError } from '@/shared/errors';
import { logger } from '@/shared/logging/logger';

const logResponseError = (error: unknown) => {
  if (error instanceof AppError) {
    logger.warn(
      {
        service: 'http',
        errorCode: error.errorCode,
        statusCode: error.statusCode,
        message: error.message
      },
      'Request failed'
    );
    return;
  }

  if (error instanceof ZodError) {
    logger.warn(
      {
        service: 'http',
        errorCode: 'VALIDATION_ERROR',
        issues: error.issues
      },
      'Request validation failed'
    );
    return;
  }

  logger.error(
    {
      service: 'http',
      error: error instanceof Error ? { message: error.message, stack: error.stack } : error
    },
    'Unexpected request failure'
  );
};

export const toErrorResponse = (error: unknown) => {
  logResponseError(error);

  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.errorCode,
          message: error.message
        }
      },
      {
        status: error.statusCode
      }
    );
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const issuePath = firstIssue?.path.length
      ? `${firstIssue.path.join('.')}: `
      : '';

    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: `${issuePath}${firstIssue?.message ?? 'Invalid request payload'}`
        }
      },
      {
        status: 400
      }
    );
  }

  if (error instanceof Error) {
    return NextResponse.json(
      {
        error: {
          code: 'INTERNAL_ERROR',
          message:
            process.env.NODE_ENV === 'development'
              ? error.message || 'Unexpected server error'
              : 'Unexpected server error'
        }
      },
      {
        status: 500
      }
    );
  }

  return NextResponse.json(
    {
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Unexpected server error'
      }
    },
    {
      status: 500
    }
  );
};
