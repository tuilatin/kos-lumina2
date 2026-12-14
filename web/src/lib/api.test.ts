import { beforeAll, afterAll, beforeEach, expect, it, vi } from 'vitest';
import { AxiosError } from 'axios';

let api: typeof import('./api')['default'];
const expired = vi.fn();
beforeAll(async () => {
  vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:4000');
  api = (await import('./api')).default;
  api.defaults.adapter = async config => {
    throw new AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, { status: 401, statusText: 'Unauthorized', data: {}, headers: {}, config });
  };
  window.addEventListener('lumina:session-expired', expired);
});
afterAll(() => {
  window.removeEventListener('lumina:session-expired', expired);
  vi.unstubAllEnvs();
});
beforeEach(() => expired.mockClear());

it.each(['/api/auth/me', '/api/auth/google', '/api/auth/logout'])('does not expire a session for an expected auth failure at %s', async url => {
  await expect(api.get(url)).rejects.toBeInstanceOf(AxiosError);
  expect(expired).not.toHaveBeenCalled();
});

it('still notifies the app when a protected business request returns 401', async () => {
  await expect(api.get('/api/projects')).rejects.toBeInstanceOf(AxiosError);
  expect(expired).toHaveBeenCalledTimes(1);
});
