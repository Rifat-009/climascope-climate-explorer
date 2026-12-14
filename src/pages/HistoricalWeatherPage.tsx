import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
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
import { fetchHistoricalWeather } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  formatNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS } from '../lib/data/presets';
import type { HistoricalAnalysisPayload } from '../types/climate';

type Resolution = 'daily' | 'monthly' | 'annual';
type HistVariable = 'temperature' | 'precipitation' | 'wind' | 'humidity' | 'radiation';

export function HistoricalWeatherPage() {
  const { selectedLocation, units, theme } = useApp();
  const [startDate, setStartDate] = useState('2020-01-01');
  const [endDate, setEndDate] = useState('2025-12-31');
  const [source, setSource] = useState<'open-meteo-era5' | 'nasa-power'>('open-meteo-era5');
  const [resolution, setResolution] = useState<Resolution>('monthly');
  const [variable, setVariable] = useState<HistVariable>('temperature');
  const [data, setData] = useState<HistoricalAnalysisPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchHistoricalWeather({
        location: selectedLocation,
        startDate,
        endDate,
        source,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load historical weather data');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation, startDate, endDate, source]);

  useEffect(() => {
    load();
  }, [load]);

  const applyPreset = (years: number) => {
    const end = new Date(Date.now() - 7 * 86400000);
    const start = new Date(end);
    start.setUTCFullYear(end.getUTCFullYear() - years);
    setStartDate(start.toISOString().slice(0, 10));
    setEndDate(end.toISOString().slice(0, 10));
    if (years <= 1) setResolution('daily');
    else if (years <= 10) setResolution('monthly');
    else setResolution('annual');
  };

  const resetFilters = () => {
    setStartDate('2020-01-01');
    setEndDate('2025-12-31');
    setSource('open-meteo-era5');
    setResolution('monthly');
    setVariable('temperature');
  };

  const tUnit = temperatureUnitSymbol(units.temperature);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  const chartSeries = useMemo(() => {
    if (!data) return [];
    if (resolution === 'daily') {
      // Sample cleanly if very large daily span to keep SVG responsive
      const list = data.daily.length > 730 ? data.daily.slice(-730) : data.daily;
      return list.map((d) => ({
        label: d.date,
        tempMean: convertTemperature(d.temperatureMean, units.temperature),
        tempMax: convertTemperature(d.temperatureMax, units.temperature),
        tempMin: convertTemperature(d.temperatureMin, units.temperature),
        precip: convertPrecipitation(d.precipitationSum, units.precipitation),
        wind: convertWindSpeed(d.windSpeedMean ?? d.windSpeedMax, units.windSpeed),
        humidity: d.relativeHumidityMean,
        radiation: d.shortwaveRadiationSum,
      }));
    }
    if (resolution === 'monthly') {
      return data.monthly.map((m) => ({
        label: m.yearMonth,
        tempMean: convertTemperature(m.tempMean, units.temperature),
        tempMax: convertTemperature(m.tempMax, units.temperature),
        tempMin: convertTemperature(m.tempMin, units.temperature),
        precip: convertPrecipitation(m.precipitationSum, units.precipitation),
        wind: convertWindSpeed(m.windSpeedMean, units.windSpeed),
        humidity: m.humidityMean,
        radiation: m.radiationMean,
        coveragePct: m.coveragePct,
      }));
    }
    return data.annual.map((a) => ({
      label: String(a.year),
      tempMean: convertTemperature(a.tempMean, units.temperature),
      tempMax: convertTemperature(a.tempMax, units.temperature),
      tempMin: convertTemperature(a.tempMin, units.temperature),
      precip: convertPrecipitation(a.precipitationSum, units.precipitation),
      wind: convertWindSpeed(a.windSpeedMean, units.windSpeed),
      humidity: a.humidityMean,
      radiation: a.radiationMean,
      coveragePct: a.coveragePct,
    }));
  }, [data, resolution, units]);

  const exportRows = useMemo(
    () =>
      chartSeries.map((row) => ({
        Period: row.label,
        [`Mean Temp (${tUnit})`]: row.tempMean !== null ? Number(row.tempMean.toFixed(2)) : null,
        [`Max Temp (${tUnit})`]: row.tempMax !== null ? Number(row.tempMax.toFixed(2)) : null,
        [`Min Temp (${tUnit})`]: row.tempMin !== null ? Number(row.tempMin.toFixed(2)) : null,
        [`Precipitation (${pUnit})`]: row.precip !== null ? Number(row.precip.toFixed(2)) : null,
        [`Wind Speed (${wUnit})`]: row.wind !== null ? Number(row.wind.toFixed(2)) : null,
        'Relative Humidity (%)': row.humidity,
        'Solar Radiation (MJ/m²)': row.radiation,
      })),
    [chartSeries, tUnit, pUnit, wUnit]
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
        title={`Historical Weather Analysis — ${selectedLocation.name}`}
        subtitle="Inspect historical daily, monthly, and annual meteorological series from Open-Meteo ERA5 reanalysis or NASA POWER satellite/assimilation archives."
        meta={[
          `${selectedLocation.country}`,
          `${startDate} to ${endDate}`,
          source === 'open-meteo-era5' ? 'ERA5 Reanalysis' : 'NASA POWER MERRA-2/CERES',
        ]}
        actions={
          <ExportButtons
            filename={`historical_${selectedLocation.name.toLowerCase()}_${resolution}_${startDate}_${endDate}`}
            metadata={{
              Location: `${selectedLocation.name}, ${selectedLocation.country}`,
              Coordinates: `${selectedLocation.latitude}, ${selectedLocation.longitude}`,
              Source: data?.attribution.sourceName || source,
              'Data Category': data?.attribution.dataCategory || 'Historical Reanalysis',
              'Date Range': `${startDate} to ${endDate}`,
              Resolution: resolution,
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Period']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* Controls Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="hist-source" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Data Source
            </label>
            <select
              id="hist-source"
              value={source}
              onChange={(e) => setSource(e.target.value as 'open-meteo-era5' | 'nasa-power')}
              className="h-9 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="open-meteo-era5">Open-Meteo ERA5 Reanalysis (1940+)</option>
              <option value="nasa-power">NASA POWER MERRA-2 / CERES (1981+)</option>
            </select>
          </div>

          <div>
            <label htmlFor="hist-start" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Start Date
            </label>
            <input
              id="hist-start"
              type="date"
              value={startDate}
              max={endDate}
              onChange={(e) => {
                const next = e.target.value;
                if (!next) return;
                setStartDate(next);
                if (next > endDate) setEndDate(next);
              }}
              className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>

          <div>
            <label htmlFor="hist-end" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              End Date
            </label>
            <input
              id="hist-end"
              type="date"
              value={endDate}
              min={startDate}
              onChange={(e) => {
                const next = e.target.value;
                if (!next) return;
                setEndDate(next);
                if (next < startDate) setStartDate(next);
              }}
              className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Aggregation</div>
            <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              {(['daily', 'monthly', 'annual'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setResolution(r)}
                  className={`px-2.5 py-1 text-xs font-medium capitalize rounded transition-colors cursor-pointer ${
                    resolution === r
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 ml-auto">
            {[
              [1, '1Y'],
              [5, '5Y'],
              [10, '10Y'],
              [20, '20Y'],
            ].map(([yrs, lbl]) => (
              <button
                key={String(lbl)}
                type="button"
                onClick={() => applyPreset(Number(yrs))}
                className="px-2.5 py-1.5 text-xs font-mono rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              onClick={resetFilters}
              className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>
      </div>

      {loading && <LoadingGrid cards={6} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <MetricCard
              label="Mean Temperature"
              value={formatNumber(convertTemperature(data.summary.avgTemperature, units.temperature), 1)}
              unit={tUnit}
              detail={`${data.summary.validDays.toLocaleString()} valid days`}
              accentColor="warm"
            />
            <MetricCard
              label="Dataset Max Temp"
              value={formatNumber(convertTemperature(data.summary.maxTemperature, units.temperature), 1)}
              unit={tUnit}
              detail={data.summary.maxTemperatureDate ? `Modelled on ${data.summary.maxTemperatureDate}` : undefined}
              accentColor="warm"
            />
            <MetricCard
              label="Dataset Min Temp"
              value={formatNumber(convertTemperature(data.summary.minTemperature, units.temperature), 1)}
              unit={tUnit}
              detail={data.summary.minTemperatureDate ? `Modelled on ${data.summary.minTemperatureDate}` : undefined}
              accentColor="cool"
            />
            <MetricCard
              label="Total Precipitation"
              value={formatNumber(convertPrecipitation(data.summary.totalPrecipitation, units.precipitation), 0)}
              unit={pUnit}
              detail={
                data.summary.avgAnnualPrecipitation !== null
                  ? `~${formatNumber(convertPrecipitation(data.summary.avgAnnualPrecipitation, units.precipitation), 0)} ${pUnit}/yr`
                  : 'Cumulative over period'
              }
              accentColor="precip"
            />
            <MetricCard
              label="Mean Wind Speed"
              value={formatNumber(convertWindSpeed(data.summary.avgWindSpeed, units.windSpeed), 1)}
              unit={wUnit}
              detail={`Humidity ${formatNumber(data.summary.avgHumidity, 0)}%`}
              accentColor="wind"
            />
            <MetricCard
              label="Data Coverage"
              value={formatNumber(data.summary.coveragePct, 1)}
              unit="%"
              detail={`${data.summary.validDays} / ${data.summary.expectedDays} expected days`}
            />
          </div>

          <ScientificNotice title="Reanalysis & Assimilation Distinction">
            Extremes and averages above are derived from gridded {source === 'open-meteo-era5' ? 'ERA5 / ERA5-Land reanalysis (~9–25 km grid)' : 'NASA POWER MERRA-2 / CERES assimilation (~55 km grid)'} and should not be cited as official single-station thermometer or rain-gauge records.
          </ScientificNotice>

          {/* Main Time Series Chart */}
          <SectionPanel
            title={`Historical ${variable.charAt(0).toUpperCase() + variable.slice(1)} (${resolution} aggregation)`}
            subtitle={
              resolution === 'daily' && data.daily.length > 730
                ? 'Showing the most recent 730 daily points for readability; switch to Monthly or Annual for the complete span'
                : `${chartSeries.length} aggregated ${resolution} intervals`
            }
            actions={
              <div className="inline-flex flex-wrap p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                {(
                  [
                    ['temperature', 'Temperature'],
                    ['precipitation', 'Precipitation'],
                    ['wind', 'Wind Speed'],
                    ['humidity', 'Humidity'],
                    ['radiation', 'Solar Radiation'],
                  ] as const
                ).map(([v, lbl]) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVariable(v)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      variable === v
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            }
          >
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                {variable === 'temperature' ? (
                  <LineChart data={chartSeries} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={30} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="tempMax" name={`Max (${tUnit})`} stroke={CHART_COLORS.tempMax} strokeWidth={1.5} dot={false} />
                    <Line type="monotone" dataKey="tempMean" name={`Mean (${tUnit})`} stroke={CHART_COLORS.temperature} strokeWidth={2.2} dot={false} />
                    <Line type="monotone" dataKey="tempMin" name={`Min (${tUnit})`} stroke={CHART_COLORS.tempMin} strokeWidth={1.5} dot={false} />
                  </LineChart>
                ) : variable === 'precipitation' ? (
                  <BarChart data={chartSeries} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={30} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="precip" name={`Precipitation (${pUnit})`} fill={CHART_COLORS.precipitation} radius={[2, 2, 0, 0]} />
                  </BarChart>
                ) : variable === 'wind' ? (
                  <LineChart data={chartSeries} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={30} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${wUnit}`} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="wind" name={`Mean Wind (${wUnit})`} stroke={CHART_COLORS.wind} strokeWidth={2} dot={false} />
                  </LineChart>
                ) : variable === 'humidity' ? (
                  <LineChart data={chartSeries} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={30} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="humidity" name="Relative Humidity (%)" stroke={CHART_COLORS.humidity} strokeWidth={2} dot={false} />
                  </LineChart>
                ) : (
                  <LineChart data={chartSeries} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={30} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" MJ" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="radiation" name="Shortwave Solar Radiation (MJ/m²)" stroke={CHART_COLORS.solar} strokeWidth={2} dot={false} />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Monthly Seasonal Profile (Climatograph) */}
          <SectionPanel
            title="Seasonal Climatology Profile (Jan–Dec)"
            subtitle={`Multi-year calendar-month average temperature and rainfall across ${startDate} to ${endDate}`}
          >
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={data.climatology.map((c) => ({
                    month: c.monthLabel,
                    temp: convertTemperature(c.tempMean, units.temperature),
                    precip: convertPrecipitation(c.precipitationMean, units.precipitation),
                  }))}
                  margin={{ top: 8, right: 16, left: -8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                  <YAxis yAxisId="precip" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar yAxisId="precip" dataKey="precip" name={`Mean Monthly Precip (${pUnit})`} fill={CHART_COLORS.precipitation} fillOpacity={0.35} radius={[3, 3, 0, 0]} />
                  <Line yAxisId="temp" type="monotone" dataKey="temp" name={`Mean Temp (${tUnit})`} stroke={CHART_COLORS.temperature} strokeWidth={2.2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Historical Aggregated Table */}
          <SectionPanel
            title={`Aggregated ${resolution.charAt(0).toUpperCase() + resolution.slice(1)} Data Table`}
            subtitle={`Displaying up to 60 most recent rows (full dataset available via Export CSV / Excel)`}
          >
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-white dark:bg-slate-900">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Period</th>
                    <th className="py-2.5 px-3 font-medium text-right">Mean Temp ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Max ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Min ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Precip ({pUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Wind ({wUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Humidity (%)</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Solar (MJ/m²)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {chartSeries.slice(-60).reverse().map((row) => (
                    <tr key={row.label} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 pr-4 font-medium text-slate-800 dark:text-slate-200">{row.label}</td>
                      <td className="py-2 px-3 text-right">{formatNumber(row.tempMean, 1)}</td>
                      <td className="py-2 px-3 text-right text-orange-700 dark:text-orange-400">{formatNumber(row.tempMax, 1)}</td>
                      <td className="py-2 px-3 text-right text-blue-700 dark:text-blue-400">{formatNumber(row.tempMin, 1)}</td>
                      <td className="py-2 px-3 text-right text-sky-700 dark:text-sky-400">{formatNumber(row.precip, 1)}</td>
                      <td className="py-2 px-3 text-right text-teal-700 dark:text-teal-400">{formatNumber(row.wind, 1)}</td>
                      <td className="py-2 px-3 text-right">{formatNumber(row.humidity, 0)}</td>
                      <td className="py-2 pl-3 text-right text-amber-700 dark:text-amber-400">{formatNumber(row.radiation, 1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        </>
      )}
    </div>
  );
}
