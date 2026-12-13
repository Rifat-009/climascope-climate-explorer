import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Loader2 } from 'lucide-react';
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
import { fetchAnalyticalInsights, fetchClimateBriefing } from '../lib/api/client';
import { calculateMean, isValidNumber } from '../lib/calculations/analytics';
import type { AnalyticalInsight, ClimateBriefingPayload, ClimateTrendsPayload } from '../types/climate';

export function InsightsPage() {
  const { selectedLocation } = useApp();
  const [startYear, setStartYear] = useState(1981);
  const [endYear, setEndYear] = useState(2025);
  const [baselineStart, setBaselineStart] = useState(1981);
  const [baselineEnd, setBaselineEnd] = useState(2010);
  const [data, setData] = useState<{ insights: AnalyticalInsight[]; trends: ClimateTrendsPayload } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [briefing, setBriefing] = useState<ClimateBriefingPayload | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setBriefing(null);
    setBriefingError(null);
    try {
      const res = await fetchAnalyticalInsights({
        location: selectedLocation,
        startYear,
        endYear,
        baselineStartYear: baselineStart,
        baselineEndYear: baselineEnd,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate analytical insights');
    } finally {
      setLoading(false);
    }
  }, [selectedLocation, startYear, endYear, baselineStart, baselineEnd]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerateBriefing = async () => {
    if (!data) return;
    setBriefingLoading(true);
    setBriefingError(null);
    try {
      const { trends } = data;
      const climoTemp = trends.climatology.filter((c) => isValidNumber(c.tempMean));
      const warmest = climoTemp.length > 0
        ? climoTemp.reduce((a, b) => ((b.tempMean ?? -999) > (a.tempMean ?? -999) ? b : a)).monthLabel
        : undefined;
      const climoPrecip = trends.climatology.filter((c) => isValidNumber(c.precipitationMean));
      const wettest = climoPrecip.length > 0
        ? climoPrecip.reduce((a, b) => ((b.precipitationMean ?? -1) > (a.precipitationMean ?? -1) ? b : a)).monthLabel
        : undefined;

      const validAnnual = trends.annual.filter((a) => a.coveragePct >= 75 && isValidNumber(a.tempMean));
      const recent5Mean = validAnnual.length >= 5 ? calculateMean(validAnnual.slice(-5).map((r) => r.tempMean)) : null;
      const recent5YearAnomalyC =
        recent5Mean !== null && trends.baselineTempMean !== null
          ? Math.round((recent5Mean - trends.baselineTempMean) * 100) / 100
          : null;

      const res = await fetchClimateBriefing({
        locationName: selectedLocation.name,
        country: selectedLocation.country,
        latitude: selectedLocation.latitude,
        longitude: selectedLocation.longitude,
        startYear: trends.startYear,
        endYear: trends.endYear,
        baselinePeriod: `${trends.baselineStartYear}-${trends.baselineEndYear}`,
        baselineTempMeanC: trends.baselineTempMean,
        baselinePrecipMeanMm: trends.baselinePrecipMean,
        tempChangePerDecadeC: trends.tempTrend.changePerDecade,
        tempTrendRSquared: trends.tempTrend.rSquared,
        precipChangePerDecadeMm: trends.precipTrend.changePerDecade,
        sampleYears: trends.tempTrend.sampleCount,
        overallCoveragePct: trends.overallCoveragePct,
        warmestMonth: warmest,
        wettestMonth: wettest,
        recent5YearAnomalyC,
        sourceName: trends.attribution.sourceName,
      });
      setBriefing(res);
    } catch (err) {
      setBriefingError(err instanceof Error ? err.message : 'Unable to generate analytical briefing');
    } finally {
      setBriefingLoading(false);
    }
  };

  const exportRows = useMemo(() => {
    if (!data) return [];
    return data.insights.map((ins) => ({
      Title: ins.title,
      Category: ins.category,
      Metric: ins.metricValue,
      Finding: ins.finding,
      Location: ins.location,
      Variable: ins.variable,
      'Time Period': ins.timePeriod,
      'Sample Size': ins.sampleSize,
      Source: ins.source,
      'Calculation Method': ins.calculationMethod,
    }));
  }, [data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Analytical Climate Insights — ${selectedLocation.name}`}
        subtitle="Deterministic, auditable statistical findings calculated directly from verified ERA5 historical records, with an optional plain-language scientific briefing grounded strictly in the calculated metrics."
        meta={[selectedLocation.country, `Period: ${startYear}–${endYear}`, `Baseline: ${baselineStart}–${baselineEnd}`]}
        actions={
          <ExportButtons
            filename={`climate_insights_${selectedLocation.name.toLowerCase()}_${startYear}_${endYear}`}
            metadata={{
              Location: `${selectedLocation.name}, ${selectedLocation.country}`,
              Period: `${startYear}-${endYear}`,
              Baseline: `${baselineStart}-${baselineEnd}`,
              Source: 'Open-Meteo Historical Weather API (ECMWF ERA5)',
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Title']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* Period Selector */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label htmlFor="ins-start" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Start Year
            </label>
            <select
              id="ins-start"
              value={startYear}
              onChange={(e) => setStartYear(Number(e.target.value))}
              className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              {[1961, 1970, 1981, 1991, 2000].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ins-end" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              End Year
            </label>
            <select
              id="ins-end"
              value={endYear}
              onChange={(e) => setEndYear(Number(e.target.value))}
              className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              {[2020, 2022, 2024, 2025].map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ins-base" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              Baseline Reference
            </label>
            <select
              id="ins-base"
              value={`${baselineStart}-${baselineEnd}`}
              onChange={(e) => {
                const [s, en] = e.target.value.split('-').map(Number);
                setBaselineStart(s);
                setBaselineEnd(en);
              }}
              className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            >
              <option value="1981-2010">1981–2010</option>
              <option value="1961-1990">1961–1990</option>
              <option value="1991-2020">1991–2020</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          disabled={loading || !data || briefingLoading}
          onClick={handleGenerateBriefing}
          className="inline-flex items-center gap-2 h-9 px-4 text-xs font-medium rounded-md bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {briefingLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
          {briefingLoading ? 'Synthesizing Briefing…' : briefing ? 'Refresh Analytical Briefing' : 'Generate Analytical Briefing'}
        </button>
      </div>

      {loading && <LoadingGrid cards={6} showChart={false} />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.trends.attribution} />

          {/* Optional Grounded Gemini Analytical Briefing */}
          {briefingError && (
            <ErrorState title="Briefing Unavailable" message={briefingError} onRetry={handleGenerateBriefing} />
          )}

          {briefing && (
            <SectionPanel
              title={`Plain-Language Climate Briefing — ${selectedLocation.name}`}
              subtitle={`Generated from the verified ${startYear}–${endYear} ERA5 calculations below (${briefing.cacheStatus === 'CACHE_HIT' ? 'Cached' : 'Live'})`}
            >
              <div className="space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <p className="text-slate-900 dark:text-slate-100 font-medium">{briefing.summary}</p>
                {briefing.keyTakeaways.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1.5 text-xs sm:text-sm">
                    {briefing.keyTakeaways.map((pt, i) => (
                      <li key={i}>{pt}</li>
                    ))}
                  </ul>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Regional Context</div>
                    <p className="text-slate-600 dark:text-slate-400">{briefing.regionalContext}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Methodological Caveats</div>
                    <p className="text-slate-600 dark:text-slate-400">{briefing.scientificCaveats}</p>
                  </div>
                </div>
              </div>
            </SectionPanel>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {data.insights.map((ins) => (
              <article
                key={ins.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-sky-700 dark:text-sky-400">{ins.category}</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">{ins.metricValue}</span>
                  </div>
                  <h2 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {ins.title}
                  </h2>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {ins.finding}
                  </p>
                </div>

                <dl className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                  <div>
                    <dt className="text-slate-400">Location &amp; Variable</dt>
                    <dd className="text-slate-700 dark:text-slate-300">{ins.location} · {ins.variable}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Period &amp; Sample</dt>
                    <dd className="font-mono text-slate-700 dark:text-slate-300">{ins.timePeriod} ({ins.sampleSize})</dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-slate-400">Method &amp; Source</dt>
                    <dd className="text-slate-600 dark:text-slate-400">
                      {ins.calculationMethod} Source: {ins.source}.
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>

          <ScientificNotice title="Auditability Guarantee">
            Every analytical metric card above is computed deterministically from retrieved ERA5 reanalysis records. When requested, the optional plain-language briefing strictly summarizes those already-calculated values without fabricating measurements or projections.
          </ScientificNotice>
        </>
      )}
    </div>
  );
}
