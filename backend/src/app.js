import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { env, getConfigStatus } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import quizRoutes from './routes/quizRoutes.js';
import summaryRoutes from './routes/summaryRoutes.js';

export function createApp({ authMiddlewareOverride } = {}) {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());

  const allowedOrigins = env.frontendUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin) || allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        if (env.nodeEnv !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    },
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    const config = getConfigStatus();
    res.status(config.ready ? 200 : 503).json({
      service: 'campus-copilot-api',
      status: config.ready ? 'ok' : 'configuration_required',
      timestamp: new Date().toISOString(),
      config: {
        ready: config.ready,
        supabaseConfigured: config.supabaseConfigured,
        geminiConfigured: config.geminiConfigured,
        missing: config.missing,
        geminiModel: env.geminiModel,
        geminiEmbeddingModel: env.geminiEmbeddingModel,
        maxFileSizeMb: env.maxFileSizeMb,
      },
    });
  });

  if (authMiddlewareOverride) {
    app.use('/api', authMiddlewareOverride);
  }

  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api', chatRoutes);
  app.use('/api/quizzes', quizRoutes);
  app.use('/api/summaries', summaryRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
