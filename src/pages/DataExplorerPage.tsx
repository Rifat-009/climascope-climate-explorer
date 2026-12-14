import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import {
  ErrorState,
  ExportButtons,
  LoadingGrid,
  PageHeader,
  SectionPanel,
} from '../components/ui/Common';
import { fetchExplorerRecords } from '../lib/api/client';
import type { DataExplorerRecord } from '../types/climate';

export function DataExplorerPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('all');
  const [variable, setVariable] = useState('all');
  const [source, setSource] = useState('all');
  const [classification, setClassification] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sortBy, setSortBy] = useState('dateTime');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const [selectedRecord, setSelectedRecord] = useState<DataExplorerRecord | null>(null);
  const [data, setData] = useState<{
    rows: DataExplorerRecord[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
    facets: {
      countries: string[];
      variables: string[];
      sources: string[];
      classifications: string[];
    };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchExplorerRecords({
        search: search.trim() || undefined,
        country,
        variable,
        source,
        classification,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        sortBy,
        sortDir,
        page,
        pageSize,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load explorer records');
    } finally {
      setLoading(false);
    }
  }, [search, country, variable, source, classification, startDate, endDate, sortBy, sortDir, page]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('desc');
    }
    setPage(1);
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearch('');
    setCountry('all');
    setVariable('all');
    setSource('all');
    setClassification('all');
    setStartDate('');
    setEndDate('');
    setSortBy('dateTime');
    setSortDir('desc');
    setPage(1);
  };

  const exportRows = useMemo(() => {
    if (!data) return [];
    return data.rows.map((r) => ({
      Location: r.locationName,
      Country: r.country,
      Latitude: r.latitude,
      Longitude: r.longitude,
      'Date/Time': r.dateTime,
      Variable: r.variable,
      Value: r.value,
      Unit: r.unit,
      Source: r.source,
      'Dataset Type': r.datasetType,
      Classification: r.classification,
      'Collected At (UTC)': r.collectedAt,
    }));
  }, [data]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weather & Climate Data Explorer"
        subtitle="Inspect normalized meteorological and climate records collected from your active API queries. Filter, sort, inspect record provenance, and export."
        meta={[
          data ? `${data.total.toLocaleString()} indexed records` : 'Loading repository…',
          'Normalized Analytical Store',
        ]}
        actions={
          <ExportButtons
            filename={`data_explorer_page_${page}`}
            metadata={{
              Filter: search || 'None',
              Country: country,
              Variable: variable,
              Source: source,
              Classification: classification,
              'Page Exported': `${page} of ${data?.totalPages ?? 1}`,
            }}
            columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['Location']}
            rows={exportRows}
            disabled={loading}
          />
        }
      />

      {/* Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Filter location, country, variable…"
              aria-label="Filter explorer records"
              className="w-full h-9 pl-9 pr-3 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
            />
          </div>

          <select
            aria-label="Filter by country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="all">All Countries</option>
            {data?.facets.countries.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <select
            aria-label="Filter by variable"
            value={variable}
            onChange={(e) => {
              setVariable(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 text-xs font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="all">All Variables</option>
            {data?.facets.variables.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>

          <select
            aria-label="Filter by source"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="all">All Sources</option>
            {data?.facets.sources.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            aria-label="Filter by data category"
            value={classification}
            onChange={(e) => {
              setClassification(e.target.value);
              setPage(1);
            }}
            className="h-9 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
          >
            <option value="all">All Categories</option>
            {data?.facets.classifications.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="exp-start" className="text-slate-500">From:</label>
            <input
              id="exp-start"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            />
            <label htmlFor="exp-end" className="text-slate-500">To:</label>
            <input
              id="exp-end"
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setPage(1);
              }}
              className="h-8 px-2 font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded"
            />
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        </div>
      </div>

      {loading && !data && <LoadingGrid cards={4} showChart={false} />}
      {!loading && error && <ErrorState message={error} onRetry={load} />}

      {!error && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <SectionPanel
            className={selectedRecord ? 'lg:col-span-8' : 'lg:col-span-12'}
            title="Normalized Records"
            subtitle={`Showing ${data.rows.length} of ${data.total.toLocaleString()} matching records · Click any row to inspect metadata`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    {(
                      [
                        ['locationName', 'Location'],
                        ['dateTime', 'Date / Time'],
                        ['variable', 'Variable'],
                        ['value', 'Value'],
                        ['source', 'Source'],
                        ['classification', 'Category'],
                      ] as const
                    ).map(([col, label]) => (
                      <th key={col} className="py-2.5 px-2.5 font-medium">
                        <button
                          type="button"
                          onClick={() => handleSort(col)}
                          className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          {label}
                          <ArrowUpDown className="w-3 h-3 opacity-60" />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center font-sans text-slate-500">
                        No records match your current filters. Try resetting filters or exploring Historical Weather to ingest additional series.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => setSelectedRecord(r)}
                        className={`cursor-pointer transition-colors ${
                          selectedRecord?.id === r.id
                            ? 'bg-sky-50/80 dark:bg-sky-950/50'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2 px-2.5 font-sans font-medium text-slate-900 dark:text-slate-100">
                          {r.locationName}, <span className="text-slate-500 font-normal">{r.country}</span>
                        </td>
                        <td className="py-2 px-2.5 text-slate-600 dark:text-slate-400">{r.dateTime.replace('T', ' ')}</td>
                        <td className="py-2 px-2.5 text-slate-800 dark:text-slate-200">{r.variable}</td>
                        <td className="py-2 px-2.5 font-semibold text-slate-900 dark:text-slate-100">
                          {r.value !== null ? r.value.toFixed(2) : '—'} <span className="text-slate-400 font-normal">{r.unit}</span>
                        </td>
                        <td className="py-2 px-2.5 font-sans text-slate-600 dark:text-slate-400">{r.source}</td>
                        <td className="py-2 px-2.5 font-sans text-slate-600 dark:text-slate-400">{r.classification}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="font-mono text-slate-500">
                Page {data.page} of {data.totalPages}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /> Prev
                </button>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Next <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </SectionPanel>

          {/* Record Metadata Inspector */}
          {selectedRecord && (
            <SectionPanel
              className="lg:col-span-4"
              title="Record Provenance & Metadata"
              actions={
                <button
                  type="button"
                  onClick={() => setSelectedRecord(null)}
                  className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Close
                </button>
              }
            >
              <dl className="space-y-2.5 text-xs">
                {[
                  ['Location', `${selectedRecord.locationName}, ${selectedRecord.country}`],
                  ['Coordinates', `${selectedRecord.latitude.toFixed(4)}°, ${selectedRecord.longitude.toFixed(4)}°`],
                  ['Observation / Model Time', selectedRecord.dateTime],
                  ['Variable', selectedRecord.variable],
                  ['Measured / Modelled Value', `${selectedRecord.value ?? 'null'} ${selectedRecord.unit}`],
                  ['Source Provider', selectedRecord.source],
                  ['Dataset Type', selectedRecord.datasetType],
                  ['Scientific Category', selectedRecord.classification],
                  ['Collected At (UTC)', selectedRecord.collectedAt],
                ].map(([k, v]) => (
                  <div key={k} className="pb-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                    <dt className="text-slate-500 dark:text-slate-400">{k}</dt>
                    <dd className="mt-0.5 font-mono text-slate-900 dark:text-slate-100 break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            </SectionPanel>
          )}
        </div>
      )}
    </div>
  );
}
