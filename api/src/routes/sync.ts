import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole } from '../middleware/auth';
import { syncService } from '../services/GoogleSheetsSync';
import { validate } from '../middleware/validate';

const syncSheetSchema = z.object({
  sheetId: z.string().min(1),
  dryRun: z.boolean().optional(),
  force: z.boolean().optional(),
});

const router = Router();
router.use(requireAuth);

// ─── POST /api/sync — Manual Full Sync ───────────────────────────────────────
router.post('/', requireRole('Admin', 'PMO'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const dryRun = req.body.dryRun === true || req.query.dryRun === 'true';
    const force = req.body.force === true || req.query.force === 'true';
    const triggeredBy = (req as any).user ? `manual:${(req as any).user.sub}` : undefined;
    const result = await syncService.runFullSync(triggeredBy, { dryRun, force });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ─── GET /api/sync/mappings — Available sheet mappings ───────────────────────
router.get('/mappings', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const mappings = syncService.getAvailableMappings();
    res.json(mappings);
  } catch (err) {
    next(err);
  }
});

// ─── POST /api/sync/sheet — Sync specific sheet ─────────────────────────────
router.post('/sheet', requireRole('Admin', 'PMO'), validate({ body: syncSheetSchema }), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { sheetId } = req.body;
    const dryRun = req.body.dryRun === true || req.query.dryRun === 'true';
    const force = req.body.force === true || req.query.force === 'true';
    const triggeredBy = (req as any).user ? `manual:${(req as any).user.sub}` : undefined;
    const result = await syncService.syncSpecificSheet(sheetId, triggeredBy, { dryRun, force });
    res.json({ success: true, message: `Synced ${sheetId} successfully`, result });
  } catch (err) {
    next(err);
  }
});

export default router;
