import { ForbiddenError } from '../errors';
import { Router, Request, Response, NextFunction } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { projectWritebackModeSchema, weeklyReportRecipientSchema } from '../schemas/settings';
import { getProjectWritebackMode, getWeeklyReportToEmail, setProjectWritebackMode, setWeeklyReportToEmail } from '../services/appSettings';
import { config } from '../config';

const router = Router();

router.use(requireAuth);

router.get('/project-writeback-mode', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const mode = await getProjectWritebackMode();
    res.json({ mode });
  } catch (error) {
    next(error);
  }
});

router.patch('/project-writeback-mode', requireRole('Admin'), validate({ body: projectWritebackModeSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (req.body.mode !== 'db_only') throw new ForbiddenError('Google Sheets writeback is disabled in local. Use DB only.');
    const mode = await setProjectWritebackMode(req.body.mode);
    res.json({ mode });
  } catch (error) {
    next(error);
  }
});

router.get('/weekly-report-recipient', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const email = await getWeeklyReportToEmail(config.weeklyReportToEmail);
    res.json({ email });
  } catch (error) {
    next(error);
  }
});

router.patch('/weekly-report-recipient', requireRole('Admin'), validate({ body: weeklyReportRecipientSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const email = await setWeeklyReportToEmail(req.body.email);
    res.json({ email });
  } catch (error) {
    next(error);
  }
});

export default router;
