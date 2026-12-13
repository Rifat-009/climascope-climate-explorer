import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, RefreshCw, Star } from 'lucide-react';
import {
  ErrorState,
  LoadingGrid,
  MetricCard,
  PageHeader,
  SectionPanel,
  SourceBanner,
  WeatherIcon,
} from '../components/ui/Common';
import { useApp } from '../context/AppContext';
import { fetchCurrentWeather } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  decodeWmoCode,
  degreesToCompass,
  formatHourLabel,
  formatNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import type { WeatherForecastPayload } from '../types/climate';

export function LiveWeatherPage() {
  const {
    selectedLocation,
    setSelectedLocation,
    recentLocations,
    savedLocations,
    toggleSavedLocation,
    isLocationSaved,
    setActivePage,
    units,
  } = useApp();

  const [data, setData] = useState<WeatherForecastPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchCurrentWeather(selectedLocation);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load current weather');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation]);

  useEffect(() => {
    load();
  }, [load]);

  const saved = isLocationSaved(selectedLocation);
  const tUnit = temperatureUnitSymbol(units.temperature);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Live Weather — ${selectedLocation.name}`}
        subtitle="Real-time meteorological parameters for the active location. Use the top search bar to switch to any city, country, or coordinate pair globally."
        meta={[
          selectedLocation.country,
          `${selectedLocation.latitude.toFixed(4)}°, ${selectedLocation.longitude.toFixed(4)}°`,
          data?.elevation !== null && data?.elevation !== undefined ? `Elevation ${data.elevation} m` : null,
          data?.timezone || selectedLocation.timezone,
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => toggleSavedLocation(selectedLocation)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                saved
                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${saved ? 'fill-current' : ''}`} />
              {saved ? 'Saved Favorite' : 'Save Location'}
            </button>
            <button
              type="button"
              onClick={load}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => setActivePage('forecast')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
            >
              View 14-Day Forecast <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        }
      />

      {/* Saved & Recent Switcher Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs">
        {savedLocations.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-slate-500 dark:text-slate-400 mr-1">Favorites:</span>
            {savedLocations.map((loc) => (
              <button
                key={loc.id || loc.name}
                type="button"
                onClick={() => setSelectedLocation(loc)}
                className={`px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                  loc.name === selectedLocation.name
                    ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-medium'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {loc.name}
              </button>
            ))}
          </div>
        )}
        {recentLocations.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium text-slate-500 dark:text-slate-400 mr-1">Recent:</span>
            {recentLocations.slice(0, 6).map((loc) => (
              <button
                key={loc.id || `${loc.name}-${loc.latitude}`}
                type="button"
                onClick={() => setSelectedLocation(loc)}
                className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {loc.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && <LoadingGrid cards={8} showChart={false} />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* Hero Current Conditions Readout */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="flex items-center gap-5">
              <div className="w-14 h-14 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                <WeatherIcon code={data.current.weatherCode} className="w-8 h-8" />
              </div>
              <div>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {formatNumber(convertTemperature(data.current.temperature, units.temperature), 1)}
                  </span>
                  <span className="text-lg font-mono text-slate-500">{tUnit}</span>
                </div>
                <div className="mt-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                  {decodeWmoCode(data.current.weatherCode).label} · Feels like{' '}
                  <span className="font-mono">
                    {formatNumber(convertTemperature(data.current.apparentTemperature, units.temperature), 1)}
                    {tUnit}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 pt-4 md:pt-0 md:pl-6 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Today High / Low</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {formatNumber(convertTemperature(data.current.todayTempMax, units.temperature), 1)}° /{' '}
                  {formatNumber(convertTemperature(data.current.todayTempMin, units.temperature), 1)}°
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Sunrise</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {data.current.sunrise ? formatHourLabel(data.current.sunrise) : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Sunset</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {data.current.sunset ? formatHourLabel(data.current.sunset) : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Model Time (Local)</div>
                <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {data.current.time.replace('T', ' ')}
                </div>
              </div>
            </div>
          </div>

          {/* Complete Meteorological Parameter Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Relative Humidity (2m)"
              value={formatNumber(data.current.relativeHumidity, 0)}
              unit="%"
              detail="Moisture saturation at 2m height"
              accentColor="humidity"
            />
            <MetricCard
              label="Wind Speed (10m)"
              value={formatNumber(convertWindSpeed(data.current.windSpeed, units.windSpeed), 1)}
              unit={wUnit}
              detail={`From ${degreesToCompass(data.current.windDirection)} (${formatNumber(data.current.windDirection, 0)}°)`}
              accentColor="wind"
            />
            <MetricCard
              label="Wind Gusts (10m)"
              value={formatNumber(convertWindSpeed(data.current.windGusts, units.windSpeed), 1)}
              unit={wUnit}
              detail="Peak gust in preceding interval"
              accentColor="wind"
            />
            <MetricCard
              label="Surface Pressure"
              value={formatNumber(data.current.surfacePressure, 1)}
              unit="hPa"
              detail="Atmospheric pressure at ground elevation"
            />
            <MetricCard
              label="Precipitation (Current)"
              value={formatNumber(convertPrecipitation(data.current.precipitation, units.precipitation), 2)}
              unit={pUnit}
              detail={`Today cumulative: ${formatNumber(convertPrecipitation(data.current.todayPrecipitationSum, units.precipitation), 1)} ${pUnit}`}
              accentColor="precip"
            />
            <MetricCard
              label="Cloud Cover"
              value={formatNumber(data.current.cloudCover, 0)}
              unit="%"
              detail="Total atmospheric column cloud fraction"
            />
            <MetricCard
              label="Visibility"
              value={data.current.visibility !== null ? formatNumber(data.current.visibility / 1000, 1) : '—'}
              unit="km"
              detail="Hourly horizontal meteorological visibility"
            />
            <MetricCard
              label="UV Index"
              value={formatNumber(data.current.uvIndex, 1)}
              unit="index"
              detail="Clear-sky/cloud-adjusted surface UV"
              accentColor="warm"
            />
          </div>

          {/* Next 12 Hours Table */}
          <SectionPanel
            title="Upcoming 12-Hour Condition Log"
            subtitle={`Local time (${data.timezone})`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Time</th>
                    <th className="py-2.5 px-3 font-medium">Condition</th>
                    <th className="py-2.5 px-3 font-medium text-right">Temp ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Feels ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Humidity</th>
                    <th className="py-2.5 px-3 font-medium text-right">Precip ({pUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Rain Prob</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Wind ({wUnit})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {data.hourly.slice(0, 12).map((h) => (
                    <tr key={h.time} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 pr-4 text-slate-700 dark:text-slate-300">{formatHourLabel(h.time)}</td>
                      <td className="py-2 px-3 font-sans text-slate-700 dark:text-slate-300">
                        {decodeWmoCode(h.weatherCode).label}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {formatNumber(convertTemperature(h.temperature, units.temperature), 1)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                        {formatNumber(convertTemperature(h.apparentTemperature, units.temperature), 1)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                        {formatNumber(h.relativeHumidity, 0)}%
                      </td>
                      <td className="py-2 px-3 text-right text-sky-700 dark:text-sky-400">
                        {formatNumber(convertPrecipitation(h.precipitation, units.precipitation), 2)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                        {formatNumber(h.precipitationProbability, 0)}%
                      </td>
                      <td className="py-2 pl-3 text-right text-teal-700 dark:text-teal-400">
                        {formatNumber(convertWindSpeed(h.windSpeed, units.windSpeed), 1)}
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
