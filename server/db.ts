import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';

export interface WeatherRecord {
  id?: number;
  date: string;
  location: string;
  temperature: number;
  min_temperature: number;
  max_temperature: number;
  humidity: number;
  rainfall: number;
  wind_speed: number;
  atmospheric_pressure: number;
}

export interface PredictionHistoryRow {
  id: number;
  target_date: string;
  location: string;
  input_parameters: string;
  predicted_temperature: number;
  predicted_min_temperature: number;
  predicted_max_temperature: number;
  predicted_humidity: number;
  predicted_rainfall: number;
  predicted_wind_speed: number;
  predicted_pressure: number;
  weather_condition: string;
  model_used: string;
  created_at: string;
}

export interface ModelEvaluationRow {
  id?: number;
  target_variable: string;
  algorithm: string;
  mae: number;
  mse: number;
  rmse: number;
  r2: number;
  is_best: number;
  train_size: number;
  test_size: number;
  split_date: string;
  trained_at: string;
}

export interface ContactMessageInput {
  name: string;
  email: string;
  subject: string;
  message: string;
}

const DB_PATH = path.resolve(process.cwd(), 'weather_prediction.db');
const db = new DatabaseSync(DB_PATH);

export function initDatabase(): void {
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      organization TEXT DEFAULT 'Meteorology Research',
      role TEXT DEFAULT 'analyst',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS historical_weather (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      location TEXT NOT NULL,
      temperature REAL NOT NULL,
      min_temperature REAL NOT NULL,
      max_temperature REAL NOT NULL,
      humidity REAL NOT NULL,
      rainfall REAL NOT NULL,
      wind_speed REAL NOT NULL,
      atmospheric_pressure REAL NOT NULL,
      UNIQUE(date, location)
    );

    CREATE INDEX IF NOT EXISTS idx_hist_location_date
      ON historical_weather(location, date);

    CREATE TABLE IF NOT EXISTS prediction_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_date TEXT NOT NULL,
      location TEXT NOT NULL,
      input_parameters TEXT NOT NULL,
      predicted_temperature REAL NOT NULL,
      predicted_min_temperature REAL NOT NULL,
      predicted_max_temperature REAL NOT NULL,
      predicted_humidity REAL NOT NULL,
      predicted_rainfall REAL NOT NULL,
      predicted_wind_speed REAL NOT NULL,
      predicted_pressure REAL NOT NULL,
      weather_condition TEXT NOT NULL,
      model_used TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS model_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      target_variable TEXT NOT NULL,
      algorithm TEXT NOT NULL,
      mae REAL NOT NULL,
      mse REAL NOT NULL,
      rmse REAL NOT NULL,
      r2 REAL NOT NULL,
      is_best INTEGER NOT NULL DEFAULT 0,
      train_size INTEGER NOT NULL,
      test_size INTEGER NOT NULL,
      split_date TEXT NOT NULL,
      trained_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS contact_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (userCount.count === 0) {
    db.prepare(
      'INSERT INTO users (full_name, email, organization, role) VALUES (?, ?, ?, ?)'
    ).run('Default Research Analyst', 'analyst@climacast.edu', 'Atmospheric Data Lab', 'lead_researcher');
  }
}

export function getHistoricalCount(): number {
  const row = db.prepare('SELECT COUNT(*) as count FROM historical_weather').get() as { count: number };
  return row.count;
}

export function seedHistoricalWeather(records: WeatherRecord[]): void {
  const existing = getHistoricalCount();
  if (existing >= records.length) {
    return;
  }

  db.exec('DELETE FROM historical_weather');
  const insert = db.prepare(`
    INSERT OR REPLACE INTO historical_weather (
      date, location, temperature, min_temperature, max_temperature,
      humidity, rainfall, wind_speed, atmospheric_pressure
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  try {
    for (const r of records) {
      insert.run(
        r.date,
        r.location,
        r.temperature,
        r.min_temperature,
        r.max_temperature,
        r.humidity,
        r.rainfall,
        r.wind_speed,
        r.atmospheric_pressure
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function saveModelEvaluations(rows: ModelEvaluationRow[]): void {
  db.exec('DELETE FROM model_evaluations');
  const stmt = db.prepare(`
    INSERT INTO model_evaluations (
      target_variable, algorithm, mae, mse, rmse, r2, is_best,
      train_size, test_size, split_date, trained_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  try {
    for (const r of rows) {
      stmt.run(
        r.target_variable,
        r.algorithm,
        r.mae,
        r.mse,
        r.rmse,
        r.r2,
        r.is_best,
        r.train_size,
        r.test_size,
        r.split_date,
        r.trained_at
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function getModelEvaluations(): ModelEvaluationRow[] {
  return db
    .prepare('SELECT * FROM model_evaluations ORDER BY target_variable, rmse ASC')
    .all() as unknown as ModelEvaluationRow[];
}

export function insertPredictionHistory(entry: {
  target_date: string;
  location: string;
  input_parameters: Record<string, unknown>;
  predicted_temperature: number;
  predicted_min_temperature: number;
  predicted_max_temperature: number;
  predicted_humidity: number;
  predicted_rainfall: number;
  predicted_wind_speed: number;
  predicted_pressure: number;
  weather_condition: string;
  model_used: string;
}): PredictionHistoryRow {
  const result = db
    .prepare(`
      INSERT INTO prediction_history (
        target_date, location, input_parameters,
        predicted_temperature, predicted_min_temperature, predicted_max_temperature,
        predicted_humidity, predicted_rainfall, predicted_wind_speed,
        predicted_pressure, weather_condition, model_used
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.target_date,
      entry.location,
      JSON.stringify(entry.input_parameters),
      entry.predicted_temperature,
      entry.predicted_min_temperature,
      entry.predicted_max_temperature,
      entry.predicted_humidity,
      entry.predicted_rainfall,
      entry.predicted_wind_speed,
      entry.predicted_pressure,
      entry.weather_condition,
      entry.model_used
    );

  return db
    .prepare('SELECT * FROM prediction_history WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as unknown as PredictionHistoryRow;
}

export function listPredictionHistory(limit = 50, city?: string): PredictionHistoryRow[] {
  if (city && city !== 'All') {
    return db
      .prepare('SELECT * FROM prediction_history WHERE location = ? ORDER BY id DESC LIMIT ?')
      .all(city, limit) as unknown as PredictionHistoryRow[];
  }
  return db
    .prepare('SELECT * FROM prediction_history ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as PredictionHistoryRow[];
}

export function deletePredictionHistory(id: number): boolean {
  const res = db.prepare('DELETE FROM prediction_history WHERE id = ?').run(id);
  return res.changes > 0;
}

export function queryHistoricalWeather(options: {
  location?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
}): WeatherRecord[] {
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (options.location && options.location !== 'All') {
    clauses.push('location = ?');
    params.push(options.location);
  }
  if (options.startDate) {
    clauses.push('date >= ?');
    params.push(options.startDate);
  }
  if (options.endDate) {
    clauses.push('date <= ?');
    params.push(options.endDate);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const limit = options.limit ?? 180;
  params.push(limit);

  return db
    .prepare(`SELECT * FROM historical_weather ${where} ORDER BY date DESC LIMIT ?`)
    .all(...params) as unknown as WeatherRecord[];
}

export function saveContactMessage(input: ContactMessageInput): { id: number; created_at: string } {
  const res = db
    .prepare('INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)')
    .run(input.name, input.email, input.subject, input.message);

  const row = db
    .prepare('SELECT id, created_at FROM contact_messages WHERE id = ?')
    .get(Number(res.lastInsertRowid)) as { id: number; created_at: string };
  return row;
}

export function listContactMessages(limit = 20): Array<ContactMessageInput & { id: number; created_at: string }> {
  return db
    .prepare('SELECT id, name, email, subject, message, created_at FROM contact_messages ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as Array<ContactMessageInput & { id: number; created_at: string }>;
}
