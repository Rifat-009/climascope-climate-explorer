import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ErrorState,
  ExportButtons,
  LoadingGrid,
  PageHeader,
  ScientificNotice,
  SectionPanel,
  SourceBanner,
} from '../components/ui/Common';
import { useApp } from '../context/AppContext';
import { fetchCountryComparison } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertTemperatureDelta,
  formatNumber,
  formatSignedNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS, COMPARISON_COUNTRIES } from '../lib/data/presets';
import type { CountryComparisonPayload } from '../types/climate';

type CompareIndicator = 'temperature' | 'anomaly' | 'precipitation';

export function CountryComparisonPage() {
  const { units, theme } = useApp();
  const [selectedCodes, setSelectedCodes] = useState<string[]>(['BGD', 'IND', 'USA', 'GBR']);
  const [startYear, setStartYear] = useState(1970);
  const [endYear, setEndYear] = useState(2022);
  const [indicator, setIndicator] = useState<CompareIndicator>('anomaly');
  const [data, setData] = useState<CountryComparisonPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCountryComparison({
        countries: selectedCodes,
        startYear,
        endYear,
        baselineStartYear: 1981,
        baselineEndYear: 2010,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load country comparison');
    } finally {
      setLoading(false);
    }
  }, [selectedCodes, startYear, endYear]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleCountry = (iso3: string) => {
    setSelectedCodes((prev) => {
      if (prev.includes(iso3)) {
        return prev.length > 2 ? prev.filter((c) => c !== iso3) : prev;
      }
      if (prev.length >= 6) return [...prev.slice(1), iso3];
      return [...prev, iso3];
    });
  };

  const tUnit = temperatureUnitSymbol(units.temperature);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  const chartData = useMemo(() => {
    if (!data) return [];
    const sourceSeries =
      indicator === 'temperature'
        ? data.temperatureSeries
        : indicator === 'anomaly'
        ? data.anomalySeries
        : data.precipitationSeries;

    return sourceSeries.map((row) => {
      const out: Record<string, number | null> = { year: row.year };
      for (const c of data.countries) {
        const raw = row[c.iso3] ?? null;
        if (indicator === 'temperature') out[c.iso3] = convertTemperature(raw, units.temperature);
        else if (indicator === 'anomaly') out[c.iso3] = convertTemperatureDelta(raw, units.temperature);
        else out[c.iso3] = convertPrecipitation(raw, units.precipitation);
      }
      return out;
    });
  }, [data, indicator, units]);

  const trendBarData = useMemo(() => {
    if (!data) return [];
    return data.countries.map((c) => ({
      name: c.name,
      tempTrend: convertTemperatureDelta(c.tempChangePerDecade, units.temperature),
      precipMean: convertPrecipitation(c.annualPrecipitation, units.precipitation),
    }));
  }, [data, units]);

  const exportRows = useMemo(
    () =>
      chartData.map((row) => {
        const out: Record<string, string | number | null> = { Year: row.year };
        for (const c of data?.countries ?? []) {
          const val = row[c.iso3];
          out[`${c.name} (${indicator === 'precipitation' ? pUnit : tUnit})`] =
            val !== null && val !== undefined ? Number(val.toFixed(2)) : null;
        }
        return out;
      }),
    [chartData, data, indicator, pUnit, tUnit]
  );

  const gridStroke = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
    borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
    fontSize: '12px',
    borderRadius: '6px',
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Country Climate Comparison"
        subtitle="Compare true country-wide area-weighted climate indicators across nations using identical periods, units, and ERA5 0.25° spatial aggregation from the World Bank CCKP."
        meta={[
          `${selectedCodes.length} countries selected`,
          `Period: ${startYear}–${endYear}`,
          'Baseline: 1981–2010',
        ]}
        actions={
          <ExportButtons
            filename={`country_comparison_${selectedCodes.join('_').toLowerCase()}_${indicator}`}
            metadata={{
              Countries: selectedCodes.join(', '),
              Indicator: indicator,
              Period: `${startYear}-${endYear}`,
              Baseline: '1981-2010',
              'Spatial Aggregation': 'National area-weighted ERA5 0.25° average',
              Source: 'World Bank CCKP v1',
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Year']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* Country Picker & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Select 2 to 6 countries to compare (national averages):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COMPARISON_COUNTRIES.map((c) => {
              const active = selectedCodes.includes(c.iso3);
              return (
                <button
                  key={c.iso3}
                  type="button"
                  onClick={() => toggleCountry(c.iso3)}
                  className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-medium'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {c.name} <span className="font-mono text-[10px] opacity-70">{c.iso3}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
            {(
              [
                ['anomaly', 'Temperature Anomaly'],
                ['temperature', 'Mean Temperature'],
                ['precipitation', 'Annual Precipitation'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setIndicator(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  indicator === k
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="cmp-start" className="text-slate-500">From:</label>
            <select
              id="cmp-start"
              value={startYear}
              onChange={(e) => setStartYear(Number(e.target.value))}
              className="h-8 px-2 font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            >
              {[1950, 1960, 1970, 1980, 1990, 2000].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <label htmlFor="cmp-end" className="text-slate-500">To:</label>
            <select
              id="cmp-end"
              value={endYear}
              onChange={(e) => setEndYear(Number(e.target.value))}
              className="h-8 px-2 font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            >
              {[2015, 2020, 2022].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading && <LoadingGrid cards={4} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* Side-by-side Country Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {data.countries.map((c, idx) => (
              <div
                key={c.iso3}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{c.name}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: CHART_COLORS.seriesPalette[idx % CHART_COLORS.seriesPalette.length] }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-xs tabular-nums">
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Mean Temp</div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatNumber(convertTemperature(c.meanTemperature, units.temperature), 1)}{tUnit}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Trend / Dec</div>
                    <div className="text-sm font-semibold text-orange-700 dark:text-orange-400">
                      {formatSignedNumber(convertTemperatureDelta(c.tempChangePerDecade, units.temperature), 2)}{tUnit}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Recent 5y Anom</div>
                    <div className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                      {formatSignedNumber(convertTemperatureDelta(c.recentAnomaly, units.temperature), 2)}{tUnit}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[11px] text-slate-500">Annual Precip</div>
                    <div className="text-sm font-semibold text-sky-700 dark:text-sky-400">
                      {formatNumber(convertPrecipitation(c.annualPrecipitation, units.precipitation), 0)} {pUnit}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Multi-Country Time Series Chart */}
          <SectionPanel
            title={
              indicator === 'anomaly'
                ? `Country Temperature Anomalies vs ${data.baselinePeriod} (${tUnit})`
                : indicator === 'temperature'
                ? `Country Annual Mean Temperature (${tUnit})`
                : `Country Annual Total Precipitation (${pUnit})`
            }
            subtitle={data.spatialAggregation}
          >
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    unit={indicator === 'precipitation' ? ` ${pUnit}` : tUnit}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  {indicator === 'anomaly' && <ReferenceLine y={0} stroke="#64748b" strokeDasharray="4 4" />}
                  {data.countries.map((c, idx) => (
                    <Line
                      key={c.iso3}
                      type="monotone"
                      dataKey={c.iso3}
                      name={c.name}
                      stroke={CHART_COLORS.seriesPalette[idx % CHART_COLORS.seriesPalette.length]}
                      strokeWidth={2}
                      dot={false}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Bar Comparison of Warming Rate & Precipitation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionPanel
              title={`Temperature Linear Rate (${data.startYear}–${data.endYear})`}
              subtitle={`Change per decade (${tUnit}/decade)`}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendBarData} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="tempTrend" name={`Rate (${tUnit}/dec)`} fill={CHART_COLORS.temperature} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>

            <SectionPanel
              title={`Mean Annual Precipitation (${data.startYear}–${data.endYear})`}
              subtitle={`National area-weighted mean (${pUnit}/year)`}
            >
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendBarData} margin={{ top: 8, right: 16, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="precipMean" name={`Annual Precip (${pUnit})`} fill={CHART_COLORS.precipitation} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>
          </div>

          <ScientificNotice title="Spatial Aggregation Consistency">
            Every country listed above uses identical World Bank CCKP ERA5 0.25° national boundary aggregation across {data.startYear}–{data.endYear}. Country-wide averages smooth regional extremes within geographically large nations and are never mixed with single-city point measurements.
          </ScientificNotice>
        </>
      )}
    </div>
  );
}
