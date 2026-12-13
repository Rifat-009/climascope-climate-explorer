import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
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
  MetricCard,
  PageHeader,
  ScientificNotice,
  SectionPanel,
  SourceBanner,
} from '../components/ui/Common';
import { useApp } from '../context/AppContext';
import { fetchClimateTrends } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertTemperatureDelta,
  formatNumber,
  formatSignedNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS } from '../lib/data/presets';
import type { ClimateTrendsPayload } from '../types/climate';

const BASELINE_PRESETS: Array<{ label: string; start: number; end: number }> = [
  { label: '1981–2010 (Standard Reference)', start: 1981, end: 2010 },
  { label: '1961–1990 (WMO Classic Baseline)', start: 1961, end: 1990 },
  { label: '1991–2020 (WMO Current Normal)', start: 1991, end: 2020 },
];

export function ClimateTrendsPage() {
  const { selectedLocation, units, theme } = useApp();
  const [startYear, setStartYear] = useState(1970);
  const [endYear, setEndYear] = useState(2025);
  const [baselineIdx, setBaselineIdx] = useState(0);
  const [data, setData] = useState<ClimateTrendsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const baseline = BASELINE_PRESETS[baselineIdx];

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClimateTrends({
        location: selectedLocation,
        startYear,
        endYear,
        baselineStartYear: baseline.start,
        baselineEndYear: baseline.end,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compute climate trends');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation, startYear, endYear, baseline.start, baseline.end]);

  useEffect(() => {
    load();
  }, [load]);

  const tUnit = temperatureUnitSymbol(units.temperature);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  const annualChartData = useMemo(() => {
    if (!data) return [];
    const slope = data.tempTrend.slopePerYear;
    const intercept = data.tempTrend.intercept;
    return data.annual
      .filter((a) => a.coveragePct >= 75)
      .map((a) => {
        const trendC = slope !== null && intercept !== null ? slope * a.year + intercept : null;
        return {
          year: a.year,
          temp: convertTemperature(a.tempMean, units.temperature),
          trend: convertTemperature(trendC, units.temperature),
          anomaly: convertTemperatureDelta(a.tempAnomaly, units.temperature),
          rawAnomalyC: a.tempAnomaly,
          precip: convertPrecipitation(a.precipitationSum, units.precipitation),
          humidity: a.humidityMean,
          wind: a.windSpeedMean,
          coveragePct: a.coveragePct,
        };
      });
  }, [data, units]);

  const exportRows = useMemo(
    () =>
      annualChartData.map((r) => ({
        Year: r.year,
        [`Annual Mean Temp (${tUnit})`]: r.temp !== null ? Number(r.temp.toFixed(2)) : null,
        [`Temperature Anomaly vs ${baseline.start}-${baseline.end} (${tUnit})`]:
          r.anomaly !== null ? Number(r.anomaly.toFixed(3)) : null,
        [`Annual Precipitation (${pUnit})`]: r.precip !== null ? Number(r.precip.toFixed(1)) : null,
        'Mean Relative Humidity (%)': r.humidity,
        'Coverage (%)': r.coveragePct,
      })),
    [annualChartData, tUnit, pUnit, baseline]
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
        title={`Climate Change & Long-Term Trends — ${selectedLocation.name}`}
        subtitle="Analyze multi-decade annual temperature anomalies relative to a documented baseline, decadal averages, seasonal cycles, and linear OLS trends."
        meta={[
          selectedLocation.country,
          `Analysis: ${startYear}–${endYear}`,
          `Baseline: ${baseline.start}–${baseline.end}`,
        ]}
        actions={
          <ExportButtons
            filename={`climate_trends_${selectedLocation.name.toLowerCase()}_${startYear}_${endYear}`}
            metadata={{
              Location: `${selectedLocation.name}, ${selectedLocation.country}`,
              'Analysis Period': `${startYear}-${endYear}`,
              'Baseline Period': `${baseline.start}-${baseline.end}`,
              'Anomaly Formula': 'Annual Mean Temp - Baseline Mean Temp',
              'Trend Method': 'Ordinary Least Squares (OLS) linear regression',
              Source: 'Open-Meteo Historical Weather API (ECMWF ERA5)',
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Year']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* Period & Baseline Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="trend-start" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            Analysis Start Year
          </label>
          <select
            id="trend-start"
            value={startYear}
            onChange={(e) => setStartYear(Number(e.target.value))}
            className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            {[1950, 1961, 1970, 1981, 1991, 2000].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="trend-end" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            Analysis End Year
          </label>
          <select
            id="trend-end"
            value={endYear}
            onChange={(e) => setEndYear(Number(e.target.value))}
            className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            {[2020, 2022, 2024, 2025].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-1 min-w-[240px]">
          <label htmlFor="trend-baseline" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
            Reference Baseline Period (for Anomalies)
          </label>
          <select
            id="trend-baseline"
            value={baselineIdx}
            onChange={(e) => setBaselineIdx(Number(e.target.value))}
            className="h-9 w-full max-w-xs px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            {BASELINE_PRESETS.map((b, idx) => (
              <option key={b.label} value={idx}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && <LoadingGrid cards={5} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <MetricCard
              label={`Baseline Mean (${data.baselineStartYear}–${data.baselineEndYear})`}
              value={formatNumber(convertTemperature(data.baselineTempMean, units.temperature), 2)}
              unit={tUnit}
              detail={`${data.baselineValidYears} valid baseline years`}
            />
            <MetricCard
              label="Temperature Trend / Decade"
              value={formatSignedNumber(convertTemperatureDelta(data.tempTrend.changePerDecade, units.temperature), 2)}
              unit={`${tUnit}/dec`}
              detail={`R² = ${formatNumber(data.tempTrend.rSquared, 2)} · n = ${data.tempTrend.sampleCount} yrs`}
              accentColor={(data.tempTrend.changePerDecade ?? 0) >= 0 ? 'warm' : 'cool'}
            />
            <MetricCard
              label="Precip Trend / Decade"
              value={formatSignedNumber(convertPrecipitation(data.precipTrend.changePerDecade, units.precipitation), 1)}
              unit={`${pUnit}/dec`}
              detail={`R² = ${formatNumber(data.precipTrend.rSquared, 2)} · n = ${data.precipTrend.sampleCount} yrs`}
              accentColor="precip"
            />
            <MetricCard
              label="Baseline Annual Precip"
              value={formatNumber(convertPrecipitation(data.baselinePrecipMean, units.precipitation), 0)}
              unit={`${pUnit}/yr`}
              detail={`${data.baselineStartYear}–${data.baselineEndYear} mean`}
              accentColor="precip"
            />
            <MetricCard
              label="Dataset Coverage"
              value={formatNumber(data.overallCoveragePct, 1)}
              unit="%"
              detail="Mean daily coverage across selected years"
            />
          </div>

          {/* Annual Temperature Anomalies Diverging Bar Chart */}
          <SectionPanel
            title={`Annual Temperature Anomalies Relative to ${data.baselineStartYear}–${data.baselineEndYear}`}
            subtitle={`Anomaly = Annual ERA5 Mean Temperature − Baseline Mean (${formatNumber(convertTemperature(data.baselineTempMean, units.temperature), 2)}${tUnit})`}
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={annualChartData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <ReferenceLine y={0} stroke="#64748b" strokeWidth={1.2} />
                  <Bar dataKey="anomaly" name={`Anomaly (${tUnit})`} radius={[2, 2, 0, 0]}>
                    {annualChartData.map((row) => (
                      <Cell
                        key={row.year}
                        fill={(row.rawAnomalyC ?? 0) >= 0 ? CHART_COLORS.anomalyWarm : CHART_COLORS.anomalyCool}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Annual Temperature with OLS Trend Line + Annual Precipitation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionPanel
              title="Annual Mean Temperature & OLS Linear Trend"
              subtitle={data.tempTrend.note}
            >
              <div className="h-68">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={annualChartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} domain={['auto', 'auto']} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="temp" name={`Annual Mean (${tUnit})`} stroke={CHART_COLORS.temperature} strokeWidth={2} dot={false} />
                    <Line type="linear" dataKey="trend" name="OLS Linear Fit" stroke="#0f172a" className="dark:stroke-slate-200" strokeDasharray="5 4" strokeWidth={1.6} dot={false} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>

            <SectionPanel
              title="Annual Total Precipitation Trajectory"
              subtitle={`Total yearly rainfall & snow water equivalent (${pUnit})`}
            >
              <div className="h-68">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={annualChartData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="precip" name={`Annual Precipitation (${pUnit})`} fill={CHART_COLORS.precipitation} radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>
          </div>

          {/* Decadal Comparison Table & Humidity/Wind Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <SectionPanel
              className="lg:col-span-7"
              title="Decadal Averages & Baseline Departures"
              subtitle="Decades with fewer than 5 complete years are flagged as insufficient for decadal averaging"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">Decade</th>
                      <th className="py-2 px-3 font-medium text-right">Valid Years</th>
                      <th className="py-2 px-3 font-medium text-right">Mean Temp ({tUnit})</th>
                      <th className="py-2 px-3 font-medium text-right">Anomaly ({tUnit})</th>
                      <th className="py-2 pl-3 font-medium text-right">Mean Precip ({pUnit}/yr)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {data.decades.map((dec) => (
                      <tr key={dec.decade} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">{dec.decade}</td>
                        <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-400">
                          {dec.validYears}/10 {!dec.sufficientCoverage ? '(low)' : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {dec.sufficientCoverage ? formatNumber(convertTemperature(dec.tempMean, units.temperature), 2) : '—'}
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-semibold ${
                            (dec.anomalyVsBaseline ?? 0) > 0
                              ? 'text-rose-700 dark:text-rose-400'
                              : (dec.anomalyVsBaseline ?? 0) < 0
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-500'
                          }`}
                        >
                          {dec.sufficientCoverage
                            ? formatSignedNumber(convertTemperatureDelta(dec.anomalyVsBaseline, units.temperature), 2)
                            : '—'}
                        </td>
                        <td className="py-2.5 pl-3 text-right text-sky-700 dark:text-sky-400">
                          {dec.sufficientCoverage ? formatNumber(convertPrecipitation(dec.precipitationMean, units.precipitation), 0) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionPanel>

            <SectionPanel
              className="lg:col-span-5"
              title="Secondary Environmental Indicators"
              subtitle="Annual relative humidity (%) from ERA5 reanalysis"
            >
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={annualChartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={['auto', 'auto']} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="humidity" name="Mean Relative Humidity (%)" stroke={CHART_COLORS.humidity} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 font-mono">
                Humidity linear rate: {formatSignedNumber(data.humidityTrend.changePerDecade, 2)} %/decade · Wind rate:{' '}
                {formatSignedNumber(data.windTrend.changePerDecade, 2)} km/h/decade
              </div>
            </SectionPanel>
          </div>

          <ScientificNotice title="Statistical Methodology & Interpretation">
            Anomalies represent departures from the selected {data.baselineStartYear}–{data.baselineEndYear} reference mean. Linear rates use Ordinary Least Squares regression across years with ≥80% daily coverage. Descriptive statistical trends summarize observed/reanalysis direction in the chosen period and are distinct from formal climate attribution studies.
          </ScientificNotice>
        </>
      )}
    </div>
  );
}
