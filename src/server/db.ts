import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { DataExplorerRecord, DataSourceInfo, LocationInfo, SyncLogEntry } from '../types/climate';

const DB_PATH = path.resolve(process.cwd(), process.env.SQLITE_DB_PATH || './data/climate_explorer.db');

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initializeSchema(db);
  seedDataSources(db);
  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS locations (
      id TEXT PRIMARY KEY,
      location_name TEXT NOT NULL,
      admin1 TEXT,
      country_name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      timezone TEXT NOT NULL,
      elevation REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_locations_coords ON locations(latitude, longitude);
    CREATE INDEX IF NOT EXISTS idx_locations_country ON locations(country_code);

    CREATE TABLE IF NOT EXISTS data_sources (
      id TEXT PRIMARY KEY,
      source_name TEXT NOT NULL,
      provider TEXT NOT NULL,
      dataset_name TEXT NOT NULL,
      data_category TEXT NOT NULL,
      geographic_coverage TEXT NOT NULL,
      temporal_coverage TEXT NOT NULL,
      spatial_resolution TEXT NOT NULL,
      temporal_resolution TEXT NOT NULL,
      license TEXT NOT NULL,
      attribution_text TEXT NOT NULL,
      api_url TEXT NOT NULL,
      documentation_url TEXT NOT NULL,
      requires_api_key INTEGER NOT NULL DEFAULT 0,
      enabled INTEGER NOT NULL DEFAULT 1,
      limitations TEXT NOT NULL,
      last_sync_at TEXT
    );

    CREATE TABLE IF NOT EXISTS api_cache (
      cache_key TEXT PRIMARY KEY,
      source_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_api_cache_expires ON api_cache(expires_at);

    CREATE TABLE IF NOT EXISTS explorer_records (
      id TEXT PRIMARY KEY,
      location_name TEXT NOT NULL,
      country TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      date_time TEXT NOT NULL,
      variable TEXT NOT NULL,
      value REAL,
      unit TEXT NOT NULL,
      source TEXT NOT NULL,
      dataset_type TEXT NOT NULL,
      classification TEXT NOT NULL,
      collected_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_explorer_location ON explorer_records(location_name);
    CREATE INDEX IF NOT EXISTS idx_explorer_variable ON explorer_records(variable);
    CREATE INDEX IF NOT EXISTS idx_explorer_date ON explorer_records(date_time);
    CREATE INDEX IF NOT EXISTS idx_explorer_source ON explorer_records(source);

    CREATE TABLE IF NOT EXISTS sync_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_id TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      records_received INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      error_message TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_sync_logs_source ON sync_logs(source_id, started_at DESC);

    CREATE TABLE IF NOT EXISTS saved_locations (
      id TEXT PRIMARY KEY,
      location_name TEXT NOT NULL,
      admin1 TEXT,
      country_name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      timezone TEXT NOT NULL,
      elevation REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
}

function seedDataSources(db: DatabaseSync): void {
  const sources: Array<Omit<DataSourceInfo, 'configured' | 'lastSyncAt'>> = [
    {
      id: 'open-meteo-forecast',
      name: 'Open-Meteo Weather Forecast API',
      provider: 'Open-Meteo (ECMWF, NOAA GFS, DWD ICON, JMA)',
      datasetName: 'Best-Match Seamless NWP Forecast',
      dataCategory: 'Current Weather & Weather Forecast',
      geographicCoverage: 'Global (land and ocean)',
      temporalCoverage: 'Current conditions + up to 16-day hourly & daily forecast',
      spatialResolution: '1–11 km depending on regional NWP model',
      temporalResolution: '15-minute current / Hourly / Daily',
      license: 'CC BY 4.0 (Non-commercial free tier)',
      attribution: 'Weather data by Open-Meteo.com (CC BY 4.0)',
      apiUrl: 'https://api.open-meteo.com/v1/forecast',
      documentationUrl: 'https://open-meteo.com/en/docs',
      requiresApiKey: false,
      enabled: true,
      limitations: 'Model-derived analysis and forecasts rather than direct airport/station sensor readouts. Free hosted tier is intended for non-commercial use with daily request limits.',
    },
    {
      id: 'open-meteo-geocoding',
      name: 'Open-Meteo Geocoding API',
      provider: 'Open-Meteo / GeoNames',
      datasetName: 'GeoNames Global Gazetteer',
      dataCategory: 'Geographic Reference',
      geographicCoverage: 'Global cities, regions, and administrative divisions',
      temporalCoverage: 'Static reference gazetteer (periodically updated)',
      spatialResolution: 'Point coordinates (WGS84)',
      temporalResolution: 'N/A',
      license: 'CC BY 4.0',
      attribution: 'Geocoding by Open-Meteo.com / GeoNames',
      apiUrl: 'https://geocoding-api.open-meteo.com/v1/search',
      documentationUrl: 'https://open-meteo.com/en/docs/geocoding-api',
      requiresApiKey: false,
      enabled: true,
      limitations: 'Returns nearest populated place centroids and elevation estimates; very small villages may require searching nearby cities or entering coordinates.',
    },
    {
      id: 'open-meteo-historical',
      name: 'Open-Meteo Historical Weather API (ERA5)',
      provider: 'Open-Meteo / Copernicus ECMWF ERA5 & ERA5-Land',
      datasetName: 'ERA5 / ERA5-Land Seamless Reanalysis',
      dataCategory: 'Historical Reanalysis',
      geographicCoverage: 'Global land and ocean',
      temporalCoverage: '1940-01-01 to ~5 days before present',
      spatialResolution: '9 km (ERA5-Land) to 25 km (ERA5)',
      temporalResolution: 'Hourly and Daily aggregations',
      license: 'CC BY 4.0 (contains modified Copernicus Climate Change Service information)',
      attribution: 'Historical reanalysis by Open-Meteo.com using ECMWF ERA5 / ERA5-Land',
      apiUrl: 'https://archive-api.open-meteo.com/v1/archive',
      documentationUrl: 'https://open-meteo.com/en/docs/historical-weather-api',
      requiresApiKey: false,
      enabled: true,
      limitations: 'Grid-cell reanalysis estimates (~9–25 km), not direct single-station thermometer or rain-gauge records. Local microclimates and extreme single-point cloudbursts may be smoothed.',
    },
    {
      id: 'open-meteo-climate',
      name: 'Open-Meteo CMIP6 HighResMIP Climate API',
      provider: 'Open-Meteo / CMIP6 HighResMIP Modeling Centers',
      datasetName: 'CMIP6 HighResMIP Multi-Model Downscaled Daily',
      dataCategory: 'Climate Projection',
      geographicCoverage: 'Global land grid',
      temporalCoverage: '1950-01-01 to 2050-12-31',
      spatialResolution: '10 km bias-corrected downscaled from 20–50 km GCMs',
      temporalResolution: 'Daily (aggregated to annual summaries in platform)',
      license: 'CC BY 4.0',
      attribution: 'Climate model data by Open-Meteo.com (CMIP6 HighResMIP)',
      apiUrl: 'https://climate-api.open-meteo.com/v1/climate',
      documentationUrl: 'https://open-meteo.com/en/docs/climate-api',
      requiresApiKey: false,
      enabled: true,
      limitations: 'Model-based HighResMIP projections (generally aligned with high-emissions SSP5-8.5 forcing after 2015). Projections represent long-term statistical climate shifts, not daily weather forecasts.',
    },
    {
      id: 'nasa-power',
      name: 'NASA POWER Meteorological & Solar API',
      provider: 'NASA Langley Research Center (LaRC)',
      datasetName: 'MERRA-2 Assimilation & CERES Solar Radiation (RE Community)',
      dataCategory: 'Satellite / Assimilation',
      geographicCoverage: 'Global',
      temporalCoverage: '1981-01-01 to near-present (solar from 1984 / 2001 depending on product)',
      spatialResolution: '0.5° × 0.625° (MERRA-2 meteorology), 1° × 1° (CERES solar)',
      temporalResolution: 'Daily point timeseries',
      license: 'Public Domain (NASA Open Data)',
      attribution: 'Data obtained from NASA Langley Research Center POWER Project funded through NASA Earth Science/Applied Science Program',
      apiUrl: 'https://power.larc.nasa.gov/api/temporal/daily/point',
      documentationUrl: 'https://power.larc.nasa.gov/docs/services/api/temporal/daily/',
      requiresApiKey: false,
      enabled: true,
      limitations: 'Coarser grid resolution (~55 km) than ERA5-Land; missing values are encoded as -999 and automatically filtered to null by our validation pipeline.',
    },
    {
      id: 'world-bank-cckp',
      name: 'World Bank Climate Change Knowledge Portal (CCKP v1)',
      provider: 'The World Bank Group',
      datasetName: 'ERA5 Country Climatology & CMIP6 Multi-Scenario Ensemble (SSP1-2.6 to SSP5-8.5)',
      dataCategory: 'Historical Reanalysis & Climate Projection',
      geographicCoverage: 'Global national & subnational administrative aggregates',
      temporalCoverage: 'Historical ERA5: 1950–2022; CMIP6 Projections: 2015–2100',
      spatialResolution: '0.25° × 0.25° aggregated to national boundaries',
      temporalResolution: 'Annual timeseries & 20-year climatology windows',
      license: 'CC BY 4.0 (World Bank Open Data)',
      attribution: 'World Bank Group Climate Change Knowledge Portal (CCKP)',
      apiUrl: 'https://cckpapi.worldbank.org/cckp/v1/',
      documentationUrl: 'https://climateknowledgeportal.worldbank.org/download-data',
      requiresApiKey: false,
      enabled: true,
      limitations: 'Country-level spatial averages smooth out strong regional climate gradients inside large countries (e.g., USA, China, India, Australia). Never directly equivalent to single-city point measurements.',
    },
    {
      id: 'noaa-cdo',
      name: 'NOAA Climate Data Online (CDO v2)',
      provider: 'NOAA National Centers for Environmental Information (NCEI)',
      datasetName: 'GHCN-Daily Weather Station Observations',
      dataCategory: 'Direct Station Observation (Optional)',
      geographicCoverage: 'Global meteorological stations (densest in North America & Europe)',
      temporalCoverage: 'Station-dependent (19th century to present)',
      spatialResolution: 'Point weather stations',
      temporalResolution: 'Daily station observations',
      license: 'Public Domain (U.S. Government)',
      attribution: 'NOAA National Centers for Environmental Information (NCEI)',
      apiUrl: 'https://www.ncei.noaa.gov/cdo-web/api/v2/',
      documentationUrl: 'https://www.ncei.noaa.gov/cdo-web/webservices/v2',
      requiresApiKey: true,
      enabled: Boolean(process.env.NOAA_CDO_TOKEN),
      limitations: 'Requires a free NOAA CDO API token configured via server-side NOAA_CDO_TOKEN environment variable. Station coverage varies substantially across developing regions.',
    },
    {
      id: 'copernicus-cds',
      name: 'Copernicus Climate Data Store (CDS)',
      provider: 'ECMWF / Copernicus Climate Change Service (C3S)',
      datasetName: 'ERA5 Native GRIB/NetCDF Archives',
      dataCategory: 'Historical Reanalysis (Optional Advanced)',
      geographicCoverage: 'Global',
      temporalCoverage: '1940 to present',
      spatialResolution: '0.1° to 0.25° gridded',
      temporalResolution: 'Hourly / Monthly',
      license: 'Copernicus License (free with registration)',
      attribution: 'Generated using Copernicus Climate Change Service information',
      apiUrl: 'https://cds.climate.copernicus.eu/api',
      documentationUrl: 'https://cds.climate.copernicus.eu/how-to-api',
      requiresApiKey: true,
      enabled: Boolean(process.env.CDS_API_KEY),
      limitations: 'Requires registered CDS user credentials (CDS_API_KEY) and asynchronous queue downloads; ERA5 data is already served directly via Open-Meteo Historical API without credential barriers.',
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO data_sources (
      id, source_name, provider, dataset_name, data_category,
      geographic_coverage, temporal_coverage, spatial_resolution, temporal_resolution,
      license, attribution_text, api_url, documentation_url, requires_api_key, enabled, limitations
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      source_name = excluded.source_name,
      provider = excluded.provider,
      dataset_name = excluded.dataset_name,
      data_category = excluded.data_category,
      geographic_coverage = excluded.geographic_coverage,
      temporal_coverage = excluded.temporal_coverage,
      spatial_resolution = excluded.spatial_resolution,
      temporal_resolution = excluded.temporal_resolution,
      license = excluded.license,
      attribution_text = excluded.attribution_text,
      api_url = excluded.api_url,
      documentation_url = excluded.documentation_url,
      requires_api_key = excluded.requires_api_key,
      enabled = excluded.enabled,
      limitations = excluded.limitations
  `);

  for (const s of sources) {
    stmt.run(
      s.id,
      s.name,
      s.provider,
      s.datasetName,
      s.dataCategory,
      s.geographicCoverage,
      s.temporalCoverage,
      s.spatialResolution,
      s.temporalResolution,
      s.license,
      s.attribution,
      s.apiUrl,
      s.documentationUrl,
      s.requiresApiKey ? 1 : 0,
      s.enabled ? 1 : 0,
      s.limitations
    );
  }
}

export function getCacheEntry<T>(cacheKey: string): { payload: T; createdAt: string } | null {
  const db = getDb();
  const row = db
    .prepare('SELECT payload_json, created_at, expires_at FROM api_cache WHERE cache_key = ?')
    .get(cacheKey) as { payload_json: string; created_at: string; expires_at: string } | undefined;

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.prepare('DELETE FROM api_cache WHERE cache_key = ?').run(cacheKey);
    return null;
  }

  try {
    return {
      payload: JSON.parse(row.payload_json) as T,
      createdAt: row.created_at,
    };
  } catch {
    return null;
  }
}

export function setCacheEntry(cacheKey: string, sourceId: string, payload: unknown, ttlSeconds: number): void {
  const db = getDb();
  const now = new Date();
  const expires = new Date(now.getTime() + ttlSeconds * 1000);
  db.prepare(`
    INSERT INTO api_cache (cache_key, source_id, payload_json, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      source_id = excluded.source_id,
      payload_json = excluded.payload_json,
      created_at = excluded.created_at,
      expires_at = excluded.expires_at
  `).run(cacheKey, sourceId, JSON.stringify(payload), now.toISOString(), expires.toISOString());
}

export function recordSyncLog(entry: {
  sourceId: string;
  endpoint: string;
  startedAt: string;
  completedAt: string;
  recordsReceived: number;
  status: 'SUCCESS' | 'ERROR' | 'CACHE_HIT';
  errorMessage?: string | null;
}): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO sync_logs (source_id, endpoint, started_at, completed_at, records_received, status, error_message)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.sourceId,
    entry.endpoint,
    entry.startedAt,
    entry.completedAt,
    entry.recordsReceived,
    entry.status,
    entry.errorMessage ?? null
  );

  if (entry.status === 'SUCCESS') {
    db.prepare('UPDATE data_sources SET last_sync_at = ? WHERE id = ?').run(entry.completedAt, entry.sourceId);
  }
}

export function saveExplorerRecords(records: DataExplorerRecord[]): void {
  if (records.length === 0) return;
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO explorer_records (
      id, location_name, country, latitude, longitude, date_time,
      variable, value, unit, source, dataset_type, classification, collected_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      value = excluded.value,
      collected_at = excluded.collected_at
  `);

  db.exec('BEGIN');
  try {
    // Cap stored batch to keep SQLite responsive
    const subset = records.slice(0, 600);
    for (const r of subset) {
      stmt.run(
        r.id,
        r.locationName,
        r.country,
        r.latitude,
        r.longitude,
        r.dateTime,
        r.variable,
        r.value,
        r.unit,
        r.source,
        r.datasetType,
        r.classification,
        r.collectedAt
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  // Keep explorer table bounded to most recent 15,000 rows
  db.exec(`
    DELETE FROM explorer_records
    WHERE id IN (
      SELECT id FROM explorer_records ORDER BY collected_at DESC LIMIT -1 OFFSET 15000
    )
  `);
}

export function queryExplorerRecords(filters: {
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
}): {
  rows: DataExplorerRecord[];
  total: number;
  facets: {
    countries: string[];
    variables: string[];
    sources: string[];
    classifications: string[];
  };
} {
  const db = getDb();
  const conditions: string[] = [];
  const params: Array<string | number> = [];

  if (filters.search) {
    conditions.push('(location_name LIKE ? OR country LIKE ? OR variable LIKE ? OR source LIKE ?)');
    const like = `%${filters.search}%`;
    params.push(like, like, like, like);
  }
  if (filters.country && filters.country !== 'all') {
    conditions.push('country = ?');
    params.push(filters.country);
  }
  if (filters.variable && filters.variable !== 'all') {
    conditions.push('variable = ?');
    params.push(filters.variable);
  }
  if (filters.source && filters.source !== 'all') {
    conditions.push('source = ?');
    params.push(filters.source);
  }
  if (filters.classification && filters.classification !== 'all') {
    conditions.push('classification = ?');
    params.push(filters.classification);
  }
  if (filters.startDate) {
    conditions.push('date_time >= ?');
    params.push(filters.startDate);
  }
  if (filters.endDate) {
    conditions.push('date_time <= ?');
    params.push(`${filters.endDate}T23:59:59`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const allowedSortCols: Record<string, string> = {
    locationName: 'location_name',
    country: 'country',
    dateTime: 'date_time',
    variable: 'variable',
    value: 'value',
    source: 'source',
    classification: 'classification',
    collectedAt: 'collected_at',
  };
  const orderCol = allowedSortCols[filters.sortBy || 'dateTime'] || 'date_time';
  const orderDir = filters.sortDir === 'asc' ? 'ASC' : 'DESC';

  const countRow = db
    .prepare(`SELECT COUNT(*) as total FROM explorer_records ${whereClause}`)
    .get(...params) as { total: number };

  const offset = (filters.page - 1) * filters.pageSize;
  const rawRows = db
    .prepare(
      `SELECT id, location_name, country, latitude, longitude, date_time, variable, value, unit, source, dataset_type, classification, collected_at
       FROM explorer_records ${whereClause}
       ORDER BY ${orderCol} ${orderDir}
       LIMIT ? OFFSET ?`
    )
    .all(...params, filters.pageSize, offset) as Array<Record<string, unknown>>;

  const rows: DataExplorerRecord[] = rawRows.map((r) => ({
    id: String(r.id),
    locationName: String(r.location_name),
    country: String(r.country),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    dateTime: String(r.date_time),
    variable: String(r.variable),
    value: r.value === null ? null : Number(r.value),
    unit: String(r.unit),
    source: String(r.source),
    datasetType: String(r.dataset_type),
    classification: String(r.classification) as DataExplorerRecord['classification'],
    collectedAt: String(r.collected_at),
  }));

  const distinctCol = (col: string): string[] =>
    (db.prepare(`SELECT DISTINCT ${col} as val FROM explorer_records ORDER BY ${col} ASC`).all() as Array<{ val: string }>).map(
      (x) => x.val
    );

  return {
    rows,
    total: countRow?.total ?? 0,
    facets: {
      countries: distinctCol('country'),
      variables: distinctCol('variable'),
      sources: distinctCol('source'),
      classifications: distinctCol('classification'),
    },
  };
}

export function listDataSources(): DataSourceInfo[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM data_sources ORDER BY requires_api_key ASC, id ASC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => {
    const id = String(r.id);
    const requiresApiKey = Boolean(r.requires_api_key);
    const configured =
      !requiresApiKey ||
      (id === 'noaa-cdo' && Boolean(process.env.NOAA_CDO_TOKEN)) ||
      (id === 'copernicus-cds' && Boolean(process.env.CDS_API_KEY));
    return {
      id,
      name: String(r.source_name),
      provider: String(r.provider),
      datasetName: String(r.dataset_name),
      dataCategory: String(r.data_category),
      geographicCoverage: String(r.geographic_coverage),
      temporalCoverage: String(r.temporal_coverage),
      spatialResolution: String(r.spatial_resolution),
      temporalResolution: String(r.temporal_resolution),
      license: String(r.license),
      attribution: String(r.attribution_text),
      apiUrl: String(r.api_url),
      documentationUrl: String(r.documentation_url),
      requiresApiKey,
      configured,
      enabled: Boolean(r.enabled),
      lastSyncAt: r.last_sync_at ? String(r.last_sync_at) : null,
      limitations: String(r.limitations),
    };
  });
}

export function listRecentSyncLogs(limit = 30): SyncLogEntry[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, source_id, endpoint, started_at, completed_at, records_received, status, error_message FROM sync_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    sourceId: String(r.source_id),
    endpoint: String(r.endpoint),
    startedAt: String(r.started_at),
    completedAt: r.completed_at ? String(r.completed_at) : null,
    recordsReceived: Number(r.records_received),
    status: String(r.status) as SyncLogEntry['status'],
    errorMessage: r.error_message ? String(r.error_message) : null,
  }));
}

export function listSavedLocations(): LocationInfo[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT id, location_name, admin1, country_name, country_code, latitude, longitude, timezone, elevation FROM saved_locations ORDER BY created_at DESC')
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.location_name),
    admin1: r.admin1 ? String(r.admin1) : undefined,
    country: String(r.country_name),
    countryCode: String(r.country_code),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    timezone: String(r.timezone),
    elevation: r.elevation !== null && r.elevation !== undefined ? Number(r.elevation) : undefined,
  }));
}

export function upsertSavedLocation(loc: LocationInfo): void {
  const db = getDb();
  const id = loc.id || `${loc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${loc.latitude.toFixed(2)}-${loc.longitude.toFixed(2)}`;
  db.prepare(`
    INSERT INTO saved_locations (id, location_name, admin1, country_name, country_code, latitude, longitude, timezone, elevation)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      location_name = excluded.location_name,
      timezone = excluded.timezone
  `).run(
    id,
    loc.name,
    loc.admin1 ?? null,
    loc.country,
    loc.countryCode,
    loc.latitude,
    loc.longitude,
    loc.timezone,
    loc.elevation ?? null
  );
}

export function deleteSavedLocation(id: string): void {
  const db = getDb();
  db.prepare('DELETE FROM saved_locations WHERE id = ?').run(id);
}
