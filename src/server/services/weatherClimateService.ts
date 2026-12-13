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
} from '../../lib/calculations/analytics';
import {
  BANGLADESH_CITIES,
  CMIP6_MODELS,
  COMPARISON_COUNTRIES,
  GLOBAL_MONITORING_CITIES,
  ISO2_TO_ISO3,
} from '../../lib/data/presets';
import type {
  AnalyticalInsight,
  ClimateProjectionsPayload,
  ClimateTrendsPayload,
  CountryComparisonPayload,
  CountrySeriesPoint,
  CountrySummaryMetric,
  DataExplorerRecord,
  ExtremeWeatherPayload,
  GlobalMapPoint,
  HistoricalAnalysisPayload,
  HistoricalDailyRecord,
  LocationInfo,
  ModelAnnualProjection,
  SourceAttribution,
  WeatherForecastPayload,
} from '../../types/climate';
import { saveExplorerRecords } from '../db';
import { fetchCachedJson } from './httpClient';

// TTL constants (seconds)
const TTL_CURRENT_FORECAST = 600; // 10 minutes
const TTL_GLOBAL_MAP = 600; // 10 minutes
const TTL_HISTORICAL = 86400; // 24 hours
const TTL_CLIMATE = 86400 * 7; // 7 days
const TTL_GEOCODING = 86400 * 7; // 7 days

function coordKey(lat: number, lon: number): string {
  return `${lat.toFixed(3)}_${lon.toFixed(3)}`;
}

// ============================================================================
// 1. OPEN-METEO GEOCODING
// ============================================================================

export async function searchLocations(query: string, count = 8): Promise<LocationInfo[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  // Support direct coordinate input: "23.71, 90.41"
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
  const { data } = await fetchCachedJson<{ results?: Array<Record<string, unknown>> }>({
    url,
    cacheKey: `geo:${q.toLowerCase()}:${count}`,
    sourceId: 'open-meteo-geocoding',
    ttlSeconds: TTL_GEOCODING,
    countRecords: (d) => d.results?.length ?? 0,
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
// 2. OPEN-METEO CURRENT WEATHER & FORECAST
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

export async function getWeatherForecast(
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

  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawOpenMeteoForecast>({
    url,
    cacheKey: `forecast:${coordKey(location.latitude, location.longitude)}:${days}`,
    sourceId: 'open-meteo-forecast',
    ttlSeconds: TTL_CURRENT_FORECAST,
    countRecords: (d) => (d.hourly?.time?.length ?? 0) + (d.daily?.time?.length ?? 0),
  });

  const c = data.current ?? {};
  const h = data.hourly ?? {};
  const d = data.daily ?? {};

  const hourlyTimes = (h.time ?? []) as string[];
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

  const dailyTimes = (d.time ?? []) as string[];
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

  // Find current hour index to extract visibility & UV index cleanly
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

  // Persist current snapshot into explorer_records for the Data Explorer
  const explorerBatch: DataExplorerRecord[] = [];
  const addRec = (variable: string, value: number | null, unit: string) => {
    if (value === null) return;
    explorerBatch.push({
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
  addRec('temperature_2m', current.temperature, '°C');
  addRec('relative_humidity_2m', current.relativeHumidity, '%');
  addRec('precipitation', current.precipitation, 'mm');
  addRec('wind_speed_10m', current.windSpeed, 'km/h');
  addRec('surface_pressure', current.surfacePressure, 'hPa');
  saveExplorerRecords(explorerBatch);

  const attribution: SourceAttribution = {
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
  };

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
    attribution,
  };
}

// ============================================================================
// 3. BATCHED GLOBAL WEATHER MAP & BANGLADESH LIVE CITIES
// ============================================================================

export async function getBatchCurrentWeather(
  cities: typeof GLOBAL_MONITORING_CITIES,
  cacheTag: string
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
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawOpenMeteoForecast | RawOpenMeteoForecast[]>({
    url,
    cacheKey: `batch-current:${cacheTag}`,
    sourceId: 'open-meteo-forecast',
    ttlSeconds: TTL_GLOBAL_MAP,
    countRecords: (d) => (Array.isArray(d) ? d.length : 1),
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

  saveExplorerRecords(explorerBatch);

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

export async function getPointCurrentWeather(params: {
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
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawOpenMeteoForecast>({
    url,
    cacheKey: `point-current:${coordKey(lat, lon)}`,
    sourceId: 'open-meteo-forecast',
    ttlSeconds: TTL_CURRENT_FORECAST,
    countRecords: () => 1,
  });

  const c = data.current ?? {};
  const timeStr = typeof c.time === 'string' ? c.time : fetchedAt;
  const temp = sanitizeMeteorologicalValue(c.temperature_2m, -95, 65);
  const precip = sanitizeMeteorologicalValue(c.precipitation, 0, 500);
  const wind = sanitizeMeteorologicalValue(c.wind_speed_10m, 0, 450);

  const label = params.name?.trim() || `Point (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`;
  const country = params.country?.trim() || 'Inspected Coordinates';
  const countryCode = params.countryCode?.trim() || 'XX';
  const region = params.region?.trim() || 'Custom Point';

  if (temp !== null) {
    saveExplorerRecords([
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

  const point: GlobalMapPoint = {
    id: `custom-${coordKey(lat, lon)}`,
    name: label,
    country,
    countryCode,
    region,
    latitude: lat,
    longitude: lon,
    timezone: data.timezone || params.timezone || 'UTC',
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

  return {
    point,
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
// 4. HISTORICAL WEATHER — OPEN-METEO ERA5 & NASA POWER
// ============================================================================

interface RawOpenMeteoArchive {
  latitude: number;
  longitude: number;
  timezone: string;
  elevation?: number;
  daily?: Record<string, Array<number | string | null>>;
}

interface RawNasaPowerDaily {
  properties?: {
    parameter?: Record<string, Record<string, number>>;
  };
}

export async function getHistoricalWeather(params: {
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
    return getNasaPowerHistorical(location, clampedStartDate, clampedEndDate);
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
      'wind_direction_10m_dominant',
      'relative_humidity_2m_mean',
      'surface_pressure_mean',
      'cloud_cover_mean',
      'shortwave_radiation_sum',
      'et0_fao_evapotranspiration',
      'soil_moisture_0_to_7cm_mean',
    ].join(','),
    timezone: 'auto',
  });

  const url = `https://archive-api.open-meteo.com/v1/archive?${query.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawOpenMeteoArchive>({
    url,
    cacheKey: `era5:${coordKey(location.latitude, location.longitude)}:${clampedStartDate}:${clampedEndDate}`,
    sourceId: 'open-meteo-historical',
    ttlSeconds: TTL_HISTORICAL,
    timeoutMs: 25000,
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
    windDirectionDominant: sanitizeMeteorologicalValue(d.wind_direction_10m_dominant?.[idx], 0, 360),
    relativeHumidityMean: sanitizeMeteorologicalValue(d.relative_humidity_2m_mean?.[idx], 0, 100),
    surfacePressureMean: sanitizeMeteorologicalValue(d.surface_pressure_mean?.[idx], 500, 1100),
    cloudCoverMean: sanitizeMeteorologicalValue(d.cloud_cover_mean?.[idx], 0, 100),
    shortwaveRadiationSum: sanitizeMeteorologicalValue(d.shortwave_radiation_sum?.[idx], 0, 50),
    et0Evapotranspiration: sanitizeMeteorologicalValue(d.et0_fao_evapotranspiration?.[idx], 0, 40),
    soilMoistureMean: sanitizeMeteorologicalValue(d.soil_moisture_0_to_7cm_mean?.[idx], 0, 1),
  }));

  const monthly = calculateMonthlyAggregation(daily);
  const annual = calculateAnnualAggregation(daily);
  const climatology = calculateMonthlyClimatology(monthly);
  const summary = calculateHistoricalSummary(daily, startDate, endDate);

  // Store representative recent records in explorer_records
  const sampleDaily = daily.slice(-60);
  const explorerBatch: DataExplorerRecord[] = [];
  for (const row of sampleDaily) {
    if (row.temperatureMean !== null) {
      explorerBatch.push({
        id: `era5:${location.name}:${row.date}:temperature_2m_mean`,
        locationName: location.name,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        dateTime: row.date,
        variable: 'temperature_2m_mean',
        value: row.temperatureMean,
        unit: '°C',
        source: 'Open-Meteo Historical (ERA5)',
        datasetType: 'ERA5 / ERA5-Land Reanalysis',
        classification: 'Historical Reanalysis',
        collectedAt: fetchedAt,
      });
    }
    if (row.precipitationSum !== null) {
      explorerBatch.push({
        id: `era5:${location.name}:${row.date}:precipitation_sum`,
        locationName: location.name,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        dateTime: row.date,
        variable: 'precipitation_sum',
        value: row.precipitationSum,
        unit: 'mm',
        source: 'Open-Meteo Historical (ERA5)',
        datasetType: 'ERA5 / ERA5-Land Reanalysis',
        classification: 'Historical Reanalysis',
        collectedAt: fetchedAt,
      });
    }
  }
  saveExplorerRecords(explorerBatch);

  return {
    location,
    startDate,
    endDate,
    source: 'open-meteo-era5',
    daily,
    monthly,
    annual,
    climatology,
    summary,
    attribution: {
      sourceId: 'open-meteo-historical',
      sourceName: 'Open-Meteo Historical Weather API',
      provider: 'Open-Meteo / Copernicus ECMWF ERA5 & ERA5-Land',
      datasetName: 'ERA5 / ERA5-Land Seamless Reanalysis',
      dataCategory: 'Historical Reanalysis',
      spatialResolution: '9–25 km gridded reanalysis',
      temporalResolution: 'Daily',
      license: 'CC BY 4.0',
      attributionText: 'Contains modified Copernicus Climate Change Service ERA5 information via Open-Meteo.com',
      documentationUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
      fetchedAt,
      cacheStatus,
    },
  };
}

async function getNasaPowerHistorical(
  location: LocationInfo,
  startDate: string,
  endDate: string
): Promise<HistoricalAnalysisPayload> {
  // NASA POWER daily coverage starts 1981-01-01
  const clampedStart = startDate < '1981-01-01' ? '1981-01-01' : startDate;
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
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawNasaPowerDaily>({
    url,
    cacheKey: `nasapower:${coordKey(location.latitude, location.longitude)}:${startCompact}:${endCompact}`,
    sourceId: 'nasa-power',
    ttlSeconds: TTL_HISTORICAL,
    timeoutMs: 25000,
    countRecords: (d) => Object.keys(d.properties?.parameter?.T2M ?? {}).length,
  });

  const p = data.properties?.parameter ?? {};
  const dates = Object.keys(p.T2M ?? p.PRECTOTCORR ?? {}).sort();

  const daily: HistoricalDailyRecord[] = dates.map((ymd) => {
    const iso = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
    const wsMs = sanitizeMeteorologicalValue(p.WS2M?.[ymd], 0, 120);
    const psKpa = sanitizeMeteorologicalValue(p.PS?.[ymd], 50, 115);
    // NASA POWER ALLSKY_SFC_SW_DWN is in kWh/m²/day; convert to MJ/m²/day (* 3.6) for consistency with Open-Meteo
    const solarKwh = sanitizeMeteorologicalValue(p.ALLSKY_SFC_SW_DWN?.[ymd], 0, 15);
    return {
      date: iso,
      temperatureMean: sanitizeMeteorologicalValue(p.T2M?.[ymd], -95, 65),
      temperatureMax: sanitizeMeteorologicalValue(p.T2M_MAX?.[ymd], -95, 65),
      temperatureMin: sanitizeMeteorologicalValue(p.T2M_MIN?.[ymd], -95, 65),
      precipitationSum: sanitizeMeteorologicalValue(p.PRECTOTCORR?.[ymd], 0, 2000),
      windSpeedMax: null,
      windSpeedMean: wsMs !== null ? Math.round(wsMs * 3.6 * 100) / 100 : null, // m/s -> km/h
      windDirectionDominant: null,
      relativeHumidityMean: sanitizeMeteorologicalValue(p.RH2M?.[ymd], 0, 100),
      surfacePressureMean: psKpa !== null ? Math.round(psKpa * 10 * 10) / 10 : null, // kPa -> hPa
      cloudCoverMean: null,
      shortwaveRadiationSum: solarKwh !== null ? Math.round(solarKwh * 3.6 * 100) / 100 : null,
      et0Evapotranspiration: null,
      soilMoistureMean: null,
    };
  });

  const monthly = calculateMonthlyAggregation(daily);
  const annual = calculateAnnualAggregation(daily);
  const climatology = calculateMonthlyClimatology(monthly);
  const summary = calculateHistoricalSummary(daily, clampedStart, endDate);

  const sampleDaily = daily.slice(-40);
  saveExplorerRecords(
    sampleDaily
      .filter((r) => r.shortwaveRadiationSum !== null)
      .map((r) => ({
        id: `nasa:${location.name}:${r.date}:solar_radiation`,
        locationName: location.name,
        country: location.country,
        latitude: location.latitude,
        longitude: location.longitude,
        dateTime: r.date,
        variable: 'shortwave_radiation_sum',
        value: r.shortwaveRadiationSum,
        unit: 'MJ/m²',
        source: 'NASA POWER API',
        datasetType: 'MERRA-2 / CERES Satellite Assimilation',
        classification: 'Satellite / Assimilation',
        collectedAt: fetchedAt,
      }))
  );

  return {
    location,
    startDate: clampedStart,
    endDate,
    source: 'nasa-power',
    daily,
    monthly,
    annual,
    climatology,
    summary,
    attribution: {
      sourceId: 'nasa-power',
      sourceName: 'NASA POWER Daily Point API',
      provider: 'NASA Langley Research Center (MERRA-2 & CERES)',
      datasetName: 'POWER Renewable Energy Community Daily',
      dataCategory: 'Satellite / Assimilation',
      spatialResolution: '0.5° × 0.625° (~55 km)',
      temporalResolution: 'Daily',
      license: 'Public Domain (NASA Open Data)',
      attributionText: 'Data obtained from NASA Langley Research Center POWER Project',
      documentationUrl: 'https://power.larc.nasa.gov/docs/services/api/temporal/daily/',
      fetchedAt,
      cacheStatus,
    },
  };
}

// ============================================================================
// 5. LONG-TERM CLIMATE TRENDS & ANOMALIES
// ============================================================================

export async function getClimateTrends(params: {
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

  // Lightweight ERA5 daily fetch optimized for multi-decade climate analysis
  const query = new URLSearchParams({
    latitude: location.latitude.toFixed(4),
    longitude: location.longitude.toFixed(4),
    start_date: startDate,
    end_date: endDate,
    daily: [
      'temperature_2m_mean',
      'temperature_2m_max',
      'temperature_2m_min',
      'precipitation_sum',
      'wind_speed_10m_mean',
      'relative_humidity_2m_mean',
      'shortwave_radiation_sum',
      'et0_fao_evapotranspiration',
    ].join(','),
    timezone: 'auto',
  });

  const url = `https://archive-api.open-meteo.com/v1/archive?${query.toString()}`;
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawOpenMeteoArchive>({
    url,
    cacheKey: `climate-trends:${coordKey(location.latitude, location.longitude)}:${startDate}:${endDate}`,
    sourceId: 'open-meteo-historical',
    ttlSeconds: TTL_CLIMATE,
    timeoutMs: 28000,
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
    windSpeedMax: null,
    windSpeedMean: sanitizeMeteorologicalValue(d.wind_speed_10m_mean?.[idx], 0, 450),
    windDirectionDominant: null,
    relativeHumidityMean: sanitizeMeteorologicalValue(d.relative_humidity_2m_mean?.[idx], 0, 100),
    surfacePressureMean: null,
    cloudCoverMean: null,
    shortwaveRadiationSum: sanitizeMeteorologicalValue(d.shortwave_radiation_sum?.[idx], 0, 50),
    et0Evapotranspiration: sanitizeMeteorologicalValue(d.et0_fao_evapotranspiration?.[idx], 0, 40),
    soilMoistureMean: null,
  }));

  const allAnnual = calculateAnnualAggregation(daily);
  const { baselineTempMean, baselinePrecipMean, baselineValidYears, annualWithAnomalies } =
    calculateTemperatureAnomalies(allAnnual, baselineStartYear, baselineEndYear);

  const selectedAnnual = annualWithAnomalies.filter((a) => a.year >= startYear && a.year <= endYear);
  const selectedDaily = daily.filter((r) => {
    const yr = Number(r.date.slice(0, 4));
    return yr >= startYear && yr <= endYear;
  });
  const selectedMonthly = calculateMonthlyAggregation(selectedDaily);
  const climatology = calculateMonthlyClimatology(selectedMonthly);
  const decades = calculateDecadalComparison(selectedAnnual, baselineTempMean);

  const completeYears = selectedAnnual.filter((a) => a.coveragePct >= 80);
  const tempTrend = calculateLinearTrend(
    completeYears.map((a) => ({ year: a.year, value: a.tempMean })),
    '°C'
  );
  const precipTrend = calculateLinearTrend(
    completeYears.map((a) => ({ year: a.year, value: a.precipitationSum })),
    'mm'
  );
  const humidityTrend = calculateLinearTrend(
    completeYears.map((a) => ({ year: a.year, value: a.humidityMean })),
    '%'
  );
  const windTrend = calculateLinearTrend(
    completeYears.map((a) => ({ year: a.year, value: a.windSpeedMean })),
    'km/h'
  );

  const overallCoveragePct =
    selectedAnnual.length > 0
      ? Math.round((selectedAnnual.reduce((acc, a) => acc + a.coveragePct, 0) / selectedAnnual.length) * 10) / 10
      : 0;

  return {
    location,
    startYear,
    endYear,
    baselineStartYear,
    baselineEndYear,
    baselineTempMean,
    baselinePrecipMean,
    baselineValidYears,
    annual: selectedAnnual,
    climatology,
    decades,
    tempTrend,
    precipTrend,
    humidityTrend,
    windTrend,
    overallCoveragePct,
    attribution: {
      sourceId: 'open-meteo-historical',
      sourceName: 'Open-Meteo Historical Weather API (ERA5)',
      provider: 'Open-Meteo / Copernicus ECMWF ERA5',
      datasetName: 'ERA5 Seamless Reanalysis (1940–Present)',
      dataCategory: 'Historical Reanalysis',
      spatialResolution: '9–25 km gridded reanalysis',
      temporalResolution: 'Daily aggregated to Monthly & Annual',
      license: 'CC BY 4.0',
      attributionText: 'Contains modified Copernicus Climate Change Service ERA5 information via Open-Meteo.com',
      documentationUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
      fetchedAt,
      cacheStatus,
    },
  };
}

// ============================================================================
// 6. CLIMATE PROJECTIONS — OPEN-METEO CMIP6 + WORLD BANK CCKP SCENARIOS
// ============================================================================

interface RawOpenMeteoClimate {
  daily?: Record<string, Array<number | string | null>>;
}

export async function getClimateProjections(params: {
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
  const activeModels = selectedModels.length > 0 ? selectedModels : ['CMCC_CM2_VHR4', 'EC_Earth3P_HR', 'MRI_AGCM3_2_S', 'MPI_ESM1_2_XR'];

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
  const { data, fetchedAt, cacheStatus } = await fetchCachedJson<RawOpenMeteoClimate>({
    url,
    cacheKey: `cmip6:${coordKey(location.latitude, location.longitude)}:${activeModels.sort().join(',')}:${variable}:${startYr}:${endYr}`,
    sourceId: 'open-meteo-climate',
    ttlSeconds: TTL_CLIMATE,
    timeoutMs: 30000,
    countRecords: (d) => d.daily?.time?.length ?? 0,
  });

  const d = data.daily ?? {};
  const times = (d.time ?? []) as string[];
  const isPrecip = variable === 'precipitation_sum';

  // Aggregate daily model outputs to annual means (temp) or annual sums (precip)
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
    const refVals = series
      .filter((s) => s.year >= referenceStartYear && s.year <= referenceEndYear)
      .map((s) => s.values[m]);
    const projVals = series
      .filter((s) => s.year >= projectionStartYear && s.year <= projectionEndYear)
      .map((s) => s.values[m]);

    const refMean = calculateMean(refVals);
    const projMean = calculateMean(projVals);
    referenceMeansByModel[m] = refMean !== null ? Math.round(refMean * 100) / 100 : null;
    projectionMeansByModel[m] = projMean !== null ? Math.round(projMean * 100) / 100 : null;
    deltaByModel[m] =
      refMean !== null && projMean !== null ? Math.round((projMean - refMean) * 100) / 100 : null;
  }

  // Optional complementary World Bank CCKP multi-scenario country projections (SSP1-2.6, SSP2-4.5, SSP3-7.0, SSP5-8.5)
  const iso3 = ISO2_TO_ISO3[location.countryCode.toUpperCase()];
  let wbScenarios: ClimateProjectionsPayload['wbScenarios'] = null;
  if (iso3) {
    try {
      wbScenarios = await getWorldBankScenarios(iso3, isPrecip ? 'pr' : 'tas');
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
      'These values are model-based CMIP6 climate projections under HighResMIP forcing (aligned with high-emissions SSP5-8.5 post-2015), complemented by World Bank CCKP country-level SSP1-2.6 through SSP5-8.5 scenarios where available. Projections depict statistical climate distributions under assumed emissions pathways—never guaranteed daily weather forecasts.',
  };
}

async function getWorldBankScenarios(
  iso3: string,
  variable: 'tas' | 'pr'
): Promise<NonNullable<ClimateProjectionsPayload['wbScenarios']>> {
  const country = COMPARISON_COUNTRIES.find((c) => c.iso3 === iso3);
  const periods = ['2020-2039', '2040-2059', '2060-2079', '2080-2099'];
  const url = `https://cckpapi.worldbank.org/cckp/v1/cmip6-x0.25_climatology_${variable}_climatology_annual_${periods.join(',')}_median_ssp126,ssp245,ssp370,ssp585_ensemble_all_mean/${iso3}?_format=json`;
  const histUrl = `https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_${variable}_timeseries_annual_1950-2022_mean_historical_era5_x0.25_mean/${iso3}?_format=json`;

  const [projRes, histRes] = await Promise.all([
    fetchCachedJson<{ data?: Record<string, Record<string, Record<string, Record<string, number>>>> }>({
      url,
      cacheKey: `wb-ssp:${iso3}:${variable}`,
      sourceId: 'world-bank-cckp',
      ttlSeconds: TTL_CLIMATE,
    }),
    fetchCachedJson<{ data?: Record<string, Record<string, number>> }>({
      url: histUrl,
      cacheKey: `wb-era5:${iso3}:${variable}`,
      sourceId: 'world-bank-cckp',
      ttlSeconds: TTL_CLIMATE,
    }),
  ]);

  const histSeries = histRes.data.data?.[iso3] ?? {};
  const baselineVals: number[] = [];
  for (const [k, v] of Object.entries(histSeries)) {
    const yr = Number(k.slice(0, 4));
    if (yr >= 1991 && yr <= 2020 && isValidNumber(v)) {
      baselineVals.push(v);
    }
  }
  const historicalBaseline1991_2020 = calculateMean(baselineVals);

  // Structure: data[period][scenario][iso3][dateKey] -> value
  // or when single var: data[period]... let's handle both single-var and multi-var nesting defensively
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

  const windows = periods.map((period) => ({
    period,
    ssp126: extractVal(period, 'ssp126'),
    ssp245: extractVal(period, 'ssp245'),
    ssp370: extractVal(period, 'ssp370'),
    ssp585: extractVal(period, 'ssp585'),
  }));

  return {
    countryCode: iso3,
    countryName: country?.name ?? iso3,
    variable,
    historicalBaseline1991_2020:
      historicalBaseline1991_2020 !== null ? Math.round(historicalBaseline1991_2020 * 100) / 100 : null,
    windows,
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

// ============================================================================
// 7. COUNTRY COMPARISON — WORLD BANK CCKP ERA5 (TRUE COUNTRY-WIDE AVERAGES)
// ============================================================================

export async function getCountryComparison(params: {
  iso3Codes: string[];
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}): Promise<CountryComparisonPayload> {
  const { iso3Codes, startYear, endYear, baselineStartYear, baselineEndYear } = params;
  const validCodes = iso3Codes
    .map((c) => c.toUpperCase())
    .filter((c) => COMPARISON_COUNTRIES.some((opt) => opt.iso3 === c));

  const codes = validCodes.length >= 2 ? validCodes.slice(0, 6) : ['BGD', 'IND', 'USA', 'GBR'];
  const joined = codes.join(',');

  const tasUrl = `https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_tas_timeseries_annual_1950-2022_mean_historical_era5_x0.25_mean/${joined}?_format=json`;
  const prUrl = `https://cckpapi.worldbank.org/cckp/v1/era5-x0.25_timeseries_pr_timeseries_annual_1950-2022_mean_historical_era5_x0.25_mean/${joined}?_format=json`;

  const [tasRes, prRes] = await Promise.all([
    fetchCachedJson<{ data?: Record<string, Record<string, number>> }>({
      url: tasUrl,
      cacheKey: `wb-compare-tas:${codes.slice().sort().join(',')}`,
      sourceId: 'world-bank-cckp',
      ttlSeconds: TTL_CLIMATE,
      countRecords: (d) => Object.keys(d.data ?? {}).length * 73,
    }),
    fetchCachedJson<{ data?: Record<string, Record<string, number>> }>({
      url: prUrl,
      cacheKey: `wb-compare-pr:${codes.slice().sort().join(',')}`,
      sourceId: 'world-bank-cckp',
      ttlSeconds: TTL_CLIMATE,
      countRecords: (d) => Object.keys(d.data ?? {}).length * 73,
    }),
  ]);

  const tasData = tasRes.data.data ?? {};
  const prData = prRes.data.data ?? {};

  // Clamp to World Bank ERA5 coverage (1950–2022)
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
    const recent5 = validTempVals.slice(-5);
    const recent5Mean = calculateMean(recent5);

    const tempTrend = calculateLinearTrend(periodTempPoints, '°C');
    const precipTrend = calculateLinearTrend(periodPrecipPoints, 'mm');

    const meanTemp = calculateMean(periodTempPoints.map((p) => p.value));
    const meanPrecip = calculateMean(periodPrecipPoints.map((p) => p.value));

    return {
      iso3,
      name: info.name,
      meanTemperature: meanTemp !== null ? Math.round(meanTemp * 100) / 100 : null,
      baselineTemperature: baseMean !== null ? Math.round(baseMean * 100) / 100 : null,
      recentAnomaly:
        recent5Mean !== null && baseMean !== null ? Math.round((recent5Mean - baseMean) * 100) / 100 : null,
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
// 8. WEATHER EXTREMES & ENVIRONMENTAL INSIGHTS
// ============================================================================

export async function getExtremeWeatherAnalysis(params: {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  hotDayC: number;
  coldDayC: number;
  heavyPrecipMm: number;
  dryDayMm: number;
}): Promise<ExtremeWeatherPayload> {
  const hist = await getHistoricalWeather({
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

// ============================================================================
// 9. DATA INSIGHTS ENGINE
// ============================================================================

export async function getAnalyticalInsights(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}): Promise<{ insights: AnalyticalInsight[]; trends: ClimateTrendsPayload }> {
  const trends = await getClimateTrends(params);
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

// ============================================================================
// 10. BANGLADESH SPECIALIZED OVERVIEW
// ============================================================================

export async function getBangladeshOverview(selectedCityId?: string) {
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
    getBatchCurrentWeather(cityList, 'bangladesh-9-cities'),
    getClimateTrends({
      location: selectedCity,
      startYear: 1981,
      endYear: 2025,
      baselineStartYear: 1981,
      baselineEndYear: 2010,
    }),
    getCountryComparison({
      iso3Codes: ['BGD', 'IND', 'PAK'],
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
