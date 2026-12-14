import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import {
  PrismaClientInitializationError,
  PrismaClientKnownRequestError,
} from '@prisma/client/runtime/library';
import prisma from '../db';
import { JWT_SECRET, requireAuth } from '../middleware/auth';
import { config } from '../config';
import { logger } from '../logger';
import {
  AppError,
  UnauthorizedError,
  ForbiddenError,
  ConflictError,
  ServiceUnavailableError,
} from '../errors';
import { validate } from '../middleware/validate';
import { googleAuthSchema } from '../schemas/auth';
import { roleAliases, displayRole } from '../services/roles';
import { isEmploymentEnded } from '../services/employment';

const router = Router();
const ALLOWED_LOGIN_DOMAIN = config.auth.allowedLoginDomain;

function generateProvisionEmployeeId(email: string) {
  const localPart = email.split('@')[0] || 'user';
  const normalizedBase = localPart.toLowerCase().replace(/[^a-z0-9]/g, '') || 'user';
  let hash = 0;
  for (const char of email.toLowerCase()) {
    hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  }
  const suffix = hash.toString(36).padStart(6, '0').slice(-6);
  const base = normalizedBase.slice(0, 13);
  return `${base}_${suffix}`.slice(0, 20);
}

function isAllowedCorporateAccount(payload: any) {
  const email = String(payload.email || '').toLowerCase();
  const hostedDomain = String(payload.hd || '').toLowerCase();
  const emailVerified = payload.email_verified === true || payload.email_verified === 'true';

  return emailVerified && email.endsWith(`@${ALLOWED_LOGIN_DOMAIN}`) && (!hostedDomain || hostedDomain === ALLOWED_LOGIN_DOMAIN);
}

// ─── Google OAuth Login ──────────────────────────────────────────────────────
router.post('/google', validate({ body: googleAuthSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { token } = req.body;

    // Validate token with Google API
    if (!config.auth.googleClientId) {
      throw new ServiceUnavailableError('Google Sign-In is not configured on the API.');
    }
    const googleRes = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
      params: { id_token: token },
      timeout: 10000,
    });
    const payload = googleRes.data;

    if (payload.aud !== config.auth.googleClientId) {
      throw new UnauthorizedError('Google token was issued to a different application.');
    }

    const email = String(payload.email || '').toLowerCase();

    // Accept Google Workspace tokens with hd=example.test, and also verified
    // corporate emails where Google omits the hd claim.
    if (!isAllowedCorporateAccount(payload)) {
      throw new ForbiddenError(`Only @${ALLOWED_LOGIN_DOMAIN} accounts are allowed.`);
    }

    const username = email.split('@')[0];

    let employee = await prisma.employee.findUnique({
      where: { email },
      include: { squad: true, chapter: true }
    });

    if (employee && isEmploymentEnded(employee)) {
      throw new ForbiddenError('Employment has ended');
    }

    if (!employee) {
      employee = await prisma.employee.create({
        data: {
          id: generateProvisionEmployeeId(email),
          email,
          fullName: payload.name || username,
          role: 'Employee',
        },
        include: { squad: true, chapter: true }
      });
    } else if (!employee.role) {
      employee = await prisma.employee.update({
        where: { email },
        data: { role: 'Employee' },
        include: { squad: true, chapter: true }
      });
    }

    if (!employee) {
      throw new ForbiddenError('Failed to provision account.');
    }

    // Role-based permissions
    const permissions = await prisma.webPermission.findMany({
      where: { role: { in: roleAliases(employee.role) } }
    });

    // Sign JWT
    const sessionToken = jwt.sign({ sub: employee.id, role: employee.role }, JWT_SECRET, { expiresIn: '7d' });

    // Set HttpOnly Cookie
    res.cookie(config.auth.sessionCookieName, sessionToken, {
      httpOnly: true,
      secure: config.auth.secureCookies,
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
    });

    res.json({ message: 'Login successful', user: { ...employee, role: displayRole(employee.role) }, permissions });
  } catch (error) {
    // Axios errors contain the Google ID token in request params; never log it.
    if (axios.isAxiosError(error)) {
      logger.error({ status: error.response?.status }, 'Google token verification failed');
    } else {
      logger.error({ err: error }, 'Google Auth Error');
    }

    if (error instanceof AppError) {
      return next(error);
    }

    if (axios.isAxiosError(error)) {
      const googleMessage =
        error.response?.data?.error_description ||
        error.response?.data?.error ||
        error.message;
      if (error.response?.status === 400) {
        return next(new UnauthorizedError(googleMessage || 'Google token verification failed.'));
      }
      return next(new AppError('BAD_GATEWAY', 502, googleMessage || 'Google token verification failed.', { expose: true }));
    }

    if (error instanceof PrismaClientInitializationError) {
      return next(new ServiceUnavailableError('Lumina database is not reachable from the API runtime.'));
    }

    if (error instanceof PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return next(new ConflictError('Employee provisioning conflicted with an existing record. Please check whether this email or username already exists in Lumina data.'));
      }
    }

    next(error);
  }
});

// ─── Session Check ───────────────────────────────────────────────────────────
router.get('/me', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.cookies[config.auth.sessionCookieName];
    if (!token) throw new UnauthorizedError('No session');

    let decoded: any;
    try {
      decoded = jwt.verify(token, JWT_SECRET);
    } catch {
      throw new UnauthorizedError('Invalid token');
    }

    const employee = await prisma.employee.findUnique({ where: { id: decoded.sub } });
    if (!employee) throw new UnauthorizedError('Invalid session user');
    if (isEmploymentEnded(employee)) throw new UnauthorizedError('Employment has ended');

    const permissions = await prisma.webPermission.findMany({
      where: { role: { in: roleAliases(employee.role) } }
    });
    res.json({ user: { ...employee, role: displayRole(employee.role) }, permissions });
  } catch (error) {
    next(error);
  }
});

// ─── Logout ──────────────────────────────────────────────────────────────────
router.post('/logout', (req: Request, res: Response) => {
  res.clearCookie(config.auth.sessionCookieName);
  res.json({ message: 'Logged out' });
});

export default router;
