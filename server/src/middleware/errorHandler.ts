import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import { logger } from '../config/logger.ts';
import { AppError } from '../lib/errors.ts';

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found', requestId: req.id } });
};

/** Central error handler. Never leaks stack traces, queries or internals to the client. */
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong';
  let details: unknown;

  if (err instanceof AppError) {
    status = err.status;
    code = err.code;
    if (err.expose) {
      message = err.message;
      details = err.details;
    }
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed';
    details = Object.values(err.errors).map((e) => ({ path: e.path, message: e.message }));
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400;
    code = 'BAD_REQUEST';
    message = `Invalid value for ${err.path}`;
  } else if ((err as { code?: number })?.code === 11000) {
    status = 409;
    code = 'CONFLICT';
    message = 'Duplicate record';
  } else if ((err as { type?: string })?.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body too large';
  } else if ((err as { type?: string })?.type === 'entity.parse.failed') {
    status = 400;
    code = 'BAD_JSON';
    message = 'Malformed JSON body';
  } else if (err instanceof mongoose.Error.StrictModeError) {
    status = 400;
    code = 'BAD_REQUEST';
    message = 'Unknown field';
  } else {
    // Library errors (serve-static, body-parser, http-errors) carry a 4xx status — honour it, generic message.
    const s = Number((err as { status?: number; statusCode?: number })?.status ?? (err as { statusCode?: number })?.statusCode);
    if (Number.isInteger(s) && s >= 400 && s < 500) {
      status = s;
      code = s === 404 ? 'NOT_FOUND' : 'BAD_REQUEST';
      message = s === 404 ? 'Not found' : 'Bad request';
    }
  }

  if (status >= 500) logger.error({ err, id: req.id, url: req.originalUrl }, 'Unhandled error');
  if (res.headersSent) return;
  res.status(status).json({ error: { code, message, details, requestId: req.id } });
};
