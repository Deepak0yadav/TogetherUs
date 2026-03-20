import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import session from 'express-session';
import passport from './modules/auth/passport.js';
import authRoutes from './modules/auth/routes.js';
import roomRoutes from './modules/room/routes.js';
import sessionRoutes from './modules/room/session-routes.js';
import coupleRoutes from './modules/auth/couple-routes.js';
import musicRoutes from './modules/music/routes.js';

const app = express();

const frontendOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || origin === frontendOrigin ||
        /^http:\/\/localhost:51\d{2}$/.test(origin) ||
        /^http:\/\/127\.0\.0\.1:51\d{2}$/.test(origin)) {
      cb(null, true);
    } else {
      cb(null, false);
    }
  },
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());
app.use(session({
  secret: process.env.SESSION_SECRET || 'togetheros-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: process.env.NODE_ENV === 'production', maxAge: 7 * 24 * 60 * 60 * 1000 },
}));
app.use(passport.initialize());
app.use(passport.session());

app.use('/api/auth', authRoutes);
app.use('/api/couples', coupleRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/rooms', sessionRoutes);

app.use('/api/music', musicRoutes);
app.get('/api/health', (_, res) => res.json({ status: 'ok' }));

export { app };
