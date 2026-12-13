export type PageId =
  | 'overview'
  | 'live-weather'
  | 'forecast'
  | 'global-map'
  | 'historical-weather'
  | 'climate-trends'
  | 'climate-projections'
  | 'country-comparison'
  | 'bangladesh'
  | 'extremes'
  | 'data-explorer'
  | 'insights'
  | 'data-sources'
  | 'about';

export type TemperatureUnit = 'C' | 'F';
export type WindSpeedUnit = 'kmh' | 'mph' | 'ms';
export type PrecipitationUnit = 'mm' | 'in';

export interface UnitPreferences {
  temperature: TemperatureUnit;
  windSpeed: WindSpeedUnit;
  precipitation: PrecipitationUnit;
}

export interface LocationInfo {
  id?: string;
  name: string;
  admin1?: string;
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
  elevation?: number;
  population?: number;
}

export type DataCategory =
  | 'Current Weather'
  | 'Weather Forecast'
  | 'Historical Reanalysis'
  | 'Satellite / Assimilation'
  | 'Climate Projection';

export interface SourceAttribution {
  sourceId: string;
  sourceName: string;
  provider: string;
  datasetName: string;
  dataCategory: DataCategory;
  spatialResolution: string;
  temporalResolution: string;
  license: string;
  attributionText: string;
  documentationUrl: string;
  fetchedAt: string;
  cacheStatus: 'LIVE' | 'CACHE_HIT';
  modelUpdateTime?: string;
}

export interface CurrentWeatherData {
  time: string;
  temperature: number | null;
  apparentTemperature: number | null;
  relativeHumidity: number | null;
  precipitation: number | null;
  rain: number | null;
  weatherCode: number | null;
  cloudCover: number | null;
  surfacePressure: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  windGusts: number | null;
  visibility: number | null;
  uvIndex: number | null;
  isDay: number | null;
  sunrise: string | null;
  sunset: string | null;
  todayTempMax: number | null;
  todayTempMin: number | null;
  todayPrecipitationSum: number | null;
}

export interface HourlyForecastPoint {
  time: string;
  temperature: number | null;
  apparentTemperature: number | null;
  precipitationProbability: number | null;
  precipitation: number | null;
  relativeHumidity: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  cloudCover: number | null;
  surfacePressure: number | null;
  uvIndex: number | null;
  visibility: number | null;
  weatherCode: number | null;
}

export interface DailyForecastPoint {
  date: string;
  weatherCode: number | null;
  temperatureMax: number | null;
  temperatureMin: number | null;
  temperatureMean: number | null;
  sunrise: string | null;
  sunset: string | null;
  uvIndexMax: number | null;
  precipitationSum: number | null;
  precipitationProbabilityMax: number | null;
  windSpeedMax: number | null;
  windGustsMax: number | null;
  windDirectionDominant: number | null;
}

export interface WeatherForecastPayload {
  location: LocationInfo;
  timezone: string;
  utcOffsetSeconds: number;
  elevation: number | null;
  current: CurrentWeatherData;
  hourly: HourlyForecastPoint[];
  daily: DailyForecastPoint[];
  attribution: SourceAttribution;
}

export interface GlobalMapPoint {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  region: string;
  latitude: number;
  longitude: number;
  timezone: string;
  temperature: number | null;
  apparentTemperature: number | null;
  relativeHumidity: number | null;
  precipitation: number | null;
  windSpeed: number | null;
  windDirection: number | null;
  cloudCover: number | null;
  surfacePressure: number | null;
  weatherCode: number | null;
  time: string;
}

export interface HistoricalDailyRecord {
  date: string;
  temperatureMean: number | null;
  temperatureMax: number | null;
  temperatureMin: number | null;
  precipitationSum: number | null;
  windSpeedMax: number | null;
  windSpeedMean: number | null;
  windDirectionDominant: number | null;
  relativeHumidityMean: number | null;
  surfacePressureMean: number | null;
  cloudCoverMean: number | null;
  shortwaveRadiationSum: number | null;
  et0Evapotranspiration: number | null;
  soilMoistureMean: number | null;
}

export interface MonthlyAggregation {
  yearMonth: string; // YYYY-MM
  year: number;
  month: number; // 1-12
  tempMean: number | null;
  tempMax: number | null;
  tempMin: number | null;
  precipitationSum: number | null;
  windSpeedMean: number | null;
  humidityMean: number | null;
  radiationMean: number | null;
  validDays: number;
  expectedDays: number;
  coveragePct: number;
}

export interface ClimatologyMonth {
  month: number; // 1-12
  monthLabel: string;
  tempMean: number | null;
  tempMax: number | null;
  tempMin: number | null;
  precipitationMean: number | null;
  humidityMean: number | null;
  windSpeedMean: number | null;
  sampleYears: number;
}

export interface AnnualAggregation {
  year: number;
  tempMean: number | null;
  tempMax: number | null;
  tempMin: number | null;
  precipitationSum: number | null;
  windSpeedMean: number | null;
  humidityMean: number | null;
  radiationMean: number | null;
  evapotranspirationSum: number | null;
  validDays: number;
  expectedDays: number;
  coveragePct: number;
  tempAnomaly: number | null;
}

export interface DecadalSummary {
  decade: string; // e.g. "1990s"
  startYear: number;
  endYear: number;
  tempMean: number | null;
  precipitationMean: number | null;
  anomalyVsBaseline: number | null;
  validYears: number;
  sufficientCoverage: boolean;
}

export interface LinearTrendResult {
  slopePerYear: number | null;
  changePerDecade: number | null;
  intercept: number | null;
  rSquared: number | null;
  percentChangeOverPeriod: number | null;
  sampleCount: number;
  startYear: number | null;
  endYear: number | null;
  method: string;
  note: string;
}

export interface HistoricalSummaryStats {
  avgTemperature: number | null;
  maxTemperature: number | null;
  maxTemperatureDate: string | null;
  minTemperature: number | null;
  minTemperatureDate: string | null;
  totalPrecipitation: number | null;
  avgAnnualPrecipitation: number | null;
  avgWindSpeed: number | null;
  avgHumidity: number | null;
  avgSolarRadiation: number | null;
  validDays: number;
  expectedDays: number;
  coveragePct: number;
}

export interface HistoricalAnalysisPayload {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  source: 'open-meteo-era5' | 'nasa-power';
  daily: HistoricalDailyRecord[];
  monthly: MonthlyAggregation[];
  annual: AnnualAggregation[];
  climatology: ClimatologyMonth[];
  summary: HistoricalSummaryStats;
  attribution: SourceAttribution;
}

export interface ClimateTrendsPayload {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
  baselineTempMean: number | null;
  baselinePrecipMean: number | null;
  baselineValidYears: number;
  annual: AnnualAggregation[];
  climatology: ClimatologyMonth[];
  decades: DecadalSummary[];
  tempTrend: LinearTrendResult;
  precipTrend: LinearTrendResult;
  humidityTrend: LinearTrendResult;
  windTrend: LinearTrendResult;
  overallCoveragePct: number;
  attribution: SourceAttribution;
}

export interface ModelAnnualProjection {
  year: number;
  values: Record<string, number | null>;
  ensembleMean: number | null;
  ensembleMin: number | null;
  ensembleMax: number | null;
}

export interface ClimateProjectionsPayload {
  location: LocationInfo;
  models: string[];
  variable: 'temperature_2m_mean' | 'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_sum';
  referenceStartYear: number;
  referenceEndYear: number;
  projectionStartYear: number;
  projectionEndYear: number;
  referenceMeansByModel: Record<string, number | null>;
  projectionMeansByModel: Record<string, number | null>;
  deltaByModel: Record<string, number | null>;
  series: ModelAnnualProjection[];
  wbScenarios?: {
    countryCode: string;
    countryName: string;
    variable: 'tas' | 'pr';
    historicalBaseline1991_2020: number | null;
    windows: Array<{
      period: string;
      ssp126: number | null;
      ssp245: number | null;
      ssp370: number | null;
      ssp585: number | null;
    }>;
    attribution: SourceAttribution;
  } | null;
  attribution: SourceAttribution;
  scientificNotice: string;
}

export interface CountrySeriesPoint {
  year: number;
  [countryIso3: string]: number | null;
}

export interface CountrySummaryMetric {
  iso3: string;
  name: string;
  meanTemperature: number | null;
  baselineTemperature: number | null;
  recentAnomaly: number | null;
  tempChangePerDecade: number | null;
  annualPrecipitation: number | null;
  precipChangePerDecade: number | null;
  validYears: number;
  coveragePct: number;
}

export interface CountryComparisonPayload {
  countries: CountrySummaryMetric[];
  temperatureSeries: CountrySeriesPoint[];
  precipitationSeries: CountrySeriesPoint[];
  anomalySeries: CountrySeriesPoint[];
  startYear: number;
  endYear: number;
  baselinePeriod: string;
  spatialAggregation: string;
  attribution: SourceAttribution;
}

export interface ExtremeAnnualPoint {
  year: number;
  hotDays: number;
  coldDays: number;
  heavyPrecipDays: number;
  maxConsecutiveDryDays: number;
  maxConsecutiveWetDays: number;
  maxTemp: number | null;
  minTemp: number | null;
  maxDailyPrecip: number | null;
  maxWindSpeed: number | null;
  validDays: number;
}

export interface ExtremeWeatherPayload {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  thresholds: {
    hotDayC: number;
    coldDayC: number;
    heavyPrecipMm: number;
    dryDayMm: number;
  };
  totals: {
    hotDays: number;
    coldDays: number;
    heavyPrecipDays: number;
    longestDrySpellDays: number;
    longestWetSpellDays: number;
    highestTempC: number | null;
    highestTempDate: string | null;
    lowestTempC: number | null;
    lowestTempDate: string | null;
    highestDailyPrecipMm: number | null;
    highestDailyPrecipDate: string | null;
    highestWindKmh: number | null;
    highestWindDate: string | null;
  };
  annual: ExtremeAnnualPoint[];
  hotDayTrend: LinearTrendResult;
  heavyPrecipTrend: LinearTrendResult;
  attribution: SourceAttribution;
}

export interface DataExplorerRecord {
  id: string;
  locationName: string;
  country: string;
  latitude: number;
  longitude: number;
  dateTime: string;
  variable: string;
  value: number | null;
  unit: string;
  source: string;
  datasetType: string;
  classification: DataCategory;
  collectedAt: string;
}

export interface AnalyticalInsight {
  id: string;
  title: string;
  category: 'Temperature' | 'Precipitation' | 'Anomaly' | 'Trend' | 'Extremes' | 'Projection';
  finding: string;
  metricValue: string;
  location: string;
  variable: string;
  timePeriod: string;
  sampleSize: string;
  source: string;
  calculationMethod: string;
}

export interface DataSourceInfo {
  id: string;
  name: string;
  provider: string;
  datasetName: string;
  dataCategory: string;
  geographicCoverage: string;
  temporalCoverage: string;
  spatialResolution: string;
  temporalResolution: string;
  license: string;
  attribution: string;
  apiUrl: string;
  documentationUrl: string;
  requiresApiKey: boolean;
  configured: boolean;
  enabled: boolean;
  lastSyncAt: string | null;
  limitations: string;
}

export interface SyncLogEntry {
  id: number;
  sourceId: string;
  endpoint: string;
  startedAt: string;
  completedAt: string | null;
  recordsReceived: number;
  status: 'SUCCESS' | 'ERROR' | 'CACHE_HIT';
  errorMessage: string | null;
}

export interface CountryOption {
  iso3: string;
  iso2: string;
  name: string;
  region: string;
  capital: string;
  latitude: number;
  longitude: number;
}

export interface ClimateBriefingPayload {
  summary: string;
  keyTakeaways: string[];
  regionalContext: string;
  scientificCaveats: string;
  model: string;
  generatedAt: string;
  cacheStatus: 'LIVE' | 'CACHE_HIT';
}

