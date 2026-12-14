import jwt from 'jsonwebtoken';

/**
 * Auth flow unit tests — focused on the pieces that don't require a DB.
 * Spec: lumina-plan.md task #17
 *
 * Integration tests for the Google OAuth round-trip + Employee provisioning
 * need a real Prisma + mocked Google API; tracked as follow-up.
 */
describe('Auth — domain allowlist', () => {
  // Pull `isAllowedCorporateAccount` style logic inline (mirrored from routes/auth.ts)
  // so the test is self-contained without needing to mock express/prisma here.
  function isAllowed(payload: any, allowedDomain: string) {
    const email = String(payload.email || '').toLowerCase();
    const hostedDomain = String(payload.hd || '').toLowerCase();
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    return hostedDomain === allowedDomain || (emailVerified && email.endsWith(`@${allowedDomain}`));
  }

  it('accepts a Google Workspace token with hd=example.test', () => {
    expect(isAllowed({ email: 'a@example.test', hd: 'example.test' }, 'example.test')).toBe(true);
  });

  it('accepts verified personal Google email on company domain', () => {
    expect(
      isAllowed({ email: 'b@example.test', email_verified: true }, 'example.test'),
    ).toBe(true);
  });

  it('rejects unverified email even on company domain', () => {
    expect(isAllowed({ email: 'c@example.test', email_verified: false }, 'example.test')).toBe(false);
  });

  it('rejects email from foreign domain', () => {
    expect(
      isAllowed({ email: 'd@gmail.com', email_verified: true, hd: 'gmail.com' }, 'example.test'),
    ).toBe(false);
  });
});

describe('Auth — JWT round-trip', () => {
  const secret = 'test-secret';

  it('signs a token and verifies the payload', () => {
    const token = jwt.sign({ sub: 'emp_abc', role: 'PM' }, secret, { expiresIn: '7d' });
    const decoded = jwt.verify(token, secret) as Record<string, unknown>;
    expect(decoded.sub).toBe('emp_abc');
    expect(decoded.role).toBe('PM');
  });

  it('rejects a token signed with a different secret', () => {
    const token = jwt.sign({ sub: 'emp_abc' }, 'other-secret');
    expect(() => jwt.verify(token, secret)).toThrow();
  });

  it('rejects an expired token', () => {
    const token = jwt.sign({ sub: 'emp_abc' }, secret, { expiresIn: '-1s' });
    expect(() => jwt.verify(token, secret)).toThrow(/jwt expired/i);
  });
});
