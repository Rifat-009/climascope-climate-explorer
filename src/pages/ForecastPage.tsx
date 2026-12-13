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
  PageHeader,
  ScientificNotice,
  SectionPanel,
  SourceBanner,
  WeatherIcon,
} from '../components/ui/Common';
import { useApp } from '../context/AppContext';
import { fetchWeatherForecast } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  decodeWmoCode,
  formatHourLabel,
  formatNumber,
  formatShortDate,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS } from '../lib/data/presets';
import type { WeatherForecastPayload } from '../types/climate';

type HourlyVariable = 'temperature' | 'precipitation' | 'wind' | 'humidity' | 'uv';

export function ForecastPage() {
  const { selectedLocation, units, theme } = useApp();
  const [forecastDays, setForecastDays] = useState<number>(7);
  const [hourlyVar, setHourlyVar] = useState<HourlyVariable>('temperature');
  const [hourlyRangeHours, setHourlyRangeHours] = useState<number>(48);
  const [data, setData] = useState<WeatherForecastPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWeatherForecast(selectedLocation, forecastDays);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load weather forecast');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation, forecastDays]);

  useEffect(() => {
    load();
  }, [load]);

  const tUnit = temperatureUnitSymbol(units.temperature);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  const hourlyData = useMemo(() => {
    if (!data) return [];
    return data.hourly.slice(0, hourlyRangeHours).map((h) => ({
      label: `${formatShortDate(h.time)} ${formatHourLabel(h.time)}`,
      temperature: convertTemperature(h.temperature, units.temperature),
      apparent: convertTemperature(h.apparentTemperature, units.temperature),
      precipitation: convertPrecipitation(h.precipitation, units.precipitation),
      precipProb: h.precipitationProbability,
      wind: convertWindSpeed(h.windSpeed, units.windSpeed),
      humidity: h.relativeHumidity,
      uv: h.uvIndex,
    }));
  }, [data, hourlyRangeHours, units]);

  const dailyData = useMemo(() => {
    if (!data) return [];
    return data.daily.map((d) => ({
      date: formatShortDate(d.date),
      isoDate: d.date,
      tempMax: convertTemperature(d.temperatureMax, units.temperature),
      tempMin: convertTemperature(d.temperatureMin, units.temperature),
      precip: convertPrecipitation(d.precipitationSum, units.precipitation),
      precipProb: d.precipitationProbabilityMax,
      windMax: convertWindSpeed(d.windSpeedMax, units.windSpeed),
      uvMax: d.uvIndexMax,
      sunrise: d.sunrise ? formatHourLabel(d.sunrise) : '—',
      sunset: d.sunset ? formatHourLabel(d.sunset) : '—',
      weatherCode: d.weatherCode,
    }));
  }, [data, units]);

  const exportRows = useMemo(
    () =>
      dailyData.map((d) => ({
        Date: d.isoDate,
        Condition: decodeWmoCode(d.weatherCode).label,
        [`Max Temp (${tUnit})`]: d.tempMax !== null ? Number(d.tempMax.toFixed(1)) : null,
        [`Min Temp (${tUnit})`]: d.tempMin !== null ? Number(d.tempMin.toFixed(1)) : null,
        [`Precipitation (${pUnit})`]: d.precip !== null ? Number(d.precip.toFixed(2)) : null,
        'Rain Probability (%)': d.precipProb,
        [`Max Wind (${wUnit})`]: d.windMax !== null ? Number(d.windMax.toFixed(1)) : null,
        'Max UV Index': d.uvMax,
        Sunrise: d.sunrise,
        Sunset: d.sunset,
      })),
    [dailyData, tUnit, pUnit, wUnit]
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
        title={`Weather Forecast — ${selectedLocation.name}`}
        subtitle="Hourly and daily NWP weather forecast estimates across temperature, precipitation probability, wind speed, relative humidity, and UV index."
        meta={[
          selectedLocation.country,
          `Horizon: ${forecastDays} days`,
          data?.attribution.modelUpdateTime ? `Model run: ${data.attribution.modelUpdateTime.replace('T', ' ')}` : null,
        ]}
        actions={
          <>
            <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md border border-slate-200 dark:border-slate-700">
              {[3, 7, 14, 16].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setForecastDays(d)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                    forecastDays === d
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
            <ExportButtons
              filename={`forecast_${selectedLocation.name.toLowerCase()}_${forecastDays}d`}
              metadata={{
                Location: `${selectedLocation.name}, ${selectedLocation.country}`,
                Coordinates: `${selectedLocation.latitude}, ${selectedLocation.longitude}`,
                Source: 'Open-Meteo Forecast API (CC BY 4.0)',
                'Data Category': 'Weather Forecast (NWP Estimate)',
                Horizon: `${forecastDays} days`,
              }}
              columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Date']}
              rows={exportRows}
              disabled={loading}
            />
          </>
        }
      />

      <ScientificNotice title="Forecast Uncertainty">
        Values on this page are numerical weather prediction (NWP) model estimates of future conditions, not guaranteed weather outcomes. Forecast skill generally decreases beyond 5–7 days.
      </ScientificNotice>

      {loading && <LoadingGrid cards={4} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* Hourly Forecast Chart with Variable Switcher */}
          <SectionPanel
            title="Hourly Forecast Explorer"
            subtitle="Switch meteorological variables and hourly horizon window"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-md">
                  {(
                    [
                      ['temperature', 'Temperature'],
                      ['precipitation', 'Precipitation'],
                      ['wind', 'Wind'],
                      ['humidity', 'Humidity'],
                      ['uv', 'UV Index'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setHourlyVar(key)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                        hourlyVar === key
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <select
                  aria-label="Hourly window"
                  value={hourlyRangeHours}
                  onChange={(e) => setHourlyRangeHours(Number(e.target.value))}
                  className="h-8 px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
                >
                  <option value={24}>Next 24h</option>
                  <option value={48}>Next 48h</option>
                  <option value={72}>Next 72h</option>
                  <option value={120}>Next 5 days</option>
                </select>
              </div>
            }
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                {hourlyVar === 'temperature' ? (
                  <LineChart data={hourlyData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={36} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line type="monotone" dataKey="temperature" name={`Temperature (${tUnit})`} stroke={CHART_COLORS.temperature} strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="apparent" name={`Feels Like (${tUnit})`} stroke="#94a3b8" strokeDasharray="4 4" strokeWidth={1.5} dot={false} />
                  </LineChart>
                ) : hourlyVar === 'precipitation' ? (
                  <ComposedChart data={hourlyData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={36} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar yAxisId="left" dataKey="precipitation" name={`Precipitation (${pUnit})`} fill={CHART_COLORS.precipitation} radius={[2, 2, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="precipProb" name="Rain Probability (%)" stroke="#6366f1" strokeWidth={2} dot={false} />
                  </ComposedChart>
                ) : hourlyVar === 'wind' ? (
                  <LineChart data={hourlyData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={36} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${wUnit}`} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="wind" name={`Wind Speed (${wUnit})`} stroke={CHART_COLORS.wind} strokeWidth={2} dot={false} />
                  </LineChart>
                ) : hourlyVar === 'humidity' ? (
                  <LineChart data={hourlyData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={36} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} domain={[0, 100]} unit="%" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="humidity" name="Relative Humidity (%)" stroke={CHART_COLORS.humidity} strokeWidth={2} dot={false} />
                  </LineChart>
                ) : (
                  <BarChart data={hourlyData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} minTickGap={36} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="uv" name="UV Index" fill={CHART_COLORS.solar} radius={[2, 2, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Daily Temperature vs Precipitation Comparison */}
          <SectionPanel
            title={`${forecastDays}-Day Temperature Range & Precipitation Outlook`}
            subtitle="Daily maximum/minimum air temperature paired with cumulative daily precipitation"
          >
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dailyData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                  <YAxis yAxisId="precip" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar yAxisId="precip" dataKey="precip" name={`Precipitation (${pUnit})`} fill={CHART_COLORS.precipitation} fillOpacity={0.35} radius={[3, 3, 0, 0]} />
                  <Line yAxisId="temp" type="monotone" dataKey="tempMax" name={`Max Temp (${tUnit})`} stroke={CHART_COLORS.tempMax} strokeWidth={2} />
                  <Line yAxisId="temp" type="monotone" dataKey="tempMin" name={`Min Temp (${tUnit})`} stroke={CHART_COLORS.tempMin} strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Daily Detailed Table */}
          <SectionPanel title="Daily Forecast Schedule" subtitle={`All times shown in ${data.timezone}`}>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Date</th>
                    <th className="py-2.5 px-3 font-medium">Condition</th>
                    <th className="py-2.5 px-3 font-medium text-right">High / Low ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Precip ({pUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Rain Prob</th>
                    <th className="py-2.5 px-3 font-medium text-right">Max Wind ({wUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">UV Max</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Sunrise / Sunset</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {dailyData.map((d) => (
                    <tr key={d.isoDate} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200">{d.isoDate}</td>
                      <td className="py-2.5 px-3 font-sans">
                        <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                          <WeatherIcon code={d.weatherCode} className="w-4 h-4" />
                          {decodeWmoCode(d.weatherCode).label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="font-semibold text-orange-700 dark:text-orange-400">{formatNumber(d.tempMax, 1)}°</span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-blue-700 dark:text-blue-400">{formatNumber(d.tempMin, 1)}°</span>
                      </td>
                      <td className="py-2.5 px-3 text-right text-sky-700 dark:text-sky-400">
                        {formatNumber(d.precip, 1)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-600 dark:text-slate-400">
                        {formatNumber(d.precipProb, 0)}%
                      </td>
                      <td className="py-2.5 px-3 text-right text-teal-700 dark:text-teal-400">
                        {formatNumber(d.windMax, 1)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-amber-700 dark:text-amber-400">
                        {formatNumber(d.uvMax, 1)}
                      </td>
                      <td className="py-2.5 pl-3 text-right text-slate-500 dark:text-slate-400">
                        {d.sunrise} / {d.sunset}
                      </td>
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
