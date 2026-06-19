import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../lib/prisma';
import { z } from 'zod';

const router = Router();

const DateRangeSchema = z.object({
  from:  z.string().datetime(),
  to:    z.string().datetime(),
});

// GET /api/v1/reports/daily-sales
router.get('/daily-sales', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { from, to } = DateRangeSchema.parse(req.query);
    const result = await prisma.$queryRaw`
      SELECT
        DATE(created_at) AS sale_date,
        COUNT(id)        AS total_orders,
        SUM(grand_total) AS total_revenue,
        SUM(total_tax)   AS total_tax,
        SUM(discount_amount) AS total_discounts
      FROM orders
      WHERE status NOT IN ('pending', 'cancelled')
        AND created_at BETWEEN ${new Date(from)} AND ${new Date(to)}
      GROUP BY DATE(created_at)
      ORDER BY sale_date DESC
    `;
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/v1/reports/item-popularity
router.get('/item-popularity', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { from, to } = DateRangeSchema.parse(req.query);
    const result = await prisma.$queryRaw`
      SELECT oi.item_name, oi.item_id,
        SUM(oi.quantity)    AS total_qty,
        SUM(oi.line_total)  AS total_revenue,
        COUNT(DISTINCT oi.order_id) AS order_count
      FROM order_items oi
      JOIN orders o ON o.id = oi.order_id
      WHERE o.status = 'completed'
        AND o.created_at BETWEEN ${new Date(from)} AND ${new Date(to)}
      GROUP BY oi.item_name, oi.item_id
      ORDER BY total_qty DESC
      LIMIT 50
    `;
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/v1/reports/payment-reconciliation
router.get('/payment-reconciliation', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { from, to } = DateRangeSchema.parse(req.query);
    const result = await prisma.$queryRaw`
      SELECT payment_method, payment_status,
        COUNT(id)    AS transaction_count,
        SUM(amount)  AS total_amount
      FROM payments
      WHERE created_at BETWEEN ${new Date(from)} AND ${new Date(to)}
      GROUP BY payment_method, payment_status
      ORDER BY total_amount DESC
    `;
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/v1/reports/peak-hours
router.get('/peak-hours', authenticate, requireRole('admin'), async (_req, res, next) => {
  try {
    const result = await prisma.$queryRaw`
      SELECT EXTRACT(HOUR FROM created_at) AS hour_of_day,
        TO_CHAR(created_at, 'Day')         AS day_of_week,
        COUNT(id)                          AS order_count,
        SUM(grand_total)                   AS total_revenue
      FROM orders WHERE status = 'completed'
      GROUP BY hour_of_day, day_of_week
      ORDER BY order_count DESC
    `;
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// GET /api/v1/reports/employee-consumption
router.get('/employee-consumption', authenticate, requireRole('admin'), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { from, to } = DateRangeSchema.parse(req.query);
    const result = await prisma.$queryRaw`
      SELECT u.id, u.full_name, u.employee_code, u.department,
        COUNT(o.id)    AS order_count,
        SUM(o.grand_total) AS total_spent
      FROM users u
      JOIN orders o ON o.customer_id = u.id
      WHERE o.status = 'completed'
        AND o.created_at BETWEEN ${new Date(from)} AND ${new Date(to)}
      GROUP BY u.id, u.full_name, u.employee_code, u.department
      ORDER BY total_spent DESC
    `;
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

export default router;
