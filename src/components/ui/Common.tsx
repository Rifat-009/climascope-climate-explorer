import React, { useState } from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  Download,
  ExternalLink,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { downloadDatasetExport } from '../../lib/api/client';
import { decodeWmoCode } from '../../lib/calculations/units';
import type { SourceAttribution } from '../../types/climate';

export function PageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: Array<string | null | undefined>;
  actions?: React.ReactNode;
}) {
  const cleanMeta = (meta ?? []).filter((m): m is string => Boolean(m));
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-5 border-b border-slate-200 dark:border-slate-800">
      <div className="min-w-0">
        {cleanMeta.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-1.5 font-mono">
            {cleanMeta.map((item, idx) => (
              <React.Fragment key={idx}>
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{item}</span>
              </React.Fragment>
            ))}
          </div>
        )}
        <h1 className="text-2xl sm:text-[1.7rem] font-semibold tracking-tight text-slate-900 dark:text-slate-100 leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-3xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  unit,
  detail,
  accentColor,
}: {
  label: string;
  value: string;
  unit?: string;
  detail?: string;
  accentColor?: 'default' | 'warm' | 'cool' | 'precip' | 'wind' | 'humidity';
}) {
  const valueTone: Record<string, string> = {
    default: 'text-slate-900 dark:text-slate-100',
    warm: 'text-orange-700 dark:text-orange-400',
    cool: 'text-blue-700 dark:text-blue-400',
    precip: 'text-sky-700 dark:text-sky-400',
    wind: 'text-teal-700 dark:text-teal-400',
    humidity: 'text-indigo-700 dark:text-indigo-400',
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4">
      <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-1.5">
        <span className={`text-2xl font-mono font-semibold tabular-nums tracking-tight ${valueTone[accentColor ?? 'default']}`}>
          {value}
        </span>
        {unit && (
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{unit}</span>
        )}
      </div>
      {detail && (
        <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 truncate" title={detail}>
          {detail}
        </div>
      )}
    </div>
  );
}

export function SectionPanel({
  title,
  subtitle,
  actions,
  children,
  className = '',
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg ${className}`}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800/80">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function SourceBanner({ attribution }: { attribution: SourceAttribution | null | undefined }) {
  if (!attribution) return null;
  const updatedTime = attribution.fetchedAt
    ? new Date(attribution.fetchedAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      })
    : '—';

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-4 py-2.5 bg-slate-100/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-600 dark:text-slate-400">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-semibold text-slate-800 dark:text-slate-200">{attribution.dataCategory}</span>
        <span aria-hidden="true">·</span>
        <span>{attribution.sourceName}</span>
        <span aria-hidden="true">·</span>
        <span>{attribution.datasetName}</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono">{attribution.spatialResolution}</span>
        <span aria-hidden="true">·</span>
        <span>{attribution.license}</span>
      </div>
      <div className="flex items-center gap-3 font-mono shrink-0">
        <span>
          Updated {updatedTime} ({attribution.cacheStatus === 'CACHE_HIT' ? 'Cached' : 'Live'})
        </span>
        <a
          href={attribution.documentationUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
        >
          Docs
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}

export function ExportButtons({
  filename,
  metadata,
  columns,
  rows,
  disabled = false,
}: {
  filename: string;
  metadata: Record<string, string>;
  columns: string[];
  rows: Array<Record<string, string | number | boolean | null>>;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState<'csv' | 'xlsx' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async (format: 'csv' | 'xlsx') => {
    setError(null);
    setBusy(format);
    try {
      await downloadDatasetExport({ format, filename, metadata, columns, rows });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={disabled || rows.length === 0 || busy !== null}
        onClick={() => handleExport('csv')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        {busy === 'csv' ? 'Exporting…' : 'Export CSV'}
      </button>
      <button
        type="button"
        disabled={disabled || rows.length === 0 || busy !== null}
        onClick={() => handleExport('xlsx')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        {busy === 'xlsx' ? 'Exporting…' : 'Export Excel'}
      </button>
      {error && <span className="text-xs text-rose-600 dark:text-rose-400">{error}</span>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-lg p-6">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{message}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md bg-slate-900 dark:bg-sky-600 text-white hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Request
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function LoadingGrid({ cards = 4, showChart = true }: { cards?: number; showChart?: boolean }) {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: cards }).map((_, i) => (
          <div
            key={i}
            className="h-24 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4"
          >
            <div className="h-3 w-24 bg-slate-200 dark:bg-slate-800 rounded" />
            <div className="h-7 w-28 bg-slate-200 dark:bg-slate-800 rounded mt-3" />
          </div>
        ))}
      </div>
      {showChart && (
        <div className="h-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
          <div className="h-4 w-48 bg-slate-200 dark:bg-slate-800 rounded mb-4" />
          <div className="h-60 bg-slate-100 dark:bg-slate-800/60 rounded" />
        </div>
      )}
    </div>
  );
}

export function WeatherIcon({ code, className = 'w-5 h-5' }: { code: number | null | undefined; className?: string }) {
  const { group } = decodeWmoCode(code);
  switch (group) {
    case 'clear':
      return <Sun className={`${className} text-amber-500`} />;
    case 'cloudy':
      return <Cloud className={`${className} text-slate-500 dark:text-slate-400`} />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-600 dark:text-sky-400`} />;
    case 'snow':
      return <CloudSnow className={`${className} text-blue-400`} />;
    case 'storm':
      return <CloudLightning className={`${className} text-indigo-600 dark:text-indigo-400`} />;
    default:
      return <Cloud className={`${className} text-slate-400`} />;
  }
}

export function ScientificNotice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
      <span className="font-semibold text-slate-900 dark:text-slate-100 mr-1.5">{title}:</span>
      {children}
    </div>
  );
}
