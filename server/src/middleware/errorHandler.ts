import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../lib/AppError';

// Reached only when no route matched.
export const notFound: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND', 'Route not found');
};

// The single place that turns errors into { error: { code, message } }.
// Express needs all four arguments to treat this as an error handler.
export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const send = (status: number, code: string, message: string) => {
    res.status(status).json({ error: { code, message } });
  };

  if (err instanceof AppError) {
    return send(err.status, err.code, err.message);
  }

  if (err instanceof ZodError) {
    const message = err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    return send(400, 'VALIDATION_ERROR', message);
  }

  // MongoDB unique index violation (for example a duplicate email).
  if (err.code === 11000) {
    return send(409, 'DUPLICATE', 'Resource already exists');
  }

  // Set by express.json() when the body cannot be parsed.
  if (err.type === 'entity.parse.failed') {
    return send(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (err.type === 'entity.too.large') {
    return send(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }

  console.error(err);
  return send(500, 'INTERNAL_ERROR', 'Something went wrong');
};
