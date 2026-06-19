import express, { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import { rateLimit } from 'express-rate-limit';

import { logger } from './utils/logger';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';

// Route imports
import authRoutes       from './routes/auth.routes';
import userRoutes       from './routes/user.routes';
import rfidRoutes       from './routes/rfid.routes';
import walletRoutes     from './routes/wallet.routes';
import menuRoutes       from './routes/menu.routes';
import categoryRoutes   from './routes/category.routes';
import orderRoutes      from './routes/order.routes';
import paymentRoutes    from './routes/payment.routes';
import stationRoutes    from './routes/station.routes';
import reportRoutes     from './routes/report.routes';
import configRoutes     from './routes/config.routes';
import webhookRoutes    from './routes/webhook.routes';

const app = express();
const API = process.env.API_PREFIX ?? '/api/v1';

// ─── Security ───────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: (process.env.ALLOWED_ORIGINS ?? '').split(','),
  credentials: true,
}));

// ─── Webhooks need raw body — mount BEFORE json parser ──────
app.use(`${API}/webhooks`, webhookRoutes);

// ─── Body parsing ───────────────────────────────────────────
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(compression());

// ─── Logging ────────────────────────────────────────────────
app.use(morgan('combined', {
  stream: { write: (msg) => logger.http(msg.trimEnd()) },
}));

// ─── Global rate limiter ────────────────────────────────────
app.use(rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
}));

// ─── Health check ───────────────────────────────────────────
app.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

// ─── API Routes ─────────────────────────────────────────────
app.use(`${API}/auth`,       authRoutes);
app.use(`${API}/users`,      userRoutes);
app.use(`${API}/rfid`,       rfidRoutes);
app.use(`${API}/wallet`,     walletRoutes);
app.use(`${API}/menu`,       menuRoutes);
app.use(`${API}/categories`, categoryRoutes);
app.use(`${API}/orders`,     orderRoutes);
app.use(`${API}/payments`,   paymentRoutes);
app.use(`${API}/stations`,   stationRoutes);
app.use(`${API}/reports`,    reportRoutes);
app.use(`${API}/config`,     configRoutes);

// ─── Error handling ─────────────────────────────────────────
app.use(notFound);
app.use(errorHandler);

export default app;
