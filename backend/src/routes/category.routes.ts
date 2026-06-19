import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { cacheDelPattern } from '../lib/redis';
import { p } from '../utils/params';

const router = Router();
const CategorySchema = z.object({
  name:         z.string().min(2).max(128),
  description:  z.string().max(512).optional(),
  imageUrl:     z.string().url().optional(),
  displayOrder: z.number().int().default(0),
  isActive:     z.boolean().default(true),
});

router.get('/', async (_req, res, next) => {
  try {
    const cats = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
    });
    res.json({ success: true, categories: cats });
  } catch (err) { next(err); }
});

router.post('/', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = CategorySchema.parse(req.body);
    const cat = await prisma.category.create({ data: { ...data, createdById: req.user!.sub } });
    await cacheDelPattern('menu:*');
    res.status(201).json({ success: true, category: cat });
  } catch (err) { next(err); }
});

router.patch('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = CategorySchema.partial().parse(req.body);
    const cat = await prisma.category.update({ where: { id: p(req.params.id) }, data });
    await cacheDelPattern('menu:*');
    res.json({ success: true, category: cat });
  } catch (err) { next(err); }
});

router.delete('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.category.update({ where: { id: p(req.params.id) }, data: { isActive: false } });
    await cacheDelPattern('menu:*');
    res.json({ success: true });
  } catch (err) { next(err); }
});

export default router;
