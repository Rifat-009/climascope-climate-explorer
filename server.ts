import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_LOCATION, GLOBAL_MONITORING_CITIES } from './src/lib/data/presets';
import {
  deleteSavedLocation,
  getDb,
  listDataSources,
  listRecentSyncLogs,
  listSavedLocations,
  queryExplorerRecords,
  upsertSavedLocation,
} from './src/server/db';
import {
  getAnalyticalInsights,
  getBangladeshOverview,
  getBatchCurrentWeather,
  getClimateProjections,
  getClimateTrends,
  getCountryComparison,
  getExtremeWeatherAnalysis,
  getHistoricalWeather,
  getPointCurrentWeather,
  getWeatherForecast,
  searchLocations,
} from './src/server/services/weatherClimateService';
import { generateClimateBriefing } from './src/server/services/geminiExplainer';

// Initialize SQLite database on boot
getDb();

const app = express();
app.use(express.json({ limit: '4mb' }));

// ============================================================================
// VALIDATION SCHEMAS
// ============================================================================

const locationQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).default(DEFAULT_LOCATION.latitude),
  lon: z.coerce.number().min(-180).max(180).default(DEFAULT_LOCATION.longitude),
  name: z.string().trim().min(1).max(120).default(DEFAULT_LOCATION.name),
  country: z.string().trim().min(1).max(100).default(DEFAULT_LOCATION.country),
  countryCode: z.string().trim().min(2).max(3).default(DEFAULT_LOCATION.countryCode),
  timezone: z.string().trim().min(1).max(80).default(DEFAULT_LOCATION.timezone),
});

const pointWeatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  name: z.string().trim().min(1).max(120).optional(),
  country: z.string().trim().min(1).max(100).optional(),
  countryCode: z.string().trim().min(2).max(3).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  region: z.string().trim().min(1).max(80).optional(),
});

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const historicalQuerySchema = locationQuerySchema.extend({
  startDate: z.string().regex(isoDateRegex, 'startDate must be YYYY-MM-DD'),
  endDate: z.string().regex(isoDateRegex, 'endDate must be YYYY-MM-DD'),
  source: z.enum(['open-meteo-era5', 'nasa-power']).default('open-meteo-era5'),
});

const trendsQuerySchema = locationQuerySchema.extend({
  startYear: z.coerce.number().int().min(1940).max(2026).default(1981),
  endYear: z.coerce.number().int().min(1945).max(2026).default(2025),
  baselineStartYear: z.coerce.number().int().min(1940).max(2020).default(1981),
  baselineEndYear: z.coerce.number().int().min(1950).max(2025).default(2010),
});

const projectionsQuerySchema = locationQuerySchema.extend({
  models: z.string().default('CMCC_CM2_VHR4,EC_Earth3P_HR,MRI_AGCM3_2_S,MPI_ESM1_2_XR'),
  variable: z
    .enum(['temperature_2m_mean', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum'])
    .default('temperature_2m_mean'),
  referenceStartYear: z.coerce.number().int().min(1950).max(2020).default(1981),
  referenceEndYear: z.coerce.number().int().min(1960).max(2024).default(2010),
  projectionStartYear: z.coerce.number().int().min(2020).max(2045).default(2031),
  projectionEndYear: z.coerce.number().int().min(2025).max(2050).default(2050),
});

const compareQuerySchema = z.object({
  countries: z.string().default('BGD,IND,USA,GBR'),
  startYear: z.coerce.number().int().min(1950).max(2022).default(1970),
  endYear: z.coerce.number().int().min(1955).max(2022).default(2022),
  baselineStartYear: z.coerce.number().int().min(1950).max(2010).default(1981),
  baselineEndYear: z.coerce.number().int().min(1960).max(2020).default(2010),
});

const extremesQuerySchema = locationQuerySchema.extend({
  startDate: z.string().regex(isoDateRegex).default('2000-01-01'),
  endDate: z.string().regex(isoDateRegex).default('2025-12-31'),
  hotDayC: z.coerce.number().min(15).max(55).default(35),
  coldDayC: z.coerce.number().min(-45).max(25).default(10),
  heavyPrecipMm: z.coerce.number().min(5).max(300).default(50),
  dryDayMm: z.coerce.number().min(0.1).max(10).default(1),
});

const exportBodySchema = z.object({
  format: z.enum(['csv', 'xlsx']),
  filename: z.string().trim().min(1).max(80).regex(/^[a-zA-Z0-9_-]+$/),
  metadata: z.record(z.string(), z.string()).default({}),
  columns: z.array(z.string()).min(1).max(40),
  rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null(), z.boolean()]))).max(25000),
});

const savedLocationSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1).max(120),
  admin1: z.string().trim().max(120).optional(),
  country: z.string().trim().min(1).max(100),
  countryCode: z.string().trim().min(2).max(3),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().trim().min(1).max(80),
  elevation: z.number().optional(),
});

function buildLocation(parsed: z.infer<typeof locationQuerySchema>) {
  return {
    name: parsed.name,
    country: parsed.country,
    countryCode: parsed.countryCode,
    latitude: parsed.lat,
    longitude: parsed.lon,
    timezone: parsed.timezone,
  };
}

function sendError(res: express.Response, err: unknown, status = 500) {
  if (err instanceof z.ZodError) {
    return res.status(400).json({
      error: 'Invalid request parameters',
      details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    });
  }
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  return res.status(status).json({ error: message });
}

// ============================================================================
// API ROUTES
// ============================================================================

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    appUrl: process.env.APP_URL || 'http://localhost:3000',
    geminiEnabled: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  });
});

app.get('/api/locations/search', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const count = Math.min(20, Math.max(1, Number(req.query.count ?? 8) || 8));
    if (q.length < 2) {
      return res.json({ results: [] });
    }
    const results = await searchLocations(q, count);
    res.json({ results });
  } catch (err) {
    sendError(res, err, 502);
  }
});

app.get('/api/weather/current', async (req, res) => {
  try {
    const parsed = locationQuerySchema.parse(req.query);
    const payload = await getWeatherForecast(buildLocation(parsed), 7);
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/weather/forecast', async (req, res) => {
  try {
    const parsed = locationQuerySchema.extend({
      days: z.coerce.number().int().min(1).max(16).default(14),
    }).parse(req.query);
    const payload = await getWeatherForecast(buildLocation(parsed), parsed.days);
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/weather/global-map', async (_req, res) => {
  try {
    const payload = await getBatchCurrentWeather(GLOBAL_MONITORING_CITIES, 'global-41-cities');
    res.json(payload);
  } catch (err) {
    sendError(res, err, 502);
  }
});

app.get('/api/weather/point', async (req, res) => {
  try {
    const parsed = pointWeatherQuerySchema.parse(req.query);
    const payload = await getPointCurrentWeather({
      latitude: parsed.lat,
      longitude: parsed.lon,
      name: parsed.name,
      country: parsed.country,
      countryCode: parsed.countryCode,
      timezone: parsed.timezone,
      region: parsed.region,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/weather/historical', async (req, res) => {
  try {
    const parsed = historicalQuerySchema.parse(req.query);
    if (parsed.endDate < parsed.startDate) {
      return res.status(400).json({ error: 'endDate must be on or after startDate' });
    }
    const payload = await getHistoricalWeather({
      location: buildLocation(parsed),
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      source: parsed.source,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/weather/summary', async (req, res) => {
  try {
    const parsed = locationQuerySchema.parse(req.query);
    const [forecast, globalMap] = await Promise.all([
      getWeatherForecast(buildLocation(parsed), 7),
      getBatchCurrentWeather(GLOBAL_MONITORING_CITIES, 'global-41-cities'),
    ]);
    res.json({
      forecast,
      globalMap,
      monitoredLocationsCount: globalMap.points.length,
    });
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/climate/historical', async (req, res) => {
  try {
    const parsed = historicalQuerySchema.parse(req.query);
    const payload = await getHistoricalWeather({
      location: buildLocation(parsed),
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      source: parsed.source,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/climate/trends', async (req, res) => {
  try {
    const parsed = trendsQuerySchema.parse(req.query);
    if (parsed.endYear < parsed.startYear) {
      return res.status(400).json({ error: 'endYear must be >= startYear' });
    }
    const payload = await getClimateTrends({
      location: buildLocation(parsed),
      startYear: parsed.startYear,
      endYear: parsed.endYear,
      baselineStartYear: parsed.baselineStartYear,
      baselineEndYear: parsed.baselineEndYear,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/climate/anomalies', async (req, res) => {
  try {
    const parsed = trendsQuerySchema.parse(req.query);
    const payload = await getClimateTrends({
      location: buildLocation(parsed),
      startYear: parsed.startYear,
      endYear: parsed.endYear,
      baselineStartYear: parsed.baselineStartYear,
      baselineEndYear: parsed.baselineEndYear,
    });
    res.json({
      location: payload.location,
      baselinePeriod: `${payload.baselineStartYear}–${payload.baselineEndYear}`,
      baselineTempMean: payload.baselineTempMean,
      annual: payload.annual.map((a) => ({ year: a.year, tempMean: a.tempMean, tempAnomaly: a.tempAnomaly, coveragePct: a.coveragePct })),
      attribution: payload.attribution,
    });
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/climate/projections', async (req, res) => {
  try {
    const parsed = projectionsQuerySchema.parse(req.query);
    const models = parsed.models
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    const payload = await getClimateProjections({
      location: buildLocation(parsed),
      models,
      variable: parsed.variable,
      referenceStartYear: parsed.referenceStartYear,
      referenceEndYear: parsed.referenceEndYear,
      projectionStartYear: parsed.projectionStartYear,
      projectionEndYear: parsed.projectionEndYear,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/climate/compare', async (req, res) => {
  try {
    const parsed = compareQuerySchema.parse(req.query);
    const iso3Codes = parsed.countries
      .split(',')
      .map((c) => c.trim().toUpperCase())
      .filter((c) => /^[A-Z]{3}$/.test(c));
    const payload = await getCountryComparison({
      iso3Codes,
      startYear: parsed.startYear,
      endYear: parsed.endYear,
      baselineStartYear: parsed.baselineStartYear,
      baselineEndYear: parsed.baselineEndYear,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/analytics/extremes', async (req, res) => {
  try {
    const parsed = extremesQuerySchema.parse(req.query);
    const payload = await getExtremeWeatherAnalysis({
      location: buildLocation(parsed),
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      hotDayC: parsed.hotDayC,
      coldDayC: parsed.coldDayC,
      heavyPrecipMm: parsed.heavyPrecipMm,
      dryDayMm: parsed.dryDayMm,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/analytics/insights', async (req, res) => {
  try {
    const parsed = trendsQuerySchema.parse(req.query);
    const payload = await getAnalyticalInsights({
      location: buildLocation(parsed),
      startYear: parsed.startYear,
      endYear: parsed.endYear,
      baselineStartYear: parsed.baselineStartYear,
      baselineEndYear: parsed.baselineEndYear,
    });
    res.json(payload);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

const explainBodySchema = z.object({
  locationName: z.string().trim().min(1).max(140),
  country: z.string().trim().min(1).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  startYear: z.number().int().min(1940).max(2026),
  endYear: z.number().int().min(1945).max(2026),
  baselinePeriod: z.string().trim().min(4).max(30),
  baselineTempMeanC: z.number().nullable(),
  baselinePrecipMeanMm: z.number().nullable(),
  tempChangePerDecadeC: z.number().nullable(),
  tempTrendRSquared: z.number().nullable(),
  precipChangePerDecadeMm: z.number().nullable(),
  sampleYears: z.number().int().min(0).max(200),
  overallCoveragePct: z.number().min(0).max(100),
  warmestMonth: z.string().max(40).optional(),
  wettestMonth: z.string().max(40).optional(),
  recent5YearAnomalyC: z.number().nullable().optional(),
  sourceName: z.string().trim().min(1).max(120),
});

app.post('/api/analytics/explain', async (req, res) => {
  try {
    const parsed = explainBodySchema.parse(req.body);
    const briefing = await generateClimateBriefing(parsed);
    res.json(briefing);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 502);
  }
});

app.get('/api/bangladesh/overview', async (req, res) => {
  try {
    const cityId = typeof req.query.cityId === 'string' ? req.query.cityId : undefined;
    const payload = await getBangladeshOverview(cityId);
    res.json(payload);
  } catch (err) {
    sendError(res, err, 502);
  }
});

app.get('/api/explorer/records', async (req, res) => {
  try {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(10, Number(req.query.pageSize ?? 25) || 25));

    // If database has no explorer records yet, seed live snapshot from global cities
    let result = queryExplorerRecords({
      search: typeof req.query.search === 'string' ? req.query.search.trim() : undefined,
      country: typeof req.query.country === 'string' ? req.query.country : undefined,
      variable: typeof req.query.variable === 'string' ? req.query.variable : undefined,
      source: typeof req.query.source === 'string' ? req.query.source : undefined,
      classification: typeof req.query.classification === 'string' ? req.query.classification : undefined,
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
      sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : 'dateTime',
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
      page,
      pageSize,
    });

    if (result.total === 0 && !req.query.search) {
      await getBatchCurrentWeather(GLOBAL_MONITORING_CITIES, 'global-41-cities');
      result = queryExplorerRecords({
        sortBy: 'dateTime',
        sortDir: 'desc',
        page,
        pageSize,
      });
    }

    res.json({
      ...result,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
    });
  } catch (err) {
    sendError(res, err, 500);
  }
});

app.get('/api/data-sources', (_req, res) => {
  try {
    res.json({ sources: listDataSources() });
  } catch (err) {
    sendError(res, err, 500);
  }
});

app.get('/api/sync/status', (_req, res) => {
  try {
    res.json({
      sources: listDataSources(),
      logs: listRecentSyncLogs(35),
    });
  } catch (err) {
    sendError(res, err, 500);
  }
});

app.get('/api/saved-locations', (_req, res) => {
  try {
    res.json({ locations: listSavedLocations() });
  } catch (err) {
    sendError(res, err, 500);
  }
});

app.post('/api/saved-locations', (req, res) => {
  try {
    const loc = savedLocationSchema.parse(req.body);
    upsertSavedLocation(loc);
    res.status(201).json({ locations: listSavedLocations() });
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 500);
  }
});

app.delete('/api/saved-locations/:id', (req, res) => {
  try {
    deleteSavedLocation(String(req.params.id));
    res.json({ locations: listSavedLocations() });
  } catch (err) {
    sendError(res, err, 500);
  }
});

app.post('/api/export', (req, res) => {
  try {
    const parsed = exportBodySchema.parse(req.body);
    const { format, filename, metadata, columns, rows } = parsed;

    if (format === 'csv') {
      const escapeCsv = (val: unknown): string => {
        if (val === null || val === undefined) return '';
        let str = String(val);
        // Prevent CSV formula injection in spreadsheet software
        if (/^[=+\-@\t\r]/.test(str)) {
          str = `'${str}`;
        }
        if (/[",\n\r]/.test(str)) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };

      const metaLines = Object.entries(metadata).map(
        ([k, v]) => `# ${k}: ${String(v).replace(/[\r\n]/g, ' ')}`
      );
      metaLines.push(`# Downloaded At (UTC): ${new Date().toISOString()}`);
      const headerLine = columns.map(escapeCsv).join(',');
      const dataLines = rows.map((row) => columns.map((col) => escapeCsv(row[col])).join(','));
      const csvContent = [...metaLines, headerLine, ...dataLines].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
      return res.send(csvContent);
    }

    // Excel (.xlsx) workbook with Data sheet + Metadata sheet
    const wb = XLSX.utils.book_new();
    const orderedRows = rows.map((row) => {
      const clean: Record<string, unknown> = {};
      for (const col of columns) {
        const val = row[col];
        clean[col] = typeof val === 'string' && /^[=+\-@\t\r]/.test(val) ? `'${val}` : val ?? '';
      }
      return clean;
    });
    const dataSheet = XLSX.utils.json_to_sheet(orderedRows, { header: columns });
    XLSX.utils.book_append_sheet(wb, dataSheet, 'Dataset');

    const metaRows = [
      ...Object.entries(metadata).map(([Field, Value]) => ({ Field, Value })),
      { Field: 'Downloaded At (UTC)', Value: new Date().toISOString() },
      { Field: 'Total Rows Exported', Value: String(rows.length) },
    ];
    const metaSheet = XLSX.utils.json_to_sheet(metaRows);
    XLSX.utils.book_append_sheet(wb, metaSheet, 'Metadata');

    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
    return res.send(buffer);
  } catch (err) {
    sendError(res, err, err instanceof z.ZodError ? 400 : 500);
  }
});

// ============================================================================
// SERVER STARTUP (VITE MIDDLEWARE IN DEV / STATIC DIST IN PROD)
// ============================================================================

async function startServer() {
  const PORT = 3000;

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
    console.log(`Global Weather & Climate Data Explorer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
