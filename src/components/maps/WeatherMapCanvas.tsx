import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  convertPrecipitation,
  convertTemperature,
  convertWindSpeed,
  decodeWmoCode,
  precipitationUnitSymbol,
  temperatureUnitSymbol,
  windSpeedUnitSymbol,
} from '../../lib/calculations/units';
import type { GlobalMapPoint, UnitPreferences } from '../../types/climate';

export type WeatherMapLayer =
  | 'temperature'
  | 'precipitation'
  | 'windSpeed'
  | 'relativeHumidity'
  | 'cloudCover'
  | 'weatherCode';

export type MapBasemap = 'osm' | 'topo' | 'satellite';

export interface MapFlyToRequest {
  id: string;
  latitude: number;
  longitude: number;
  zoom?: number;
  nonce: number;
}

export const MAP_LAYER_META: Record<
  WeatherMapLayer,
  {
    label: string;
    description: string;
    legend: Array<{ color: string; label: string }>;
  }
> = {
  temperature: {
    label: 'Temperature',
    description: '2m Air Temperature (point-sampled NWP)',
    legend: [
      { color: '#1d4ed8', label: '< 0°C' },
      { color: '#0284c7', label: '0–10°C' },
      { color: '#0d9488', label: '10–20°C' },
      { color: '#d97706', label: '20–30°C' },
      { color: '#dc2626', label: '≥ 30°C' },
    ],
  },
  precipitation: {
    label: 'Precipitation',
    description: 'Current precipitation rate (mm)',
    legend: [
      { color: '#64748b', label: '0 mm' },
      { color: '#0ea5e9', label: '0.1–2 mm' },
      { color: '#0284c7', label: '2–10 mm' },
      { color: '#1d4ed8', label: '> 10 mm' },
    ],
  },
  windSpeed: {
    label: 'Wind Speed',
    description: '10m Wind speed',
    legend: [
      { color: '#0d9488', label: '< 10 km/h' },
      { color: '#0f766e', label: '10–20 km/h' },
      { color: '#115e59', label: '20–35 km/h' },
      { color: '#134e4a', label: '> 35 km/h' },
    ],
  },
  relativeHumidity: {
    label: 'Relative Humidity',
    description: '2m Relative humidity (%)',
    legend: [
      { color: '#d97706', label: '< 35%' },
      { color: '#0284c7', label: '35–60%' },
      { color: '#4f46e5', label: '60–80%' },
      { color: '#312e81', label: '> 80%' },
    ],
  },
  cloudCover: {
    label: 'Cloud Cover',
    description: 'Total cloud cover (%)',
    legend: [
      { color: '#d97706', label: '< 20%' },
      { color: '#64748b', label: '20–60%' },
      { color: '#475569', label: '60–85%' },
      { color: '#1e293b', label: '> 85%' },
    ],
  },
  weatherCode: {
    label: 'Weather Conditions',
    description: 'WMO 4677 condition group',
    legend: [
      { color: '#d97706', label: 'Clear' },
      { color: '#64748b', label: 'Cloudy / Fog' },
      { color: '#0284c7', label: 'Rain' },
      { color: '#4f46e5', label: 'Storm / Snow' },
    ],
  },
};

function markerColorFor(point: GlobalMapPoint, layer: WeatherMapLayer): string {
  switch (layer) {
    case 'temperature': {
      const t = point.temperature;
      if (t === null) return '#64748b';
      if (t < 0) return '#1d4ed8';
      if (t < 10) return '#0284c7';
      if (t < 20) return '#0d9488';
      if (t < 30) return '#d97706';
      return '#dc2626';
    }
    case 'precipitation': {
      const p = point.precipitation ?? 0;
      if (p <= 0) return '#64748b';
      if (p <= 2) return '#0ea5e9';
      if (p <= 10) return '#0284c7';
      return '#1d4ed8';
    }
    case 'windSpeed': {
      const w = point.windSpeed ?? 0;
      if (w < 10) return '#0d9488';
      if (w < 20) return '#0f766e';
      if (w < 35) return '#115e59';
      return '#134e4a';
    }
    case 'relativeHumidity': {
      const h = point.relativeHumidity ?? 50;
      if (h < 35) return '#d97706';
      if (h < 60) return '#0284c7';
      if (h < 80) return '#4f46e5';
      return '#312e81';
    }
    case 'cloudCover': {
      const c = point.cloudCover ?? 0;
      if (c < 20) return '#d97706';
      if (c < 60) return '#64748b';
      if (c < 85) return '#475569';
      return '#1e293b';
    }
    case 'weatherCode': {
      const { group } = decodeWmoCode(point.weatherCode);
      if (group === 'clear') return '#d97706';
      if (group === 'rain') return '#0284c7';
      if (group === 'storm' || group === 'snow') return '#4f46e5';
      return '#64748b';
    }
  }
}

function markerLabelFor(point: GlobalMapPoint, layer: WeatherMapLayer, units: UnitPreferences): string {
  switch (layer) {
    case 'temperature': {
      const val = convertTemperature(point.temperature, units.temperature);
      return val !== null ? `${Math.round(val)}°` : '—';
    }
    case 'precipitation': {
      const val = convertPrecipitation(point.precipitation, units.precipitation);
      if (val === null) return '—';
      return val === 0 ? '0' : val < 10 ? val.toFixed(1) : `${Math.round(val)}`;
    }
    case 'windSpeed': {
      const val = convertWindSpeed(point.windSpeed, units.windSpeed);
      return val !== null ? `${Math.round(val)}` : '—';
    }
    case 'relativeHumidity':
      return point.relativeHumidity !== null ? `${Math.round(point.relativeHumidity)}%` : '—';
    case 'cloudCover':
      return point.cloudCover !== null ? `${Math.round(point.cloudCover)}%` : '—';
    case 'weatherCode': {
      const { group } = decodeWmoCode(point.weatherCode);
      if (group === 'clear') return 'CLR';
      if (group === 'rain') return 'RAIN';
      if (group === 'storm') return 'STRM';
      if (group === 'snow') return 'SNOW';
      if (group === 'fog') return 'FOG';
      return 'CLD';
    }
  }
}

function createStationIcon(
  point: GlobalMapPoint,
  layer: WeatherMapLayer,
  units: UnitPreferences,
  isSelected: boolean
): L.DivIcon {
  const color = markerColorFor(point, layer);
  const label = markerLabelFor(point, layer, units);
  const chip = document.createElement('div');
  chip.className = isSelected ? 'weather-station-chip is-selected' : 'weather-station-chip';
  chip.style.backgroundColor = color;
  chip.textContent = label;

  return L.divIcon({
    className: 'weather-station-div-icon',
    html: chip,
    iconSize: [38, 22],
    iconAnchor: [19, 11],
    popupAnchor: [0, -12],
  });
}

function createTooltipNode(point: GlobalMapPoint, layer: WeatherMapLayer, units: UnitPreferences): HTMLElement {
  const wrap = document.createElement('div');
  const tVal = convertTemperature(point.temperature, units.temperature);
  const tUnit = temperatureUnitSymbol(units.temperature);
  const wVal = convertWindSpeed(point.windSpeed, units.windSpeed);
  const wUnit = windSpeedUnitSymbol(units.windSpeed);
  const pVal = convertPrecipitation(point.precipitation, units.precipitation);
  const pUnit = precipitationUnitSymbol(units.precipitation);

  let detail = '';
  if (layer === 'temperature') {
    detail = tVal !== null ? `${tVal.toFixed(1)}${tUnit}` : '—';
  } else if (layer === 'precipitation') {
    detail = pVal !== null ? `${pVal.toFixed(1)} ${pUnit}` : '—';
  } else if (layer === 'windSpeed') {
    detail = wVal !== null ? `${wVal.toFixed(1)} ${wUnit}` : '—';
  } else if (layer === 'relativeHumidity') {
    detail = point.relativeHumidity !== null ? `${point.relativeHumidity.toFixed(0)}% RH` : '—';
  } else if (layer === 'cloudCover') {
    detail = point.cloudCover !== null ? `${point.cloudCover.toFixed(0)}% cloud` : '—';
  } else {
    detail = decodeWmoCode(point.weatherCode).label;
  }

  wrap.textContent = `${point.name}, ${point.country} · ${detail}`;
  return wrap;
}

function createPopupNode(
  pt: GlobalMapPoint,
  units: UnitPreferences,
  onOpenAnalysisRef: React.RefObject<((pt: GlobalMapPoint) => void) | undefined>,
  onOpenHistoricalRef: React.RefObject<((pt: GlobalMapPoint) => void) | undefined>
): HTMLElement {
  const popupEl = document.createElement('div');
  popupEl.style.minWidth = '215px';

  const titleEl = document.createElement('div');
  titleEl.style.fontWeight = '600';
  titleEl.style.fontSize = '13px';
  titleEl.textContent = `${pt.name}, ${pt.country}`;
  popupEl.appendChild(titleEl);

  const coordEl = document.createElement('div');
  coordEl.style.fontSize = '11px';
  coordEl.style.opacity = '0.72';
  coordEl.style.fontFamily = 'JetBrains Mono, monospace';
  coordEl.style.marginBottom = '8px';
  coordEl.textContent = `${pt.latitude.toFixed(2)}°, ${pt.longitude.toFixed(2)}° · ${decodeWmoCode(pt.weatherCode).label}`;
  popupEl.appendChild(coordEl);

  const grid = document.createElement('div');
  grid.style.display = 'grid';
  grid.style.gridTemplateColumns = '1fr 1fr';
  grid.style.gap = '4px 12px';
  grid.style.fontSize = '12px';
  grid.style.fontFamily = 'JetBrains Mono, monospace';

  const tempVal = convertTemperature(pt.temperature, units.temperature);
  const windVal = convertWindSpeed(pt.windSpeed, units.windSpeed);
  const precVal = convertPrecipitation(pt.precipitation, units.precipitation);

  const rows = [
    ['Temp', tempVal !== null ? `${tempVal.toFixed(1)}${temperatureUnitSymbol(units.temperature)}` : '—'],
    ['Humidity', pt.relativeHumidity !== null ? `${pt.relativeHumidity.toFixed(0)}%` : '—'],
    ['Wind', windVal !== null ? `${windVal.toFixed(1)} ${windSpeedUnitSymbol(units.windSpeed)}` : '—'],
    ['Precip', precVal !== null ? `${precVal.toFixed(1)} ${precipitationUnitSymbol(units.precipitation)}` : '—'],
    ['Cloud', pt.cloudCover !== null ? `${pt.cloudCover.toFixed(0)}%` : '—'],
    ['Press', pt.surfacePressure !== null ? `${pt.surfacePressure.toFixed(0)} hPa` : '—'],
  ];

  for (const [k, v] of rows) {
    const cell = document.createElement('div');
    cell.textContent = `${k}: ${v}`;
    grid.appendChild(cell);
  }
  popupEl.appendChild(grid);

  const timeEl = document.createElement('div');
  timeEl.style.marginTop = '6px';
  timeEl.style.fontSize = '10px';
  timeEl.style.opacity = '0.68';
  timeEl.style.fontFamily = 'JetBrains Mono, monospace';
  timeEl.textContent = `Open-Meteo NWP · ${pt.time.replace('T', ' ')}`;
  popupEl.appendChild(timeEl);

  if (onOpenAnalysisRef.current || onOpenHistoricalRef.current) {
    const actionsRow = document.createElement('div');
    actionsRow.style.display = 'flex';
    actionsRow.style.gap = '6px';
    actionsRow.style.marginTop = '8px';

    if (onOpenAnalysisRef.current) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Live Forecast';
      btn.style.flex = '1';
      btn.style.padding = '5px 8px';
      btn.style.borderRadius = '5px';
      btn.style.border = 'none';
      btn.style.background = '#0284c7';
      btn.style.color = '#ffffff';
      btn.style.fontSize = '11px';
      btn.style.fontWeight = '600';
      btn.style.cursor = 'pointer';
      btn.onclick = (ev) => {
        ev.stopPropagation();
        onOpenAnalysisRef.current?.(pt);
      };
      actionsRow.appendChild(btn);
    }

    if (onOpenHistoricalRef.current) {
      const histBtn = document.createElement('button');
      histBtn.type = 'button';
      histBtn.textContent = 'ERA5 History';
      histBtn.style.flex = '1';
      histBtn.style.padding = '5px 8px';
      histBtn.style.borderRadius = '5px';
      histBtn.style.border = '1px solid rgba(148,163,184,0.45)';
      histBtn.style.background = 'transparent';
      histBtn.style.color = 'inherit';
      histBtn.style.fontSize = '11px';
      histBtn.style.fontWeight = '600';
      histBtn.style.cursor = 'pointer';
      histBtn.onclick = (ev) => {
        ev.stopPropagation();
        onOpenHistoricalRef.current?.(pt);
      };
      actionsRow.appendChild(histBtn);
    }

    popupEl.appendChild(actionsRow);
  }

  return popupEl;
}

function getBasemapConfig(basemap: MapBasemap, theme: 'light' | 'dark'): {
  url: string;
  options: L.TileLayerOptions;
} {
  if (basemap === 'topo') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
      options: {
        attribution: 'Tiles &copy; Esri — Esri, USGS, NOAA, OpenStreetMap contributors',
        maxZoom: 18,
      },
    };
  }
  if (basemap === 'satellite') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      options: {
        attribution: 'Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics',
        maxZoom: 18,
      },
    };
  }
  // Default: free zero-key OpenStreetMap in light mode, Esri Dark Gray Canvas in dark mode
  if (theme === 'dark') {
    return {
      url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      options: {
        attribution: 'Tiles &copy; Esri — Esri, HERE, Garmin, OpenStreetMap contributors',
        maxZoom: 16,
      },
    };
  }
  return {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    },
  };
}

export function WeatherMapCanvas({
  points,
  layer,
  units,
  theme,
  basemap = 'osm',
  selectedPointId,
  onSelectPoint,
  onOpenAnalysis,
  onOpenHistorical,
  onMapClick,
  inspectingPoint = false,
  flyToRequest = null,
  heightClass = 'h-[480px]',
  center = [22, 20],
  zoom = 2,
}: {
  points: GlobalMapPoint[];
  layer: WeatherMapLayer;
  units: UnitPreferences;
  theme: 'light' | 'dark';
  basemap?: MapBasemap;
  selectedPointId?: string | null;
  onSelectPoint?: (pt: GlobalMapPoint) => void;
  onOpenAnalysis?: (pt: GlobalMapPoint) => void;
  onOpenHistorical?: (pt: GlobalMapPoint) => void;
  onMapClick?: (lat: number, lon: number) => void;
  inspectingPoint?: boolean;
  flyToRequest?: MapFlyToRequest | null;
  heightClass?: string;
  center?: [number, number];
  zoom?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const pointsByIdRef = useRef<Map<string, GlobalMapPoint>>(new Map());

  const onSelectPointRef = useRef(onSelectPoint);
  const onOpenAnalysisRef = useRef(onOpenAnalysis);
  const onOpenHistoricalRef = useRef(onOpenHistorical);
  const onMapClickRef = useRef(onMapClick);

  onSelectPointRef.current = onSelectPoint;
  onOpenAnalysisRef.current = onOpenAnalysis;
  onOpenHistoricalRef.current = onOpenHistorical;
  onMapClickRef.current = onMapClick;

  const [fallbackToOsm, setFallbackToOsm] = useState(false);

  // Initialize Leaflet map once with ResizeObserver
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center,
      zoom,
      minZoom: 2,
      maxZoom: 13,
      worldCopyJump: true,
      scrollWheelZoom: true,
    });

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!onMapClickRef.current) return;
      const lat = Math.max(-85, Math.min(85, e.latlng.lat));
      const lon = ((((e.latlng.lng + 180) % 360) + 360) % 360) - 180;
      onMapClickRef.current(Number(lat.toFixed(4)), Number(lon.toFixed(4)));
    });

    const timer = setTimeout(() => map.invalidateSize(), 150);

    let rafId: number | null = null;
    const ro = new ResizeObserver(() => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        map.invalidateSize({ animate: false });
      });
    });
    ro.observe(el);

    return () => {
      clearTimeout(timer);
      if (rafId !== null) cancelAnimationFrame(rafId);
      ro.disconnect();
      markersByIdRef.current.clear();
      pointsByIdRef.current.clear();
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Reset fallback if user switches basemap manually
  useEffect(() => {
    setFallbackToOsm(false);
  }, [basemap, theme]);

  // Swap basemap tiles with automatic OSM fallback if CARTO fails
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileRef.current) {
      map.removeLayer(tileRef.current);
      tileRef.current = null;
    }

    const effectiveBasemap: MapBasemap = fallbackToOsm ? 'topo' : basemap;
    const cfg = getBasemapConfig(effectiveBasemap, theme);
    const tileLayer = L.tileLayer(cfg.url, cfg.options);

    let errorCount = 0;
    if (effectiveBasemap === 'osm') {
      tileLayer.on('tileerror', () => {
        errorCount += 1;
        if (errorCount >= 4) {
          setFallbackToOsm(true);
        }
      });
    }

    tileLayer.addTo(map);
    tileRef.current = tileLayer;
  }, [basemap, theme, fallbackToOsm]);

  // Reconcile markers in-place so open popups are never destroyed on click/re-render
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;

    const existing = markersByIdRef.current;
    const nextIds = new Set(points.map((p) => p.id));

    // Remove stale markers no longer in filtered list
    for (const [id, marker] of existing.entries()) {
      if (!nextIds.has(id)) {
        group.removeLayer(marker);
        existing.delete(id);
        pointsByIdRef.current.delete(id);
      }
    }

    // Add new markers or update existing ones in-place
    for (const pt of points) {
      pointsByIdRef.current.set(pt.id, pt);
      const isSelected = selectedPointId === pt.id;
      const icon = createStationIcon(pt, layer, units, isSelected);
      const tooltipNode = createTooltipNode(pt, layer, units);
      const popupNode = createPopupNode(pt, units, onOpenAnalysisRef, onOpenHistoricalRef);
      const zOffset = isSelected ? 900 : pt.id.startsWith('custom-') ? 500 : 0;

      const currentMarker = existing.get(pt.id);
      if (currentMarker) {
        currentMarker.setLatLng([pt.latitude, pt.longitude]);
        currentMarker.setIcon(icon);
        currentMarker.setZIndexOffset(zOffset);
        currentMarker.setTooltipContent(tooltipNode);
        currentMarker.setPopupContent(popupNode);
      } else {
        const marker = L.marker([pt.latitude, pt.longitude], {
          icon,
          zIndexOffset: zOffset,
        });
        marker.bindTooltip(tooltipNode, {
          direction: 'top',
          offset: [0, -10],
          className: 'weather-station-tooltip',
        });
        marker.bindPopup(popupNode, {
          maxWidth: 270,
          autoPan: true,
        });
        marker.on('click', (ev) => {
          L.DomEvent.stopPropagation(ev);
          const latest = pointsByIdRef.current.get(pt.id) ?? pt;
          onSelectPointRef.current?.(latest);
        });
        marker.addTo(group);
        existing.set(pt.id, marker);
      }
    }
  }, [points, layer, units, selectedPointId]);

  // Programmatic fly-to (triggered by search, table row click, or click-anywhere point)
  useEffect(() => {
    if (!flyToRequest || !mapRef.current) return;
    const map = mapRef.current;
    const targetZoom = flyToRequest.zoom ?? Math.max(map.getZoom(), 5);
    map.flyTo([flyToRequest.latitude, flyToRequest.longitude], targetZoom, {
      duration: 0.65,
    });
    const marker = markersByIdRef.current.get(flyToRequest.id);
    if (marker) {
      const openTimer = setTimeout(() => {
        if (markersByIdRef.current.get(flyToRequest.id) === marker) {
          marker.openPopup();
        }
      }, 320);
      return () => clearTimeout(openTimer);
    }
  }, [flyToRequest]);

  const meta = MAP_LAYER_META[layer];

  return (
    <div className="relative rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
      <div ref={containerRef} className={`w-full ${heightClass}`} />

      {/* Click-anywhere instruction or live query indicator */}
      {(onMapClick || inspectingPoint) && (
        <div className="absolute top-3 right-3 z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-700 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 shadow-xs">
          {inspectingPoint ? (
            <span className="inline-flex items-center gap-1.5 text-sky-700 dark:text-sky-400">
              <span className="w-2 h-2 rounded-full bg-sky-600 animate-pulse inline-block" />
              Querying Open-Meteo coordinates…
            </span>
          ) : (
            <span>Click anywhere on map for live Open-Meteo weather</span>
          )}
        </div>
      )}

      {/* Calibrated Layer Legend */}
      <div className="absolute bottom-3 left-3 z-[400] bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border border-slate-200 dark:border-slate-700 rounded-md px-3 py-2 text-xs shadow-xs max-w-[270px]">
        <div className="font-semibold text-slate-900 dark:text-slate-100">{meta.label}</div>
        <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">{meta.description}</div>
        <div className="flex flex-wrap gap-x-3 gap-y-1">
          {meta.legend.map((item) => (
            <div
              key={item.label}
              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-300"
            >
              <span
                className="w-2.5 h-2.5 rounded-sm inline-block shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span>{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
