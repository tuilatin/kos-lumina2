import { config as loadDotEnv, parse as parseDotEnv } from 'dotenv';
import { existsSync, readFileSync } from 'fs';
import { isAbsolute, resolve } from 'path';
import { z } from 'zod';

type GoogleServiceAccount = {
  client_email?: string;
  private_key?: string;
  [key: string]: unknown;
} | null;

const ENV_LOADED_FLAG = Symbol.for('kos.lumina.api.env.loaded');
const globalScope = globalThis as typeof globalThis & Record<symbol, boolean | undefined>;

function loadEnvOnce() {
  if (globalScope[ENV_LOADED_FLAG]) {
    return;
  }

  const envPath = resolve(process.cwd(), '.env');
  const localEnvPath = resolve(process.cwd(), '.env.local');
  const externalEnvKeys = new Set(Object.keys(process.env));

  if (existsSync(envPath)) {
    loadDotEnv({ path: envPath });
  }

  if (existsSync(localEnvPath)) {
    const localEnv = parseDotEnv(readFileSync(localEnvPath));
    for (const [key, value] of Object.entries(localEnv)) {
      if (externalEnvKeys.has(key)) {
        continue;
      }
      process.env[key] = value;
    }
  }

  globalScope[ENV_LOADED_FLAG] = true;
}

loadEnvOnce();

// Treat empty strings as undefined so Zod defaults kick in.
const optionalString = () =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value == null) return undefined;
      const trimmed = value.trim();
      return trimmed === '' ? undefined : trimmed;
    });

const requiredString = (name: string) =>
  z
    .string({ required_error: `${name} is required` })
    .trim()
    .min(1, `${name} must not be empty`);

const stringWithDefault = (fallback: string) =>
  z
    .string()
    .optional()
    .transform((value) => {
      if (value == null) return fallback;
      const trimmed = value.trim();
      return trimmed === '' ? fallback : trimmed;
    });

const integerWithDefault = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((value, ctx) => {
      if (value == null || value.trim() === '') return fallback;
      const parsed = Number.parseInt(value, 10);
      if (!Number.isFinite(parsed)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `must be an integer (got "${value}")` });
        return z.NEVER;
      }
      return parsed;
    });

const booleanFlag = () =>
  z
    .string()
    .optional()
    .transform((value) => String(value || '').trim().toLowerCase() === 'true');

const envSchema = z.object({
  NODE_ENV: stringWithDefault('development'),
  PORT: integerWithDefault(4000),
  CORS_ORIGIN: stringWithDefault('http://localhost:5173,http://localhost:5174'),
  VITE_APP_URL: stringWithDefault('http://localhost:5174'),
  DASHBOARD_URL: optionalString(),
  PMO_EMAIL: stringWithDefault('pmo-bot@example.test'),
  WEEKLY_REPORT_TO_EMAIL: stringWithDefault('pmo.delivery@example.test'),

  // Auth — JWT_SECRET is required, no safe default for prod.
  JWT_SECRET: requiredString('JWT_SECRET'),
  ALLOWED_LOGIN_DOMAIN: stringWithDefault('example.test'),
  GOOGLE_CLIENT_ID: optionalString(),
  BOOTSTRAP_ADMIN_EMAIL: optionalString(),

  // Database — Prisma reads this directly, but we validate presence so we
  // fail fast at boot instead of on first query.
  DATABASE_URL: requiredString('DATABASE_URL').refine(
    (value) => /^postgres(ql)?:\/\//i.test(value),
    'DATABASE_URL must be a postgres:// or postgresql:// connection string',
  ),

  // Google Sheets sync (optional — sync features degrade gracefully without these)
  SPREADSHEET_ID: optionalString(),
  GOOGLE_SERVICE_ACCOUNT: optionalString(),
  GOOGLE_SERVICE_ACCOUNT_FILE: optionalString(),
  SPREADSHEET_ID_ENV_ALLOWLIST: stringWithDefault('CRM_SHEET_ID'),

  // SMTP (optional)
  SMTP_HOST: optionalString(),
  SMTP_PORT: integerWithDefault(587),
  SMTP_USER: optionalString(),
  SMTP_PASS: optionalString(),

  WEB_PUSH_VAPID_PUBLIC_KEY: optionalString(),
  WEB_PUSH_VAPID_PRIVATE_KEY: optionalString(),
  WEB_PUSH_VAPID_SUBJECT: optionalString(),

  // ERPNext integration (optional)
  ERP_URL: optionalString(),
  ERP_USERNAME: optionalString(),
  ERP_PASSWORD: optionalString(),

  // Cron
  CRON_SECRET: optionalString(),
  CRON_ENABLED: z.enum(['true', 'false']).default('true').transform(value => value === 'true'),
  RUN_SYNC_ON_START: booleanFlag(),
  CRON_TIMEZONE: stringWithDefault('Asia/Ho_Chi_Minh').refine((value) => {
    try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
  }, 'CRON_TIMEZONE must be a valid IANA timezone'),

  // Allocation
  ALLOCATION_CLAIM_DEFAULT_CAP: integerWithDefault(200),
}).superRefine((value, ctx) => {
  const pushFields = ['WEB_PUSH_VAPID_PUBLIC_KEY', 'WEB_PUSH_VAPID_PRIVATE_KEY', 'WEB_PUSH_VAPID_SUBJECT'] as const;
  if (pushFields.some(name => Boolean(value[name]))) {
    for (const name of pushFields) {
      if (!value[name]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [name], message: 'is required when configuring Web Push' });
    }
    for (const [name, bytes] of [['WEB_PUSH_VAPID_PUBLIC_KEY', 65], ['WEB_PUSH_VAPID_PRIVATE_KEY', 32]] as const) {
      const key = value[name];
      if (key && (!/^[A-Za-z0-9_-]+$/.test(key) || Buffer.from(key, 'base64url').length !== bytes)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [name], message: 'must be a valid base64url VAPID key' });
      }
    }
    if (value.WEB_PUSH_VAPID_SUBJECT && !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/.test(value.WEB_PUSH_VAPID_SUBJECT)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['WEB_PUSH_VAPID_SUBJECT'], message: 'must be a mailto address or HTTPS URL' });
    }
  }
  if (value.NODE_ENV !== 'production') return;
  if (!value.GOOGLE_CLIENT_ID) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['GOOGLE_CLIENT_ID'], message: 'is required in production' });
  if (value.JWT_SECRET.length < 32) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['JWT_SECRET'], message: 'must contain at least 32 characters in production' });
  for (const [name, urls] of [['VITE_APP_URL', [value.VITE_APP_URL]], ['DASHBOARD_URL', value.DASHBOARD_URL ? [value.DASHBOARD_URL] : []], ['CORS_ORIGIN', value.CORS_ORIGIN.split(',')]] as const) {
    for (const raw of urls) {
      try {
        const url = new URL(raw.trim());
        const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
        if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error();
      } catch {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: [name], message: 'must be an HTTPS URL (HTTP is allowed only on localhost)' });
      }
    }
  }
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues
    .map((issue) => `  • ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
  // eslint-disable-next-line no-console
  console.error('\n❌ Invalid environment configuration:\n' + issues + '\n');
  process.exit(1);
}

const env = parsed.data;

function parseCsv(value: string): string[] {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseJsonOptional(raw: string | undefined, name: string): GoogleServiceAccount {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GoogleServiceAccount;
  } catch (error) {
    throw new Error(
      `Invalid JSON in environment variable ${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function parseGoogleServiceAccount(): GoogleServiceAccount {
  const inlineJson = parseJsonOptional(env.GOOGLE_SERVICE_ACCOUNT, 'GOOGLE_SERVICE_ACCOUNT');
  if (inlineJson) {
    return inlineJson;
  }

  const filePath = env.GOOGLE_SERVICE_ACCOUNT_FILE;
  if (!filePath) {
    return null;
  }

  const resolvedPath = isAbsolute(filePath) ? filePath : resolve(process.cwd(), filePath);
  if (!existsSync(resolvedPath)) {
    throw new Error(`GOOGLE_SERVICE_ACCOUNT_FILE does not exist: ${resolvedPath}`);
  }

  try {
    const raw = readFileSync(resolvedPath, 'utf8');
    return JSON.parse(raw) as GoogleServiceAccount;
  } catch (error) {
    throw new Error(
      `Invalid JSON in GOOGLE_SERVICE_ACCOUNT_FILE: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

const appUrl = env.VITE_APP_URL;

export const config = {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  corsOrigins: parseCsv(env.CORS_ORIGIN),
  appUrl,
  dashboardUrl: env.DASHBOARD_URL ?? appUrl,
  pmoEmail: env.PMO_EMAIL,
  weeklyReportToEmail: env.WEEKLY_REPORT_TO_EMAIL,
  auth: {
    jwtSecret: env.JWT_SECRET,
    allowedLoginDomain: env.ALLOWED_LOGIN_DOMAIN.toLowerCase(),
    googleClientId: env.GOOGLE_CLIENT_ID ?? '',
    sessionCookieName: 'lumina2_session',
    secureCookies: env.NODE_ENV === 'production',
  },
  database: {
    url: env.DATABASE_URL,
  },
  googleSheets: {
    spreadsheetId: env.SPREADSHEET_ID ?? '',
    serviceAccount: parseGoogleServiceAccount(),
    spreadsheetIdEnvAllowlist: parseCsv(env.SPREADSHEET_ID_ENV_ALLOWLIST),
  },
  smtp: {
    host: env.SMTP_HOST ?? '',
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    user: env.SMTP_USER ?? '',
    pass: env.SMTP_PASS ?? '',
  },
  push: {
    enabled: Boolean(env.WEB_PUSH_VAPID_PUBLIC_KEY && env.WEB_PUSH_VAPID_PRIVATE_KEY && env.WEB_PUSH_VAPID_SUBJECT),
    publicKey: env.WEB_PUSH_VAPID_PUBLIC_KEY ?? '',
    privateKey: env.WEB_PUSH_VAPID_PRIVATE_KEY ?? '',
    subject: env.WEB_PUSH_VAPID_SUBJECT ?? '',
  },
  erp: {
    url: env.ERP_URL ?? '',
    username: env.ERP_USERNAME ?? '',
    password: env.ERP_PASSWORD ?? '',
  },
  cronSecret: env.CRON_SECRET ?? '',
  cronTimezone: env.CRON_TIMEZONE,
  cronEnabled: env.CRON_ENABLED,
  bootstrapAdminEmail: env.BOOTSTRAP_ADMIN_EMAIL ?? '',
  runSyncOnStart: env.RUN_SYNC_ON_START,
  allocationClaimDefaultCap: env.ALLOCATION_CLAIM_DEFAULT_CAP,
};
