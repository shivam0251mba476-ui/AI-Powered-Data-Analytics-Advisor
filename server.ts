import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { DatasetProfile } from './src/types/analytics.ts';
import {
  analyzeDatasetWithGemini,
  classifyGeminiError,
  GEMINI_MODEL,
  isGeminiConfigured,
  testGeminiConnection,
} from './server/geminiService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Lightweight in-memory rate limiter for public deployment protection
const requestTimestamps = new Map<string, number[]>();
const RATE_WINDOW_MS = 60 * 1000;
const MAX_ANALYZE_PER_MINUTE = 12;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const prev = requestTimestamps.get(ip) || [];
  const recent = prev.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_ANALYZE_PER_MINUTE) {
    requestTimestamps.set(ip, recent);
    return false;
  }
  recent.push(now);
  requestTimestamps.set(ip, recent);
  return true;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    configured: isGeminiConfigured(),
    model: GEMINI_MODEL,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/gemini/test', async (_req, res) => {
  const result = await testGeminiConnection();
  const httpStatus = result.ok ? 200 : result.configured ? 502 : 200;
  res.status(httpStatus).json(result);
});

app.post('/api/analyze', async (req, res) => {
  const clientIp = req.ip || 'unknown';
  if (!checkRateLimit(clientIp)) {
    res.status(429).json({
      error: 'Too many analysis requests from this client. Please wait a minute before retrying.',
      code: 'RATE_LIMITED',
    });
    return;
  }

  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured in the server environment. Configure it in Settings > Secrets.',
      code: 'NOT_CONFIGURED',
    });
    return;
  }

  const body = req.body as {
    profile?: DatasetProfile;
    selectedTargetVariable?: string | null;
    customObjectiveNote?: string | null;
  };

  if (!body || !body.profile || !Array.isArray(body.profile.columns) || body.profile.columns.length === 0) {
    res.status(400).json({
      error: 'A valid dataset profile with at least one column is required.',
      code: 'INVALID_PAYLOAD',
    });
    return;
  }

  if (body.selectedTargetVariable) {
    const exists = body.profile.columns.some((c) => c.name === body.selectedTargetVariable);
    if (!exists) {
      res.status(400).json({
        error: `Selected target variable "${body.selectedTargetVariable}" does not exist in the dataset.`,
        code: 'INVALID_TARGET',
      });
      return;
    }
  }

  try {
    const analysis = await analyzeDatasetWithGemini(
      body.profile,
      body.selectedTargetVariable,
      body.customObjectiveNote
    );
    res.json({ analysis });
  } catch (err) {
    const info = classifyGeminiError(err);
    res.status(info.status).json({
      error: info.message,
      code: info.code,
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
