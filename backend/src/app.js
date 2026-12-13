import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import passport from './middleware/auth.js';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import swaggerSpec from './config/swagger.js';
import logger from './config/logger.js';
import { corsOptions } from './config/cors.js';

const app = express();

// Confiar no proxy reverso (Nginx) para obter IP real do cliente em rate limiting e auditoria
app.set('trust proxy', 1);

/**
 * Garante um windowMs seguro (entre 1 minuto e 24 horas), prevenindo TimeoutOverflowWarning (32-bit int)
 * caso RATE_LIMIT_WINDOW_MS esteja mal configurado no .env (ex: 1e+21).
 */
export const parseSafeRateLimitWindowMs = (rawValue) => {
  const DEFAULT_WINDOW = 15 * 60 * 1000; // 15 minutos
  const MIN_WINDOW = 60 * 1000; // 1 minuto
  const MAX_WINDOW = 24 * 60 * 60 * 1000; // 24 horas (bem abaixo de 2^31-1 ms)
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_WINDOW;
  return Math.min(Math.max(Math.floor(parsed), MIN_WINDOW), MAX_WINDOW);
};

// Segurança - configurar helmet para permitir imagens de qualquer origem
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "blob:", "*"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https:"],
      fontSrc: ["'self'", "https:", "data:"],
    },
  },
}));
app.use(cors(corsOptions));

// Rate limiting (mais permissivo em desenvolvimento)
const limiter = rateLimit({
  windowMs: parseSafeRateLimitWindowMs(process.env.RATE_LIMIT_WINDOW_MS),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS, 10) || (process.env.NODE_ENV === 'production' ? 200 : 1000),
  message: 'Muitas requisições deste IP, tente novamente mais tarde.',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Não bloquear webhooks legítimos (Email Inbound / TPagamento) nem dev local
    if (req.path?.startsWith('/webhooks/')) {
      return true;
    }
    if (process.env.NODE_ENV === 'development' && (req.ip === '::1' || req.ip === '127.0.0.1')) {
      return true;
    }
    return false;
  }
});
app.use('/api', limiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Passport
app.use(passport.initialize());

// Logging de requisições
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('user-agent')
  });
  next();
});

// Swagger UI - Documentação da API
app.use('/api-docs', swaggerUi.serve);
app.get('/api-docs', swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'T-Desk API Documentation'
}));

// Swagger JSON spec
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(swaggerSpec);
});

// Rotas
app.use('/api', routes);

// Servir apenas assets públicos (logos de organizações). Anexos privados são servidos via endpoints autenticados.
app.use('/uploads/logos', express.static('uploads/logos'));

// 404
app.use(notFound);

// Error handler
app.use(errorHandler);

export default app;
