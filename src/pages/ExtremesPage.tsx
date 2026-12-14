import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
import { fetchExtremeWeather } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  formatNumber,
  formatSignedNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS } from '../lib/data/presets';
import type { ExtremeWeatherPayload } from '../types/climate';

export function ExtremesPage() {
  const { selectedLocation, units, theme } = useApp();
  const [startYear, setStartYear] = useState(2000);
  const [endYear, setEndYear] = useState(2025);
  const [hotDayC, setHotDayC] = useState(35);
  const [coldDayC, setColdDayC] = useState(10);
  const [heavyPrecipMm, setHeavyPrecipMm] = useState(50);
  const [dryDayMm, setDryDayMm] = useState(1);

  const [hotInput, setHotInput] = useState('35');
  const [coldInput, setColdInput] = useState('10');
  const [rainInput, setRainInput] = useState('50');

  const [data, setData] = useState<ExtremeWeatherPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Debounce and validate threshold text inputs before recomputing
  useEffect(() => {
    const timer = setTimeout(() => {
      const parsedHot = Number(hotInput);
      if (hotInput.trim() !== '' && Number.isFinite(parsedHot)) {
        const clamped = Math.min(55, Math.max(15, parsedHot));
        setHotDayC((prev) => (prev === clamped ? prev : clamped));
      }
      const parsedCold = Number(coldInput);
      if (coldInput.trim() !== '' && Number.isFinite(parsedCold)) {
        const clamped = Math.min(25, Math.max(-40, parsedCold));
        setColdDayC((prev) => (prev === clamped ? prev : clamped));
      }
      const parsedRain = Number(rainInput);
      if (rainInput.trim() !== '' && Number.isFinite(parsedRain)) {
        const clamped = Math.min(250, Math.max(5, parsedRain));
        setHeavyPrecipMm((prev) => (prev === clamped ? prev : clamped));
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [hotInput, coldInput, rainInput]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchExtremeWeather({
        location: selectedLocation,
        startDate: `${startYear}-01-01`,
        endDate: `${endYear}-12-31`,
        hotDayC,
        coldDayC,
        heavyPrecipMm,
        dryDayMm,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to compute extreme weather indicators');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation, startYear, endYear, hotDayC, coldDayC, heavyPrecipMm, dryDayMm]);

  useEffect(() => {
    load();
  }, [load]);

  const resetDefaults = () => {
    setStartYear(2000);
    setEndYear(2025);
    setHotDayC(35);
    setColdDayC(10);
    setHeavyPrecipMm(50);
    setDryDayMm(1);
    setHotInput('35');
    setColdInput('10');
    setRainInput('50');
  };

  const tUnit = temperatureUnitSymbol(units.temperature);
  const pUnit = precipitationUnitSymbol(units.precipitation);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);

  const exportRows = useMemo(() => {
    if (!data) return [];
    return data.annual.map((a) => ({
      Year: a.year,
      [`Hot Days (>=${hotDayC}C)`]: a.hotDays,
      [`Cold Days (<=${coldDayC}C)`]: a.coldDays,
      [`Heavy Precip Days (>=${heavyPrecipMm}mm)`]: a.heavyPrecipDays,
      [`Max Consecutive Dry Days (<${dryDayMm}mm)`]: a.maxConsecutiveDryDays,
      'Max Consecutive Wet Days': a.maxConsecutiveWetDays,
      [`Annual Max Temp (${tUnit})`]: a.maxTemp !== null ? Number((convertTemperature(a.maxTemp, units.temperature) ?? 0).toFixed(1)) : null,
      [`Annual Min Temp (${tUnit})`]: a.minTemp !== null ? Number((convertTemperature(a.minTemp, units.temperature) ?? 0).toFixed(1)) : null,
      [`Max Daily Precip (${pUnit})`]: a.maxDailyPrecip !== null ? Number((convertPrecipitation(a.maxDailyPrecip, units.precipitation) ?? 0).toFixed(1)) : null,
      [`Max Wind (${wUnit})`]: a.maxWindSpeed !== null ? Number((convertWindSpeed(a.maxWindSpeed, units.windSpeed) ?? 0).toFixed(1)) : null,
    }));
  }, [data, hotDayC, coldDayC, heavyPrecipMm, dryDayMm, units, tUnit, pUnit, wUnit]);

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
        title={`Weather Extremes & Threshold Analysis — ${selectedLocation.name}`}
        subtitle="Compute frequency of threshold-exceedance events, dry/wet spell durations, and reanalysis maxima/minima with user-configurable thresholds."
        meta={[selectedLocation.country, `${startYear}–${endYear}`, 'ERA5 Daily Reanalysis']}
        actions={
          <ExportButtons
            filename={`extremes_${selectedLocation.name.toLowerCase()}_${startYear}_${endYear}`}
            metadata={{
              Location: `${selectedLocation.name}, ${selectedLocation.country}`,
              Period: `${startYear}-${endYear}`,
              'Hot Day Threshold': `>= ${hotDayC} C`,
              'Cold Day Threshold': `<= ${coldDayC} C`,
              'Heavy Precip Threshold': `>= ${heavyPrecipMm} mm`,
              'Dry Day Threshold': `< ${dryDayMm} mm`,
              Source: 'Open-Meteo Historical Weather API (ECMWF ERA5)',
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Year']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* Configurable Threshold Panel */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label htmlFor="ext-start" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Start Year
            </label>
            <select
              id="ext-start"
              value={startYear}
              onChange={(e) => setStartYear(Number(e.target.value))}
              className="h-9 w-full px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              {[1980, 1990, 2000, 2010, 2015].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ext-end" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              End Year
            </label>
            <select
              id="ext-end"
              value={endYear}
              onChange={(e) => setEndYear(Number(e.target.value))}
              className="h-9 w-full px-2 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              {[2020, 2022, 2024, 2025].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ext-hot" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Hot Day (Tmax ≥ °C)
            </label>
            <input
              id="ext-hot"
              type="number"
              min={15}
              max={55}
              value={hotInput}
              onChange={(e) => setHotInput(e.target.value)}
              className="h-9 w-full px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="ext-cold" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Cold Day (Tmin ≤ °C)
            </label>
            <input
              id="ext-cold"
              type="number"
              min={-40}
              max={25}
              value={coldInput}
              onChange={(e) => setColdInput(e.target.value)}
              className="h-9 w-full px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="ext-rain" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Heavy Rain (≥ mm)
            </label>
            <input
              id="ext-rain"
              type="number"
              min={5}
              max={250}
              value={rainInput}
              onChange={(e) => setRainInput(e.target.value)}
              className="h-9 w-full px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetDefaults}
              className="h-9 w-full px-3 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Reset Defaults
            </button>
          </div>
        </div>
      </div>

      {loading && !data && <LoadingGrid cards={6} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* Summary KPI Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            <MetricCard
              label={`Hot Days (≥ ${hotDayC}°C)`}
              value={data.totals.hotDays.toLocaleString()}
              unit="days"
              detail={`Trend: ${formatSignedNumber(data.hotDayTrend.changePerDecade, 1)} d/dec`}
              accentColor="warm"
            />
            <MetricCard
              label={`Cold Days (≤ ${coldDayC}°C)`}
              value={data.totals.coldDays.toLocaleString()}
              unit="days"
              detail={`Across ${startYear}–${endYear}`}
              accentColor="cool"
            />
            <MetricCard
              label={`Heavy Rain (≥ ${heavyPrecipMm}mm)`}
              value={data.totals.heavyPrecipDays.toLocaleString()}
              unit="days"
              detail={`Trend: ${formatSignedNumber(data.heavyPrecipTrend.changePerDecade, 1)} d/dec`}
              accentColor="precip"
            />
            <MetricCard
              label="Longest Dry Spell"
              value={String(data.totals.longestDrySpellDays)}
              unit="days"
              detail={`Consecutive days < ${dryDayMm} mm`}
            />
            <MetricCard
              label="Longest Wet Spell"
              value={String(data.totals.longestWetSpellDays)}
              unit="days"
              detail={`Consecutive days ≥ ${dryDayMm} mm`}
              accentColor="precip"
            />
            <MetricCard
              label="Peak Daily Precip"
              value={formatNumber(convertPrecipitation(data.totals.highestDailyPrecipMm, units.precipitation), 1)}
              unit={pUnit}
              detail={data.totals.highestDailyPrecipDate || '—'}
              accentColor="precip"
            />
          </div>

          <ScientificNotice title="Configurable Thresholds & Reanalysis Scope">
            Threshold counts above (Hot ≥ {hotDayC}°C, Cold ≤ {coldDayC}°C, Heavy Rain ≥ {heavyPrecipMm} mm) are user-defined analytical cutoffs computed on ERA5 daily grid estimates—not official national meteorological warning criteria or single-gauge station records.
          </ScientificNotice>

          {/* Frequency Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionPanel
              title={`Annual Hot & Cold Day Frequency (${startYear}–${endYear})`}
              subtitle={`Days per year with Tmax ≥ ${hotDayC}°C or Tmin ≤ ${coldDayC}°C`}
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.annual} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" d" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="hotDays" name={`Hot Days (≥${hotDayC}°C)`} fill={CHART_COLORS.tempMax} radius={[2, 2, 0, 0]} />
                    <Bar dataKey="coldDays" name={`Cold Days (≤${coldDayC}°C)`} fill={CHART_COLORS.tempMin} radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>

            <SectionPanel
              title={`Heavy Precipitation Days & Dry Spell Length`}
              subtitle={`Heavy rain days (≥ ${heavyPrecipMm} mm) vs longest dry spell per year`}
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.annual} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit=" d" />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar dataKey="heavyPrecipDays" name={`Heavy Rain (≥${heavyPrecipMm}mm)`} fill={CHART_COLORS.precipitation} radius={[2, 2, 0, 0]} />
                    <Bar dataKey="maxConsecutiveDryDays" name="Max Consecutive Dry Days" fill={CHART_COLORS.solar} radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>
          </div>

          {/* Annual Extremes Table */}
          <SectionPanel title="Annual Extreme Indicators Table" subtitle="Modelled ERA5 daily extrema and spell counts by year">
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-white dark:bg-slate-900">
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Year</th>
                    <th className="py-2 px-2 font-medium text-right">Hot Days</th>
                    <th className="py-2 px-2 font-medium text-right">Cold Days</th>
                    <th className="py-2 px-2 font-medium text-right">Heavy Rain</th>
                    <th className="py-2 px-2 font-medium text-right">Max Dry Spell</th>
                    <th className="py-2 px-2 font-medium text-right">Max Temp ({tUnit})</th>
                    <th className="py-2 px-2 font-medium text-right">Min Temp ({tUnit})</th>
                    <th className="py-2 px-2 font-medium text-right">Max Rain ({pUnit})</th>
                    <th className="py-2 pl-2 font-medium text-right">Max Wind ({wUnit})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {data.annual.slice().reverse().map((a) => (
                    <tr key={a.year} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2 pr-3 font-semibold text-slate-900 dark:text-slate-100">{a.year}</td>
                      <td className="py-2 px-2 text-right text-orange-700 dark:text-orange-400">{a.hotDays}</td>
                      <td className="py-2 px-2 text-right text-blue-700 dark:text-blue-400">{a.coldDays}</td>
                      <td className="py-2 px-2 text-right text-sky-700 dark:text-sky-400">{a.heavyPrecipDays}</td>
                      <td className="py-2 px-2 text-right">{a.maxConsecutiveDryDays} d</td>
                      <td className="py-2 px-2 text-right">{formatNumber(convertTemperature(a.maxTemp, units.temperature), 1)}</td>
                      <td className="py-2 px-2 text-right">{formatNumber(convertTemperature(a.minTemp, units.temperature), 1)}</td>
                      <td className="py-2 px-2 text-right">{formatNumber(convertPrecipitation(a.maxDailyPrecip, units.precipitation), 1)}</td>
                      <td className="py-2 pl-2 text-right text-teal-700 dark:text-teal-400">{formatNumber(convertWindSpeed(a.maxWindSpeed, units.windSpeed), 1)}</td>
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
