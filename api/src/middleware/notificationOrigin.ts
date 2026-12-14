import type { RequestHandler } from 'express';
import { config } from '../config';
import { ForbiddenError } from '../errors';

// Cookie-authenticated writes must originate from an explicitly configured UI.
// Non-browser clients without Origin still require a valid session cookie.
export const notificationOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('Origin');
  if ((origin && ![config.appUrl, ...config.corsOrigins].includes(origin)) ||
      (!origin && req.get('Sec-Fetch-Site') === 'cross-site')) {
    return next(new ForbiddenError('Untrusted notification request origin'));
  }
  next();
};
