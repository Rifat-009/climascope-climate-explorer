import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, RefreshCw } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WeatherMapCanvas } from '../components/maps/WeatherMapCanvas';
import {
  ErrorState,
  LoadingGrid,
  MetricCard,
  PageHeader,
  ScientificNotice,
  SectionPanel,
  SourceBanner,
  WeatherIcon,
} from '../components/ui/Common';
import { useApp } from '../context/AppContext';
import { fetchWeatherSummary } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  decodeWmoCode,
  degreesToCompass,
  formatHourLabel,
  formatNumber,
  formatShortDate,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS } from '../lib/data/presets';
import type { GlobalMapPoint, SourceAttribution, WeatherForecastPayload } from '../types/climate';

export function OverviewPage() {
  const { selectedLocation, setSelectedLocation, setActivePage, units, theme } = useApp();
  const [data, setData] = useState<{
    forecast: WeatherForecastPayload;
    globalMap: { points: GlobalMapPoint[]; attribution: SourceAttribution };
    monitoredLocationsCount: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchWeatherSummary(selectedLocation);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load weather overview');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation]);

  useEffect(() => {
    load();
  }, [load]);

  const hourly24 = useMemo(() => {
    if (!data) return [];
    return data.forecast.hourly.slice(0, 24).map((h) => ({
      hour: formatHourLabel(h.time),
      temp: convertTemperature(h.temperature, units.temperature),
      precipProb: h.precipitationProbability,
      precip: convertPrecipitation(h.precipitation, units.precipitation),
    }));
  }, [data, units]);

  const cityDistribution = useMemo(() => {
    if (!data) return [];
    return data.globalMap.points
      .filter((p) => p.temperature !== null)
      .map((p) => ({
        name: p.name,
        temp: Number((convertTemperature(p.temperature, units.temperature) ?? 0).toFixed(1)),
        rawC: p.temperature ?? 0,
      }))
      .sort((a, b) => b.rawC - a.rawC)
      .slice(0, 12);
  }, [data, units]);

  const tUnit = temperatureUnitSymbol(units.temperature);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Weather & Climate Overview"
        subtitle="Real-time meteorological conditions, short-term NWP forecasts, and global monitoring stations powered by Open-Meteo, ECMWF ERA5, NASA POWER, and World Bank CCKP."
        meta={[
          `${selectedLocation.name}, ${selectedLocation.country}`,
          `${selectedLocation.latitude.toFixed(2)}°N, ${selectedLocation.longitude.toFixed(2)}°E`,
          selectedLocation.timezone,
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setActivePage('historical-weather')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-sky-700 hover:bg-sky-800 text-white transition-colors cursor-pointer"
            >
              Open Historical Analysis
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        }
      />

      {loading && <LoadingGrid cards={6} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.forecast.attribution} />

          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <MetricCard
              label="Monitored Locations"
              value={String(data.monitoredLocationsCount)}
              unit="cities"
              detail="Live NWP point network"
            />
            <MetricCard
              label="Current Temperature"
              value={formatNumber(convertTemperature(data.forecast.current.temperature, units.temperature), 1)}
              unit={tUnit}
              detail={`Feels like ${formatNumber(convertTemperature(data.forecast.current.apparentTemperature, units.temperature), 1)}${tUnit}`}
              accentColor="warm"
            />
            <MetricCard
              label="Relative Humidity"
              value={formatNumber(data.forecast.current.relativeHumidity, 0)}
              unit="%"
              detail={`Cloud cover ${formatNumber(data.forecast.current.cloudCover, 0)}%`}
              accentColor="humidity"
            />
            <MetricCard
              label="Wind Speed"
              value={formatNumber(convertWindSpeed(data.forecast.current.windSpeed, units.windSpeed), 1)}
              unit={wUnit}
              detail={`Direction ${degreesToCompass(data.forecast.current.windDirection)} (${formatNumber(data.forecast.current.windDirection, 0)}°)`}
              accentColor="wind"
            />
            <MetricCard
              label="Today Precipitation"
              value={formatNumber(convertPrecipitation(data.forecast.current.todayPrecipitationSum, units.precipitation), 1)}
              unit={pUnit}
              detail={`Current rate ${formatNumber(convertPrecipitation(data.forecast.current.precipitation, units.precipitation), 1)} ${pUnit}`}
              accentColor="precip"
            />
            <MetricCard
              label="Weather Condition"
              value={decodeWmoCode(data.forecast.current.weatherCode).label}
              detail={`Pressure ${formatNumber(data.forecast.current.surfacePressure, 0)} hPa`}
            />
          </div>

          {/* Hourly Forecast Preview & 7-Day Outlook */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <SectionPanel
              className="lg:col-span-7"
              title={`Next 24-Hour Temperature Curve — ${selectedLocation.name}`}
              subtitle="Hourly numerical weather prediction (NWP) forecast estimates"
              actions={
                <button
                  type="button"
                  onClick={() => setActivePage('forecast')}
                  className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Full Forecast <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            >
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={hourly24} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1e293b' : '#e2e8f0'} />
                    <XAxis dataKey="hour" tick={{ fontSize: 11, fill: '#64748b' }} interval={3} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                        borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
                        fontSize: '12px',
                        borderRadius: '6px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="temp"
                      name={`Temperature (${tUnit})`}
                      stroke={CHART_COLORS.temperature}
                      fill={CHART_COLORS.temperature}
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>

            <SectionPanel
              className="lg:col-span-5"
              title="7-Day Forecast Outlook"
              subtitle="Daily high / low temperature & precipitation sum"
            >
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.forecast.daily.slice(0, 7).map((day) => (
                  <div key={day.date} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <WeatherIcon code={day.weatherCode} className="w-4 h-4 shrink-0" />
                      <span className="font-mono text-xs text-slate-600 dark:text-slate-300 w-14 shrink-0">
                        {formatShortDate(day.date)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {decodeWmoCode(day.weatherCode).label}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 font-mono text-xs tabular-nums">
                      <span className="text-sky-700 dark:text-sky-400 w-16 text-right">
                        {formatNumber(convertPrecipitation(day.precipitationSum, units.precipitation), 1)} {pUnit}
                      </span>
                      <span className="w-24 text-right">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(convertTemperature(day.temperatureMax, units.temperature), 0)}°
                        </span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {formatNumber(convertTemperature(day.temperatureMin, units.temperature), 0)}°
                        </span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </SectionPanel>
          </div>

          {/* Global Map Preview & Temperature Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <SectionPanel
              className="lg:col-span-7"
              title="Global Monitoring Network Map"
              subtitle={`Point-sampled live temperature across ${data.globalMap.points.length} major world cities — click any marker to inspect`}
              actions={
                <button
                  type="button"
                  onClick={() => setActivePage('global-map')}
                  className="text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Open Full Map <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            >
              <WeatherMapCanvas
                points={data.globalMap.points}
                layer="temperature"
                units={units}
                theme={theme}
                heightClass="h-[340px]"
                onOpenAnalysis={(pt) => {
                  setSelectedLocation({
                    id: pt.id,
                    name: pt.name,
                    country: pt.country,
                    countryCode: pt.countryCode,
                    latitude: pt.latitude,
                    longitude: pt.longitude,
                    timezone: pt.timezone,
                  });
                  setActivePage('live-weather');
                }}
              />
            </SectionPanel>

            <SectionPanel
              className="lg:col-span-5"
              title="Warmest Monitored Cities Right Now"
              subtitle={`Current point temperatures across the ${data.monitoredLocationsCount}-city network (not a global spatial mean)`}
            >
              <div className="h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={cityDistribution} layout="vertical" margin={{ top: 4, right: 18, left: 16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={theme === 'dark' ? '#1e293b' : '#e2e8f0'} horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} width={86} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
                        borderColor: theme === 'dark' ? '#1e293b' : '#e2e8f0',
                        fontSize: '12px',
                        borderRadius: '6px',
                      }}
                    />
                    <Bar dataKey="temp" name={`Temperature (${tUnit})`} radius={[0, 4, 4, 0]}>
                      {cityDistribution.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={entry.rawC >= 30 ? '#dc2626' : entry.rawC >= 20 ? '#ea580c' : entry.rawC >= 10 ? '#0d9488' : '#0284c7'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>
          </div>

          {/* Quick Climate Research Shortcuts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title: 'Bangladesh Climate Hub',
                desc: 'Live conditions across 9 Bangladeshi cities, monsoon rainfall seasonality, and ERA5 multi-decade anomalies.',
                page: 'bangladesh' as const,
                cta: 'Open Bangladesh Insights',
              },
              {
                title: 'Climate Trends & Anomalies',
                desc: 'Calculate temperature anomalies against 1981–2010 or 1961–1990 baselines, decadal averages, and OLS warming rates.',
                page: 'climate-trends' as const,
                cta: 'Analyze Long-Term Trends',
              },
              {
                title: 'CMIP6 Climate Projections',
                desc: 'Compare HighResMIP climate models (1950–2050) alongside World Bank CCKP SSP1-2.6 through SSP5-8.5 pathways.',
                page: 'climate-projections' as const,
                cta: 'Explore Model Projections',
              },
            ].map((card) => (
              <div
                key={card.title}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{card.title}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{card.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePage(card.page)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400 hover:underline self-start cursor-pointer"
                >
                  {card.cta}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <ScientificNotice title="Scientific Data Separation">
            Current weather values above come from Open-Meteo numerical weather prediction (NWP) analyses. No global surface average is fabricated from city samples; for national area-weighted climatology, visit Country Comparison.
          </ScientificNotice>
        </>
      )}
    </div>
  );
}
