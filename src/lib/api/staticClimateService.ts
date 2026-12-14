import {
  calculateAnnualAggregation,
  calculateDecadalComparison,
  calculateExtremeWeatherMetrics,
  calculateHistoricalSummary,
  calculateLinearTrend,
  calculateMean,
  calculateMonthlyAggregation,
  calculateMonthlyClimatology,
  calculateTemperatureAnomalies,
  generateInsightsFromTrends,
  isValidNumber,
  sanitizeMeteorologicalValue,
} from '../calculations/analytics';
import {
  BANGLADESH_CITIES,
  CMIP6_MODELS,
  COMPARISON_COUNTRIES,
  DEFAULT_LOCATION,
  GLOBAL_MONITORING_CITIES,
  ISO2_TO_ISO3,
} from '../data/presets';
import type {
  AnalyticalInsight,
  ClimateBriefingPayload,
  ClimateProjectionsPayload,
  ClimateTrendsPayload,
  CountryComparisonPayload,
  CountrySeriesPoint,
  CountrySummaryMetric,
  DataExplorerRecord,
  DataSourceInfo,
  ExtremeWeatherPayload,
  GlobalMapPoint,
  HistoricalAnalysisPayload,
  HistoricalDailyRecord,
  LocationInfo,
  ModelAnnualProjection,
  SourceAttribution,
  SyncLogEntry,
  WeatherForecastPayload,
} from '../../types/climate';

// ============================================================================
// BROWSER-DIRECT CLIENT CACHE, RATE LIMITER & LOCAL STORAGE STORES
// ============================================================================

const TTL_CURRENT = 600_000; // 10 min
const TTL_HISTORICAL = 3_600_000; // 1 hr in browser memory
const TTL_CLIMATE = 6 * 3_600_000; // 6 hr in browser memory
const TTL_GEOCODING = 6 * 3_600_000;

const SESSION_CACHE_PREFIX = 'climascope_cache_v2:';
const MAX_SESSION_ENTRY_BYTES = 160_000;

interface MemCacheEntry {
  data: unknown;
  fetchedAt: string;
  expiresAt: number;
}

interface Era5CacheEntry {
  startDate: string;
  endDate: string;
  daily: HistoricalDailyRecord[];
  fetchedAt: string;
  expiresAt: number;
}

const memoryCache = new Map<string, MemCacheEntry>();
const era5RangeCache = new Map<string, Era5CacheEntry[]>();
const nasaRangeCache = new Map<string, Era5CacheEntry[]>();
const inFlight = new Map<string, Promise<{ data: unknown; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' }>>();
const hostLastCall = new Map<string, number>();
let era5RateLimitedUntil = 0;

class RateLimitError extends Error {
  constructor(
    message: string,
    public readonly isDaily: boolean
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}

const SAVED_LOCATIONS_KEY = 'climascope_static_saved_locations_v1';
const explorerStore = new Map<string, DataExplorerRecord>();
const syncLogs: SyncLogEntry[] = [];
let syncLogSeq = 1;

function readSessionCache(cacheKey: string): MemCacheEntry | null {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_PREFIX + cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MemCacheEntry;
    if (!parsed || typeof parsed.expiresAt !== 'number' || parsed.expiresAt <= Date.now()) {
      sessionStorage.removeItem(SESSION_CACHE_PREFIX + cacheKey);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSessionCache(cacheKey: string, entry: MemCacheEntry): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length > MAX_SESSION_ENTRY_BYTES) return;
    sessionStorage.setItem(SESSION_CACHE_PREFIX + cacheKey, serialized);
  } catch {
    // Ignore quota or privacy-mode storage errors
  }
}

const STATIC_SOURCES: DataSourceInfo[] = [
  {
    id: 'open-meteo-forecast',
    name: 'Open-Meteo Forecast API',
    provider: 'Open-Meteo (ECMWF / NOAA GFS / DWD ICON)',
    datasetName: 'Seamless Best-Match NWP',
    dataCategory: 'Weather Forecast',
    geographicCoverage: 'Global',
    temporalCoverage: 'Current + 1–16 Day Forecast',
    spatialResolution: '1–11 km seamless NWP',
    temporalResolution: '15-min current / hourly / daily',
    license: 'CC BY 4.0',
    attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
    apiUrl: 'https://api.open-meteo.com/v1/forecast',
    documentationUrl: 'https://open-meteo.com/en/docs',
    requiresApiKey: false,
    configured: true,
    enabled: true,
    lastSyncAt: null,
    limitations: 'NWP forecasts carry increasing uncertainty beyond 5–7 days and represent grid-cell estimates rather than single-gauge observations.',
  },
  {
    id: 'open-meteo-geocoding',
    name: 'Open-Meteo Geocoding API',
    provider: 'Open-Meteo / GeoNames',
    datasetName: 'GeoNames Global Place Index',
    dataCategory: 'Geocoding',
    geographicCoverage: 'Global',
    temporalCoverage: 'Current gazetteer',
    spatialResolution: 'City / Locality',
    temporalResolution: 'On-demand',
    license: 'CC BY 4.0',
    attribution: 'Geocoding by Open-Meteo.com & GeoNames',
    apiUrl: 'https://geocoding-api.open-meteo.com/v1/search',
    documentationUrl: 'https://open-meteo.com/en/docs/geocoding-api',
    requiresApiKey: false,
    configured: true,
    enabled: true,
    lastSyncAt: null,
    limitations: 'Place coordinates represent administrative or populated-place centroids.',
  },
  {
    id: 'open-meteo-historical',
    name: 'Open-Meteo Historical Weather API (ERA5)',
    provider: 'Open-Meteo / Copernicus ECMWF ERA5 & ERA5-Land',
    datasetName: 'ERA5 / ERA5-Land Seamless Reanalysis',
    dataCategory: 'Historical Reanalysis',
    geographicCoverage: 'Global',
    temporalCoverage: '1940–Present (~5-day lag)',
    spatialResolution: '9–25 km gridded reanalysis',
    temporalResolution: 'Daily',
    license: 'CC BY 4.0',
    attribution: 'Contains modified Copernicus Climate Change Service ERA5 information via Open-Meteo.com',
    apiUrl: 'https://archive-api.open-meteo.com/v1/archive',
    documentationUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
    requiresApiKey: false,
    configured: true,
    enabled: true,
    lastSyncAt: null,
    limitations: 'Reanalysis grid averages can smooth highly localized convective rainfall spikes or micro-urban heat islands.',
  },
  {
    id: 'open-meteo-climate',
    name: 'Open-Meteo CMIP6 Climate API',
    provider: 'Open-Meteo / CMIP6 HighResMIP Modeling Centers',
    datasetName: 'CMIP6 HighResMIP Bias-Corrected Daily',
    dataCategory: 'Climate Projection',
    geographicCoverage: 'Global',
    temporalCoverage: '1950–2050',
    spatialResolution: '~10 km downscaled GCMs',
    temporalResolution: 'Daily aggregated to Annual',
    license: 'CC BY 4.0',
    attribution: 'CMIP6 HighResMIP climate model data via Open-Meteo.com (CC BY 4.0)',
    apiUrl: 'https://climate-api.open-meteo.com/v1/climate',
    documentationUrl: 'https://open-meteo.com/en/docs/climate-api',
    requiresApiKey: false,
    configured: true,
    enabled: true,
    lastSyncAt: null,
    limitations: 'Climate model outputs represent statistical distributions under HighResMIP forcing, not specific future daily weather forecasts.',
  },
  {
    id: 'nasa-power',
    name: 'NASA POWER Daily Point API',
    provider: 'NASA Langley Research Center (MERRA-2 & CERES)',
    datasetName: 'POWER Renewable Energy Community Daily',
    dataCategory: 'Satellite / Assimilation',
    geographicCoverage: 'Global',
    temporalCoverage: '1981–Present',
    spatialResolution: '0.5° × 0.625° (~55 km)',
    temporalResolution: 'Daily',
    license: 'Public Domain (NASA Open Data)',
    attribution: 'Data obtained from NASA Langley Research Center POWER Project',
    apiUrl: 'https://power.larc.nasa.gov/api/temporal/daily/point',
    documentationUrl: 'https://power.larc.nasa.gov/docs/services/api/temporal/daily/',
    requiresApiKey: false,
    configured: true,
    enabled: true,
    lastSyncAt: null,
    limitations: 'Coarser ~55 km assimilation grid compared to ERA5-Land; missing values (-999) are sanitized to null.',
  },
  {
    id: 'world-bank-cckp',
    name: 'World Bank CCKP v1 API',
    provider: 'The World Bank Group',
    datasetName: 'National ERA5 & CMIP6 Multi-Scenario Ensemble',
    dataCategory: 'Climate Projection',
    geographicCoverage: 'National (Global)',
    temporalCoverage: '1950–2022 (ERA5) & 2020–2099 (SSPs)',
    spatialResolution: '0.25° aggregated to national boundaries',
    temporalResolution: 'Annual & 20-year climatology windows',
    license: 'CC BY 4.0',
    attribution: 'World Bank Group Climate Change Knowledge Portal (CCKP)',
    apiUrl: 'https://cckpapi.worldbank.org/cckp/v1',
    documentationUrl: 'https://climateknowledgeportal.worldbank.org/download-data',
    requiresApiKey: false,
    configured: true,
    enabled: true,
    lastSyncAt: null,
    limitations: 'Country-wide spatial averages mask sub-national coastal, alpine, or monsoon regional gradients.',
  },
];

function coordKey(lat: number, lon: number): string {
  return `${lat.toFixed(3)}_${lon.toFixed(3)}`;
}

function recordExplorerBatch(records: DataExplorerRecord[]) {
  for (const r of records) {
    explorerStore.set(r.id, r);
  }
  if (explorerStore.size > 1500) {
    const keys = Array.from(explorerStore.keys()).slice(0, explorerStore.size - 1200);
    for (const k of keys) explorerStore.delete(k);
  }
}

function recordSyncLog(entry: Omit<SyncLogEntry, 'id'>) {
  syncLogs.unshift({ id: syncLogSeq++, ...entry });
  if (syncLogs.length > 40) syncLogs.pop();
  const src = STATIC_SOURCES.find((s) => s.id === entry.sourceId);
  if (src && (entry.status === 'SUCCESS' || entry.status === 'CACHE_HIT')) {
    src.lastSyncAt = entry.completedAt ?? entry.startedAt;
  }
}

async function fetchDirectJson<T>(opts: {
  url: string;
  cacheKey: string;
  sourceId: string;
  ttlMs: number;
  countRecords?: (d: T) => number;
  persistSession?: boolean;
  forceRefresh?: boolean;
}): Promise<{ data: T; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' }> {
  const now = Date.now();
  if (!opts.forceRefresh) {
    const cached = memoryCache.get(opts.cacheKey);
    if (cached && cached.expiresAt > now) {
      return {
        data: cached.data as T,
        fetchedAt: cached.fetchedAt,
        cacheStatus: 'CACHE_HIT',
      };
    }
    if (opts.persistSession) {
      const sessionCached = readSessionCache(opts.cacheKey);
      if (sessionCached) {
        memoryCache.set(opts.cacheKey, sessionCached);
        return {
          data: sessionCached.data as T,
          fetchedAt: sessionCached.fetchedAt,
          cacheStatus: 'CACHE_HIT',
        };
      }
    }
  }

  const pending = inFlight.get(opts.cacheKey);
  if (pending) {
    return (await pending) as { data: T; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' };
  }

  const task = (async () => {
    const startedAt = new Date().toISOString();
    const host = new URL(opts.url).hostname;
    const minSpacingMs = host.includes('archive-api.open-meteo.com') ? 380 : 180;
    const last = hostLastCall.get(host) ?? 0;
    const wait = Math.max(0, minSpacingMs - (Date.now() - last));
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    hostLastCall.set(host, Date.now());

    let lastErr: Error | null = null;
    const maxAttempts = 3;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const res = await fetch(opts.url);
        if (res.status === 429) {
          const bodyText = await res.text().catch(() => '');
          const isDaily = /daily/i.test(bodyText);
          if (isDaily) {
            throw new RateLimitError('Upstream daily API rate limit reached (HTTP 429)', true);
          }
          const retryAfter = Number(res.headers.get('retry-after'));
          const delayMs =
            Number.isFinite(retryAfter) && retryAfter > 0
              ? Math.min(retryAfter * 1000, 8_000)
              : 1400 * (attempt + 1);
          if (attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, delayMs));
            hostLastCall.set(host, Date.now());
            continue;
          }
          throw new RateLimitError('Upstream API returned HTTP 429', false);
        }
        if (res.status >= 500) {
          if (attempt < maxAttempts - 1) {
            await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
            continue;
          }
          throw new Error(`Upstream API returned HTTP ${res.status}`);
        }
        if (!res.ok) {
          throw new Error(`Upstream API returned HTTP ${res.status}`);
        }
        const json = (await res.json()) as T;
        const fetchedAt = new Date().toISOString();
        const entry: MemCacheEntry = {
          data: json,
          fetchedAt,
          expiresAt: Date.now() + opts.ttlMs,
        };
        memoryCache.set(opts.cacheKey, entry);
        if (opts.persistSession) {
          writeSessionCache(opts.cacheKey, entry);
        }
        recordSyncLog({
          sourceId: opts.sourceId,
          endpoint: opts.url.split('?')[0],
          startedAt,
          completedAt: fetchedAt,
          recordsReceived: opts.countRecords ? opts.countRecords(json) : 1,
          status: 'SUCCESS',
          errorMessage: null,
        });
        return { data: json, fetchedAt, cacheStatus: 'LIVE' as const };
      } catch (err) {
        if (err instanceof RateLimitError) {
          lastErr = err;
          break;
        }
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxAttempts - 1) {
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }
      }
    }

    const failedAt = new Date().toISOString();
    recordSyncLog({
      sourceId: opts.sourceId,
      endpoint: opts.url.split('?')[0],
      startedAt,
      completedAt: failedAt,
      recordsReceived: 0,
      status: 'ERROR',
      errorMessage: lastErr?.message ?? 'Fetch failed',
    });
    throw lastErr ?? new Error('Upstream request failed');
  })();

  inFlight.set(opts.cacheKey, task);
  try {
    return (await task) as { data: T; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' };
  } finally {
    inFlight.delete(opts.cacheKey);
  }
}

// ============================================================================
// 1. GEOCODING
// ============================================================================

export async function searchLocationsStatic(query: string, count = 8): Promise<LocationInfo[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const coordMatch = q.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (coordMatch) {
    const lat = Number(coordMatch[1]);
    const lon = Number(coordMatch[2]);
    if (lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      return [
        {
          id: `coord-${lat.toFixed(3)}-${lon.toFixed(3)}`,
          name: `Coordinates (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`,
          country: 'Custom Point',
          countryCode: 'XX',
          latitude: lat,
          longitude: lon,
          timezone: 'auto',
        },
      ];
    }
  }

  const params = new URLSearchParams({
    name: q,
    count: String(count),
    language: 'en',
    format: 'json',
  });
  const url = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  const { data } = await fetchDirectJson<{ results?: Array<Record<string, unknown>> }>({
    url,
    cacheKey: `geo:${q.toLowerCase()}:${count}`,
    sourceId: 'open-meteo-geocoding',
    ttlMs: TTL_GEOCODING,
    countRecords: (d) => d.results?.length ?? 0,
    persistSession: true,
  });

  if (!Array.isArray(data.results)) return [];
  return data.results.map((r) => ({
    id: String(r.id ?? `${r.name}-${r.latitude}-${r.longitude}`),
    name: String(r.name),
    admin1: r.admin1 ? String(r.admin1) : undefined,
    country: String(r.country ?? r.country_code ?? 'Unknown'),
    countryCode: String(r.country_code ?? 'XX'),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    timezone: String(r.timezone ?? 'UTC'),
    elevation: typeof r.elevation === 'number' ? r.elevation : undefined,
    population: typeof r.population === 'number' ? r.population : undefined,
  }));
}

// ============================================================================
// 2. CURRENT WEATHER & FORECAST
// ============================================================================

interface RawOpenMeteoForecast {
  latitude: number;
  longitude: number;
  utc_offset_seconds: number;
  timezone: string;
  elevation?: number;
  current?: Record<string, number | string | null>;
  hourly?: Record<string, Array<number | string | null>>;
  daily?: Record<string, Array<number | string | null>>;
}

export async function getWeatherForecastStatic(
  location: LocationInfo,
  forecastDays = 7
): Promise<WeatherForecastPayload> {
  const days = Math.min(16, Math.max(1, forecastDays));
  const params = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'is_day',
      'precipitation',
      'rain',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
      'wind_gusts_10m',
    ].join(','),
    hourly: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation_probability',
      'precipitation',
      'weather_code',
      'surface_pressure',
      'cloud_cover',
      'visibility',
      'wind_speed_10m',
      'wind_direction_10m',
      'uv_index',
    ].join(','),
    daily: [
      'weather_code',
      'temperature_2m_max',
      'temperature_2m_min',
      'temperature_2m_mean',
      'sunrise',
      'sunset',
      'uv_index_max',
      'precipitation_sum',
      'precipitation_probability_max',
      'wind_speed_10m_max',
      'wind_gusts_10m_max',
      'wind_direction_10m_dominant',
    ].join(','),
    forecast_days: String(days),
    timezone: 'auto',
  });

  const cKey = coordKey(location.latitude, location.longitude);
  let data: RawOpenMeteoForecast | null = null;
  let fetchedAt = '';
  let cacheStatus: 'LIVE' | 'CACHE_HIT' = 'LIVE';

  // Reuse any cached forecast for the same coordinates with equal or longer horizon
  for (const candidateDays of [days, 7, 14, 16]) {
    if (candidateDays < days) continue;
    const key = `forecast:${cKey}:${candidateDays}`;
    const mem = memoryCache.get(key) ?? readSessionCache(key);
    if (mem && mem.expiresAt > Date.now()) {
      memoryCache.set(key, mem);
      data = mem.data as RawOpenMeteoForecast;
      fetchedAt = mem.fetchedAt;
      cacheStatus = 'CACHE_HIT';
      break;
    }
  }

  if (!data) {
    const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
    const res = await fetchDirectJson<RawOpenMeteoForecast>({
      url,
      cacheKey: `forecast:${cKey}:${days}`,
      sourceId: 'open-meteo-forecast',
      ttlMs: TTL_CURRENT,
      countRecords: (d) => (d.hourly?.time?.length ?? 0) + (d.daily?.time?.length ?? 0),
      persistSession: true,
    });
    data = res.data;
    fetchedAt = res.fetchedAt;
    cacheStatus = res.cacheStatus;
  }

  const c = data.current ?? {};
  const h = data.hourly ?? {};
  const d = data.daily ?? {};

  const hourlyTimes = ((h.time ?? []) as string[]).slice(0, days * 24);
  const hourly = hourlyTimes.map((t, idx) => ({
    time: t,
    temperature: sanitizeMeteorologicalValue(h.temperature_2m?.[idx], -95, 65),
    apparentTemperature: sanitizeMeteorologicalValue(h.apparent_temperature?.[idx], -110, 75),
    precipitationProbability: sanitizeMeteorologicalValue(h.precipitation_probability?.[idx], 0, 100),
    precipitation: sanitizeMeteorologicalValue(h.precipitation?.[idx], 0, 500),
    relativeHumidity: sanitizeMeteorologicalValue(h.relative_humidity_2m?.[idx], 0, 100),
    windSpeed: sanitizeMeteorologicalValue(h.wind_speed_10m?.[idx], 0, 450),
    windDirection: sanitizeMeteorologicalValue(h.wind_direction_10m?.[idx], 0, 360),
    cloudCover: sanitizeMeteorologicalValue(h.cloud_cover?.[idx], 0, 100),
    surfacePressure: sanitizeMeteorologicalValue(h.surface_pressure?.[idx], 500, 1100),
    uvIndex: sanitizeMeteorologicalValue(h.uv_index?.[idx], 0, 20),
    visibility: sanitizeMeteorologicalValue(h.visibility?.[idx], 0, 200000),
    weatherCode: isValidNumber(h.weather_code?.[idx]) ? Number(h.weather_code?.[idx]) : null,
  }));

  const dailyTimes = ((d.time ?? []) as string[]).slice(0, days);
  const daily = dailyTimes.map((dateStr, idx) => ({
    date: dateStr,
    weatherCode: isValidNumber(d.weather_code?.[idx]) ? Number(d.weather_code?.[idx]) : null,
    temperatureMax: sanitizeMeteorologicalValue(d.temperature_2m_max?.[idx], -95, 65),
    temperatureMin: sanitizeMeteorologicalValue(d.temperature_2m_min?.[idx], -95, 65),
    temperatureMean: sanitizeMeteorologicalValue(d.temperature_2m_mean?.[idx], -95, 65),
    sunrise: typeof d.sunrise?.[idx] === 'string' ? String(d.sunrise[idx]) : null,
    sunset: typeof d.sunset?.[idx] === 'string' ? String(d.sunset[idx]) : null,
    uvIndexMax: sanitizeMeteorologicalValue(d.uv_index_max?.[idx], 0, 20),
    precipitationSum: sanitizeMeteorologicalValue(d.precipitation_sum?.[idx], 0, 1500),
    precipitationProbabilityMax: sanitizeMeteorologicalValue(d.precipitation_probability_max?.[idx], 0, 100),
    windSpeedMax: sanitizeMeteorologicalValue(d.wind_speed_10m_max?.[idx], 0, 450),
    windGustsMax: sanitizeMeteorologicalValue(d.wind_gusts_10m_max?.[idx], 0, 500),
    windDirectionDominant: sanitizeMeteorologicalValue(d.wind_direction_10m_dominant?.[idx], 0, 360),
  }));

  const currentTimeStr = typeof c.time === 'string' ? c.time : hourly[0]?.time ?? fetchedAt;
  const currentHourPrefix = currentTimeStr.slice(0, 13);
  const matchingHour = hourly.find((pt) => pt.time.startsWith(currentHourPrefix)) ?? hourly[0];

  const current = {
    time: currentTimeStr,
    temperature: sanitizeMeteorologicalValue(c.temperature_2m, -95, 65),
    apparentTemperature: sanitizeMeteorologicalValue(c.apparent_temperature, -110, 75),
    relativeHumidity: sanitizeMeteorologicalValue(c.relative_humidity_2m, 0, 100),
    precipitation: sanitizeMeteorologicalValue(c.precipitation, 0, 500),
    rain: sanitizeMeteorologicalValue(c.rain, 0, 500),
    weatherCode: isValidNumber(c.weather_code) ? Number(c.weather_code) : null,
    cloudCover: sanitizeMeteorologicalValue(c.cloud_cover, 0, 100),
    surfacePressure: sanitizeMeteorologicalValue(c.surface_pressure, 500, 1100),
    windSpeed: sanitizeMeteorologicalValue(c.wind_speed_10m, 0, 450),
    windDirection: sanitizeMeteorologicalValue(c.wind_direction_10m, 0, 360),
    windGusts: sanitizeMeteorologicalValue(c.wind_gusts_10m, 0, 500),
    visibility: matchingHour?.visibility ?? null,
    uvIndex: matchingHour?.uvIndex ?? daily[0]?.uvIndexMax ?? null,
    isDay: isValidNumber(c.is_day) ? Number(c.is_day) : null,
    sunrise: daily[0]?.sunrise ?? null,
    sunset: daily[0]?.sunset ?? null,
    todayTempMax: daily[0]?.temperatureMax ?? null,
    todayTempMin: daily[0]?.temperatureMin ?? null,
    todayPrecipitationSum: daily[0]?.precipitationSum ?? null,
  };

  const batch: DataExplorerRecord[] = [];
  const pushRec = (variable: string, value: number | null, unit: string) => {
    if (value === null) return;
    batch.push({
      id: `om-cur:${location.name}:${currentTimeStr}:${variable}`,
      locationName: location.name,
      country: location.country,
      latitude: location.latitude,
      longitude: location.longitude,
      dateTime: currentTimeStr,
      variable,
      value,
      unit,
      source: 'Open-Meteo Forecast API',
      datasetType: 'NWP Model Analysis',
      classification: 'Current Weather',
      collectedAt: fetchedAt,
    });
  };
  pushRec('temperature_2m', current.temperature, '°C');
  pushRec('relative_humidity_2m', current.relativeHumidity, '%');
  pushRec('precipitation', current.precipitation, 'mm');
  pushRec('wind_speed_10m', current.windSpeed, 'km/h');
  pushRec('surface_pressure', current.surfacePressure, 'hPa');
  recordExplorerBatch(batch);

  return {
    location: {
      ...location,
      timezone: data.timezone || location.timezone,
      elevation: typeof data.elevation === 'number' ? data.elevation : location.elevation,
    },
    timezone: data.timezone || location.timezone,
    utcOffsetSeconds: data.utc_offset_seconds ?? 0,
    elevation: typeof data.elevation === 'number' ? data.elevation : null,
    current,
    hourly,
    daily,
    attribution: {
      sourceId: 'open-meteo-forecast',
      sourceName: 'Open-Meteo Forecast API',
      provider: 'Open-Meteo (ECMWF / NOAA GFS / DWD ICON)',
      datasetName: 'Seamless Best-Match NWP',
      dataCategory: 'Weather Forecast',
      spatialResolution: '1–11 km',
      temporalResolution: 'Current (15-min) / Hourly / Daily',
      license: 'CC BY 4.0',
      attributionText: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      documentationUrl: 'https://open-meteo.com/en/docs',
      fetchedAt,
      cacheStatus,
      modelUpdateTime: currentTimeStr,
    },
  };
}

// ============================================================================
// 3. BATCH GLOBAL MAP & CLICK-ANYWHERE POINT LOOKUP
// ============================================================================

export async function getBatchCurrentWeatherStatic(
  cities: typeof GLOBAL_MONITORING_CITIES = GLOBAL_MONITORING_CITIES,
  cacheTag = 'global-41-cities',
  forceRefresh = false
): Promise<{ points: GlobalMapPoint[]; attribution: SourceAttribution }> {
  const lats = cities.map((c) => c.latitude.toFixed(4)).join(',');
  const lons = cities.map((c) => c.longitude.toFixed(4)).join(',');

  const params = new URLSearchParams({
    latitude: lats,
    longitude: lons,
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
    ].join(','),
    timezone: 'auto',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchDirectJson<RawOpenMeteoForecast | RawOpenMeteoForecast[]>({
    url,
    cacheKey: `batch-current:${cacheTag}`,
    sourceId: 'open-meteo-forecast',
    ttlMs: TTL_CURRENT,
    countRecords: (d) => (Array.isArray(d) ? d.length : 1),
    persistSession: true,
    forceRefresh,
  });

  const list = Array.isArray(data) ? data : [data];
  const explorerBatch: DataExplorerRecord[] = [];

  const points: GlobalMapPoint[] = cities.map((city, idx) => {
    const item = list[idx];
    const c = item?.current ?? {};
    const timeStr = typeof c.time === 'string' ? c.time : fetchedAt;
    const temp = sanitizeMeteorologicalValue(c.temperature_2m, -95, 65);
    const precip = sanitizeMeteorologicalValue(c.precipitation, 0, 500);
    const wind = sanitizeMeteorologicalValue(c.wind_speed_10m, 0, 450);

    if (temp !== null) {
      explorerBatch.push({
        id: `om-map:${city.id}:${timeStr}:temperature_2m`,
        locationName: city.name,
        country: city.country,
        latitude: city.latitude,
        longitude: city.longitude,
        dateTime: timeStr,
        variable: 'temperature_2m',
        value: temp,
        unit: '°C',
        source: 'Open-Meteo Forecast API',
        datasetType: 'Current Point Model Analysis',
        classification: 'Current Weather',
        collectedAt: fetchedAt,
      });
    }

    return {
      id: city.id,
      name: city.name,
      country: city.country,
      countryCode: city.countryCode,
      region: city.region,
      latitude: city.latitude,
      longitude: city.longitude,
      timezone: item?.timezone || city.timezone,
      temperature: temp,
      apparentTemperature: sanitizeMeteorologicalValue(c.apparent_temperature, -110, 75),
      relativeHumidity: sanitizeMeteorologicalValue(c.relative_humidity_2m, 0, 100),
      precipitation: precip,
      windSpeed: wind,
      windDirection: sanitizeMeteorologicalValue(c.wind_direction_10m, 0, 360),
      cloudCover: sanitizeMeteorologicalValue(c.cloud_cover, 0, 100),
      surfacePressure: sanitizeMeteorologicalValue(c.surface_pressure, 500, 1100),
      weatherCode: isValidNumber(c.weather_code) ? Number(c.weather_code) : null,
      time: timeStr,
    };
  });

  recordExplorerBatch(explorerBatch);

  return {
    points,
    attribution: {
      sourceId: 'open-meteo-forecast',
      sourceName: 'Open-Meteo Forecast API',
      provider: 'Open-Meteo (ECMWF / GFS / ICON)',
      datasetName: 'Multi-Point Current Weather Analysis',
      dataCategory: 'Current Weather',
      spatialResolution: 'Point-sampled NWP grid (1–11 km)',
      temporalResolution: 'Latest 15-min model interval',
      license: 'CC BY 4.0',
      attributionText: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      documentationUrl: 'https://open-meteo.com/en/docs',
      fetchedAt,
      cacheStatus,
    },
  };
}

export async function getPointCurrentWeatherStatic(params: {
  latitude: number;
  longitude: number;
  name?: string;
  country?: string;
  countryCode?: string;
  timezone?: string;
  region?: string;
}): Promise<{ point: GlobalMapPoint; attribution: SourceAttribution }> {
  const lat = Number(params.latitude.toFixed(4));
  const lon = Number(params.longitude.toFixed(4));

  const query = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: [
      'temperature_2m',
      'relative_humidity_2m',
      'apparent_temperature',
      'precipitation',
      'weather_code',
      'cloud_cover',
      'surface_pressure',
      'wind_speed_10m',
      'wind_direction_10m',
    ].join(','),
    timezone: 'auto',
  });

  const url = `https://api.open-meteo.com/v1/forecast?${query.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchDirectJson<RawOpenMeteoForecast>({
    url,
    cacheKey: `point-current:${coordKey(lat, lon)}`,
    sourceId: 'open-meteo-forecast',
    ttlMs: TTL_CURRENT,
    countRecords: () => 1,
    persistSession: true,
  });

  const c = data.current ?? {};
  const timeStr = typeof c.time === 'string' ? c.time : fetchedAt;
  const temp = sanitizeMeteorologicalValue(c.temperature_2m, -95, 65);
  const label = params.name?.trim() || `Point (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`;
  const country = params.country?.trim() || 'Inspected Coordinates';

  if (temp !== null) {
    recordExplorerBatch([
      {
        id: `om-pt:${coordKey(lat, lon)}:${timeStr}:temperature_2m`,
        locationName: label,
        country,
        latitude: lat,
        longitude: lon,
        dateTime: timeStr,
        variable: 'temperature_2m',
        value: temp,
        unit: '°C',
        source: 'Open-Meteo Forecast API',
        datasetType: 'Current Point Model Analysis',
        classification: 'Current Weather',
        collectedAt: fetchedAt,
      },
    ]);
  }

  return {
    point: {
      id: `custom-${coordKey(lat, lon)}`,
      name: label,
      country,
      countryCode: params.countryCode?.trim() || 'XX',
      region: params.region?.trim() || 'Custom Point',
      latitude: lat,
      longitude: lon,
      timezone: data.timezone || params.timezone || 'UTC',
      temperature: temp,
      apparentTemperature: sanitizeMeteorologicalValue(c.apparent_temperature, -110, 75),
      relativeHumidity: sanitizeMeteorologicalValue(c.relative_humidity_2m, 0, 100),
      precipitation: sanitizeMeteorologicalValue(c.precipitation, 0, 500),
      windSpeed: sanitizeMeteorologicalValue(c.wind_speed_10m, 0, 450),
      windDirection: sanitizeMeteorologicalValue(c.wind_direction_10m, 0, 360),
      cloudCover: sanitizeMeteorologicalValue(c.cloud_cover, 0, 100),
      surfacePressure: sanitizeMeteorologicalValue(c.surface_pressure, 500, 1100),
      weatherCode: isValidNumber(c.weather_code) ? Number(c.weather_code) : null,
      time: timeStr,
    },
    attribution: {
      sourceId: 'open-meteo-forecast',
      sourceName: 'Open-Meteo Forecast API',
      provider: 'Open-Meteo (ECMWF / GFS / ICON)',
      datasetName: 'Point-Sampled Current Weather Analysis',
      dataCategory: 'Current Weather',
      spatialResolution: '1–11 km seamless NWP grid',
      temporalResolution: 'Latest 15-min model interval',
      license: 'CC BY 4.0',
      attributionText: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      documentationUrl: 'https://open-meteo.com/en/docs',
      fetchedAt,
      cacheStatus,
    },
  };
}

// ============================================================================
// 4. HISTORICAL WEATHER (ERA5 & NASA POWER)
// ============================================================================

interface RawOpenMeteoArchive {
  daily?: Record<string, Array<number | string | null>>;
}

interface RawNasaPowerDaily {
  properties?: {
    parameter?: Record<string, Record<string, number>>;
  };
}

function storeRangeCache(
  cache: Map<string, Era5CacheEntry[]>,
  key: string,
  entry: Era5CacheEntry
): void {
  const now = Date.now();
  const existing = (cache.get(key) ?? []).filter(
    (e) => e.expiresAt > now && !(entry.startDate <= e.startDate && entry.endDate >= e.endDate)
  );
  existing.push(entry);
  cache.set(key, existing.slice(-4));
  if (cache.size > 10) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
}

function lookupRangeCache(
  cache: Map<string, Era5CacheEntry[]>,
  key: string,
  startDate: string,
  endDate: string
): { daily: HistoricalDailyRecord[]; fetchedAt: string; cacheStatus: 'CACHE_HIT' } | null {
  const now = Date.now();
  const entries = (cache.get(key) ?? []).filter((e) => e.expiresAt > now);
  if (entries.length === 0) return null;
  cache.set(key, entries);
  const covering = entries.find((e) => e.startDate <= startDate && e.endDate >= endDate);
  if (!covering) return null;
  return {
    daily: covering.daily.filter((row) => row.date >= startDate && row.date <= endDate),
    fetchedAt: covering.fetchedAt,
    cacheStatus: 'CACHE_HIT',
  };
}

function buildNasaAttribution(
  fetchedAt: string,
  cacheStatus: 'LIVE' | 'CACHE_HIT',
  fallbackNote = false
): SourceAttribution {
  return {
    sourceId: 'nasa-power',
    sourceName: fallbackNote
      ? 'NASA POWER Daily Point API (Automatic Fallback)'
      : 'NASA POWER Daily Point API',
    provider: 'NASA Langley Research Center (MERRA-2 & CERES)',
    datasetName: fallbackNote
      ? 'POWER MERRA-2 / CERES Daily (served while Open-Meteo ERA5 archive quota is temporarily busy)'
      : 'POWER Renewable Energy Community Daily',
    dataCategory: 'Satellite / Assimilation',
    spatialResolution: '0.5° × 0.625° (~55 km)',
    temporalResolution: 'Daily (1981–Present)',
    license: 'Public Domain (NASA Open Data)',
    attributionText: 'Data obtained from NASA Langley Research Center POWER Project',
    documentationUrl: 'https://power.larc.nasa.gov/docs/services/api/temporal/daily/',
    fetchedAt,
    cacheStatus,
  };
}

function buildEra5Attribution(
  fetchedAt: string,
  cacheStatus: 'LIVE' | 'CACHE_HIT',
  temporalResolution = 'Daily'
): SourceAttribution {
  return {
    sourceId: 'open-meteo-historical',
    sourceName: 'Open-Meteo Historical Weather API (ERA5)',
    provider: 'Open-Meteo / Copernicus ECMWF ERA5 & ERA5-Land',
    datasetName: 'ERA5 / ERA5-Land Seamless Reanalysis',
    dataCategory: 'Historical Reanalysis',
    spatialResolution: '9–25 km gridded reanalysis',
    temporalResolution,
    license: 'CC BY 4.0',
    attributionText: 'Contains modified Copernicus Climate Change Service ERA5 information via Open-Meteo.com',
    documentationUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
    fetchedAt,
    cacheStatus,
  };
}

async function fetchNasaPowerDailySeries(
  location: LocationInfo,
  startDate: string,
  endDate: string,
  ttlMs: number
): Promise<{
  daily: HistoricalDailyRecord[];
  startDate: string;
  endDate: string;
  fetchedAt: string;
  cacheStatus: 'LIVE' | 'CACHE_HIT';
}> {
  const clampedStart = startDate < '1981-01-01' ? '1981-01-01' : startDate > endDate ? endDate : startDate;
  const key = coordKey(location.latitude, location.longitude);
  const hit = lookupRangeCache(nasaRangeCache, key, clampedStart, endDate);
  if (hit) {
    return { ...hit, startDate: clampedStart, endDate };
  }

  const startCompact = clampedStart.replace(/-/g, '');
  const endCompact = endDate.replace(/-/g, '');
  const query = new URLSearchParams({
    parameters: 'T2M,T2M_MAX,T2M_MIN,PRECTOTCORR,ALLSKY_SFC_SW_DWN,RH2M,WS2M,PS',
    community: 'RE',
    longitude: location.longitude.toFixed(4),
    latitude: location.latitude.toFixed(4),
    start: startCompact,
    end: endCompact,
    format: 'JSON',
  });
  const url = `https://power.larc.nasa.gov/api/temporal/daily/point?${query.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchDirectJson<RawNasaPowerDaily>({
    url,
    cacheKey: `nasapower:${key}:${startCompact}:${endCompact}`,
    sourceId: 'nasa-power',
    ttlMs,
    countRecords: (d) => Object.keys(d.properties?.parameter?.T2M ?? {}).length,
  });

  const p = data.properties?.parameter ?? {};
  const dates = Object.keys(p.T2M ?? p.PRECTOTCORR ?? {}).sort();
  const daily: HistoricalDailyRecord[] = dates.map((ymd) => {
    const iso = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
    const wsMs = sanitizeMeteorologicalValue(p.WS2M?.[ymd], 0, 120);
    const psKpa = sanitizeMeteorologicalValue(p.PS?.[ymd], 50, 115);
    const solarKwh = sanitizeMeteorologicalValue(p.ALLSKY_SFC_SW_DWN?.[ymd], 0, 15);
    return {
      date: iso,
      temperatureMean: sanitizeMeteorologicalValue(p.T2M?.[ymd], -95, 65),
      temperatureMax: sanitizeMeteorologicalValue(p.T2M_MAX?.[ymd], -95, 65),
      temperatureMin: sanitizeMeteorologicalValue(p.T2M_MIN?.[ymd], -95, 65),
      precipitationSum: sanitizeMeteorologicalValue(p.PRECTOTCORR?.[ymd], 0, 2000),
      windSpeedMax: null,
      windSpeedMean: wsMs !== null ? Math.round(wsMs * 3.6 * 100) / 100 : null,
      windDirectionDominant: null,
      relativeHumidityMean: sanitizeMeteorologicalValue(p.RH2M?.[ymd], 0, 100),
      surfacePressureMean: psKpa !== null ? Math.round(psKpa * 10 * 10) / 10 : null,
      cloudCoverMean: null,
      shortwaveRadiationSum: solarKwh !== null ? Math.round(solarKwh * 3.6 * 100) / 100 : null,
      et0Evapotranspiration: null,
      soilMoistureMean: null,
    };
  });

  storeRangeCache(nasaRangeCache, key, {
    startDate: clampedStart,
    endDate,
    daily,
    fetchedAt,
    expiresAt: Date.now() + Math.max(ttlMs, TTL_CLIMATE),
  });

  return { daily, startDate: clampedStart, endDate, fetchedAt, cacheStatus };
}

// Unified superset-aware ERA5 daily archive fetcher shared across
// Historical Analysis, Climate Trends, Weather Extremes, Bangladesh, and Insights.
// Requests 8 core daily variables (halving Open-Meteo weighted API usage),
// reuses any broader cached date span in <1ms, and transparently falls back
// to NASA POWER MERRA-2/CERES (with accurate NASA attribution) if Open-Meteo
// archive quota is temporarily rate-limited (HTTP 429).
async function fetchEra5DailySeries(
  location: LocationInfo,
  clampedStartDate: string,
  clampedEndDate: string,
  ttlMs: number
): Promise<{
  daily: HistoricalDailyRecord[];
  startDate: string;
  endDate: string;
  fetchedAt: string;
  cacheStatus: 'LIVE' | 'CACHE_HIT';
  actualSource: 'open-meteo-era5' | 'nasa-power';
  attribution: SourceAttribution;
}> {
  const key = coordKey(location.latitude, location.longitude);
  const eraHit = lookupRangeCache(era5RangeCache, key, clampedStartDate, clampedEndDate);
  if (eraHit) {
    return {
      ...eraHit,
      startDate: clampedStartDate,
      endDate: clampedEndDate,
      actualSource: 'open-meteo-era5',
      attribution: buildEra5Attribution(eraHit.fetchedAt, 'CACHE_HIT'),
    };
  }

  // If Open-Meteo archive is currently in a rate-limit cooldown, route straight
  // to NASA POWER (1981-present) with zero wasted 429 requests.
  if (Date.now() < era5RateLimitedUntil) {
    const nasa = await fetchNasaPowerDailySeries(location, clampedStartDate, clampedEndDate, ttlMs);
    return {
      ...nasa,
      actualSource: 'nasa-power',
      attribution: buildNasaAttribution(nasa.fetchedAt, nasa.cacheStatus, true),
    };
  }

  const query = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    start_date: clampedStartDate,
    end_date: clampedEndDate,
    daily: [
      'temperature_2m_mean',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'wind_speed_10m_max',
      'wind_speed_10m_mean',
      'relative_humidity_2m_mean',
      'shortwave_radiation_sum',
    ].join(','),
    timezone: 'auto',
  });

  const url = `https://archive-api.open-meteo.com/v1/archive?${query.toString()}`;
  try {
    const { data, fetchedAt, cacheStatus } = await fetchDirectJson<RawOpenMeteoArchive>({
      url,
      cacheKey: `era5:${key}:${clampedStartDate}:${clampedEndDate}`,
      sourceId: 'open-meteo-historical',
      ttlMs,
      countRecords: (d) => d.daily?.time?.length ?? 0,
    });

    const d = data.daily ?? {};
    const times = (d.time ?? []) as string[];
    const daily: HistoricalDailyRecord[] = times.map((date, idx) => ({
      date,
      temperatureMean: sanitizeMeteorologicalValue(d.temperature_2m_mean?.[idx], -95, 65),
      temperatureMax: sanitizeMeteorologicalValue(d.temperature_2m_max?.[idx], -95, 65),
      temperatureMin: sanitizeMeteorologicalValue(d.temperature_2m_min?.[idx], -95, 65),
      precipitationSum: sanitizeMeteorologicalValue(d.precipitation_sum?.[idx], 0, 2000),
      windSpeedMax: sanitizeMeteorologicalValue(d.wind_speed_10m_max?.[idx], 0, 450),
      windSpeedMean: sanitizeMeteorologicalValue(d.wind_speed_10m_mean?.[idx], 0, 450),
      windDirectionDominant: null,
      relativeHumidityMean: sanitizeMeteorologicalValue(d.relative_humidity_2m_mean?.[idx], 0, 100),
      surfacePressureMean: null,
      cloudCoverMean: null,
      shortwaveRadiationSum: sanitizeMeteorologicalValue(d.shortwave_radiation_sum?.[idx], 0, 50),
      et0Evapotranspiration: null,
      soilMoistureMean: null,
    }));

    storeRangeCache(era5RangeCache, key, {
      startDate: clampedStartDate,
      endDate: clampedEndDate,
      daily,
      fetchedAt,
      expiresAt: Date.now() + Math.max(ttlMs, TTL_CLIMATE),
    });

    return {
      daily,
      startDate: clampedStartDate,
      endDate: clampedEndDate,
      fetchedAt,
      cacheStatus,
      actualSource: 'open-meteo-era5',
      attribution: buildEra5Attribution(fetchedAt, cacheStatus),
    };
  } catch (err) {
    if (err instanceof RateLimitError) {
      era5RateLimitedUntil = Date.now() + (err.isDaily ? 30 * 60_000 : 2 * 60_000);
      const nasa = await fetchNasaPowerDailySeries(location, clampedStartDate, clampedEndDate, ttlMs);
      return {
        ...nasa,
        actualSource: 'nasa-power',
        attribution: buildNasaAttribution(nasa.fetchedAt, nasa.cacheStatus, true),
      };
    }
    throw err;
  }
}

export async function getHistoricalWeatherStatic(params: {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  source: 'open-meteo-era5' | 'nasa-power';
}): Promise<HistoricalAnalysisPayload> {
  const { location, startDate, endDate, source } = params;
  const maxArchiveDate = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const clampedEndDate = endDate > maxArchiveDate ? maxArchiveDate : endDate;
  const clampedStartDate = startDate < '1940-01-01' ? '1940-01-01' : startDate > clampedEndDate ? clampedEndDate : startDate;

  if (source === 'nasa-power') {
    const nasa = await fetchNasaPowerDailySeries(location, clampedStartDate, clampedEndDate, TTL_HISTORICAL);
    const monthly = calculateMonthlyAggregation(nasa.daily);
    const annual = calculateAnnualAggregation(nasa.daily);
    const climatology = calculateMonthlyClimatology(monthly);
    const summary = calculateHistoricalSummary(nasa.daily, nasa.startDate, nasa.endDate);
    return {
      location,
      startDate: nasa.startDate,
      endDate: nasa.endDate,
      source: 'nasa-power',
      daily: nasa.daily,
      monthly,
      annual,
      climatology,
      summary,
      attribution: buildNasaAttribution(nasa.fetchedAt, nasa.cacheStatus, false),
    };
  }

  const series = await fetchEra5DailySeries(
    location,
    clampedStartDate,
    clampedEndDate,
    TTL_HISTORICAL
  );

  const monthly = calculateMonthlyAggregation(series.daily);
  const annual = calculateAnnualAggregation(series.daily);
  const climatology = calculateMonthlyClimatology(monthly);
  const summary = calculateHistoricalSummary(series.daily, series.startDate, series.endDate);

  const isNasa = series.actualSource === 'nasa-power';
  recordExplorerBatch(
    series.daily.slice(-30).flatMap((row) => {
      const out: DataExplorerRecord[] = [];
      if (row.temperatureMean !== null) {
        out.push({
          id: `${isNasa ? 'nasa' : 'era5'}:${location.name}:${row.date}:temperature_2m_mean`,
          locationName: location.name,
          country: location.country,
          latitude: location.latitude,
          longitude: location.longitude,
          dateTime: row.date,
          variable: 'temperature_2m_mean',
          value: row.temperatureMean,
          unit: '°C',
          source: isNasa ? 'NASA POWER Daily Point API' : 'Open-Meteo Historical (ERA5)',
          datasetType: isNasa ? 'MERRA-2 / CERES Assimilation' : 'ERA5 / ERA5-Land Reanalysis',
          classification: isNasa ? 'Satellite / Assimilation' : 'Historical Reanalysis',
          collectedAt: series.fetchedAt,
        });
      }
      return out;
    })
  );

  return {
    location,
    startDate: series.startDate,
    endDate: series.endDate,
    source: series.actualSource,
    daily: series.daily,
    monthly,
    annual,
    climatology,
    summary,
    attribution: series.attribution,
  };
}

// ============================================================================
// 5. CLIMATE TRENDS & ANOMALIES
// ============================================================================

export async function getClimateTrendsStatic(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}): Promise<ClimateTrendsPayload> {
  const { location, startYear, endYear, baselineStartYear, baselineEndYear } = params;
  const fetchStartYear = Math.min(startYear, baselineStartYear);
  const fetchEndYear = Math.max(endYear, baselineEndYear);
  const maxAllowedDate = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const startDate = `${fetchStartYear}-01-01`;
  const rawEndDate = `${fetchEndYear}-12-31`;
  const endDate = rawEndDate > maxAllowedDate ? maxAllowedDate : rawEndDate;

  const series = await fetchEra5DailySeries(
    location,
    startDate,
    endDate,
    TTL_CLIMATE
  );

  const effectiveStartYear = series.actualSource === 'nasa-power' ? Math.max(1981, startYear) : startYear;
  const effectiveBaseStart =
    series.actualSource === 'nasa-power' && baselineEndYear < 1995
      ? 1981
      : series.actualSource === 'nasa-power'
      ? Math.max(1981, baselineStartYear)
      : baselineStartYear;
  const effectiveBaseEnd =
    series.actualSource === 'nasa-power' && baselineEndYear < 1995 ? 2010 : baselineEndYear;

  const allAnnual = calculateAnnualAggregation(series.daily);
  const { baselineTempMean, baselinePrecipMean, baselineValidYears, annualWithAnomalies } =
    calculateTemperatureAnomalies(allAnnual, effectiveBaseStart, effectiveBaseEnd);

  const selectedAnnual = annualWithAnomalies.filter((a) => a.year >= effectiveStartYear && a.year <= endYear);
  const selectedDaily = series.daily.filter((r) => {
    const yr = Number(r.date.slice(0, 4));
    return yr >= effectiveStartYear && yr <= endYear;
  });
  const selectedMonthly = calculateMonthlyAggregation(selectedDaily);
  const climatology = calculateMonthlyClimatology(selectedMonthly);
  const decades = calculateDecadalComparison(selectedAnnual, baselineTempMean);
  const completeYears = selectedAnnual.filter((a) => a.coveragePct >= 80);

  const attribution: SourceAttribution =
    series.actualSource === 'nasa-power'
      ? series.attribution
      : buildEra5Attribution(series.fetchedAt, series.cacheStatus, 'Daily aggregated to Monthly & Annual');

  return {
    location,
    startYear: effectiveStartYear,
    endYear,
    baselineStartYear: effectiveBaseStart,
    baselineEndYear: effectiveBaseEnd,
    baselineTempMean,
    baselinePrecipMean,
    baselineValidYears,
    annual: selectedAnnual,
    climatology,
    decades,
    tempTrend: calculateLinearTrend(completeYears.map((a) => ({ year: a.year, value: a.tempMean })), '°C'),
    precipTrend: calculateLinearTrend(completeYears.map((a) => ({ year: a.year, value: a.precipitationSum })), 'mm'),
    humidityTrend: calculateLinearTrend(completeYears.map((a) => ({ year: a.year, value: a.humidityMean })), '%'),
    windTrend: calculateLinearTrend(completeYears.map((a) => ({ year: a.year, value: a.windSpeedMean })), 'km/h'),
    overallCoveragePct:
      selectedAnnual.length > 0
        ? Math.round((selectedAnnual.reduce((acc, a) => acc + a.coveragePct, 0) / selectedAnnual.length) * 10) / 10
        : 0,
    attribution,
  };
}

// ============================================================================
// 6. CLIMATE PROJECTIONS (CMIP6 + WORLD BANK SSPs)
// ============================================================================

async function getWorldBankScenariosStatic(
  iso3: string,
  variable: 'tas' | 'pr'
): Promise<NonNullable<ClimateProjectionsPayload['wbScenarios']>> {
  const country = COMPARISON_COUNTRIES.find((c) => c.iso3 === iso3);
  const periods = ['2020-2039', '2040-2059', '2060-2079', '2080-2099'];
  const url = `https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_climatology_${variable}_climatology_annual_${periods.join(',')}_median_ssp126,ssp245,ssp370,ssp585_ensemble_all_mean/${iso3}?_format=json`;
  const histUrl = `https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_${variable}_timeseries_annual_1950-2022_mean_historical_era5_x0.25_mean/${iso3}?_format=json`;

  const [projRes, histRes] = await Promise.all([
    fetchDirectJson<{ data?: Record<string, unknown> }>({
      url,
      cacheKey: `wb-ssp:${iso3}:${variable}`,
      sourceId: 'world-bank-cckp',
      ttlMs: TTL_CLIMATE,
      persistSession: true,
    }),
    fetchDirectJson<{ data?: Record<string, Record<string, number>> }>({
      url: histUrl,
      cacheKey: `wb-era5:${iso3}:${variable}`,
      sourceId: 'world-bank-cckp',
      ttlMs: TTL_CLIMATE,
      persistSession: true,
    }),
  ]);

  const histSeries = histRes.data.data?.[iso3] ?? {};
  const baselineVals: number[] = [];
  for (const [k, v] of Object.entries(histSeries)) {
    const yr = Number(k.slice(0, 4));
    if (yr >= 1991 && yr <= 2020 && isValidNumber(v)) baselineVals.push(v);
  }
  const historicalBaseline1991_2020 = calculateMean(baselineVals);

  const root = (projRes.data.data ?? {}) as Record<string, unknown>;
  const periodMap = (root[variable] ?? root) as Record<
    string,
    Record<string, Record<string, Record<string, number>>>
  >;

  const extractVal = (period: string, scenario: string): number | null => {
    const countryObj = periodMap?.[period]?.[scenario]?.[iso3];
    if (!countryObj || typeof countryObj !== 'object') return null;
    const firstVal = Object.values(countryObj)[0];
    return isValidNumber(firstVal) ? Math.round(firstVal * 100) / 100 : null;
  };

  return {
    countryCode: iso3,
    countryName: country?.name ?? iso3,
    variable,
    historicalBaseline1991_2020:
      historicalBaseline1991_2020 !== null ? Math.round(historicalBaseline1991_2020 * 100) / 100 : null,
    windows: periods.map((period) => ({
      period,
      ssp126: extractVal(period, 'ssp126'),
      ssp245: extractVal(period, 'ssp245'),
      ssp370: extractVal(period, 'ssp370'),
      ssp585: extractVal(period, 'ssp585'),
    })),
    attribution: {
      sourceId: 'world-bank-cckp',
      sourceName: 'World Bank CCKP v1 (CMIP6 Multi-Scenario)',
      provider: 'The World Bank Group',
      datasetName: 'CMIP6 0.25° Ensemble Median (SSP1-2.6, SSP2-4.5, SSP3-7.0, SSP5-8.5)',
      dataCategory: 'Climate Projection',
      spatialResolution: '0.25° aggregated to national boundary',
      temporalResolution: '20-year climatology windows (2020–2099)',
      license: 'CC BY 4.0',
      attributionText: 'World Bank Group Climate Change Knowledge Portal (CCKP)',
      documentationUrl: 'https://climateknowledgeportal.worldbank.org/download-data',
      fetchedAt: projRes.fetchedAt,
      cacheStatus: projRes.cacheStatus,
    },
  };
}

export async function getClimateProjectionsStatic(params: {
  location: LocationInfo;
  models: string[];
  variable: 'temperature_2m_mean' | 'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_sum';
  referenceStartYear: number;
  referenceEndYear: number;
  projectionStartYear: number;
  projectionEndYear: number;
}): Promise<ClimateProjectionsPayload> {
  const {
    location,
    models,
    variable,
    referenceStartYear,
    referenceEndYear,
    projectionStartYear,
    projectionEndYear,
  } = params;

  const validModelIds = new Set<string>(CMIP6_MODELS.map((m) => m.id));
  const selectedModels = models.filter((m) => validModelIds.has(m));
  const activeModels =
    selectedModels.length > 0 ? selectedModels : ['CMCC_CM2_VHR4', 'EC_Earth3P_HR', 'MRI_AGCM3_2_S', 'MPI_ESM1_2_XR'];

  const startYr = Math.max(1950, Math.min(referenceStartYear, projectionStartYear));
  const endYr = Math.min(2050, Math.max(referenceEndYear, projectionEndYear));

  const query = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    start_date: `${startYr}-01-01`,
    end_date: `${endYr}-12-31`,
    models: activeModels.join(','),
    daily: variable,
  });

  const url = `https://climate-api.open-meteo.com/v1/climate?${query.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchDirectJson<{ daily?: Record<string, Array<number | string | null>> }>({
    url,
    cacheKey: `cmip6:${coordKey(location.latitude, location.longitude)}:${activeModels.slice().sort().join(',')}:${variable}:${startYr}:${endYr}`,
    sourceId: 'open-meteo-climate',
    ttlMs: TTL_CLIMATE,
    countRecords: (d) => d.daily?.time?.length ?? 0,
  });

  const d = data.daily ?? {};
  const times = (d.time ?? []) as string[];
  const isPrecip = variable === 'precipitation_sum';

  const byYear = new Map<number, Record<string, { sum: number; count: number }>>();
  for (let i = 0; i < times.length; i++) {
    const year = Number(times[i].slice(0, 4));
    if (!Number.isInteger(year)) continue;
    let bucket = byYear.get(year);
    if (!bucket) {
      bucket = {};
      for (const m of activeModels) bucket[m] = { sum: 0, count: 0 };
      byYear.set(year, bucket);
    }
    for (const m of activeModels) {
      const colKey = activeModels.length === 1 && d[variable] ? variable : `${variable}_${m}`;
      const rawVal = d[colKey]?.[i];
      if (isValidNumber(rawVal)) {
        bucket[m].sum += rawVal;
        bucket[m].count += 1;
      }
    }
  }

  const years = Array.from(byYear.keys()).sort((a, b) => a - b);
  const series: ModelAnnualProjection[] = years.map((year) => {
    const bucket = byYear.get(year)!;
    const values: Record<string, number | null> = {};
    const validVals: number[] = [];
    for (const m of activeModels) {
      const stats = bucket[m];
      if (stats && stats.count >= 300) {
        const agg = isPrecip ? stats.sum : stats.sum / stats.count;
        const rounded = Math.round(agg * 100) / 100;
        values[m] = rounded;
        validVals.push(rounded);
      } else {
        values[m] = null;
      }
    }
    return {
      year,
      values,
      ensembleMean: validVals.length > 0 ? Math.round((validVals.reduce((a, b) => a + b, 0) / validVals.length) * 100) / 100 : null,
      ensembleMin: validVals.length > 0 ? Math.min(...validVals) : null,
      ensembleMax: validVals.length > 0 ? Math.max(...validVals) : null,
    };
  });

  const referenceMeansByModel: Record<string, number | null> = {};
  const projectionMeansByModel: Record<string, number | null> = {};
  const deltaByModel: Record<string, number | null> = {};

  for (const m of activeModels) {
    const refMean = calculateMean(
      series.filter((s) => s.year >= referenceStartYear && s.year <= referenceEndYear).map((s) => s.values[m])
    );
    const projMean = calculateMean(
      series.filter((s) => s.year >= projectionStartYear && s.year <= projectionEndYear).map((s) => s.values[m])
    );
    referenceMeansByModel[m] = refMean !== null ? Math.round(refMean * 100) / 100 : null;
    projectionMeansByModel[m] = projMean !== null ? Math.round(projMean * 100) / 100 : null;
    deltaByModel[m] = refMean !== null && projMean !== null ? Math.round((projMean - refMean) * 100) / 100 : null;
  }

  const iso3 = ISO2_TO_ISO3[location.countryCode.toUpperCase()];
  let wbScenarios: ClimateProjectionsPayload['wbScenarios'] = null;
  if (iso3) {
    try {
      wbScenarios = await getWorldBankScenariosStatic(iso3, isPrecip ? 'pr' : 'tas');
    } catch {
      wbScenarios = null;
    }
  }

  return {
    location,
    models: activeModels,
    variable,
    referenceStartYear,
    referenceEndYear,
    projectionStartYear,
    projectionEndYear,
    referenceMeansByModel,
    projectionMeansByModel,
    deltaByModel,
    series,
    wbScenarios,
    attribution: {
      sourceId: 'open-meteo-climate',
      sourceName: 'Open-Meteo CMIP6 HighResMIP Climate API',
      provider: 'Open-Meteo / CMIP6 HighResMIP Modeling Centers',
      datasetName: 'CMIP6 HighResMIP Downscaled Daily (1950–2050)',
      dataCategory: 'Climate Projection',
      spatialResolution: '10 km bias-corrected downscaled from 20–50 km GCMs',
      temporalResolution: 'Annual aggregation from daily simulations',
      license: 'CC BY 4.0',
      attributionText: 'CMIP6 HighResMIP climate model data via Open-Meteo.com (CC BY 4.0)',
      documentationUrl: 'https://open-meteo.com/en/docs/climate-api',
      fetchedAt,
      cacheStatus,
    },
    scientificNotice:
      'These values are model-based CMIP6 climate projections under HighResMIP forcing (aligned with high-emissions SSP5-8.5 post-2015), complemented by World Bank CCKP country-level SSP1-2.6 through SSP5-8.5 scenarios where available.',
  };
}

// ============================================================================
// 7. COUNTRY COMPARISON
// ============================================================================

export async function getCountryComparisonStatic(params: {
  countries: string[];
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}): Promise<CountryComparisonPayload> {
  const { startYear, endYear, baselineStartYear, baselineEndYear } = params;
  const validCodes = params.countries
    .map((c) => c.toUpperCase())
    .filter((c) => COMPARISON_COUNTRIES.some((opt) => opt.iso3 === c));

  const codes = validCodes.length >= 2 ? validCodes.slice(0, 6) : ['BGD', 'IND', 'USA', 'GBR'];
  const joined = codes.join(',');

  const tasUrl = `https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_tas_timeseries_annual_1950-2022_mean_historical_era5_x0.25_mean/${joined}?_format=json`;
  const prUrl = `https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_pr_timeseries_annual_1950-2022_mean_historical_era5_x0.25_mean/${joined}?_format=json`;

  const [tasRes, prRes] = await Promise.all([
    fetchDirectJson<{ data?: Record<string, Record<string, number>> }>({
      url: tasUrl,
      cacheKey: `wb-compare-tas:${codes.slice().sort().join(',')}`,
      sourceId: 'world-bank-cckp',
      ttlMs: TTL_CLIMATE,
      persistSession: true,
    }),
    fetchDirectJson<{ data?: Record<string, Record<string, number>> }>({
      url: prUrl,
      cacheKey: `wb-compare-pr:${codes.slice().sort().join(',')}`,
      sourceId: 'world-bank-cckp',
      ttlMs: TTL_CLIMATE,
      persistSession: true,
    }),
  ]);

  const tasData = tasRes.data.data ?? {};
  const prData = prRes.data.data ?? {};
  const clampedStart = Math.max(1950, startYear);
  const clampedEnd = Math.min(2022, endYear);

  const years: number[] = [];
  for (let y = clampedStart; y <= clampedEnd; y++) years.push(y);

  const baselines: Record<string, number | null> = {};
  const countries: CountrySummaryMetric[] = codes.map((iso3) => {
    const info = COMPARISON_COUNTRIES.find((c) => c.iso3 === iso3)!;
    const tMap = tasData[iso3] ?? {};
    const pMap = prData[iso3] ?? {};
    const parseYearVal = (map: Record<string, number>, y: number): number | null => {
      const val = map[`${y}-07`] ?? map[String(y)];
      return isValidNumber(val) ? val : null;
    };

    const baseVals: number[] = [];
    for (let y = baselineStartYear; y <= baselineEndYear; y++) {
      const v = parseYearVal(tMap, y);
      if (v !== null) baseVals.push(v);
    }
    const baseMean = calculateMean(baseVals);
    baselines[iso3] = baseMean;

    const periodTempPoints = years.map((y) => ({ year: y, value: parseYearVal(tMap, y) }));
    const periodPrecipPoints = years.map((y) => ({ year: y, value: parseYearVal(pMap, y) }));
    const validTempVals = periodTempPoints.map((p) => p.value).filter(isValidNumber);
    const recent5Mean = calculateMean(validTempVals.slice(-5));
    const tempTrend = calculateLinearTrend(periodTempPoints, '°C');
    const precipTrend = calculateLinearTrend(periodPrecipPoints, 'mm');
    const meanTemp = calculateMean(periodTempPoints.map((p) => p.value));
    const meanPrecip = calculateMean(periodPrecipPoints.map((p) => p.value));

    return {
      iso3,
      name: info.name,
      meanTemperature: meanTemp !== null ? Math.round(meanTemp * 100) / 100 : null,
      baselineTemperature: baseMean !== null ? Math.round(baseMean * 100) / 100 : null,
      recentAnomaly: recent5Mean !== null && baseMean !== null ? Math.round((recent5Mean - baseMean) * 100) / 100 : null,
      tempChangePerDecade: tempTrend.changePerDecade,
      annualPrecipitation: meanPrecip !== null ? Math.round(meanPrecip * 10) / 10 : null,
      precipChangePerDecade: precipTrend.changePerDecade,
      validYears: validTempVals.length,
      coveragePct: years.length > 0 ? Math.round((validTempVals.length / years.length) * 1000) / 10 : 0,
    };
  });

  const temperatureSeries: CountrySeriesPoint[] = years.map((y) => {
    const row: CountrySeriesPoint = { year: y };
    for (const iso3 of codes) {
      const val = tasData[iso3]?.[`${y}-07`] ?? tasData[iso3]?.[String(y)];
      row[iso3] = isValidNumber(val) ? Math.round(val * 100) / 100 : null;
    }
    return row;
  });

  const precipitationSeries: CountrySeriesPoint[] = years.map((y) => {
    const row: CountrySeriesPoint = { year: y };
    for (const iso3 of codes) {
      const val = prData[iso3]?.[`${y}-07`] ?? prData[iso3]?.[String(y)];
      row[iso3] = isValidNumber(val) ? Math.round(val * 10) / 10 : null;
    }
    return row;
  });

  const anomalySeries: CountrySeriesPoint[] = years.map((y) => {
    const row: CountrySeriesPoint = { year: y };
    for (const iso3 of codes) {
      const val = tasData[iso3]?.[`${y}-07`] ?? tasData[iso3]?.[String(y)];
      const base = baselines[iso3];
      row[iso3] = isValidNumber(val) && base !== null ? Math.round((val - base) * 100) / 100 : null;
    }
    return row;
  });

  return {
    countries,
    temperatureSeries,
    precipitationSeries,
    anomalySeries,
    startYear: clampedStart,
    endYear: clampedEnd,
    baselinePeriod: `${baselineStartYear}–${baselineEndYear}`,
    spatialAggregation: 'National area-weighted spatial average (0.25° ERA5 grid aggregated to country borders)',
    attribution: {
      sourceId: 'world-bank-cckp',
      sourceName: 'World Bank CCKP v1 (ERA5 Historical)',
      provider: 'The World Bank Group / ECMWF ERA5',
      datasetName: 'ERA5 0.25° Country-Level Annual Timeseries (1950–2022)',
      dataCategory: 'Historical Reanalysis',
      spatialResolution: '0.25° × 0.25° aggregated to national boundaries',
      temporalResolution: 'Annual (1950–2022)',
      license: 'CC BY 4.0',
      attributionText: 'World Bank Group Climate Change Knowledge Portal (CCKP)',
      documentationUrl: 'https://climateknowledgeportal.worldbank.org/download-data',
      fetchedAt: tasRes.fetchedAt,
      cacheStatus: tasRes.cacheStatus,
    },
  };
}

// ============================================================================
// 8. EXTREMES, INSIGHTS, BANGLADESH, EXPLORER, SYNC, SAVED LOCATIONS & EXPORTS
// ============================================================================

export async function getExtremeWeatherStatic(params: {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  hotDayC: number;
  coldDayC: number;
  heavyPrecipMm: number;
  dryDayMm: number;
}): Promise<ExtremeWeatherPayload> {
  const hist = await getHistoricalWeatherStatic({
    location: params.location,
    startDate: params.startDate,
    endDate: params.endDate,
    source: 'open-meteo-era5',
  });
  const thresholds = {
    hotDayC: params.hotDayC,
    coldDayC: params.coldDayC,
    heavyPrecipMm: params.heavyPrecipMm,
    dryDayMm: params.dryDayMm,
  };
  const result = calculateExtremeWeatherMetrics(hist.daily, thresholds);
  return {
    location: params.location,
    startDate: params.startDate,
    endDate: params.endDate,
    thresholds,
    totals: result.totals,
    annual: result.annual,
    hotDayTrend: result.hotDayTrend,
    heavyPrecipTrend: result.heavyPrecipTrend,
    attribution: hist.attribution,
  };
}

export async function getAnalyticalInsightsStatic(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}): Promise<{ insights: AnalyticalInsight[]; trends: ClimateTrendsPayload }> {
  const trends = await getClimateTrendsStatic(params);
  const insights = generateInsightsFromTrends({
    locationName: `${params.location.name}, ${params.location.country}`,
    startYear: trends.startYear,
    endYear: trends.endYear,
    baselinePeriod: `${trends.baselineStartYear}–${trends.baselineEndYear}`,
    baselineTempMean: trends.baselineTempMean,
    annual: trends.annual,
    climatology: trends.climatology,
    tempTrend: trends.tempTrend,
    precipTrend: trends.precipTrend,
    sourceName: trends.attribution.sourceName,
  });
  return { insights, trends };
}

export async function getBangladeshOverviewStatic(selectedCityId?: string) {
  const cityList = BANGLADESH_CITIES.map((c) => ({
    id: c.id ?? c.name.toLowerCase(),
    name: c.name,
    country: c.country,
    countryCode: c.countryCode,
    region: c.division,
    latitude: c.latitude,
    longitude: c.longitude,
    timezone: c.timezone,
  }));
  const selectedCity = BANGLADESH_CITIES.find((c) => c.id === selectedCityId) ?? BANGLADESH_CITIES[0];

  const [liveCities, cityTrends, nationalComparison] = await Promise.all([
    getBatchCurrentWeatherStatic(cityList, 'bangladesh-9-cities'),
    getClimateTrendsStatic({
      location: selectedCity,
      startYear: 1981,
      endYear: 2025,
      baselineStartYear: 1981,
      baselineEndYear: 2010,
    }),
    getCountryComparisonStatic({
      countries: ['BGD', 'IND', 'PAK'],
      startYear: 1980,
      endYear: 2022,
      baselineStartYear: 1981,
      baselineEndYear: 2010,
    }).catch(() => null),
  ]);

  return {
    selectedCity,
    liveCities: liveCities.points,
    liveAttribution: liveCities.attribution,
    cityTrends,
    nationalBgd: nationalComparison?.countries.find((c) => c.iso3 === 'BGD') ?? null,
    nationalAttribution: nationalComparison?.attribution ?? liveCities.attribution,
  };
}

export async function queryExplorerRecordsStatic(params: {
  search?: string;
  country?: string;
  variable?: string;
  source?: string;
  classification?: string;
  startDate?: string;
  endDate?: string;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  page: number;
  pageSize: number;
}) {
  if (explorerStore.size === 0) {
    await getBatchCurrentWeatherStatic(GLOBAL_MONITORING_CITIES, 'global-41-cities');
  }
  const all = Array.from(explorerStore.values());
  const facets = {
    countries: Array.from(new Set(all.map((r) => r.country))).sort(),
    variables: Array.from(new Set(all.map((r) => r.variable))).sort(),
    sources: Array.from(new Set(all.map((r) => r.source))).sort(),
    classifications: Array.from(new Set(all.map((r) => r.classification))).sort(),
  };

  let filtered = all;
  if (params.search && params.search.trim()) {
    const s = params.search.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.locationName.toLowerCase().includes(s) ||
        r.country.toLowerCase().includes(s) ||
        r.variable.toLowerCase().includes(s) ||
        r.source.toLowerCase().includes(s)
    );
  }
  if (params.country && params.country !== 'all') filtered = filtered.filter((r) => r.country === params.country);
  if (params.variable && params.variable !== 'all') filtered = filtered.filter((r) => r.variable === params.variable);
  if (params.source && params.source !== 'all') filtered = filtered.filter((r) => r.source === params.source);
  if (params.classification && params.classification !== 'all') {
    filtered = filtered.filter((r) => r.classification === params.classification);
  }
  if (params.startDate) filtered = filtered.filter((r) => r.dateTime >= params.startDate!);
  if (params.endDate) filtered = filtered.filter((r) => r.dateTime <= `${params.endDate!}T23:59:59`);

  const dir = params.sortDir === 'asc' ? 1 : -1;
  const sortBy = params.sortBy || 'dateTime';
  filtered = filtered.slice().sort((a, b) => {
    const va = a[sortBy as keyof DataExplorerRecord];
    const vb = b[sortBy as keyof DataExplorerRecord];
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
    return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
  });

  const total = filtered.length;
  const start = (params.page - 1) * params.pageSize;
  const rows = filtered.slice(start, start + params.pageSize);

  return {
    rows,
    total,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: Math.max(1, Math.ceil(total / params.pageSize)),
    facets,
  };
}

export function getSyncStatusStatic(): { sources: DataSourceInfo[]; logs: SyncLogEntry[] } {
  return {
    sources: STATIC_SOURCES.map((s) => ({ ...s })),
    logs: syncLogs.slice(0, 35),
  };
}

export function getSavedLocationsStatic(): LocationInfo[] {
  try {
    const raw = localStorage.getItem(SAVED_LOCATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocationInfo[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [DEFAULT_LOCATION];
}

export function saveLocationStatic(loc: LocationInfo): LocationInfo[] {
  const existing = getSavedLocationsStatic();
  const id = loc.id || `${loc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${loc.countryCode.toLowerCase()}`;
  const next = [{ ...loc, id }, ...existing.filter((x) => x.id !== id)].slice(0, 20);
  try {
    localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function removeSavedLocationStatic(id: string): LocationInfo[] {
  const next = getSavedLocationsStatic().filter((x) => x.id !== id);
  try {
    localStorage.setItem(SAVED_LOCATIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export async function exportDatasetStatic(payload: {
  format: 'csv' | 'xlsx';
  filename: string;
  metadata: Record<string, string>;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
}): Promise<void> {
  const safeFilename = payload.filename.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 75) || 'climate_dataset';

  if (payload.format === 'csv') {
    const escapeCsv = (val: unknown): string => {
      if (val === null || val === undefined) return '';
      let str = String(val);
      if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
      if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
      return str;
    };
    const metaLines = Object.entries(payload.metadata).map(
      ([k, v]) => `# ${k}: ${String(v).replace(/[\r\n]/g, ' ')}`
    );
    metaLines.push(`# Downloaded At (UTC): ${new Date().toISOString()}`);
    const headerLine = payload.columns.map(escapeCsv).join(',');
    const dataLines = payload.rows.map((row) => payload.columns.map((col) => escapeCsv(row[col])).join(','));
    const csvContent = [...metaLines, headerLine, ...dataLines].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${safeFilename}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    return;
  }

  // Dynamically load SheetJS only when the user actually clicks Export Excel
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const orderedRows = payload.rows.map((row) => {
    const clean: Record<string, unknown> = {};
    for (const col of payload.columns) {
      const val = row[col];
      clean[col] = typeof val === 'string' && /^[=+\-@\t\r]/.test(val) ? `'${val}` : val ?? '';
    }
    return clean;
  });
  const dataSheet = XLSX.utils.json_to_sheet(orderedRows, { header: payload.columns });
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Dataset');

  const metaRows = [
    ...Object.entries(payload.metadata).map(([Field, Value]) => ({ Field, Value })),
    { Field: 'Downloaded At (UTC)', Value: new Date().toISOString() },
    { Field: 'Total Rows Exported', Value: String(payload.rows.length) },
  ];
  const metaSheet = XLSX.utils.json_to_sheet(metaRows);
  XLSX.utils.book_append_sheet(wb, metaSheet, 'Metadata');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const blob = new Blob([out], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `${safeFilename}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}

export function buildDeterministicBriefingStatic(payload: {
  locationName: string;
  country: string;
  startYear: number;
  endYear: number;
  baselinePeriod: string;
  baselineTempMeanC: number | null;
  baselinePrecipMeanMm: number | null;
  tempChangePerDecadeC: number | null;
  tempTrendRSquared: number | null;
  precipChangePerDecadeMm: number | null;
  sampleYears: number;
  overallCoveragePct: number;
  warmestMonth?: string;
  wettestMonth?: string;
  recent5YearAnomalyC?: number | null;
  sourceName: string;
}): ClimateBriefingPayload {
  const slopeStr =
    payload.tempChangePerDecadeC !== null
      ? `${payload.tempChangePerDecadeC >= 0 ? '+' : ''}${payload.tempChangePerDecadeC.toFixed(2)} °C/decade`
      : 'not statistically determined';
  const precipStr =
    payload.precipChangePerDecadeMm !== null
      ? `${payload.precipChangePerDecadeMm >= 0 ? '+' : ''}${payload.precipChangePerDecadeMm.toFixed(1)} mm/decade`
      : 'not determined';
  const recentStr =
    payload.recent5YearAnomalyC !== null && payload.recent5YearAnomalyC !== undefined
      ? `${payload.recent5YearAnomalyC >= 0 ? '+' : ''}${payload.recent5YearAnomalyC.toFixed(2)} °C`
      : 'unavailable';

  const takeaways: string[] = [
    `Linear OLS temperature trend over ${payload.startYear}–${payload.endYear} (${payload.sampleYears} valid years): ${slopeStr}${payload.tempTrendRSquared !== null ? ` (R² = ${payload.tempTrendRSquared.toFixed(2)})` : ''}.`,
    `Baseline mean temperature (${payload.baselinePeriod}): ${payload.baselineTempMeanC !== null ? `${payload.baselineTempMeanC.toFixed(2)} °C` : 'N/A'}; recent 5-year anomaly relative to baseline: ${recentStr}.`,
    `Annual precipitation baseline: ${payload.baselinePrecipMeanMm !== null ? `${Math.round(payload.baselinePrecipMeanMm)} mm/yr` : 'N/A'} with an estimated decadal change of ${precipStr}.`,
  ];
  if (payload.warmestMonth || payload.wettestMonth) {
    takeaways.push(
      `Seasonal climatology peaks in ${payload.warmestMonth ?? 'mid-year'} (warmest month) and ${payload.wettestMonth ?? 'monsoon/wet season'} (wettest month).`
    );
  }

  return {
    summary: `Across ${payload.startYear}–${payload.endYear}, ${payload.locationName} (${payload.country}) exhibits a calculated temperature trend of ${slopeStr} relative to its ${payload.baselinePeriod} baseline, with ${payload.overallCoveragePct.toFixed(1)}% daily reanalysis coverage from ${payload.sourceName}.`,
    keyTakeaways: takeaways,
    regionalContext: `These metrics summarize the local 9–25 km gridded ERA5 reanalysis cell centered on ${payload.locationName} and capture both seasonal hydrological variability and multi-decade background warming.`,
    scientificCaveats: `ERA5 reanalysis assimilates global observations into a physical atmospheric model and may smooth localized urban heat-island or micro-topographic extremes. Trend significance should be interpreted alongside R² and sample length (${payload.sampleYears} years).`,
    model: 'deterministic-static-engine',
    generatedAt: new Date().toISOString(),
    cacheStatus: 'LIVE',
  };
}
