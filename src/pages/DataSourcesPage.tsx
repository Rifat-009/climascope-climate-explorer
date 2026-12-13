import React, { useCallback, useEffect, useState } from 'react';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { ErrorState, LoadingGrid, PageHeader, SectionPanel } from '../components/ui/Common';
import { fetchSyncStatus } from '../lib/api/client';
import type { DataSourceInfo, SyncLogEntry } from '../types/climate';

export function DataSourcesPage() {
  const [sources, setSources] = useState<DataSourceInfo[]>([]);
  const [logs, setLogs] = useState<SyncLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchSyncStatus();
      setSources(res.sources);
      setLogs(res.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data source metadata');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Data Sources & Scientific Methodology"
        subtitle="Complete provenance registry, licensing, API access conditions, real-time server sync status, and mathematical definitions used across the platform."
        meta={[`${sources.filter((s) => s.configured).length} active sources`, 'Zero-key open scientific APIs + optional credentials']}
        actions={
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Status
          </button>
        }
      />

      {loading && <LoadingGrid cards={4} showChart={false} />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && (
        <>
          {/* Source Registry */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {sources.map((s) => (
              <article
                key={s.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      {s.dataCategory} · {s.requiresApiKey ? (s.configured ? 'Configured (API Key)' : 'Optional (Key Required)') : 'Active (No Key Required)'}
                    </div>
                    <h2 className="mt-1 text-base font-semibold text-slate-900 dark:text-slate-100">{s.name}</h2>
                    <div className="text-xs text-slate-600 dark:text-slate-400">{s.provider}</div>
                  </div>
                  <a
                    href={s.documentationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline shrink-0"
                  >
                    Docs <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <dt className="text-slate-400">Dataset</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{s.datasetName}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">License</dt>
                    <dd className="text-slate-800 dark:text-slate-200">{s.license}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Spatial Resolution</dt>
                    <dd className="font-mono text-slate-700 dark:text-slate-300">{s.spatialResolution}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Temporal Coverage</dt>
                    <dd className="text-slate-700 dark:text-slate-300">{s.temporalCoverage}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-400">Attribution</dt>
                    <dd className="text-slate-700 dark:text-slate-300">{s.attribution}</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-400">Limitations</dt>
                    <dd className="text-slate-600 dark:text-slate-400 leading-relaxed">{s.limitations}</dd>
                  </div>
                  <div className="col-span-2 font-mono text-[11px] text-slate-500">
                    Last Successful Sync: {s.lastSyncAt ? new Date(s.lastSyncAt).toLocaleString() : 'Not yet queried in this session'}
                  </div>
                </dl>
              </article>
            ))}
          </div>

          {/* Scientific Methodology Reference */}
          <SectionPanel
            title="Scientific Distinctions & Calculation Methodology"
            subtitle="Transparent formulas, baseline definitions, quality-control rules, and unit conversions"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">1. Data Categories</h3>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">Current Weather &amp; Forecasts:</strong> Numerical Weather Prediction (NWP) analyses and 1–16 day projections from Open-Meteo (ECMWF, GFS, ICON). Forecasts carry increasing uncertainty beyond 5–7 days.
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">Historical Reanalysis &amp; Assimilation:</strong> Gridded reconstructions (ECMWF ERA5 / ERA5-Land at 9–25 km and NASA POWER MERRA-2/CERES at ~55 km) combining observations with atmospheric physics models. Reanalysis extremes are never labeled as official single-station records.
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">Climate Projections:</strong> CMIP6 HighResMIP multi-model daily simulations (1950–2050) and World Bank CCKP country-level SSP1-2.6 through SSP5-8.5 scenarios (2020–2099). These show statistical climate trajectories under emissions pathways, never guaranteed weather on a specific date.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">2. Core Analytical Formulas</h3>
                <ul className="space-y-2 font-mono text-[11px] bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-md">
                  <li>Mean = Σ(valid values) / N_valid (nulls excluded, 0 mm rain kept)</li>
                  <li>Anomaly(yr) = T_annual(yr) − Mean(T_annual over baseline period)</li>
                  <li>Linear Trend (OLS): slope = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)²</li>
                  <li>Change Per Decade = slope × 10</li>
                  <li>Data Coverage (%) = (Valid Days / Expected Calendar Days) × 100</li>
                  <li>Unit Conversions: °F = °C × 9/5 + 32 · mph = km/h × 0.621371 · m/s = km/h / 3.6 · in = mm / 25.4</li>
                </ul>
                <p>
                  <strong className="text-slate-900 dark:text-slate-100">Quality Control:</strong> Physically impossible values and NASA POWER fill sentinels (-999) are sanitized to <code className="font-mono">null</code> rather than interpolated or fabricated. Years with &lt;75–80% daily coverage are excluded from decadal averages and OLS regression fits.
                </p>
              </div>
            </div>
          </SectionPanel>

          {/* Recent Server Sync Logs */}
          <SectionPanel
            title="Recent API Synchronization Log"
            subtitle="Server-side upstream fetches logged in SQLite (cached hits avoid redundant external API calls)"
          >
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Completed (UTC)</th>
                    <th className="py-2 px-3 font-medium">Source ID</th>
                    <th className="py-2 px-3 font-medium">Endpoint</th>
                    <th className="py-2 px-3 font-medium text-right">Records</th>
                    <th className="py-2 pl-3 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center font-sans text-slate-500">
                        No live upstream API requests logged yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-2 pr-3 text-slate-600 dark:text-slate-400">
                          {(log.completedAt || log.startedAt).slice(0, 19).replace('T', ' ')}
                        </td>
                        <td className="py-2 px-3 text-slate-900 dark:text-slate-100">{log.sourceId}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 truncate max-w-xs">{log.endpoint}</td>
                        <td className="py-2 px-3 text-right">{log.recordsReceived}</td>
                        <td
                          className={`py-2 pl-3 font-semibold ${
                            log.status === 'SUCCESS'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-700 dark:text-rose-400'
                          }`}
                        >
                          {log.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionPanel>
        </>
      )}
    </div>
  );
}
