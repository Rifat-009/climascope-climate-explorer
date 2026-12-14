import type {
  AnalyticalInsight,
  ClimateBriefingPayload,
  ClimateProjectionsPayload,
  ClimateTrendsPayload,
  CountryComparisonPayload,
  DataExplorerRecord,
  DataSourceInfo,
  ExtremeWeatherPayload,
  GlobalMapPoint,
  HistoricalAnalysisPayload,
  LocationInfo,
  SourceAttribution,
  SyncLogEntry,
  WeatherForecastPayload,
} from '../../types/climate';
import {
  buildDeterministicBriefingStatic,
  exportDatasetStatic,
  getAnalyticalInsightsStatic,
  getBangladeshOverviewStatic,
  getBatchCurrentWeatherStatic,
  getClimateProjectionsStatic,
  getClimateTrendsStatic,
  getCountryComparisonStatic,
  getExtremeWeatherStatic,
  getHistoricalWeatherStatic,
  getPointCurrentWeatherStatic,
  getSavedLocationsStatic,
  getSyncStatusStatic,
  getWeatherForecastStatic,
  queryExplorerRecordsStatic,
  removeSavedLocationStatic,
  saveLocationStatic,
  searchLocationsStatic,
} from './staticClimateService';

// Detect static hosting (GitHub Pages or explicit VITE_STATIC_MODE=true)
let staticMode: boolean =
  import.meta.env.VITE_STATIC_MODE === 'true' ||
  (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io'));

async function withBackendFallback<T>(
  backendFn: () => Promise<T>,
  staticFn: () => Promise<T> | T
): Promise<T> {
  if (staticMode) {
    return await staticFn();
  }
  try {
    return await backendFn();
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      staticMode = true;
      return await staticFn();
    }
    throw err;
  }
}

class BackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

async function apiGet<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(path, window.location.origin);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  let res: Response;
  try {
    res = await fetch(url.toString());
  } catch {
    throw new BackendUnavailableError('Backend server is unreachable');
  }

  const contentType = res.headers.get('content-type') || '';
  if (res.status === 404 && !contentType.includes('application/json')) {
    throw new BackendUnavailableError('Static host detected (no /api backend)');
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed with status ${res.status}`);
  }
  if (!contentType.includes('application/json')) {
    throw new BackendUnavailableError('Non-JSON response from /api route');
  }
  return (await res.json()) as T;
}

function locParams(loc: LocationInfo) {
  return {
    lat: loc.latitude,
    lon: loc.longitude,
    name: loc.name,
    country: loc.country,
    countryCode: loc.countryCode,
    timezone: loc.timezone,
  };
}

export async function searchLocationsApi(q: string): Promise<LocationInfo[]> {
  return withBackendFallback(
    async () => {
      const res = await apiGet<{ results: LocationInfo[] }>('/api/locations/search', { q, count: 8 });
      return res.results;
    },
    () => searchLocationsStatic(q, 8)
  );
}

export async function fetchWeatherSummary(loc: LocationInfo) {
  return withBackendFallback(
    () =>
      apiGet<{
        forecast: WeatherForecastPayload;
        globalMap: { points: GlobalMapPoint[]; attribution: SourceAttribution };
        monitoredLocationsCount: number;
      }>('/api/weather/summary', locParams(loc)),
    async () => {
      const [forecast, globalMap] = await Promise.all([
        getWeatherForecastStatic(loc, 7),
        getBatchCurrentWeatherStatic(),
      ]);
      return {
        forecast,
        globalMap,
        monitoredLocationsCount: globalMap.points.length,
      };
    }
  );
}

export async function fetchCurrentWeather(loc: LocationInfo) {
  return withBackendFallback(
    () => apiGet<WeatherForecastPayload>('/api/weather/current', locParams(loc)),
    () => getWeatherForecastStatic(loc, 7)
  );
}

export async function fetchWeatherForecast(loc: LocationInfo, days = 14) {
  return withBackendFallback(
    () => apiGet<WeatherForecastPayload>('/api/weather/forecast', { ...locParams(loc), days }),
    () => getWeatherForecastStatic(loc, days)
  );
}

export async function fetchGlobalMap(forceRefresh = false) {
  return withBackendFallback(
    () => apiGet<{ points: GlobalMapPoint[]; attribution: SourceAttribution }>('/api/weather/global-map'),
    () => getBatchCurrentWeatherStatic(undefined, 'global-41-cities', forceRefresh)
  );
}

export async function fetchPointWeather(params: {
  latitude: number;
  longitude: number;
  name?: string;
  country?: string;
  countryCode?: string;
  timezone?: string;
  region?: string;
}) {
  return withBackendFallback(
    () =>
      apiGet<{ point: GlobalMapPoint; attribution: SourceAttribution }>('/api/weather/point', {
        lat: params.latitude,
        lon: params.longitude,
        name: params.name,
        country: params.country,
        countryCode: params.countryCode,
        timezone: params.timezone,
        region: params.region,
      }),
    () => getPointCurrentWeatherStatic(params)
  );
}

export async function fetchHistoricalWeather(params: {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  source: 'open-meteo-era5' | 'nasa-power';
}) {
  return withBackendFallback(
    () =>
      apiGet<HistoricalAnalysisPayload>('/api/weather/historical', {
        ...locParams(params.location),
        startDate: params.startDate,
        endDate: params.endDate,
        source: params.source,
      }),
    () => getHistoricalWeatherStatic(params)
  );
}

export async function fetchClimateTrends(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}) {
  return withBackendFallback(
    () =>
      apiGet<ClimateTrendsPayload>('/api/climate/trends', {
        ...locParams(params.location),
        startYear: params.startYear,
        endYear: params.endYear,
        baselineStartYear: params.baselineStartYear,
        baselineEndYear: params.baselineEndYear,
      }),
    () => getClimateTrendsStatic(params)
  );
}

export async function fetchClimateProjections(params: {
  location: LocationInfo;
  models: string[];
  variable: 'temperature_2m_mean' | 'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_sum';
  referenceStartYear: number;
  referenceEndYear: number;
  projectionStartYear: number;
  projectionEndYear: number;
}) {
  return withBackendFallback(
    () =>
      apiGet<ClimateProjectionsPayload>('/api/climate/projections', {
        ...locParams(params.location),
        models: params.models.join(','),
        variable: params.variable,
        referenceStartYear: params.referenceStartYear,
        referenceEndYear: params.referenceEndYear,
        projectionStartYear: params.projectionStartYear,
        projectionEndYear: params.projectionEndYear,
      }),
    () => getClimateProjectionsStatic(params)
  );
}

export async function fetchCountryComparison(params: {
  countries: string[];
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}) {
  return withBackendFallback(
    () =>
      apiGet<CountryComparisonPayload>('/api/climate/compare', {
        countries: params.countries.join(','),
        startYear: params.startYear,
        endYear: params.endYear,
        baselineStartYear: params.baselineStartYear,
        baselineEndYear: params.baselineEndYear,
      }),
    () => getCountryComparisonStatic(params)
  );
}

export async function fetchExtremeWeather(params: {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  hotDayC: number;
  coldDayC: number;
  heavyPrecipMm: number;
  dryDayMm: number;
}) {
  return withBackendFallback(
    () =>
      apiGet<ExtremeWeatherPayload>('/api/analytics/extremes', {
        ...locParams(params.location),
        startDate: params.startDate,
        endDate: params.endDate,
        hotDayC: params.hotDayC,
        coldDayC: params.coldDayC,
        heavyPrecipMm: params.heavyPrecipMm,
        dryDayMm: params.dryDayMm,
      }),
    () => getExtremeWeatherStatic(params)
  );
}

export async function fetchAnalyticalInsights(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}) {
  return withBackendFallback(
    () =>
      apiGet<{ insights: AnalyticalInsight[]; trends: ClimateTrendsPayload }>('/api/analytics/insights', {
        ...locParams(params.location),
        startYear: params.startYear,
        endYear: params.endYear,
        baselineStartYear: params.baselineStartYear,
        baselineEndYear: params.baselineEndYear,
      }),
    () => getAnalyticalInsightsStatic(params)
  );
}

export async function fetchBangladeshOverview(cityId?: string) {
  return withBackendFallback(
    () =>
      apiGet<{
        selectedCity: LocationInfo & { division: string; coastal: boolean };
        liveCities: GlobalMapPoint[];
        liveAttribution: SourceAttribution;
        cityTrends: ClimateTrendsPayload;
        nationalBgd: {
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
        } | null;
        nationalAttribution: SourceAttribution;
      }>('/api/bangladesh/overview', { cityId }),
    () => getBangladeshOverviewStatic(cityId)
  );
}

export async function fetchExplorerRecords(params: {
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
  return withBackendFallback(
    () =>
      apiGet<{
        rows: DataExplorerRecord[];
        total: number;
        page: number;
        pageSize: number;
        totalPages: number;
        facets: {
          countries: string[];
          variables: string[];
          sources: string[];
          classifications: string[];
        };
      }>('/api/explorer/records', params),
    () => queryExplorerRecordsStatic(params)
  );
}

export async function fetchSyncStatus() {
  return withBackendFallback(
    () => apiGet<{ sources: DataSourceInfo[]; logs: SyncLogEntry[] }>('/api/sync/status'),
    () => getSyncStatusStatic()
  );
}

export async function fetchSavedLocationsApi(): Promise<LocationInfo[]> {
  return withBackendFallback(
    async () => {
      const res = await apiGet<{ locations: LocationInfo[] }>('/api/saved-locations');
      return res.locations;
    },
    () => getSavedLocationsStatic()
  );
}

export async function saveLocationApi(loc: LocationInfo): Promise<LocationInfo[]> {
  return withBackendFallback(
    async () => {
      const res = await fetch('/api/saved-locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loc),
      });
      const ct = res.headers.get('content-type') || '';
      if (res.status === 404 && !ct.includes('application/json')) {
        throw new BackendUnavailableError('Static host');
      }
      if (!res.ok) throw new Error('Failed to save location');
      const data = (await res.json()) as { locations: LocationInfo[] };
      return data.locations;
    },
    () => saveLocationStatic(loc)
  );
}

export async function removeSavedLocationApi(id: string): Promise<LocationInfo[]> {
  return withBackendFallback(
    async () => {
      const res = await fetch(`/api/saved-locations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const ct = res.headers.get('content-type') || '';
      if (res.status === 404 && !ct.includes('application/json')) {
        throw new BackendUnavailableError('Static host');
      }
      if (!res.ok) throw new Error('Failed to remove saved location');
      const data = (await res.json()) as { locations: LocationInfo[] };
      return data.locations;
    },
    () => removeSavedLocationStatic(id)
  );
}

export async function downloadDatasetExport(payload: {
  format: 'csv' | 'xlsx';
  filename: string;
  metadata: Record<string, string>;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
}): Promise<void> {
  return withBackendFallback(
    async () => {
      const safeFilename = payload.filename.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 75) || 'climate_dataset';
      const res = await fetch('/api/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          filename: safeFilename,
        }),
      });
      if (res.status === 404 || res.status === 405) {
        throw new BackendUnavailableError('Static host');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Export failed');
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = `${safeFilename}.${payload.format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
    },
    async () => {
      await exportDatasetStatic(payload);
    }
  );
}

export async function fetchClimateBriefing(payload: {
  locationName: string;
  country: string;
  latitude: number;
  longitude: number;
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
}): Promise<ClimateBriefingPayload> {
  return withBackendFallback(
    async () => {
      const res = await fetch('/api/analytics/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const ct = res.headers.get('content-type') || '';
      if ((res.status === 404 || res.status === 405) && !ct.includes('application/json')) {
        throw new BackendUnavailableError('Static host');
      }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Briefing request failed (${res.status})`);
      }
      return (await res.json()) as ClimateBriefingPayload;
    },
    () => buildDeterministicBriefingStatic(payload)
  );
}
