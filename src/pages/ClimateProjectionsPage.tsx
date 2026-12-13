import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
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
import { fetchClimateProjections } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertTemperatureDelta,
  formatNumber,
  formatSignedNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
} from '../lib/calculations/units';
import { CHART_COLORS, CMIP6_MODELS } from '../lib/data/presets';
import type { ClimateProjectionsPayload } from '../types/climate';

type ProjVariable = 'temperature_2m_mean' | 'temperature_2m_max' | 'temperature_2m_min' | 'precipitation_sum';

export function ClimateProjectionsPage() {
  const { selectedLocation, units, theme } = useApp();
  const [selectedModels, setSelectedModels] = useState<string[]>([
    'CMCC_CM2_VHR4',
    'EC_Earth3P_HR',
    'MRI_AGCM3_2_S',
    'MPI_ESM1_2_XR',
  ]);
  const [variable, setVariable] = useState<ProjVariable>('temperature_2m_mean');
  const [referencePeriod, setReferencePeriod] = useState<'1981-2010' | '1961-1990'>('1981-2010');
  const [projectionPeriod, setProjectionPeriod] = useState<'2031-2050' | '2025-2040'>('2031-2050');

  const [data, setData] = useState<ClimateProjectionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [refStart, refEnd] = referencePeriod.split('-').map(Number);
  const [projStart, projEnd] = projectionPeriod.split('-').map(Number);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchClimateProjections({
        location: selectedLocation,
        models: selectedModels,
        variable,
        referenceStartYear: refStart,
        referenceEndYear: refEnd,
        projectionStartYear: projStart,
        projectionEndYear: projEnd,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load climate projections');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation, selectedModels, variable, refStart, refEnd, projStart, projEnd]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleModel = (id: string) => {
    setSelectedModels((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((m) => m !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const isPrecip = variable === 'precipitation_sum';
  const tUnit = temperatureUnitSymbol(units.temperature);
  const pUnit = precipitationUnitSymbol(units.precipitation);
  const activeUnit = isPrecip ? pUnit : tUnit;

  const convertVal = useCallback(
    (v: number | null) => (isPrecip ? convertPrecipitation(v, units.precipitation) : convertTemperature(v, units.temperature)),
    [isPrecip, units]
  );

  const convertDelta = useCallback(
    (v: number | null) => (isPrecip ? convertPrecipitation(v, units.precipitation) : convertTemperatureDelta(v, units.temperature)),
    [isPrecip, units]
  );

  const seriesChartData = useMemo(() => {
    if (!data) return [];
    return data.series.map((row) => {
      const entry: Record<string, number | null> = {
        year: row.year,
        ensembleMean: convertVal(row.ensembleMean),
        ensembleMin: convertVal(row.ensembleMin),
        ensembleMax: convertVal(row.ensembleMax),
      };
      for (const m of data.models) {
        entry[m] = convertVal(row.values[m] ?? null);
      }
      return entry;
    });
  }, [data, convertVal]);

  const modelDeltaRows = useMemo(() => {
    if (!data) return [];
    return data.models.map((m) => ({
      model: m.replace(/_/g, '-'),
      reference: convertVal(data.referenceMeansByModel[m] ?? null),
      projected: convertVal(data.projectionMeansByModel[m] ?? null),
      delta: convertDelta(data.deltaByModel[m] ?? null),
    }));
  }, [data, convertVal, convertDelta]);

  const ensembleDeltaRange = useMemo(() => {
    const valid = modelDeltaRows.map((r) => r.delta).filter((v): v is number => v !== null);
    if (valid.length === 0) return { mean: null, min: null, max: null };
    return {
      mean: valid.reduce((a, b) => a + b, 0) / valid.length,
      min: Math.min(...valid),
      max: Math.max(...valid),
    };
  }, [modelDeltaRows]);

  const wbScenarioChart = useMemo(() => {
    if (!data?.wbScenarios) return [];
    return data.wbScenarios.windows.map((w) => ({
      period: w.period,
      ssp126: convertVal(w.ssp126),
      ssp245: convertVal(w.ssp245),
      ssp370: convertVal(w.ssp370),
      ssp585: convertVal(w.ssp585),
    }));
  }, [data, convertVal]);

  const exportRows = useMemo(
    () =>
      seriesChartData.map((row) => {
        const out: Record<string, string | number | null> = { Year: row.year };
        for (const m of data?.models ?? []) {
          out[`${m} (${activeUnit})`] = row[m] !== null && row[m] !== undefined ? Number(row[m]!.toFixed(2)) : null;
        }
        out[`Ensemble Mean (${activeUnit})`] = row.ensembleMean !== null ? Number(row.ensembleMean.toFixed(2)) : null;
        return out;
      }),
    [seriesChartData, data, activeUnit]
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
        title={`Climate Model Projections — ${selectedLocation.name}`}
        subtitle="Compare CMIP6 HighResMIP global climate models (1950–2050) for local coordinates alongside World Bank CCKP country-level SSP1-2.6 through SSP5-8.5 scenarios."
        meta={[
          selectedLocation.country,
          `Reference: ${referencePeriod}`,
          `Projection: ${projectionPeriod}`,
          `${selectedModels.length} models active`,
        ]}
        actions={
          <ExportButtons
            filename={`cmip6_projections_${selectedLocation.name.toLowerCase()}_${variable}`}
            metadata={{
              Location: `${selectedLocation.name}, ${selectedLocation.country}`,
              Models: selectedModels.join(', '),
              Variable: variable,
              'Reference Period': referencePeriod,
              'Projection Period': projectionPeriod,
              'Data Category': 'Climate Projection (CMIP6 HighResMIP Model Output)',
              Source: 'Open-Meteo Climate API (CC BY 4.0)',
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Year']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      <ScientificNotice title="Important Scientific Distinction — Model Projections">
        Climate projections represent simulated long-term statistical shifts under assumed radiative forcing scenarios—they are NOT daily weather forecasts and cannot predict exact weather on a specific future date. Individual GCMs vary due to structural physics and internal climate variability.
      </ScientificNotice>

      {/* Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="proj-var" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Climate Variable
            </label>
            <select
              id="proj-var"
              value={variable}
              onChange={(e) => setVariable(e.target.value as ProjVariable)}
              className="h-9 w-full px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="temperature_2m_mean">Projected Mean 2m Temperature</option>
              <option value="temperature_2m_max">Projected Maximum 2m Temperature</option>
              <option value="temperature_2m_min">Projected Minimum 2m Temperature</option>
              <option value="precipitation_sum">Projected Annual Precipitation</option>
            </select>
          </div>
          <div>
            <label htmlFor="proj-ref" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Historical Reference Window
            </label>
            <select
              id="proj-ref"
              value={referencePeriod}
              onChange={(e) => setReferencePeriod(e.target.value as '1981-2010' | '1961-1990')}
              className="h-9 w-full px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="1981-2010">1981–2010</option>
              <option value="1961-1990">1961–1990</option>
            </select>
          </div>
          <div>
            <label htmlFor="proj-win" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Future Projection Window
            </label>
            <select
              id="proj-win"
              value={projectionPeriod}
              onChange={(e) => setProjectionPeriod(e.target.value as '2031-2050' | '2025-2040')}
              className="h-9 w-full px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="2031-2050">2031–2050 (Mid-Century)</option>
              <option value="2025-2040">2025–2040 (Near-Term)</option>
            </select>
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">CMIP6 HighResMIP Models (toggle to compare):</div>
          <div className="flex flex-wrap gap-1.5">
            {CMIP6_MODELS.map((m) => {
              const active = selectedModels.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleModel(m.id)}
                  className={`px-2.5 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-medium'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {loading && <LoadingGrid cards={4} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          {/* Ensemble Summary KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label="Multi-Model Mean Change"
              value={formatSignedNumber(ensembleDeltaRange.mean, isPrecip ? 0 : 2)}
              unit={activeUnit}
              detail={`${projectionPeriod} vs ${referencePeriod}`}
              accentColor={isPrecip ? 'precip' : 'warm'}
            />
            <MetricCard
              label="Model Spread (Min to Max Δ)"
              value={
                ensembleDeltaRange.min !== null && ensembleDeltaRange.max !== null
                  ? `${formatSignedNumber(ensembleDeltaRange.min, isPrecip ? 0 : 2)} to ${formatSignedNumber(ensembleDeltaRange.max, isPrecip ? 0 : 2)}`
                  : '—'
              }
              unit={activeUnit}
              detail={`Across ${data.models.length} CMIP6 models`}
            />
            <MetricCard
              label="Forcing Scenario"
              value="HighResMIP"
              detail="Aligned with SSP5-8.5 post-2015"
            />
            <MetricCard
              label="Downscaled Resolution"
              value="10 km"
              detail="Bias-corrected from 20–50 km GCMs"
            />
          </div>

          {/* Multi-Model Trajectory Chart */}
          <SectionPanel
            title="Historical Simulation vs Projected Model Trajectories (1950–2050)"
            subtitle={`Shaded window highlights the ${projectionPeriod} projection horizon · Solid dark line shows multi-model ensemble mean`}
          >
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={seriesChartData} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                  <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={isPrecip ? ` ${pUnit}` : tUnit} domain={['auto', 'auto']} />
                  <Tooltip contentStyle={tooltipStyle} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <ReferenceArea x1={projStart} x2={projEnd} fill="#0284c7" fillOpacity={0.07} />
                  {data.models.map((m, idx) => (
                    <Line
                      key={m}
                      type="monotone"
                      dataKey={m}
                      name={m.replace(/_/g, '-')}
                      stroke={CHART_COLORS.seriesPalette[idx % CHART_COLORS.seriesPalette.length]}
                      strokeWidth={1.3}
                      strokeOpacity={0.75}
                      dot={false}
                    />
                  ))}
                  <Line
                    type="monotone"
                    dataKey="ensembleMean"
                    name="Ensemble Mean"
                    stroke={theme === 'dark' ? '#f8fafc' : '#0f172a'}
                    strokeWidth={2.6}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionPanel>

          {/* Model Comparison Table & World Bank Multi-Scenario Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <SectionPanel
              className="lg:col-span-6"
              title="Model-by-Model Projected Change"
              subtitle={`Mean during ${projectionPeriod} compared with ${referencePeriod} simulation baseline`}
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 pr-3 font-medium">CMIP6 Model</th>
                      <th className="py-2 px-3 font-medium text-right">{referencePeriod}</th>
                      <th className="py-2 px-3 font-medium text-right">{projectionPeriod}</th>
                      <th className="py-2 pl-3 font-medium text-right">Projected Δ ({activeUnit})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                    {modelDeltaRows.map((row) => (
                      <tr key={row.model}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-slate-100">{row.model}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(row.reference, isPrecip ? 0 : 2)}</td>
                        <td className="py-2.5 px-3 text-right">{formatNumber(row.projected, isPrecip ? 0 : 2)}</td>
                        <td
                          className={`py-2.5 pl-3 text-right font-semibold ${
                            (row.delta ?? 0) >= 0 ? 'text-orange-700 dark:text-orange-400' : 'text-blue-700 dark:text-blue-400'
                          }`}
                        >
                          {formatSignedNumber(row.delta, isPrecip ? 0 : 2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionPanel>

            <SectionPanel
              className="lg:col-span-6"
              title={
                data.wbScenarios
                  ? `National SSP Scenarios — ${data.wbScenarios.countryName}`
                  : 'World Bank Multi-Scenario Pathways'
              }
              subtitle={
                data.wbScenarios
                  ? `World Bank CCKP 0.25° national CMIP6 ensemble median (SSP1-2.6 to SSP5-8.5, 2020–2099)`
                  : 'Select a city in a supported country to view national SSP1-2.6 to SSP5-8.5 pathways'
              }
            >
              {data.wbScenarios && wbScenarioChart.length > 0 ? (
                <>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={wbScenarioChart} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
                        <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748b' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} unit={isPrecip ? ` ${pUnit}` : tUnit} domain={['auto', 'auto']} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="ssp126" name="SSP1-2.6 (Low)" fill="#0d9488" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="ssp245" name="SSP2-4.5 (Mid)" fill="#0284c7" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="ssp370" name="SSP3-7.0 (High)" fill="#d97706" radius={[2, 2, 0, 0]} />
                        <Bar dataKey="ssp585" name="SSP5-8.5 (Very High)" fill="#dc2626" radius={[2, 2, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                    Note: World Bank CCKP values represent country-wide spatial averages for {data.wbScenarios.countryName}, distinct from the single-point coordinates of {selectedLocation.name}.
                  </div>
                </>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  World Bank CCKP national scenario comparison is displayed when the selected city maps to a supported ISO3 country code (e.g., Bangladesh, India, USA, UK, Germany, Japan, Australia).
                </div>
              )}
            </SectionPanel>
          </div>
        </>
      )}
    </div>
  );
}
