import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { p } from '../utils/params';

const router = Router();

const StationSchema = z.object({
  name:       z.string().min(2).max(128),
  description: z.string().optional(),
  terminalId: z.string().max(64).optional(),
  isActive:   z.boolean().default(true),
});

router.get('/', authenticate, async (_req, res, next) => {
  try {
    const stations = await prisma.station.findMany({ where: { isActive: true } });
    res.json({ success: true, stations });
  } catch (err) { next(err); }
});

router.post('/', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = StationSchema.parse(req.body);
    const station = await prisma.station.create({ data });
    res.status(201).json({ success: true, station });
  } catch (err) { next(err); }
});

router.patch('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = StationSchema.partial().parse(req.body);
    const station = await prisma.station.update({ where: { id: p(req.params.id) }, data });
    res.json({ success: true, station });
  } catch (err) { next(err); }
});

// Assign operator to station
router.post('/:id/operators', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { operatorId } = z.object({ operatorId: z.string().uuid() }).parse(req.body);
    await prisma.stationOperator.upsert({
      where: { stationId_operatorId: { stationId: p(req.params.id), operatorId } },
      create: { stationId: p(req.params.id), operatorId, assignedById: req.user!.sub },
      update: { removedAt: null },
    });
    res.json({ success: true });
  } catch (err) { next(err); }
});

export default router;
