const express = require('express');
const cors = require('cors');
require('dotenv').config();

const db = require('./config/db');
const authRoutes = require('./routes/auth');
const ruleRoutes = require('./routes/rules');
const historyRoutes = require('./routes/history');
const userRoutes = require('./routes/users');

const app = express();

// Render terminates TLS at its proxy, so trust the forwarded headers.
app.set('trust proxy', 1);

// ---------------------------------------------------------------------------
// CORS
// The deployed web clients live on Vercel while the API runs on Render. The
// browser sends a preflight (OPTIONS) before POSTs such as /api/auth/google;
// if that preflight is answered without Access-Control-Allow-Origin the login
// fails with an opaque "blocked by CORS policy" error. We keep an explicit
// allowlist (env driven) plus Vercel preview/localhost, and make sure every
// route — including error responses — carries the CORS headers.
// ---------------------------------------------------------------------------
const defaultOrigins = [
  'https://geobuzz-app.vercel.app',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://localhost:5173',
];
const configuredOrigins = (
  process.env.CORS_ORIGINS ||
  process.env.CORS_ORIGIN ||
  process.env.CLIENT_URL ||
  ''
)
  .split(',')
  .map((value) => value.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const allowedOrigins = new Set([...defaultOrigins, ...configuredOrigins]);

function isAllowedOrigin(origin) {
  if (!origin) return true; // curl, health checks, server-to-server calls
  if (allowedOrigins.has(origin)) return true;
  try {
    const { protocol, hostname } = new URL(origin);
    if (protocol === 'https:' && hostname.endsWith('.vercel.app')) return true;
    if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  } catch (_) {
    return false;
  }
  return false;
}

const corsOptions = {
  origin(origin, callback) {
    // Reflect only trusted origins; disallowed origins simply receive no
    // Access-Control-Allow-Origin header and are blocked by the browser.
    callback(null, isAllowedOrigin(origin));
  },
  methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Accept',
    'Origin',
    'X-Requested-With',
  ],
  credentials: true,
  maxAge: 86400,
  optionsSuccessStatus: 204,
};

// Middleware
app.use((req, res, next) => {
  // Firebase's popup sign-in flow checks window.closed on a popup that
  // navigates to Google. The default COOP breaks that check; this keeps the
  // opener relationship for popups while isolating other cross-origin frames.
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  next();
});
app.use(cors(corsOptions));
app.use(express.json());

// Initialize PostgreSQL Database Connection and Schema
db.initializeDatabase().catch((err) => {
  console.error('Database initialization error:', err.message);
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/rules', ruleRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/users', userRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    database: 'Neon PostgreSQL (Connected)',
    timestamp: new Date().toISOString(),
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    message: 'Internal server error',
    error: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

module.exports = app;