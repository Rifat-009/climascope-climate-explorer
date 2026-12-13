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

async function apiGet<T>(path: string, params?: Record<string, string | number | undefined>): Promise<T> {
  const url = new URL(path, window.location.origin);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== '') {
        url.searchParams.set(k, String(v));
      }
    }
  }
  const res = await fetch(url.toString());
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed with status ${res.status}`);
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
  const res = await apiGet<{ results: LocationInfo[] }>('/api/locations/search', { q, count: 8 });
  return res.results;
}

export async function fetchWeatherSummary(loc: LocationInfo) {
  return apiGet<{
    forecast: WeatherForecastPayload;
    globalMap: { points: GlobalMapPoint[]; attribution: SourceAttribution };
    monitoredLocationsCount: number;
  }>('/api/weather/summary', locParams(loc));
}

export async function fetchCurrentWeather(loc: LocationInfo) {
  return apiGet<WeatherForecastPayload>('/api/weather/current', locParams(loc));
}

export async function fetchWeatherForecast(loc: LocationInfo, days = 14) {
  return apiGet<WeatherForecastPayload>('/api/weather/forecast', { ...locParams(loc), days });
}

export async function fetchGlobalMap() {
  return apiGet<{ points: GlobalMapPoint[]; attribution: SourceAttribution }>('/api/weather/global-map');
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
  return apiGet<{ point: GlobalMapPoint; attribution: SourceAttribution }>('/api/weather/point', {
    lat: params.latitude,
    lon: params.longitude,
    name: params.name,
    country: params.country,
    countryCode: params.countryCode,
    timezone: params.timezone,
    region: params.region,
  });
}

export async function fetchHistoricalWeather(params: {
  location: LocationInfo;
  startDate: string;
  endDate: string;
  source: 'open-meteo-era5' | 'nasa-power';
}) {
  return apiGet<HistoricalAnalysisPayload>('/api/weather/historical', {
    ...locParams(params.location),
    startDate: params.startDate,
    endDate: params.endDate,
    source: params.source,
  });
}

export async function fetchClimateTrends(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}) {
  return apiGet<ClimateTrendsPayload>('/api/climate/trends', {
    ...locParams(params.location),
    startYear: params.startYear,
    endYear: params.endYear,
    baselineStartYear: params.baselineStartYear,
    baselineEndYear: params.baselineEndYear,
  });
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
  return apiGet<ClimateProjectionsPayload>('/api/climate/projections', {
    ...locParams(params.location),
    models: params.models.join(','),
    variable: params.variable,
    referenceStartYear: params.referenceStartYear,
    referenceEndYear: params.referenceEndYear,
    projectionStartYear: params.projectionStartYear,
    projectionEndYear: params.projectionEndYear,
  });
}

export async function fetchCountryComparison(params: {
  countries: string[];
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}) {
  return apiGet<CountryComparisonPayload>('/api/climate/compare', {
    countries: params.countries.join(','),
    startYear: params.startYear,
    endYear: params.endYear,
    baselineStartYear: params.baselineStartYear,
    baselineEndYear: params.baselineEndYear,
  });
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
  return apiGet<ExtremeWeatherPayload>('/api/analytics/extremes', {
    ...locParams(params.location),
    startDate: params.startDate,
    endDate: params.endDate,
    hotDayC: params.hotDayC,
    coldDayC: params.coldDayC,
    heavyPrecipMm: params.heavyPrecipMm,
    dryDayMm: params.dryDayMm,
  });
}

export async function fetchAnalyticalInsights(params: {
  location: LocationInfo;
  startYear: number;
  endYear: number;
  baselineStartYear: number;
  baselineEndYear: number;
}) {
  return apiGet<{ insights: AnalyticalInsight[]; trends: ClimateTrendsPayload }>('/api/analytics/insights', {
    ...locParams(params.location),
    startYear: params.startYear,
    endYear: params.endYear,
    baselineStartYear: params.baselineStartYear,
    baselineEndYear: params.baselineEndYear,
  });
}

export async function fetchBangladeshOverview(cityId?: string) {
  return apiGet<{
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
  }>('/api/bangladesh/overview', { cityId });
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
  return apiGet<{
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
  }>('/api/explorer/records', params);
}

export async function fetchSyncStatus() {
  return apiGet<{ sources: DataSourceInfo[]; logs: SyncLogEntry[] }>('/api/sync/status');
}

export async function fetchSavedLocationsApi(): Promise<LocationInfo[]> {
  const res = await apiGet<{ locations: LocationInfo[] }>('/api/saved-locations');
  return res.locations;
}

export async function saveLocationApi(loc: LocationInfo): Promise<LocationInfo[]> {
  const res = await fetch('/api/saved-locations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(loc),
  });
  if (!res.ok) throw new Error('Failed to save location');
  const data = (await res.json()) as { locations: LocationInfo[] };
  return data.locations;
}

export async function removeSavedLocationApi(id: string): Promise<LocationInfo[]> {
  const res = await fetch(`/api/saved-locations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to remove saved location');
  const data = (await res.json()) as { locations: LocationInfo[] };
  return data.locations;
}

export async function downloadDatasetExport(payload: {
  format: 'csv' | 'xlsx';
  filename: string;
  metadata: Record<string, string>;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
}): Promise<void> {
  const safeFilename = payload.filename.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 75) || 'climate_dataset';
  const res = await fetch('/api/export', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      filename: safeFilename,
    }),
  });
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
  const res = await fetch('/api/analytics/explain', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Briefing request failed (${res.status})`);
  }
  return (await res.json()) as ClimateBriefingPayload;
}

