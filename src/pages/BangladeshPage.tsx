import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { WeatherMapCanvas } from '../components/maps/WeatherMapCanvas';
import {
  ErrorState,
  ExportButtons,
  LoadingGrid,
  MetricCard,
  PageHeader,
  ScientificNotice,
  SectionPanel,
  SourceBanner,
  WeatherIcon,
} from '../components/ui/Common';
import { useApp } from '../context/AppContext';
import { fetchBangladeshOverview } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertTemperatureDelta,
  convertWindSpeed,
  decodeWmoCode,
  formatNumber,
  formatSignedNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import { BANGLADESH_CITIES, CHART_COLORS } from '../lib/data/presets';
import type { ClimateTrendsPayload, GlobalMapPoint, LocationInfo, SourceAttribution } from '../types/climate';

export function BangladeshPage() {
  const { setSelectedLocation, setActivePage, units, theme } = useApp();
  const [selectedCityId, setSelectedCityId] = useState<string>('dhaka-bd');
  const [data, setData] = useState<{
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
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBangladeshOverview(selectedCityId);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Bangladesh climate insights');
    } finally {
      setLoading(false);
    }
  }, [selectedCityId]);

  useEffect(() => {
    load();
  }, [load]);

  const tUnit = temperatureUnitSymbol(units.temperature);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  const seasonalData = useMemo(() => {
    if (!data) return [];
    return data.cityTrends.climatology.map((c) => ({
      month: c.monthLabel,
      tempMean: convertTemperature(c.tempMean, units.temperature),
      precipMean: convertPrecipitation(c.precipitationMean, units.precipitation),
    }));
  }, [data, units]);

  const anomalySeries = useMemo(() => {
    if (!data) return [];
    return data.cityTrends.annual
      .filter((a) => a.coveragePct >= 75)
      .map((a) => ({
        year: a.year,
        anomaly: convertTemperatureDelta(a.tempAnomaly, units.temperature),
        rawAnomaly: a.tempAnomaly,
        precip: convertPrecipitation(a.precipitationSum, units.precipitation),
      }));
  }, [data, units]);

  const exportRows = useMemo(() => {
    if (!data) return [];
    return data.liveCities.map((c) => ({
      City: c.name,
      Division: c.region,
      Latitude: c.latitude,
      Longitude: c.longitude,
      [`Temperature (${tUnit})`]: Number((convertTemperature(c.temperature, units.temperature) ?? 0).toFixed(1)),
      'Humidity (%)': c.relativeHumidity,
      [`Precipitation (${pUnit})`]: Number((convertPrecipitation(c.precipitation, units.precipitation) ?? 0).toFixed(2)),
      [`Wind Speed (${wUnit})`]: Number((convertWindSpeed(c.windSpeed, units.windSpeed) ?? 0).toFixed(1)),
      Condition: decodeWmoCode(c.weatherCode).label,
      'Local Time': c.time,
    }));
  }, [data, units, tUnit, pUnit, wUnit]);

  const openCityIn = (page: 'historical-weather' | 'climate-projections' | 'forecast') => {
    if (!data) return;
    setSelectedLocation(data.selectedCity);
    setActivePage(page);
  };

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
        title="Bangladesh Weather & Climate Insights"
        subtitle="Dedicated regional environmental intelligence for 9 major Bangladeshi cities — combining live conditions, monsoon climatology, ERA5 multi-decade city trends, and national World Bank CCKP benchmarks."
        meta={['9 Monitored Divisions & Coastal Hubs', 'Open-Meteo NWP + ERA5 + World Bank CCKP']}
        actions={
          <ExportButtons
            filename={`bangladesh_weather_cities`}
            metadata={{
              Region: 'Bangladesh (9 Major Cities)',
              Source: 'Open-Meteo Forecast API & ECMWF ERA5',
              'Data Category': 'City-Level Current Weather Snapshot',
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['City']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* City Selector Strip */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {BANGLADESH_CITIES.map((city) => {
            const active = selectedCityId === city.id;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => setSelectedCityId(city.id ?? 'dhaka-bd')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'border-sky-600 bg-sky-700 text-white'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>
        {data && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openCityIn('climate-projections')}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
            >
              {data.selectedCity.name} CMIP6 Projections <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {loading && <LoadingGrid cards={4} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.cityTrends.attribution} />

          {/* City-Level vs National-Level KPIs (Clearly Separated) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label={`${data.selectedCity.name} Trend (City ERA5)`}
              value={formatSignedNumber(convertTemperatureDelta(data.cityTrends.tempTrend.changePerDecade, units.temperature), 2)}
              unit={`${tUnit}/dec`}
              detail={`1981–2025 · R² = ${formatNumber(data.cityTrends.tempTrend.rSquared, 2)}`}
              accentColor="warm"
            />
            <MetricCard
              label={`${data.selectedCity.name} Baseline Precip`}
              value={formatNumber(convertPrecipitation(data.cityTrends.baselinePrecipMean, units.precipitation), 0)}
              unit={`${pUnit}/yr`}
              detail="1981–2010 local grid mean"
              accentColor="precip"
            />
            <MetricCard
              label="Bangladesh National Mean (BGD)"
              value={formatNumber(convertTemperature(data.nationalBgd?.meanTemperature, units.temperature), 2)}
              unit={tUnit}
              detail="World Bank CCKP 1980–2022 national average"
            />
            <MetricCard
              label="Bangladesh National Trend (BGD)"
              value={formatSignedNumber(convertTemperatureDelta(data.nationalBgd?.tempChangePerDecade, units.temperature), 2)}
              unit={`${tUnit}/dec`}
              detail={`National annual precip: ${formatNumber(convertPrecipitation(data.nationalBgd?.annualPrecipitation, units.precipitation), 0)} ${pUnit}/yr`}
              accentColor="warm"
            />
          </div>

          <ScientificNotice title="City vs National Spatial Scope">
            Local metrics for {data.selectedCity.name} reflect its ~9–25 km ERA5 grid cell ({data.selectedCity.latitude.toFixed(2)}°N, {data.selectedCity.longitude.toFixed(2)}°E), whereas Bangladesh National (BGD) metrics reflect World Bank CCKP country-wide area-weighted averages across all national territory.
          </ScientificNotice>

          {/* Bangladesh Interactive Map + Live 9-City Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <SectionPanel
              className="lg:col-span-5"
              title="Bangladesh Live Station Map"
              subtitle="Click any city marker to update regional climate analysis"
            >
              <WeatherMapCanvas
                points={data.liveCities}
                layer="temperature"
                units={units}
                theme={theme}
                selectedPointId={selectedCityId}
                onSelectPoint={(pt) => setSelectedCityId(pt.id)}
                heightClass="h-[370px]"
                center={[23.7, 90.35]}
                zoom={6}
              />
            </SectionPanel>

            <SectionPanel
              className="lg:col-span-7"
              title="Live Conditions Across 9 Bangladeshi Cities"
              subtitle={`Latest NWP snapshot (${data.liveAttribution.fetchedAt.slice(0, 16).replace('T', ' ')} UTC)`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">City</th>
                      <th className="py-2 px-2 font-medium">Condition</th>
                      <th className="py-2 px-2 font-medium text-right">Temp ({tUnit})</th>
                      <th className="py-2 px-2 font-medium text-right">Humidity</th>
                      <th className="py-2 px-2 font-medium text-right">Precip ({pUnit})</th>
                      <th className="py-2 pl-2 font-medium text-right">Wind ({wUnit})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {data.liveCities.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => setSelectedCityId(c.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedCityId === c.id
                            ? 'bg-sky-50/80 dark:bg-sky-950/50'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-sans font-medium text-slate-900 dark:text-slate-100">
                          {c.name}
                        </td>
                        <td className="py-2.5 px-2 font-sans text-slate-600 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1.5">
                            <WeatherIcon code={c.weatherCode} className="w-3.5 h-3.5" />
                            {decodeWmoCode(c.weatherCode).label}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(convertTemperature(c.temperature, units.temperature), 1)}
                        </td>
                        <td className="py-2.5 px-2 text-right text-indigo-700 dark:text-indigo-400">
                          {formatNumber(c.relativeHumidity, 0)}%
                        </td>
                        <td className="py-2.5 px-2 text-right text-sky-700 dark:text-sky-400">
                          {formatNumber(convertPrecipitation(c.precipitation, units.precipitation), 1)}
                        </td>
                        <td className="py-2.5 pl-2 text-right text-teal-700 dark:text-teal-400">
                          {formatNumber(convertWindSpeed(c.windSpeed, units.windSpeed), 1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionPanel>
          </div>

          {/* Seasonal Monsoon Profile & Multi-Decade Anomaly */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <SectionPanel
              title={`${data.selectedCity.name} — Seasonal Monsoon Profile (1981–2025)`}
              subtitle="Monthly average rainfall and air temperature illustrating pre-monsoon, monsoon (Jun–Sep), and dry winter regimes"
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={seasonalData} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis yAxisId="temp" tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <YAxis yAxisId="precip" orientation="right" tick={{ fontSize: 11, fill: '#64748b' }} unit={` ${pUnit}`} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar yAxisId="precip" dataKey="precipMean" name={`Mean Monthly Rain (${pUnit})`} fill={CHART_COLORS.precipitation} fillOpacity={0.4} radius={[3, 3, 0, 0]} />
                    <Line yAxisId="temp" type="monotone" dataKey="tempMean" name={`Mean Temp (${tUnit})`} stroke={CHART_COLORS.temperature} strokeWidth={2.2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>

            <SectionPanel
              title={`${data.selectedCity.name} — Annual Temperature Anomalies (vs 1981–2010)`}
              subtitle={`ERA5 annual departures from local baseline (${formatNumber(convertTemperature(data.cityTrends.baselineTempMean, units.temperature), 2)}${tUnit})`}
            >
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={anomalySeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                    <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={tUnit} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <ReferenceLine y={0} stroke="#64748b" />
                    <Bar dataKey="anomaly" name={`Anomaly (${tUnit})`} radius={[2, 2, 0, 0]}>
                      {anomalySeries.map((r) => (
                        <Cell
                          key={r.year}
                          fill={(r.rawAnomaly ?? 0) >= 0 ? CHART_COLORS.anomalyWarm : CHART_COLORS.anomalyCool}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </SectionPanel>
          </div>
        </>
      )}
    </div>
  );
}
