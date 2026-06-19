import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { hashPassword } from '../services/auth.service';
import { getOrCreateWallet } from '../services/wallet.service';
import { auditLog } from '../services/audit.service';
import { p } from '../utils/params';

const router = Router();

const CreateUserSchema = z.object({
  employeeCode: z.string().max(32).optional(),
  fullName:     z.string().min(2).max(128),
  email:        z.string().email(),
  phone:        z.string().max(20).optional(),
  password:     z.string().min(8).max(128),
  role:         z.enum(['admin', 'operator', 'employee']).default('employee'),
  department:   z.string().max(128).optional(),
  designation:  z.string().max(128).optional(),
  photoUrl:     z.string().url().optional(),
});

// POST /api/v1/users — Admin only
router.post('/', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = CreateUserSchema.parse(req.body);
    const passwordHash = await hashPassword(data.password);

    const user = await prisma.user.create({
      data: {
        ...data,
        password: undefined,
        passwordHash,
        createdById: req.user!.sub,
      } as any,
      select: { id: true, fullName: true, email: true, role: true, employeeCode: true },
    });

    // Auto-create wallet for employees
    if (data.role === 'employee') {
      await getOrCreateWallet(user.id);
    }

    await auditLog({
      actorId: req.user!.sub, actorRole: req.user!.role,
      action: 'create', entityType: 'users', entityId: user.id,
      newValue: { email: data.email, role: data.role }, ipAddress: req.ip,
    });

    res.status(201).json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/users — Admin only
router.get('/', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = '1', limit = '20', role, status, q } = req.query as Record<string, string>;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: any = { deletedAt: null };
    if (role)   where.role   = role;
    if (status) where.status = status;
    if (q)      where.fullName = { contains: q, mode: 'insensitive' };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: { id: true, fullName: true, email: true, role: true, status: true, department: true, employeeCode: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
      }),
      prisma.user.count({ where }),
    ]);

    res.json({ success: true, users, total });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/users/me — any authenticated user
router.get('/me', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: { id: true, fullName: true, email: true, role: true, status: true, department: true, photoUrl: true, employeeCode: true, mfaEnabled: true },
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/users/:id — Admin only
router.patch('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = CreateUserSchema.omit({ password: true, email: true }).partial().parse(req.body);
    const user = await prisma.user.update({
      where: { id: p(req.params.id) },
      data,
      select: { id: true, fullName: true, role: true, status: true },
    });

    await auditLog({
      actorId: req.user!.sub, actorRole: req.user!.role,
      action: 'update', entityType: 'users', entityId: user.id,
      newValue: data as object, ipAddress: req.ip,
    });

    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/users/:id — Admin only (soft delete)
router.delete('/:id', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (p(req.params.id) === req.user!.sub) {
      return res.status(400).json({ success: false, message: 'Cannot deactivate your own account' });
    }
    await prisma.user.update({
      where: { id: p(req.params.id) },
      data: { deletedAt: new Date(), status: 'inactive' },
    });
    await auditLog({
      actorId: req.user!.sub, actorRole: req.user!.role,
      action: 'delete', entityType: 'users', entityId: p(req.params.id) as string, ipAddress: req.ip,
    });
    res.json({ success: true, message: 'User deactivated' });
  } catch (err) {
    next(err);
  }
});

export default router;
