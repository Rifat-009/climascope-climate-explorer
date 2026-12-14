import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Crosshair, Layers, Loader2, MapPin, RefreshCw, Search, X } from 'lucide-react';
import {
  MAP_LAYER_META,
  WeatherMapCanvas,
  type MapBasemap,
  type MapFlyToRequest,
  type WeatherMapLayer,
} from '../components/maps/WeatherMapCanvas';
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
import { fetchGlobalMap, fetchPointWeather, searchLocationsApi } from '../lib/api/client';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  decodeWmoCode,
  degreesToCompass,
  formatNumber,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../lib/calculations/units';
import type { GlobalMapPoint, LocationInfo, SourceAttribution } from '../types/climate';

const LAYERS: WeatherMapLayer[] = [
  'temperature',
  'precipitation',
  'windSpeed',
  'relativeHumidity',
  'cloudCover',
  'weatherCode',
];

const BASEMAPS: Array<{ id: MapBasemap; label: string }> = [
  { id: 'osm', label: 'Standard' },
  { id: 'topo', label: 'Terrain' },
  { id: 'satellite', label: 'Satellite' },
];

export function GlobalMapPage() {
  const { setSelectedLocation, setActivePage, units, theme } = useApp();
  const [layer, setLayer] = useState<WeatherMapLayer>('temperature');
  const [basemap, setBasemap] = useState<MapBasemap>('osm');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [selectedPointId, setSelectedPointId] = useState<string | null>('dhaka-bd');
  const [flyToRequest, setFlyToRequest] = useState<MapFlyToRequest | null>(null);

  const [data, setData] = useState<{ points: GlobalMapPoint[]; attribution: SourceAttribution } | null>(null);
  const [customPoints, setCustomPoints] = useState<GlobalMapPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Click-anywhere point weather query state
  const [inspectingPoint, setInspectingPoint] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);

  // In-map geocoding search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationInfo[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchGlobalMap(forceRefresh);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load global weather map');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Debounced Open-Meteo Geocoding search inside the map page
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchLocationsApi(q);
        setSearchResults(res);
        setSearchOpen(true);
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const mergeCustomPoint = useCallback((pt: GlobalMapPoint, zoomLevel?: number) => {
    setCustomPoints((prev) => {
      const filtered = prev.filter((p) => p.id !== pt.id);
      return [pt, ...filtered].slice(0, 12);
    });
    setSelectedPointId(pt.id);
    setFlyToRequest({
      id: pt.id,
      latitude: pt.latitude,
      longitude: pt.longitude,
      zoom: zoomLevel,
      nonce: Date.now(),
    });
  }, []);

  const handleMapClick = useCallback(
    async (lat: number, lon: number) => {
      setInspectingPoint(true);
      setInspectError(null);
      try {
        const res = await fetchPointWeather({
          latitude: lat,
          longitude: lon,
          region: 'Inspected Point',
        });
        mergeCustomPoint(res.point);
      } catch (err) {
        setInspectError(err instanceof Error ? err.message : 'Could not fetch live weather for those coordinates');
      } finally {
        setInspectingPoint(false);
      }
    },
    [mergeCustomPoint]
  );

  const handlePickSearchResult = useCallback(
    async (loc: LocationInfo) => {
      setSearchOpen(false);
      setSearchQuery('');
      setInspectingPoint(true);
      setInspectError(null);
      try {
        const res = await fetchPointWeather({
          latitude: loc.latitude,
          longitude: loc.longitude,
          name: loc.name,
          country: loc.country,
          countryCode: loc.countryCode,
          timezone: loc.timezone,
          region: 'Searched Location',
        });
        setRegionFilter('all');
        mergeCustomPoint(res.point, 6);
      } catch (err) {
        setInspectError(err instanceof Error ? err.message : 'Failed to load weather for searched city');
      } finally {
        setInspectingPoint(false);
      }
    },
    [mergeCustomPoint]
  );

  const allPoints = useMemo(() => {
    const base = data?.points ?? [];
    if (customPoints.length === 0) return base;
    const baseIds = new Set(base.map((p) => p.id));
    const uniqueCustom = customPoints.filter((p) => !baseIds.has(p.id));
    return [...uniqueCustom, ...base];
  }, [data, customPoints]);

  const regions = useMemo(() => {
    return Array.from(new Set(allPoints.map((p) => p.region))).sort();
  }, [allPoints]);

  const filteredPoints = useMemo(() => {
    if (regionFilter === 'all') return allPoints;
    return allPoints.filter((p) => p.region === regionFilter);
  }, [allPoints, regionFilter]);

  const selectedPoint = useMemo(() => {
    return filteredPoints.find((p) => p.id === selectedPointId) ?? filteredPoints[0] ?? null;
  }, [filteredPoints, selectedPointId]);

  const tUnit = temperatureUnitSymbol(units.temperature);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  const openPointPage = useCallback(
    (pt: GlobalMapPoint, target: 'live-weather' | 'forecast' | 'historical-weather' | 'climate-trends') => {
      setSelectedLocation({
        id: pt.id,
        name: pt.name,
        country: pt.country,
        countryCode: pt.countryCode,
        latitude: pt.latitude,
        longitude: pt.longitude,
        timezone: pt.timezone,
      });
      setActivePage(target);
    },
    [setSelectedLocation, setActivePage]
  );

  const handleSelectTableRow = useCallback((pt: GlobalMapPoint) => {
    setSelectedPointId(pt.id);
    setFlyToRequest({
      id: pt.id,
      latitude: pt.latitude,
      longitude: pt.longitude,
      zoom: 5,
      nonce: Date.now(),
    });
  }, []);

  const exportRows = useMemo(
    () =>
      filteredPoints.map((p) => ({
        City: p.name,
        Country: p.country,
        Region: p.region,
        Latitude: p.latitude,
        Longitude: p.longitude,
        [`Temperature (${tUnit})`]: Number((convertTemperature(p.temperature, units.temperature) ?? 0).toFixed(1)),
        'Relative Humidity (%)': p.relativeHumidity,
        [`Precipitation (${pUnit})`]: Number((convertPrecipitation(p.precipitation, units.precipitation) ?? 0).toFixed(2)),
        [`Wind Speed (${wUnit})`]: Number((convertWindSpeed(p.windSpeed, units.windSpeed) ?? 0).toFixed(1)),
        'Cloud Cover (%)': p.cloudCover,
        'Surface Pressure (hPa)': p.surfacePressure,
        Condition: decodeWmoCode(p.weatherCode).label,
        'Local Time': p.time,
      })),
    [filteredPoints, units, tUnit, pUnit, wUnit]
  );

  const baseCount = data?.points.length ?? 41;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Weather Map"
        subtitle={`Interactive world map displaying live Open-Meteo point weather across ${baseCount} major global monitoring cities. Search any city worldwide or click anywhere on the map to fetch real-time conditions at those exact coordinates.`}
        meta={[
          'Open-Meteo Free API (No Key Required)',
          'Leaflet Interactive Basemap',
          `${filteredPoints.length} stations shown`,
        ]}
        actions={
          <>
            <button
              type="button"
              onClick={() => load(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh Map
            </button>
            <ExportButtons
              filename="global_weather_map_stations"
              metadata={{
                Source: 'Open-Meteo Forecast API (CC BY 4.0)',
                'Data Category': 'Current Weather (Point-Sampled NWP)',
                Region: regionFilter === 'all' ? `Global (${filteredPoints.length} Stations)` : regionFilter,
              }}
              columns={exportRows.length > 0 ? Object.keys(exportRows[0]) : ['City']}
              rows={exportRows}
              disabled={loading}
            />
          </>
        }
      />

      {/* Search, Layer, Basemap & Region Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Weather Variable Layers */}
          <div className="flex flex-wrap items-center gap-1">
            {LAYERS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLayer(l)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  layer === l
                    ? 'bg-sky-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {MAP_LAYER_META[l].label}
              </button>
            ))}
          </div>

          {/* Basemap Switcher & Region Filter */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800/60">
              <Layers className="w-3.5 h-3.5 text-slate-400 ml-1.5 mr-0.5" />
              {BASEMAPS.map((bm) => (
                <button
                  key={bm.id}
                  type="button"
                  onClick={() => setBasemap(bm.id)}
                  className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                    basemap === bm.id
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {bm.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="map-region-filter" className="text-xs text-slate-500 dark:text-slate-400">
                Region:
              </label>
              <select
                id="map-region-filter"
                value={regionFilter}
                onChange={(e) => setRegionFilter(e.target.value)}
                className="h-8 px-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md"
              >
                <option value="all">All Regions</option>
                {regions.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* In-Map City Search & Custom Point Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
          <div ref={searchBoxRef} className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
              placeholder="Search any city or lat, lon to pin on map (e.g. Tokyo, Paris, 22.35, 91.83)..."
              aria-label="Search any city or coordinates to inspect on the map"
              className="w-full h-8 pl-8 pr-8 text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/30 focus:border-sky-600"
            />
            {searching ? (
              <Loader2 className="w-3.5 h-3.5 text-sky-600 animate-spin absolute right-2.5 top-1/2 -translate-y-1/2" />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                  setSearchOpen(false);
                }}
                aria-label="Clear map search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}

            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 mt-1 z-[500] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md shadow-lg max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {searchResults.map((loc) => (
                  <button
                    key={`${loc.id}-${loc.latitude}-${loc.longitude}`}
                    type="button"
                    onClick={() => handlePickSearchResult(loc)}
                    className="w-full px-3 py-2 text-left hover:bg-sky-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {loc.name}
                        {loc.admin1 ? `, ${loc.admin1}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{loc.country}</div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                      {loc.latitude.toFixed(2)}°, {loc.longitude.toFixed(2)}°
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Crosshair className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
            <span>Click any point on Earth for instant Open-Meteo weather</span>
            {customPoints.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCustomPoints([]);
                  setSelectedPointId('dhaka-bd');
                }}
                className="ml-1 px-2 py-0.5 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Clear {customPoints.length} pinned
              </button>
            )}
          </div>
        </div>

        {inspectError && (
          <div className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-md px-3 py-2">
            {inspectError}
          </div>
        )}
      </div>

      {loading && <LoadingGrid cards={4} showChart />}
      {!loading && error && <ErrorState message={error} onRetry={() => load(true)} />}

      {!loading && !error && data && (
        <>
          <SourceBanner attribution={data.attribution} />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-8">
              <WeatherMapCanvas
                points={filteredPoints}
                layer={layer}
                basemap={basemap}
                units={units}
                theme={theme}
                selectedPointId={selectedPoint?.id ?? null}
                onSelectPoint={(pt) => setSelectedPointId(pt.id)}
                onOpenAnalysis={(pt) => openPointPage(pt, 'live-weather')}
                onOpenHistorical={(pt) => openPointPage(pt, 'historical-weather')}
                onMapClick={handleMapClick}
                inspectingPoint={inspectingPoint}
                flyToRequest={flyToRequest}
                heightClass="h-[520px]"
              />
            </div>

            {/* Selected Location Details Panel */}
            <div className="lg:col-span-4 space-y-4">
              {selectedPoint && (
                <SectionPanel
                  title={`${selectedPoint.name}, ${selectedPoint.country}`}
                  subtitle={`${selectedPoint.region} · ${selectedPoint.latitude.toFixed(2)}°, ${selectedPoint.longitude.toFixed(2)}°`}
                >
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 font-mono text-xs tabular-nums">
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md">
                        <div className="font-sans text-slate-500 dark:text-slate-400">Temperature</div>
                        <div className="mt-1 text-lg font-semibold text-slate-900 dark:text-slate-100">
                          {formatNumber(convertTemperature(selectedPoint.temperature, units.temperature), 1)} {tUnit}
                        </div>
                        <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Feels {formatNumber(convertTemperature(selectedPoint.apparentTemperature, units.temperature), 1)}
                          {tUnit}
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md">
                        <div className="font-sans text-slate-500 dark:text-slate-400">Humidity</div>
                        <div className="mt-1 text-lg font-semibold text-indigo-700 dark:text-indigo-400">
                          {formatNumber(selectedPoint.relativeHumidity, 0)}%
                        </div>
                        <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Cloud {formatNumber(selectedPoint.cloudCover, 0)}%
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md">
                        <div className="font-sans text-slate-500 dark:text-slate-400">Wind Speed</div>
                        <div className="mt-1 text-lg font-semibold text-teal-700 dark:text-teal-400">
                          {formatNumber(convertWindSpeed(selectedPoint.windSpeed, units.windSpeed), 1)} {wUnit}
                        </div>
                        <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Dir {degreesToCompass(selectedPoint.windDirection)} ({formatNumber(selectedPoint.windDirection, 0)}°)
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-md">
                        <div className="font-sans text-slate-500 dark:text-slate-400">Precipitation</div>
                        <div className="mt-1 text-lg font-semibold text-sky-700 dark:text-sky-400">
                          {formatNumber(convertPrecipitation(selectedPoint.precipitation, units.precipitation), 1)} {pUnit}
                        </div>
                        <div className="font-sans text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Press {formatNumber(selectedPoint.surfacePressure, 0)} hPa
                        </div>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        Condition: {decodeWmoCode(selectedPoint.weatherCode).label}
                      </div>
                      <div className="font-mono text-[11px]">
                        Local Time: {selectedPoint.time.replace('T', ' ')} ({selectedPoint.timezone})
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openPointPage(selectedPoint, 'live-weather')}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
                      >
                        Open Live Weather &amp; Forecast <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openPointPage(selectedPoint, 'historical-weather')}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          ERA5 History
                        </button>
                        <button
                          type="button"
                          onClick={() => openPointPage(selectedPoint, 'climate-trends')}
                          className="inline-flex items-center justify-center gap-1 px-2.5 py-2 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Climate Trends
                        </button>
                      </div>
                    </div>
                  </div>
                </SectionPanel>
              )}

              <ScientificNotice title="Spatial Representation Note">
                This map renders accurately positioned point-sampled Open-Meteo NWP markers (and any coordinates you click or search) rather than interpolating an artificial global continuous raster from sparse cities.
              </ScientificNotice>
            </div>
          </div>

          {/* Complete Global Station Table */}
          <SectionPanel
            title={`Monitored Global Locations (${filteredPoints.length})`}
            subtitle="Click any row to fly to the station on the map and open its live telemetry"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">City / Point</th>
                    <th className="py-2.5 px-3 font-medium">Region</th>
                    <th className="py-2.5 px-3 font-medium">Condition</th>
                    <th className="py-2.5 px-3 font-medium text-right">Temp ({tUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Humidity</th>
                    <th className="py-2.5 px-3 font-medium text-right">Wind ({wUnit})</th>
                    <th className="py-2.5 px-3 font-medium text-right">Precip ({pUnit})</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Cloud</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 font-mono tabular-nums">
                  {filteredPoints.map((pt) => (
                    <tr
                      key={pt.id}
                      onClick={() => handleSelectTableRow(pt)}
                      className={`cursor-pointer transition-colors ${
                        selectedPoint?.id === pt.id
                          ? 'bg-sky-50/70 dark:bg-sky-950/40'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <td className="py-2 pr-4 font-sans font-medium text-slate-900 dark:text-slate-100">
                        <span className="inline-flex items-center gap-1.5">
                          {pt.id.startsWith('custom-') && <MapPin className="w-3 h-3 text-sky-600 shrink-0" />}
                          <span>
                            {pt.name}, <span className="text-slate-500 font-normal">{pt.country}</span>
                          </span>
                        </span>
                      </td>
                      <td className="py-2 px-3 font-sans text-slate-600 dark:text-slate-400">{pt.region}</td>
                      <td className="py-2 px-3 font-sans text-slate-600 dark:text-slate-400">
                        {decodeWmoCode(pt.weatherCode).label}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {formatNumber(convertTemperature(pt.temperature, units.temperature), 1)}
                      </td>
                      <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-400">
                        {formatNumber(pt.relativeHumidity, 0)}%
                      </td>
                      <td className="py-2 px-3 text-right text-teal-700 dark:text-teal-400">
                        {formatNumber(convertWindSpeed(pt.windSpeed, units.windSpeed), 1)}
                      </td>
                      <td className="py-2 px-3 text-right text-sky-700 dark:text-sky-400">
                        {formatNumber(convertPrecipitation(pt.precipitation, units.precipitation), 1)}
                      </td>
                      <td className="py-2 pl-3 text-right text-slate-500 dark:text-slate-400">
                        {formatNumber(pt.cloudCover, 0)}%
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
