import React from 'react';
import { ArrowRight } from 'lucide-react';
import { PageHeader, SectionPanel } from '../components/ui/Common';
import { useApp } from '../context/AppContext';

export function AboutPage() {
  const { setActivePage } = useApp();

  return (
    <div className="space-y-6">
      <PageHeader
        title="About Global Weather & Climate Data Explorer"
        subtitle="A full-stack environmental intelligence and climate analytics platform combining real-time weather monitoring, historical reanalysis, CMIP6 projections, and dedicated Bangladesh climate insights."
        meta={['ClimaScope', 'Full-Stack Data Analytics Portfolio Project', 'Open Scientific Data']}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SectionPanel className="lg:col-span-7" title="Problem Statement & Project Objectives">
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              Meteorological forecasts, historical climate reanalysis archives, solar radiation datasets, and CMIP6 climate projections are typically scattered across specialized portals with incompatible formats, units, and spatial scales.
            </p>
            <p>
              <strong className="text-slate-900 dark:text-slate-100">ClimaScope</strong> unifies these verified scientific data sources inside a single, transparent full-stack web application while strictly preserving scientific boundaries between current NWP weather analyses, short-term forecasts, gridded historical reanalysis, and scenario-based climate projections.
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-xs pt-1">
              <li>Real-time weather monitoring and 1–16 day hourly/daily forecasts for any searched location or coordinate pair globally.</li>
              <li>Interactive Leaflet world weather map with 6 switchable meteorological layers and point-level inspection.</li>
              <li>Historical daily, monthly, and annual weather analysis comparing ECMWF ERA5 reanalysis and NASA POWER MERRA-2/CERES data.</li>
              <li>Climate trend analytics: temperature anomalies against WMO baselines, decadal averages, OLS warming rates, and data coverage reporting.</li>
              <li>CMIP6 HighResMIP multi-model projections paired with World Bank CCKP country-level SSP1-2.6 through SSP5-8.5 scenarios.</li>
              <li>Dedicated Bangladesh &amp; South Asia hub analyzing 9 major Bangladeshi cities alongside national BGD area-weighted benchmarks.</li>
              <li>Normalized SQLite caching, data explorer, deterministic insights engine, and real CSV / Excel (.xlsx) exports with provenance metadata.</li>
            </ul>
          </div>
        </SectionPanel>

        <SectionPanel className="lg:col-span-5" title="Technology Stack & Architecture">
          <dl className="space-y-3 text-xs">
            {[
              ['Frontend', 'React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons'],
              ['Visualizations & Maps', 'Recharts (interactive analytical charts), Leaflet + CARTO/OSM tiles'],
              ['Backend & Validation', 'Express.js (Node.js 22), Zod strict input validation, SSRF host allowlisting'],
              ['Database & Caching', 'Built-in Node SQLite (WAL mode) with persistent TTL caching, explorer record indexing, and sync logs'],
              ['Verified Open APIs', 'Open-Meteo (Forecast, Geocoding, ERA5 Archive, CMIP6 Climate), NASA POWER Daily API, World Bank CCKP v1'],
              ['Export Engine', 'Server-side CSV (formula-injection protected) and multi-sheet Excel (.xlsx via SheetJS)'],
              ['Automated Testing', 'Node test runner (tsx --test) covering unit conversions, aggregations, anomalies, OLS trends, and extreme indicators'],
            ].map(([k, v]) => (
              <div key={k} className="pb-2.5 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                <dt className="font-semibold text-slate-900 dark:text-slate-100">{k}</dt>
                <dd className="mt-0.5 text-slate-600 dark:text-slate-400">{v}</dd>
              </div>
            ))}
          </dl>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Honest Project Limitations & Scientific Caveats"
        subtitle="Documented constraints to support rigorous analytical interpretation"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Grid vs Station Scale:</strong> Open-Meteo historical data uses ECMWF ERA5/ERA5-Land (~9–25 km grid cells) and NASA POWER uses MERRA-2 (~55 km). These reanalysis products smooth localized urban heat islands and microscale convective downpours compared to single-station instruments.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Point Map vs Gridded Raster:</strong> The Global Weather Map visualizes 24 real-time point-sampled cities rather than fabricating an interpolated global heatmap from sparse stations.
            </li>
          </ul>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Non-Commercial API Quotas:</strong> Open-Meteo hosted endpoints are licensed CC BY 4.0 for non-commercial use with daily request quotas. Our server-side SQLite cache minimizes redundant upstream requests.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-slate-100">Optional Credentialed Sources:</strong> NOAA CDO v2 station observations and Copernicus CDS raw archives require user tokens (<code className="font-mono">NOAA_CDO_TOKEN</code>, <code className="font-mono">CDS_API_KEY</code>) and are documented as optional server-side extensions.
            </li>
          </ul>
        </div>
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => setActivePage('data-sources')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
          >
            Inspect Data Sources &amp; Methodology <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setActivePage('bangladesh')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Explore Bangladesh Climate Hub
          </button>
        </div>
      </SectionPanel>
    </div>
  );
}
