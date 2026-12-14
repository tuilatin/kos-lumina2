jest.mock('node-cron', () => ({ __esModule: true, default: { schedule: jest.fn() } }));
jest.mock('../src/db', () => ({ __esModule: true, default: {} }));
jest.mock('../src/services/emailService', () => ({ sendEmail: jest.fn() }));
jest.mock('../src/config', () => ({ config: { cronEnabled: true, cronTimezone: 'Asia/Ho_Chi_Minh' } }));
import cron from 'node-cron';
import { config } from '../src/config';
import { initCronJobs } from '../src/cron';
beforeEach(() => { jest.clearAllMocks(); });
it('does not schedule email jobs on API instances with cron disabled', () => {
  (config as any).cronEnabled = false;
  initCronJobs();
  expect(cron.schedule).not.toHaveBeenCalled();
});
it('schedules both jobs in the configured timezone on the designated instance', () => {
  (config as any).cronEnabled = true;
  initCronJobs();
  expect(cron.schedule).toHaveBeenCalledTimes(2);
  expect(cron.schedule).toHaveBeenCalledWith('0 8 * * 1', expect.any(Function), { timezone: 'Asia/Ho_Chi_Minh' });
  expect(cron.schedule).toHaveBeenCalledWith('0 9 * * *', expect.any(Function), { timezone: 'Asia/Ho_Chi_Minh' });
});
