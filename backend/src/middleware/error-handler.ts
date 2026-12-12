import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { Logger } from 'pino';
import { AppError, isBusy, notFound, pgErrorCode } from '../shared/errors.js';

export const unknownRoute: RequestHandler = () => {
  throw notFound('Route');
};

export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error, req, res, next) => {
    if (res.headersSent) return next(error);

    let appError: AppError;
    if (error instanceof AppError) {
      appError = error;
    } else if (error?.type === 'entity.parse.failed') {
      appError = new AppError(400, 'INVALID_JSON', 'The request body is not valid JSON');
    } else if (error?.type === 'entity.too.large') {
      appError = new AppError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large');
    } else if (isBusy(error)) {
      logger.warn({ method: req.method, path: req.path, pgCode: pgErrorCode(error) }, 'Busy');
      res.set('Retry-After', '2');
      appError = new AppError(503, 'BUSY', 'We are very busy right now. Please try again');
    } else {
      // Log type and SQLSTATE only: driver messages can embed query parameters (personal data).
      logger.error(
        {
          method: req.method,
          path: req.path,
          errorName: error?.name,
          pgCode: pgErrorCode(error),
          stack: String(error?.stack ?? '')
            .split('\n')
            .filter((line) => line.trimStart().startsWith('at '))
            .join('\n'),
        },
        'Unhandled error',
      );
      appError = new AppError(500, 'INTERNAL_ERROR', 'Something went wrong on our side');
    }

    res.status(appError.status).json({
      error: { code: appError.code, message: appError.message, details: appError.details },
    });
  };
}
