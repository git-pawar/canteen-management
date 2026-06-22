import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { cacheGet, cacheSet, cacheDelPattern } from '../lib/redis';
import { auditLog } from '../services/audit.service';
import { p } from '../utils/params';
import { serialiseItem, serialiseCategory } from '../utils/serialise';

const router = Router();

const MenuItemSchema = z.object({
  categoryId:          z.string().uuid(),
  name:                z.string().min(2).max(256),
  description:         z.string().max(512).optional(),
  imageUrl:            z.string().url().optional(),
  unit:                z.string().min(1).max(32).default('1 Portion'),
  basePrice:           z.number().min(0),
  currentPrice:        z.number().min(0),
  dietaryType:         z.enum(['veg', 'non_veg', 'vegan', 'contains_egg']).default('veg'),
  allergens:           z.array(z.string()).optional(),
  preparationTimeMins: z.number().int().min(1).max(120).default(10),
  status:              z.enum(['available', 'out_of_stock', 'discontinued']).default('available'),
  isFeatured:          z.boolean().default(false),
  displayOrder:        z.number().int().default(0),
  sku:                 z.string().max(64).optional(),
});

// GET /api/v1/menu — public; cached
router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const cacheKey = 'menu:all';
    const cached = await cacheGet(cacheKey);
    if (cached) return res.json({ success: true, ...cached, fromCache: true });

    const categories = await prisma.category.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: {
        items: {
          where: { status: { not: 'discontinued' } },
          orderBy: { displayOrder: 'asc' },
        },
      },
    });

    // Coerce Prisma Decimal → number so the frontend gets proper numeric types
    const normalisedCategories = categories.map(serialiseCategory);
    const payload = { categories: normalisedCategories };
    await cacheSet(cacheKey, payload, 60);
    res.json({ success: true, ...payload });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/menu/:id
router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const item = await prisma.menuItem.findUnique({
      where: { id: p(req.params.id) },
      include: { category: true },
    });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });
    res.json({ success: true, item: serialiseItem(item) });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/menu — admin only
router.post('/', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = MenuItemSchema.parse(req.body);
    const item = await prisma.menuItem.create({
      data: { ...data, createdById: req.user!.sub },
    });
    await cacheDelPattern('menu:*');
    await auditLog({ actorId: req.user!.sub, actorRole: req.user!.role, action: 'create', entityType: 'menu_items', entityId: item.id, newValue: data });
    res.status(201).json({ success: true, item: serialiseItem(item) });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/menu/:id — admin only
router.patch('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = MenuItemSchema.partial().parse(req.body);
    const existing = await prisma.menuItem.findUnique({ where: { id: p(req.params.id) } });
    if (!existing) return res.status(404).json({ success: false, message: 'Item not found' });

    // Track price change
    if (data.currentPrice !== undefined && Number(data.currentPrice) !== Number(existing.currentPrice)) {
      await prisma.itemPriceHistory.create({
        data: {
          itemId: existing.id,
          oldPrice: existing.currentPrice,
          newPrice: data.currentPrice,
          reason: req.body.priceChangeReason ?? 'Manual update',
          changedById: req.user!.sub,
        },
      });
    }

    const item = await prisma.menuItem.update({ where: { id: p(req.params.id) }, data });
    await cacheDelPattern('menu:*');
    await auditLog({ actorId: req.user!.sub, actorRole: req.user!.role, action: 'update', entityType: 'menu_items', entityId: item.id, oldValue: existing as any, newValue: data });
    res.json({ success: true, item: serialiseItem(item) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/menu/:id — admin only (soft: set discontinued)
router.delete('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const item = await prisma.menuItem.update({
      where: { id: p(req.params.id) },
      data: { status: 'discontinued' },
    });
    await cacheDelPattern('menu:*');
    await auditLog({ actorId: req.user!.sub, actorRole: req.user!.role, action: 'delete', entityType: 'menu_items', entityId: item.id });
    res.json({ success: true, message: 'Item discontinued' });
  } catch (err) {
    next(err);
  }
});

export default router;
