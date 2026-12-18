export type PageId = 'home' | 'predict' | 'dashboard' | 'about' | 'contact';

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

export interface ModelEvaluation {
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

export interface OverviewResponse {
  cleaningReport: CleaningReport;
  citySummaries: CitySummary[];
  correlations: CorrelationPair[];
  evaluations: ModelEvaluation[];
}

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

export interface HistoricalResponse {
  city: string;
  historical: WeatherRecord[];
  comparisons: ComparisonPoint[];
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
  bestModels: Record<string, string>;
  modelBreakdown: Array<{
    target: string;
    linearRegression: number;
    decisionTree: number;
    randomForest: number;
    selectedModel: string;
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

export interface ProjectFileEntry {
  path: string;
  language: string;
  preview: string;
  lines: number;
}
