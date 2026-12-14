const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { checkConnection } = require('./db');
const authRoutes = require('./routes/auth');
const parcelRoutes = require('./routes/parcels');
const quoteRoutes = require('./routes/quotes');

const app = express();
const PORT = process.env.PORT || 5000;

app.set('trust proxy', 1);

function normalizeOrigin(origin) {
  return String(origin || '').trim().replace(/\/+$/, '');
}

const envOrigins = [
  ...(process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : []),
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : []),
  ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : []),
]
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    'https://transglobe-logistics.com',
    'https://www.transglobe-logistics.com',
    'https://wwil.vercel.app',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    ...envOrigins,
  ])
);

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const normalized = normalizeOrigin(origin);
    if (allowedOrigins.includes(normalized)) return callback(null, true);
    try {
      const parsed = new URL(normalized);
      if (
        parsed.protocol === 'https:' &&
        (parsed.hostname === 'transglobe-logistics.com' ||
          parsed.hostname.endsWith('.transglobe-logistics.com') ||
          parsed.hostname.endsWith('.vercel.app'))
      ) {
        return callback(null, true);
      }
    } catch {
      return callback(null, false);
    }
    console.warn(`[CORS] Blocked request from unauthorized origin: ${origin}`);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
  credentials: true,
  optionsSuccessStatus: 204,
};

// Middleware
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request Logging (Development)
app.use((req, res, next) => {
  if (process.env.NODE_ENV !== 'test') {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  }
  next();
});

// Health & System Status Endpoint
app.get('/api/health', async (req, res) => {
  const dbStatus = await checkConnection();
  res.json({
    status: 'online',
    service: 'WWIL Enterprise Logistics Backend Engine',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

// Mount Domain API Routes
app.use('/api/auth', authRoutes);
app.use('/api/parcels', parcelRoutes);
app.use('/api/quotes', quoteRoutes);

// 404 Catch-All Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Unhandled Server Error]:', err);
  res.status(500).json({
    success: false,
    error: 'Internal Server Error. Please consult operations logs.',
  });
});

// Start Server
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🚀 WWIL Logistics API Server running on port ${PORT}`);
    console.log(`   Health Check: http://localhost:${PORT}/api/health`);
    console.log(`   Parcels API:  http://localhost:${PORT}/api/parcels`);
    console.log(`   Quotes API:   http://localhost:${PORT}/api/quotes`);
    console.log(`   Auth API:     http://localhost:${PORT}/api/auth/login`);
    console.log(`=======================================================`);
  });
}

module.exports = app;
