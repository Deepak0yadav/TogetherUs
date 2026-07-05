import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import { RedisStore } from 'connect-redis';
import { globalLimiter } from './middleware/rate-limit.js';
import passport from './modules/auth/passport.js';
import authRoutes from './modules/auth/routes.js';
import roomRoutes from './modules/room/routes.js';
import sessionRoutes from './modules/room/session-routes.js';
import coupleRoutes from './modules/auth/couple-routes.js';
import musicRoutes from './modules/music/routes.js';
import pdfRoutes from './modules/pdf/routes.js';
import chatRoutes from './modules/chat/routes.js';
import feedbackRoutes from './modules/feedback/routes.js';
import userSessionRoutes from './modules/session/session.routes.js';
import publicRoomRoutes from './modules/public-room/routes.js';
import publicProfileRoutes from './modules/public-room/profile.routes.js';
import eventsRoutes from './modules/events/events.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import lobbyRoutes from './modules/lobby/lobby.routes.js';
import statsRoutes from './modules/stats/routes.js';
import { requireAuth } from './modules/auth/auth-middleware.js';
import adminMiddleware from './middleware/admin-middleware.js';
import { getRedis } from './db/redis.js';
import { validateCloudinaryConfig } from './modules/public-room/publicProfileMedia.service.js';

const app = express();

validateCloudinaryConfig();


function normalizeOrigin(value = '') {
  return String(value).trim().replace(/\/$/, '');
}

const configuredOrigins = [
  process.env.FRONTEND_URL,
  ...(process.env.FRONTEND_URLS || '').split(',').map((v) => v.trim()).filter(Boolean),
  'https://www.togetherus.in',
  'https://togetherus.in',
]
  .map(normalizeOrigin)
  .filter(Boolean);

function isAllowedOrigin(origin) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (configuredOrigins.includes(normalized)) return true;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) return true;
  if (/^https:\/\/(www\.)?togetherus\.in$/i.test(normalized)) return true;
  if (/^http:\/\/localhost:51\d{2}$/i.test(normalized)) return true;
  if (/^http:\/\/127\.0\.0\.1:51\d{2}$/i.test(normalized)) return true;
  return false;
}

const corsOptions = {
  origin: (origin, cb) => {
    const allowed = isAllowedOrigin(origin);
    if (!allowed) {}
    cb(null, allowed);
  },
  credentials: true,
};

const isProduction = process.env.NODE_ENV === 'production';
const sessionTtlMs = 7 * 24 * 60 * 60 * 1000;
const sessionStore = new RedisStore({
  client: getRedis(),
  prefix: 'sess:togetherus:',
  ttl: Math.ceil(sessionTtlMs / 1000),
});

if (isProduction) {
  // Trust the reverse proxy so secure cookies work behind Caddy/Cloud LB.
  app.set('trust proxy', 1);
}

app.use(helmet({
  // This is a pure JSON API served from a different origin than the frontend;
  // a default CSP/CORP would block legitimate cross-origin fetches for no benefit.
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: false,
}));
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(globalLimiter);
app.use(express.json({ limit: '15mb' }));
app.use(cookieParser());
app.use(session({
  store: sessionStore,
  secret: process.env.SESSION_SECRET || 'togetheros-secret',
  resave: false,
  saveUninitialized: false,
  proxy: isProduction,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProduction,
    maxAge: sessionTtlMs,
  },
}));
app.use(passport.initialize());
app.use(passport.session());
app.get("/", (req, res) => {
  res.send("Backend is running - " + new Date().toISOString());
});

app.use('/api/auth', authRoutes);
app.use('/api/couples', coupleRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/rooms', sessionRoutes);

app.use('/api/session', userSessionRoutes);

app.use('/api/music', musicRoutes);
app.use('/api', pdfRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/public-room', publicRoomRoutes);
app.use('/api/profile', publicProfileRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/admin', requireAuth, adminMiddleware, adminRoutes);
app.use('/api/lobby', lobbyRoutes);
app.use('/api/stats', statsRoutes);
app.get('/api/health', (_, res) => res.json({ status: 'ok' }));
app.get('/api/health/media', (_, res) => {
  const cloudinaryOk = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET,
  );
  res.json({
    cloudinary: cloudinaryOk ? 'configured' : 'missing_credentials',
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME || null,
  });
});

app.use((err, req, res, next) => {
  console.error('[api] unhandled error', {
    method: req.method,
    path: req.originalUrl,
    message: err?.message,
    stack: err?.stack,
  });

  if (res.headersSent) {
    return next(err);
  }

  res.status(err?.statusCode || err?.status || 500).json({
    error: err?.message || 'Internal Server Error',
    details: process.env.NODE_ENV === 'production' ? undefined : err?.stack,
  });
});

export { app };
