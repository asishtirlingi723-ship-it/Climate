import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  deletePredictionHistory,
  getModelEvaluations,
  initDatabase,
  insertPredictionHistory,
  listContactMessages,
  listPredictionHistory,
  queryHistoricalWeather,
  saveContactMessage,
  saveModelEvaluations,
  seedHistoricalWeather,
} from './server/db.ts';
import { mlEngine } from './server/ml.ts';

const PORT = 3000;

async function startServer() {
  initDatabase();
  const { records, evaluations } = mlEngine.initialize();
  seedHistoricalWeather(records);
  saveModelEvaluations(evaluations);

  // Seed initial real ML predictions if history table is empty
  if (listPredictionHistory(1).length === 0) {
    const starterForecasts = [
      { location: 'New York', targetDate: '2026-06-15' },
      { location: 'London', targetDate: '2026-07-20' },
      { location: 'Tokyo', targetDate: '2026-09-10' },
    ];
    for (const item of starterForecasts) {
      const pred = mlEngine.predict(item);
      insertPredictionHistory({
        target_date: pred.targetDate,
        location: pred.location,
        input_parameters: {
          mode: 'seasonal_climatology',
          referenceDate: pred.baselineContext.referenceDate,
        },
        predicted_temperature: pred.predictedTemperature,
        predicted_min_temperature: pred.predictedMinTemperature,
        predicted_max_temperature: pred.predictedMaxTemperature,
        predicted_humidity: pred.predictedHumidity,
        predicted_rainfall: pred.predictedRainfall,
        predicted_wind_speed: pred.predictedWindSpeed,
        predicted_pressure: pred.predictedPressure,
        weather_condition: pred.weatherCondition,
        model_used: pred.bestModels.temperature,
      });
    }
  }

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.get('/api/overview', (_req, res) => {
    try {
      const overview = mlEngine.getOverview();
      res.json(overview);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/weather/historical', (req, res) => {
    try {
      const city = typeof req.query.city === 'string' ? req.query.city : 'New York';
      const limit = Math.min(365, Math.max(14, Number(req.query.limit) || 120));
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;

      const recordsDesc = queryHistoricalWeather({
        location: city,
        startDate,
        endDate,
        limit,
      });
      const historical = [...recordsDesc].reverse();
      const comparisons = mlEngine.getTestComparisons(city, Math.min(90, limit));

      res.json({
        city,
        historical,
        comparisons,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/models/metrics', (_req, res) => {
    try {
      const evaluationsRows = getModelEvaluations();
      const overview = mlEngine.getOverview();
      res.json({
        evaluations: evaluationsRows,
        cleaningReport: overview.cleaningReport,
        correlations: overview.correlations,
      });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/predict', (req, res) => {
    try {
      const { location, targetDate, overridePrevTemp, overrideHumidity, overridePressure, overrideWind } = req.body ?? {};
      if (!location || typeof location !== 'string') {
        return res.status(400).json({ error: 'Please select a valid city.' });
      }
      if (!targetDate || typeof targetDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
        return res.status(400).json({ error: 'Please select a valid forecast date (YYYY-MM-DD).' });
      }

      const toNumOrUndef = (v: unknown) => {
        if (v === undefined || v === null || v === '') return undefined;
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
      };

      const prediction = mlEngine.predict({
        location,
        targetDate,
        overridePrevTemp: toNumOrUndef(overridePrevTemp),
        overrideHumidity: toNumOrUndef(overrideHumidity),
        overridePressure: toNumOrUndef(overridePressure),
        overrideWind: toNumOrUndef(overrideWind),
      });

      const savedRow = insertPredictionHistory({
        target_date: prediction.targetDate,
        location: prediction.location,
        input_parameters: {
          overridePrevTemp: toNumOrUndef(overridePrevTemp) ?? null,
          overrideHumidity: toNumOrUndef(overrideHumidity) ?? null,
          overridePressure: toNumOrUndef(overridePressure) ?? null,
          overrideWind: toNumOrUndef(overrideWind) ?? null,
        },
        predicted_temperature: prediction.predictedTemperature,
        predicted_min_temperature: prediction.predictedMinTemperature,
        predicted_max_temperature: prediction.predictedMaxTemperature,
        predicted_humidity: prediction.predictedHumidity,
        predicted_rainfall: prediction.predictedRainfall,
        predicted_wind_speed: prediction.predictedWindSpeed,
        predicted_pressure: prediction.predictedPressure,
        weather_condition: prediction.weatherCondition,
        model_used: prediction.bestModels.temperature,
      });

      res.json({
        prediction,
        savedRecord: savedRow,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.get('/api/predictions', (req, res) => {
    try {
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
      const city = typeof req.query.city === 'string' ? req.query.city : undefined;
      const rows = listPredictionHistory(limit, city);
      res.json({ predictions: rows });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.delete('/api/predictions/:id', (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'Invalid prediction record ID.' });
      }
      const deleted = deletePredictionHistory(id);
      if (!deleted) {
        return res.status(404).json({ error: 'Prediction record not found.' });
      }
      res.json({ deleted: true, id });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/contact', (req, res) => {
    try {
      const { name, email, subject, message } = req.body ?? {};
      if (!name || typeof name !== 'string' || name.trim().length < 2) {
        return res.status(400).json({ error: 'Please enter your full name.' });
      }
      if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        return res.status(400).json({ error: 'Please enter a valid email address.' });
      }
      if (!subject || typeof subject !== 'string' || subject.trim().length < 3) {
        return res.status(400).json({ error: 'Please enter a subject.' });
      }
      if (!message || typeof message !== 'string' || message.trim().length < 10) {
        return res.status(400).json({ error: 'Message must be at least 10 characters long.' });
      }

      const saved = saveContactMessage({
        name: name.trim(),
        email: email.trim(),
        subject: subject.trim(),
        message: message.trim(),
      });
      res.json({ success: true, id: saved.id, createdAt: saved.created_at });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/contact', (_req, res) => {
    try {
      res.json({ messages: listContactMessages(10) });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/project-files', (_req, res) => {
    try {
      const rootDir = path.resolve(process.cwd(), 'weather_prediction');
      const files: Array<{ path: string; language: string; preview: string; lines: number }> = [];

      const walk = (dir: string) => {
        if (!fs.existsSync(dir)) return;
        const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
        for (const entry of entries) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            if (entry.name === '__pycache__' || entry.name === 'saved_models') continue;
            walk(full);
          } else {
            const rel = path.relative(process.cwd(), full);
            const ext = path.extname(entry.name);
            const lang =
              ext === '.py'
                ? 'python'
                : ext === '.html'
                ? 'html'
                : ext === '.css'
                ? 'css'
                : ext === '.js'
                ? 'javascript'
                : ext === '.csv'
                ? 'csv'
                : ext === '.md'
                ? 'markdown'
                : 'text';
            const content = fs.readFileSync(full, 'utf8');
            const allLines = content.split(/\r?\n/);
            const preview =
              ext === '.csv' ? allLines.slice(0, 16).join('\n') + `\n... (${allLines.length - 1} total rows)` : content;
            files.push({
              path: rel,
              language: lang,
              preview,
              lines: allLines.length,
            });
          }
        }
      };

      walk(rootDir);
      res.json({ files });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClimaCast ML server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
