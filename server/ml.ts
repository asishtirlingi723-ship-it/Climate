import fs from 'node:fs';
import path from 'node:path';
import type { ModelEvaluationRow, WeatherRecord } from './db.ts';

export type TargetKey = 'temperature' | 'humidity' | 'rainfall' | 'wind_speed' | 'atmospheric_pressure';
export type AlgorithmKey = 'Linear Regression' | 'Decision Tree Regressor' | 'Random Forest Regressor';

export interface CleaningReport {
  rawRows: number;
  duplicatesRemoved: number;
  missingValuesImputed: number;
  cleanedRows: number;
  dateStart: string;
  dateEnd: string;
  splitDate: string;
  trainRows: number;
  testRows: number;
  cities: string[];
}

export interface CitySummary {
  location: string;
  latestDate: string;
  latestTemp: number;
  latestMinTemp: number;
  latestMaxTemp: number;
  latestHumidity: number;
  latestRainfall: number;
  latestWindSpeed: number;
  latestPressure: number;
  latestCondition: string;
  meanTemp: number;
  meanHumidity: number;
  annualRainfallMean: number;
  meanWindSpeed: number;
  recordCount: number;
}

export interface CorrelationPair {
  x: string;
  y: string;
  r: number;
}

export interface ComparisonPoint {
  date: string;
  location: string;
  actualTemp: number;
  predictedTemp: number;
  actualHumidity: number;
  predictedHumidity: number;
  actualRainfall: number;
  predictedRainfall: number;
  actualWind: number;
  predictedWind: number;
}

export interface PredictionResult {
  location: string;
  targetDate: string;
  predictedTemperature: number;
  predictedMinTemperature: number;
  predictedMaxTemperature: number;
  predictedHumidity: number;
  predictedRainfall: number;
  predictedWindSpeed: number;
  predictedPressure: number;
  weatherCondition: string;
  bestModels: Record<TargetKey, AlgorithmKey>;
  modelBreakdown: Array<{
    target: string;
    linearRegression: number;
    decisionTree: number;
    randomForest: number;
    selectedModel: AlgorithmKey;
  }>;
  baselineContext: {
    referenceDate: string;
    seasonalMeanTemp: number;
    seasonalMeanHumidity: number;
    seasonalMeanRainfall: number;
    seasonalMeanWind: number;
    seasonalMeanPressure: number;
  };
}

interface TreeNode {
  featureIndex: number;
  threshold: number;
  left?: TreeNode;
  right?: TreeNode;
  value?: number;
}

interface TrainedTargetModels {
  target: TargetKey;
  linearWeights: number[];
  decisionTree: TreeNode;
  randomForest: TreeNode[];
  bestAlgorithm: AlgorithmKey;
  metrics: Record<AlgorithmKey, { mae: number; mse: number; rmse: number; r2: number }>;
}

const CITIES = ['New York', 'London', 'Tokyo', 'Mumbai', 'Sydney', 'San Francisco'] as const;
const TARGETS: TargetKey[] = ['temperature', 'humidity', 'rainfall', 'wind_speed', 'atmospheric_pressure'];

function dayOfYearUTC(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = Date.UTC(y, m - 1, d);
  const start = Date.UTC(y, 0, 0);
  return Math.floor((dt - start) / 86400000);
}

export function classifyWeatherCondition(
  temp: number,
  humidity: number,
  rainfall: number,
  windSpeed: number,
  pressure: number
): string {
  if (rainfall >= 12) return 'Heavy Rain';
  if (rainfall >= 1.5) return 'Rainy';
  if (rainfall >= 0.3) return 'Light Showers';
  if (windSpeed >= 26 && pressure < 1009) return 'Windy & Overcast';
  if (humidity >= 80 || pressure < 1008) return 'Cloudy';
  if (humidity >= 64) return 'Partly Cloudy';
  if (temp >= 28 && humidity < 60) return 'Sunny & Warm';
  return 'Sunny';
}

// Deterministic seeded PRNG for reproducible Random Forest bootstrapping
function createRng(seed = 20250401) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const diag = M[col][col];
    if (Math.abs(diag) < 1e-10) continue;

    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / diag;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    x[i] = Math.abs(M[i][i]) > 1e-10 ? sum / M[i][i] : 0;
  }
  return x;
}

function fitLinearRegression(X: number[][], y: number[], ridgeLambda = 0.05): number[] {
  const n = X.length;
  const p = X[0].length;
  const XtX: number[][] = Array.from({ length: p }, () => new Array(p).fill(0));
  const Xty: number[] = new Array(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = X[i];
    const yi = y[i];
    for (let j = 0; j < p; j++) {
      const rj = row[j];
      Xty[j] += rj * yi;
      for (let k = j; k < p; k++) {
        XtX[j][k] += rj * row[k];
      }
    }
  }

  for (let j = 0; j < p; j++) {
    for (let k = 0; k < j; k++) {
      XtX[j][k] = XtX[k][j];
    }
    // Do not regularize bias term (index 0)
    if (j > 0) XtX[j][j] += ridgeLambda;
  }

  return solveLinearSystem(XtX, Xty);
}

function predictLinear(weights: number[], x: number[]): number {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) {
    sum += weights[i] * x[i];
  }
  return sum;
}

function fitDecisionTree(
  X: number[][],
  y: number[],
  indices: number[],
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  maxFeatures: number | null,
  rng: () => number
): TreeNode {
  const n = indices.length;
  let sum = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const v = y[indices[i]];
    sum += v;
    sumSq += v * v;
  }
  const mean = sum / n;

  if (depth >= maxDepth || n < minSamplesLeaf * 2) {
    return { featureIndex: -1, threshold: 0, value: mean };
  }

  const totalVar = sumSq - (sum * sum) / n;
  if (totalVar < 1e-7) {
    return { featureIndex: -1, threshold: 0, value: mean };
  }

  const numFeatures = X[0].length;
  // Skip bias column 0
  let candidateFeatures: number[] = [];
  for (let f = 1; f < numFeatures; f++) candidateFeatures.push(f);
  if (maxFeatures && maxFeatures < candidateFeatures.length) {
    // Fisher-Yates partial shuffle
    for (let i = candidateFeatures.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = candidateFeatures[i];
      candidateFeatures[i] = candidateFeatures[j];
      candidateFeatures[j] = t;
    }
    candidateFeatures = candidateFeatures.slice(0, maxFeatures);
  }

  let bestGain = 1e-7;
  let bestFeature = -1;
  let bestThreshold = 0;

  for (const f of candidateFeatures) {
    // Sample up to 24 values to derive quantile candidate thresholds
    const sampleStep = Math.max(1, Math.floor(n / 24));
    const vals: number[] = [];
    for (let i = 0; i < n; i += sampleStep) {
      vals.push(X[indices[i]][f]);
    }
    vals.sort((a, b) => a - b);

    let lastThresh = Number.NaN;
    for (let k = 0; k < vals.length - 1; k++) {
      const thresh = (vals[k] + vals[k + 1]) * 0.5;
      if (thresh === lastThresh) continue;
      lastThresh = thresh;

      let leftCount = 0;
      let leftSum = 0;
      let rightCount = 0;
      let rightSum = 0;

      for (let i = 0; i < n; i++) {
        const idx = indices[i];
        const yv = y[idx];
        if (X[idx][f] <= thresh) {
          leftCount++;
          leftSum += yv;
        } else {
          rightCount++;
          rightSum += yv;
        }
      }

      if (leftCount < minSamplesLeaf || rightCount < minSamplesLeaf) continue;

      const score = (leftSum * leftSum) / leftCount + (rightSum * rightSum) / rightCount - (sum * sum) / n;
      if (score > bestGain) {
        bestGain = score;
        bestFeature = f;
        bestThreshold = thresh;
      }
    }
  }

  if (bestFeature === -1) {
    return { featureIndex: -1, threshold: 0, value: mean };
  }

  const leftIdx: number[] = [];
  const rightIdx: number[] = [];
  for (let i = 0; i < n; i++) {
    const idx = indices[i];
    if (X[idx][bestFeature] <= bestThreshold) leftIdx.push(idx);
    else rightIdx.push(idx);
  }

  return {
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: fitDecisionTree(X, y, leftIdx, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rng),
    right: fitDecisionTree(X, y, rightIdx, depth + 1, maxDepth, minSamplesLeaf, maxFeatures, rng),
  };
}

function predictTree(node: TreeNode, x: number[]): number {
  let curr: TreeNode | undefined = node;
  while (curr && curr.value === undefined) {
    curr = x[curr.featureIndex] <= curr.threshold ? curr.left : curr.right;
  }
  return curr?.value ?? 0;
}

function fitRandomForest(
  X: number[][],
  y: number[],
  numTrees = 18,
  maxDepth = 8,
  minSamplesLeaf = 8
): TreeNode[] {
  const rng = createRng(918273);
  const n = X.length;
  const maxFeatures = Math.max(4, Math.floor((X[0].length - 1) * 0.65));
  const trees: TreeNode[] = [];

  for (let t = 0; t < numTrees; t++) {
    const bootIdx: number[] = new Array(n);
    for (let i = 0; i < n; i++) {
      bootIdx[i] = Math.floor(rng() * n);
    }
    trees.push(fitDecisionTree(X, y, bootIdx, 0, maxDepth, minSamplesLeaf, maxFeatures, rng));
  }
  return trees;
}

function predictRandomForest(trees: TreeNode[], x: number[]): number {
  let sum = 0;
  for (let i = 0; i < trees.length; i++) {
    sum += predictTree(trees[i], x);
  }
  return sum / trees.length;
}

function evaluateRegression(yTrue: number[], yPred: number[]) {
  const n = yTrue.length;
  let absErr = 0;
  let sqErr = 0;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += yTrue[i];
  mean /= n;

  let ssTot = 0;
  for (let i = 0; i < n; i++) {
    const diff = yTrue[i] - yPred[i];
    absErr += Math.abs(diff);
    sqErr += diff * diff;
    const totDiff = yTrue[i] - mean;
    ssTot += totDiff * totDiff;
  }

  const mae = absErr / n;
  const mse = sqErr / n;
  const rmse = Math.sqrt(mse);
  const r2 = ssTot > 1e-9 ? 1 - sqErr / ssTot : 0;
  return {
    mae: Number(mae.toFixed(4)),
    mse: Number(mse.toFixed(4)),
    rmse: Number(rmse.toFixed(4)),
    r2: Number(r2.toFixed(4)),
  };
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n === 0) return 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i];
    sy += ys[i];
  }
  const mx = sx / n;
  const my = sy / n;
  let num = 0;
  let dx2 = 0;
  let dy2 = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    num += dx * dy;
    dx2 += dx * dx;
    dy2 += dy * dy;
  }
  const denom = Math.sqrt(dx2 * dy2);
  return denom > 1e-9 ? Number((num / denom).toFixed(3)) : 0;
}

class WeatherMLEngine {
  private cleanedRecords: WeatherRecord[] = [];
  private cleaningReport: CleaningReport | null = null;
  private trainedModels: Map<TargetKey, TrainedTargetModels> = new Map();
  private evaluations: ModelEvaluationRow[] = [];
  private testComparisons: ComparisonPoint[] = [];
  private correlations: CorrelationPair[] = [];
  private cityClimatology: Map<string, Map<number, { temp: number; humidity: number; rainfall: number; wind: number; pressure: number }>> = new Map();
  private cityLatest: Map<string, WeatherRecord> = new Map();

  public initialize(): {
    records: WeatherRecord[];
    report: CleaningReport;
    evaluations: ModelEvaluationRow[];
  } {
    const csvPath = path.resolve(process.cwd(), 'weather_prediction/dataset/weather_data.csv');
    const rawCsv = fs.readFileSync(csvPath, 'utf8').trim();
    const lines = rawCsv.split(/\r?\n/);
    const header = lines[0].split(',');
    const colIdx = {
      date: header.indexOf('Date'),
      location: header.indexOf('Location'),
      temperature: header.indexOf('Temperature'),
      minTemperature: header.indexOf('MinTemperature'),
      maxTemperature: header.indexOf('MaxTemperature'),
      humidity: header.indexOf('Humidity'),
      rainfall: header.indexOf('Rainfall'),
      windSpeed: header.indexOf('WindSpeed'),
      pressure: header.indexOf('AtmosphericPressure'),
    };

    const rawRows = lines.length - 1;
    const seenKeys = new Set<string>();
    let duplicatesRemoved = 0;

    interface PartialRow {
      date: string;
      location: string;
      temperature: number | null;
      min_temperature: number | null;
      max_temperature: number | null;
      humidity: number | null;
      rainfall: number | null;
      wind_speed: number | null;
      atmospheric_pressure: number | null;
    }

    const parsed: PartialRow[] = [];
    const parseNum = (v: string | undefined): number | null => {
      if (v === undefined || v.trim() === '') return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const cols = line.split(',');
      const date = cols[colIdx.date]?.trim();
      const location = cols[colIdx.location]?.trim();
      if (!date || !location) continue;

      const dedupKey = `${date}::${location}`;
      if (seenKeys.has(dedupKey)) {
        duplicatesRemoved++;
        continue;
      }
      seenKeys.add(dedupKey);

      parsed.push({
        date,
        location,
        temperature: parseNum(cols[colIdx.temperature]),
        min_temperature: parseNum(cols[colIdx.minTemperature]),
        max_temperature: parseNum(cols[colIdx.maxTemperature]),
        humidity: parseNum(cols[colIdx.humidity]),
        rainfall: parseNum(cols[colIdx.rainfall]),
        wind_speed: parseNum(cols[colIdx.windSpeed]),
        atmospheric_pressure: parseNum(cols[colIdx.pressure]),
      });
    }

    // Sort chronologically before imputation so forward-fill never uses future rows
    parsed.sort((a, b) => (a.date === b.date ? a.location.localeCompare(b.location) : a.date.localeCompare(b.date)));

    // Compute per-location medians as fallback, and apply chronological forward-fill per city
    const lastByCity = new Map<string, WeatherRecord>();
    const cityFallback = new Map<string, { temp: number; hum: number; rain: number; wind: number; press: number }>();

    for (const city of CITIES) {
      const cityRows = parsed.filter((r) => r.location === city);
      const median = (arr: number[]) => {
        if (arr.length === 0) return 0;
        const s = [...arr].sort((a, b) => a - b);
        return s[Math.floor(s.length / 2)];
      };
      cityFallback.set(city, {
        temp: median(cityRows.map((r) => r.temperature).filter((v): v is number => v !== null)),
        hum: median(cityRows.map((r) => r.humidity).filter((v): v is number => v !== null)),
        rain: median(cityRows.map((r) => r.rainfall).filter((v): v is number => v !== null)),
        wind: median(cityRows.map((r) => r.wind_speed).filter((v): v is number => v !== null)),
        press: median(cityRows.map((r) => r.atmospheric_pressure).filter((v): v is number => v !== null)),
      });
    }

    let missingValuesImputed = 0;
    const cleaned: WeatherRecord[] = [];
    for (const row of parsed) {
      const prev = lastByCity.get(row.location);
      const fb = cityFallback.get(row.location) ?? { temp: 15, hum: 65, rain: 0, wind: 12, press: 1013 };

      const fill = (val: number | null, prevVal: number | undefined, fbVal: number): number => {
        if (val !== null) return val;
        missingValuesImputed++;
        return prevVal ?? fbVal;
      };

      const temperature = fill(row.temperature, prev?.temperature, fb.temp);
      const min_temperature = fill(row.min_temperature, prev?.min_temperature, temperature - 2.5);
      const max_temperature = fill(row.max_temperature, prev?.max_temperature, temperature + 2.8);
      const humidity = fill(row.humidity, prev?.humidity, fb.hum);
      const rainfall = fill(row.rainfall, prev?.rainfall, fb.rain);
      const wind_speed = fill(row.wind_speed, prev?.wind_speed, fb.wind);
      const atmospheric_pressure = fill(row.atmospheric_pressure, prev?.atmospheric_pressure, fb.press);

      const cleanRow: WeatherRecord = {
        date: row.date,
        location: row.location,
        temperature: Number(temperature.toFixed(1)),
        min_temperature: Number(min_temperature.toFixed(1)),
        max_temperature: Number(max_temperature.toFixed(1)),
        humidity: Number(humidity.toFixed(1)),
        rainfall: Number(Math.max(0, rainfall).toFixed(1)),
        wind_speed: Number(Math.max(0, wind_speed).toFixed(1)),
        atmospheric_pressure: Number(atmospheric_pressure.toFixed(1)),
      };
      lastByCity.set(row.location, cleanRow);
      cleaned.push(cleanRow);
    }

    this.cleanedRecords = cleaned;
    for (const r of cleaned) {
      this.cityLatest.set(r.location, r);
    }

    // Build training matrix with strictly causal lag-1 & seasonal features
    const uniqueDates = Array.from(new Set(cleaned.map((r) => r.date))).sort();
    const splitIdx = Math.floor(uniqueDates.length * 0.8);
    const splitDate = uniqueDates[splitIdx];

    // Pre-compute training-set monthly climatology per city (strictly < splitDate to prevent leakage)
    this.cityClimatology.clear();
    const climBuckets = new Map<string, Map<number, WeatherRecord[]>>();
    for (const r of cleaned) {
      if (r.date >= splitDate) continue;
      const month = Number(r.date.slice(5, 7));
      if (!climBuckets.has(r.location)) climBuckets.set(r.location, new Map());
      const mMap = climBuckets.get(r.location)!;
      if (!mMap.has(month)) mMap.set(month, []);
      mMap.get(month)!.push(r);
    }
    for (const [city, mMap] of climBuckets.entries()) {
      const avgMap = new Map<number, { temp: number; humidity: number; rainfall: number; wind: number; pressure: number }>();
      for (const [m, arr] of mMap.entries()) {
        const len = arr.length;
        avgMap.set(m, {
          temp: arr.reduce((s, r) => s + r.temperature, 0) / len,
          humidity: arr.reduce((s, r) => s + r.humidity, 0) / len,
          rainfall: arr.reduce((s, r) => s + r.rainfall, 0) / len,
          wind: arr.reduce((s, r) => s + r.wind_speed, 0) / len,
          pressure: arr.reduce((s, r) => s + r.atmospheric_pressure, 0) / len,
        });
      }
      this.cityClimatology.set(city, avgMap);
    }

    // Build causal feature vectors per row
    const prevRecordByCity = new Map<string, WeatherRecord>();
    const trainX: number[][] = [];
    const testX: number[][] = [];
    const trainY: Record<TargetKey, number[]> = {
      temperature: [],
      humidity: [],
      rainfall: [],
      wind_speed: [],
      atmospheric_pressure: [],
    };
    const testY: Record<TargetKey, number[]> = {
      temperature: [],
      humidity: [],
      rainfall: [],
      wind_speed: [],
      atmospheric_pressure: [],
    };
    const testMeta: WeatherRecord[] = [];

    for (const r of cleaned) {
      const prev = prevRecordByCity.get(r.location);
      if (prev) {
        const features = this.buildFeatureVector(r.date, r.location, {
          prevTemp: prev.temperature,
          prevHumidity: prev.humidity,
          prevRainfall: prev.rainfall,
          prevWind: prev.wind_speed,
          prevPressure: prev.atmospheric_pressure,
        });

        if (r.date < splitDate) {
          trainX.push(features);
          for (const t of TARGETS) trainY[t].push(r[t]);
        } else {
          testX.push(features);
          for (const t of TARGETS) testY[t].push(r[t]);
          testMeta.push(r);
        }
      }
      prevRecordByCity.set(r.location, r);
    }

    const trainedAt = new Date().toISOString();
    const evalRows: ModelEvaluationRow[] = [];
    const testPredsByTarget: Record<TargetKey, number[]> = {
      temperature: [],
      humidity: [],
      rainfall: [],
      wind_speed: [],
      atmospheric_pressure: [],
    };

    for (const target of TARGETS) {
      const lrWeights = fitLinearRegression(trainX, trainY[target], 0.08);
      const dtRng = createRng(104729);
      const dtIndices = trainX.map((_, i) => i);
      const dtModel = fitDecisionTree(trainX, trainY[target], dtIndices, 0, 7, 14, null, dtRng);
      const rfModel = fitRandomForest(trainX, trainY[target], 18, 8, 8);

      const lrPreds = testX.map((x) => {
        const val = predictLinear(lrWeights, x);
        return target === 'rainfall' ? Math.max(0, val) : val;
      });
      const dtPreds = testX.map((x) => {
        const val = predictTree(dtModel, x);
        return target === 'rainfall' ? Math.max(0, val) : val;
      });
      const rfPreds = testX.map((x) => {
        const val = predictRandomForest(rfModel, x);
        return target === 'rainfall' ? Math.max(0, val) : val;
      });

      const metricsMap: Record<AlgorithmKey, { mae: number; mse: number; rmse: number; r2: number }> = {
        'Linear Regression': evaluateRegression(testY[target], lrPreds),
        'Decision Tree Regressor': evaluateRegression(testY[target], dtPreds),
        'Random Forest Regressor': evaluateRegression(testY[target], rfPreds),
      };

      const algos: AlgorithmKey[] = ['Linear Regression', 'Decision Tree Regressor', 'Random Forest Regressor'];
      let bestAlgo: AlgorithmKey = 'Random Forest Regressor';
      let bestRmse = Number.POSITIVE_INFINITY;
      for (const a of algos) {
        if (metricsMap[a].rmse < bestRmse) {
          bestRmse = metricsMap[a].rmse;
          bestAlgo = a;
        }
      }

      this.trainedModels.set(target, {
        target,
        linearWeights: lrWeights,
        decisionTree: dtModel,
        randomForest: rfModel,
        bestAlgorithm: bestAlgo,
        metrics: metricsMap,
      });

      testPredsByTarget[target] =
        bestAlgo === 'Linear Regression' ? lrPreds : bestAlgo === 'Decision Tree Regressor' ? dtPreds : rfPreds;

      for (const algo of algos) {
        const m = metricsMap[algo];
        evalRows.push({
          target_variable: target,
          algorithm: algo,
          mae: m.mae,
          mse: m.mse,
          rmse: m.rmse,
          r2: m.r2,
          is_best: algo === bestAlgo ? 1 : 0,
          train_size: trainX.length,
          test_size: testX.length,
          split_date: splitDate,
          trained_at: trainedAt,
        });
      }
    }

    this.evaluations = evalRows;

    // Build test comparison series for dashboard (actual vs predicted on chronological test split)
    this.testComparisons = testMeta.map((meta, idx) => ({
      date: meta.date,
      location: meta.location,
      actualTemp: meta.temperature,
      predictedTemp: Number(testPredsByTarget.temperature[idx].toFixed(1)),
      actualHumidity: meta.humidity,
      predictedHumidity: Number(Math.min(100, Math.max(5, testPredsByTarget.humidity[idx])).toFixed(1)),
      actualRainfall: meta.rainfall,
      predictedRainfall: Number(Math.max(0, testPredsByTarget.rainfall[idx]).toFixed(1)),
      actualWind: meta.wind_speed,
      predictedWind: Number(Math.max(0, testPredsByTarget.wind_speed[idx]).toFixed(1)),
    }));

    // Compute EDA correlations
    const temps = cleaned.map((r) => r.temperature);
    const hums = cleaned.map((r) => r.humidity);
    const rains = cleaned.map((r) => r.rainfall);
    const winds = cleaned.map((r) => r.wind_speed);
    const press = cleaned.map((r) => r.atmospheric_pressure);

    this.correlations = [
      { x: 'Temperature', y: 'Humidity', r: pearsonCorrelation(temps, hums) },
      { x: 'Humidity', y: 'Rainfall', r: pearsonCorrelation(hums, rains) },
      { x: 'Pressure', y: 'Rainfall', r: pearsonCorrelation(press, rains) },
      { x: 'Pressure', y: 'Wind Speed', r: pearsonCorrelation(press, winds) },
      { x: 'Temperature', y: 'Wind Speed', r: pearsonCorrelation(temps, winds) },
      { x: 'Temperature', y: 'Pressure', r: pearsonCorrelation(temps, press) },
    ];

    this.cleaningReport = {
      rawRows,
      duplicatesRemoved,
      missingValuesImputed,
      cleanedRows: cleaned.length,
      dateStart: uniqueDates[0],
      dateEnd: uniqueDates[uniqueDates.length - 1],
      splitDate,
      trainRows: trainX.length,
      testRows: testX.length,
      cities: [...CITIES],
    };

    // Save serialized model summary bundle to saved_models directory
    const modelDir = path.resolve(process.cwd(), 'weather_prediction/ml_model/saved_models');
    fs.mkdirSync(modelDir, { recursive: true });
    const bundleMeta = {
      savedAt: trainedAt,
      splitStrategy: 'chronological_80_20_no_leakage',
      splitDate,
      trainRows: trainX.length,
      testRows: testX.length,
      bestModels: Object.fromEntries(
        TARGETS.map((t) => [t, this.trainedModels.get(t)?.bestAlgorithm ?? 'Random Forest Regressor'])
      ),
      evaluations: evalRows,
    };
    fs.writeFileSync(path.join(modelDir, 'model_evaluation_bundle.json'), JSON.stringify(bundleMeta, null, 2));

    return {
      records: cleaned,
      report: this.cleaningReport,
      evaluations: evalRows,
    };
  }

  private buildFeatureVector(
    dateStr: string,
    location: string,
    lags: {
      prevTemp: number;
      prevHumidity: number;
      prevRainfall: number;
      prevWind: number;
      prevPressure: number;
    }
  ): number[] {
    const doy = dayOfYearUTC(dateStr);
    const year = Number(dateStr.slice(0, 4));
    const month = Number(dateStr.slice(5, 7));
    const angle1 = (2 * Math.PI * doy) / 365.25;
    const angle2 = (4 * Math.PI * doy) / 365.25;
    const yearTrend = (year - 2023) + doy / 365.25;

    const cityOneHot = CITIES.map((c) => (c === location ? 1 : 0));
    const monsoonFlag = location === 'Mumbai' && month >= 6 && month <= 9 ? 1 : 0;

    return [
      1, // bias
      Math.sin(angle1),
      Math.cos(angle1),
      Math.sin(angle2),
      Math.cos(angle2),
      yearTrend,
      monsoonFlag,
      lags.prevTemp / 30,
      lags.prevHumidity / 100,
      lags.prevRainfall / 25,
      lags.prevWind / 30,
      (lags.prevPressure - 1013) / 15,
      ...cityOneHot,
    ];
  }

  public predict(input: {
    location: string;
    targetDate: string;
    overridePrevTemp?: number;
    overrideHumidity?: number;
    overridePressure?: number;
    overrideWind?: number;
  }): PredictionResult {
    if (!CITIES.includes(input.location as (typeof CITIES)[number])) {
      throw new Error(`Unsupported location "${input.location}". Select one of: ${CITIES.join(', ')}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) {
      throw new Error('Invalid date format. Expected YYYY-MM-DD.');
    }

    const month = Number(input.targetDate.slice(5, 7));
    const clim = this.cityClimatology.get(input.location)?.get(month) ?? {
      temp: 18,
      humidity: 68,
      rainfall: 3,
      wind: 14,
      pressure: 1014,
    };

    const latest = this.cityLatest.get(input.location);
    const lags = {
      prevTemp: input.overridePrevTemp ?? clim.temp,
      prevHumidity: input.overrideHumidity ?? clim.humidity,
      prevRainfall: clim.rainfall,
      prevWind: input.overrideWind ?? clim.wind,
      prevPressure: input.overridePressure ?? clim.pressure,
    };

    const x = this.buildFeatureVector(input.targetDate, input.location, lags);

    const breakdown: PredictionResult['modelBreakdown'] = [];
    const predictedValues: Record<TargetKey, number> = {
      temperature: 0,
      humidity: 0,
      rainfall: 0,
      wind_speed: 0,
      atmospheric_pressure: 0,
    };
    const bestModels = {} as Record<TargetKey, AlgorithmKey>;

    for (const target of TARGETS) {
      const m = this.trainedModels.get(target)!;
      bestModels[target] = m.bestAlgorithm;

      const lrVal = predictLinear(m.linearWeights, x);
      const dtVal = predictTree(m.decisionTree, x);
      const rfVal = predictRandomForest(m.randomForest, x);

      const clampVal = (v: number) => {
        if (target === 'rainfall') return Math.max(0, v);
        if (target === 'humidity') return Math.min(99, Math.max(15, v));
        if (target === 'wind_speed') return Math.max(1.5, v);
        if (target === 'atmospheric_pressure') return Math.min(1042, Math.max(975, v));
        return v;
      };

      const lrClamped = Number(clampVal(lrVal).toFixed(1));
      const dtClamped = Number(clampVal(dtVal).toFixed(1));
      const rfClamped = Number(clampVal(rfVal).toFixed(1));

      predictedValues[target] =
        m.bestAlgorithm === 'Linear Regression'
          ? lrClamped
          : m.bestAlgorithm === 'Decision Tree Regressor'
          ? dtClamped
          : rfClamped;

      breakdown.push({
        target,
        linearRegression: lrClamped,
        decisionTree: dtClamped,
        randomForest: rfClamped,
        selectedModel: m.bestAlgorithm,
      });
    }

    const temp = predictedValues.temperature;
    const hum = predictedValues.humidity;
    const rain = predictedValues.rainfall;
    const wind = predictedValues.wind_speed;
    const press = predictedValues.atmospheric_pressure;

    const diurnalHalf = Math.max(2.1, 4.4 - Math.min(2.2, rain * 0.15));
    const minTemp = Number((temp - diurnalHalf * 0.9).toFixed(1));
    const maxTemp = Number((temp + diurnalHalf * 1.1).toFixed(1));
    const condition = classifyWeatherCondition(temp, hum, rain, wind, press);

    return {
      location: input.location,
      targetDate: input.targetDate,
      predictedTemperature: temp,
      predictedMinTemperature: minTemp,
      predictedMaxTemperature: maxTemp,
      predictedHumidity: hum,
      predictedRainfall: rain,
      predictedWindSpeed: wind,
      predictedPressure: press,
      weatherCondition: condition,
      bestModels,
      modelBreakdown: breakdown,
      baselineContext: {
        referenceDate: latest?.date ?? '2025-12-31',
        seasonalMeanTemp: Number(clim.temp.toFixed(1)),
        seasonalMeanHumidity: Number(clim.humidity.toFixed(1)),
        seasonalMeanRainfall: Number(clim.rainfall.toFixed(1)),
        seasonalMeanWind: Number(clim.wind.toFixed(1)),
        seasonalMeanPressure: Number(clim.pressure.toFixed(1)),
      },
    };
  }

  public getOverview() {
    const citySummaries: CitySummary[] = CITIES.map((city) => {
      const rows = this.cleanedRecords.filter((r) => r.location === city);
      const latest = rows[rows.length - 1];
      const count = rows.length;
      const meanTemp = rows.reduce((s, r) => s + r.temperature, 0) / count;
      const meanHumidity = rows.reduce((s, r) => s + r.humidity, 0) / count;
      const totalRain = rows.reduce((s, r) => s + r.rainfall, 0);
      const meanWind = rows.reduce((s, r) => s + r.wind_speed, 0) / count;
      return {
        location: city,
        latestDate: latest.date,
        latestTemp: latest.temperature,
        latestMinTemp: latest.min_temperature,
        latestMaxTemp: latest.max_temperature,
        latestHumidity: latest.humidity,
        latestRainfall: latest.rainfall,
        latestWindSpeed: latest.wind_speed,
        latestPressure: latest.atmospheric_pressure,
        latestCondition: classifyWeatherCondition(
          latest.temperature,
          latest.humidity,
          latest.rainfall,
          latest.wind_speed,
          latest.atmospheric_pressure
        ),
        meanTemp: Number(meanTemp.toFixed(1)),
        meanHumidity: Number(meanHumidity.toFixed(1)),
        annualRainfallMean: Number((totalRain / 3).toFixed(1)),
        meanWindSpeed: Number(meanWind.toFixed(1)),
        recordCount: count,
      };
    });

    return {
      cleaningReport: this.cleaningReport,
      citySummaries,
      correlations: this.correlations,
      evaluations: this.evaluations,
    };
  }

  public getTestComparisons(location?: string, limit = 90): ComparisonPoint[] {
    const filtered =
      location && location !== 'All'
        ? this.testComparisons.filter((p) => p.location === location)
        : this.testComparisons;
    return filtered.slice(-limit);
  }
}

export const mlEngine = new WeatherMLEngine();
