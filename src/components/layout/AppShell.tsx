import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarClock,
  CloudSun,
  Compass,
  Database,
  Flame,
  Globe,
  Info,
  Layers,
  Lightbulb,
  MapPin,
  Menu,
  Moon,
  Navigation,
  Search,
  SlidersHorizontal,
  Star,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { searchLocationsApi } from '../../lib/api/client';
import type { LocationInfo, PageId } from '../../types/climate';

interface NavGroup {
  label: string;
  items: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Weather',
    items: [
      { id: 'overview', label: 'Global Overview', icon: Globe },
      { id: 'live-weather', label: 'Live Weather', icon: CloudSun },
      { id: 'forecast', label: 'Weather Forecast', icon: CalendarClock },
      { id: 'global-map', label: 'Global Weather Map', icon: Compass },
    ],
  },
  {
    label: 'Climate & Trends',
    items: [
      { id: 'historical-weather', label: 'Historical Analysis', icon: Activity },
      { id: 'climate-trends', label: 'Climate Trends', icon: TrendingUp },
      { id: 'climate-projections', label: 'Climate Projections', icon: Layers },
      { id: 'country-comparison', label: 'Country Comparison', icon: BarChart3 },
    ],
  },
  {
    label: 'Regional & Extremes',
    items: [
      { id: 'bangladesh', label: 'Bangladesh Insights', icon: MapPin },
      { id: 'extremes', label: 'Weather Extremes', icon: Flame },
    ],
  },
  {
    label: 'Data & Reference',
    items: [
      { id: 'data-explorer', label: 'Data Explorer', icon: Database },
      { id: 'insights', label: 'Data Insights', icon: Lightbulb },
      { id: 'data-sources', label: 'Data Sources', icon: BookOpen },
      { id: 'about', label: 'About', icon: Info },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    activePage,
    setActivePage,
    selectedLocation,
    setSelectedLocation,
    savedLocations,
    units,
    setUnits,
    theme,
    toggleTheme,
  } = useApp();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationInfo[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const searchRef = useRef<HTMLDivElement>(null);
  const unitsRef = useRef<HTMLDivElement>(null);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
      if (unitsRef.current && !unitsRef.current.contains(e.target as Node)) {
        setUnitsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced geocoding search
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    const timer = setTimeout(async () => {
      setSearchLoading(true);
      try {
        const res = await searchLocationsApi(q);
        setSearchResults(res);
      } catch {
        setSearchResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectLocation = (loc: LocationInfo) => {
    setSelectedLocation(loc);
    setSearchQuery('');
    setSearchOpen(false);
  };

  const handleUseCurrentLocation = () => {
    setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lon = Math.round(pos.coords.longitude * 10000) / 10000;
        setSelectedLocation({
          id: `geo-${lat}-${lon}`,
          name: `My Location (${lat.toFixed(2)}°, ${lon.toFixed(2)}°)`,
          country: 'Geolocation',
          countryCode: 'XX',
          latitude: lat,
          longitude: lon,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
        });
        setSearchOpen(false);
      },
      () => {
        setGeoError('Location permission denied.');
      },
      { timeout: 8000 }
    );
  };

  const handleNavClick = (id: PageId) => {
    setActivePage(id);
    setMobileMenuOpen(false);
  };

  const renderSidebarNav = () => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Navigation">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <div className="px-2.5 mb-1.5 text-[11px] font-medium tracking-wide text-slate-400 dark:text-slate-500">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      isActive
                        ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-sky-700 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
        <div className="h-14 flex items-center px-5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.6" className="text-sky-700 dark:text-sky-400" />
              <ellipse cx="12" cy="12" rx="4.2" ry="9.5" stroke="currentColor" strokeWidth="1.3" className="text-sky-600/80 dark:text-sky-400/80" />
              <path d="M3 12h18" stroke="currentColor" strokeWidth="1.3" className="text-teal-600 dark:text-teal-400" />
              <path d="M5 7.5h14M5 16.5h14" stroke="currentColor" strokeWidth="1" className="text-slate-400 dark:text-slate-500" />
            </svg>
            <span className="font-display font-bold text-[15px] tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              ClimaScope
            </span>
          </button>
        </div>

        {renderSidebarNav()}

        {/* Active Location Summary Footer inside Sidebar */}
        <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div className="text-slate-400 dark:text-slate-500">Active Location</div>
          <div className="mt-0.5 font-medium text-slate-900 dark:text-slate-100 truncate">
            {selectedLocation.name}, {selectedLocation.country}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {selectedLocation.latitude.toFixed(2)}°, {selectedLocation.longitude.toFixed(2)}°
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                ClimaScope
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderSidebarNav()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Mobile Menu + Global Location Search */}
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-xl">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div ref={searchRef} className="relative flex-1 min-w-0">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchOpen(true)}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder={`Search city, country, or lat, lon (${selectedLocation.name})…`}
                  aria-label="Global location search"
                  className="w-full h-9 pl-9 pr-9 text-sm bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Search Dropdown */}
              {searchOpen && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg overflow-hidden z-40">
                  <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      Use my current coordinates
                    </button>
                    {geoError && <span className="text-[11px] text-rose-600">{geoError}</span>}
                  </div>

                  {searchQuery.trim().length >= 2 ? (
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {searchLoading ? (
                        <div className="px-3 py-4 text-xs text-slate-500">Searching Open-Meteo Geocoding…</div>
                      ) : searchResults.length === 0 ? (
                        <div className="px-3 py-4 text-xs text-slate-500">
                          No locations found for &ldquo;{searchQuery}&rdquo;. Try a city name or &ldquo;lat, lon&rdquo;.
                        </div>
                      ) : (
                        searchResults.map((loc) => (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => handleSelectLocation(loc)}
                            className="w-full px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/80 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                {loc.name}
                                {loc.admin1 ? `, ${loc.admin1}` : ''}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {loc.country} · {loc.timezone}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 shrink-0">
                              {loc.latitude.toFixed(2)}, {loc.longitude.toFixed(2)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  ) : (
                    <div className="p-3 space-y-2.5">
                      {savedLocations.length > 0 && (
                        <div>
                          <div className="text-[11px] font-medium text-slate-400 mb-1 flex items-center gap-1">
                            <Star className="w-3 h-3" /> Saved Locations
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {savedLocations.map((loc) => (
                              <button
                                key={loc.id}
                                type="button"
                                onClick={() => handleSelectLocation(loc)}
                                className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                {loc.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <div>
                        <div className="text-[11px] font-medium text-slate-400 mb-1">Quick Locations</div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { name: 'Dhaka', country: 'Bangladesh', countryCode: 'BD', latitude: 23.7104, longitude: 90.4074, timezone: 'Asia/Dhaka' },
                            { name: 'Sylhet', country: 'Bangladesh', countryCode: 'BD', latitude: 24.8949, longitude: 91.8687, timezone: 'Asia/Dhaka' },
                            { name: 'London', country: 'United Kingdom', countryCode: 'GB', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London' },
                            { name: 'New York', country: 'United States', countryCode: 'US', latitude: 40.7128, longitude: -74.006, timezone: 'America/New_York' },
                            { name: 'Tokyo', country: 'Japan', countryCode: 'JP', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo' },
                          ].map((loc) => (
                            <button
                              key={loc.name}
                              type="button"
                              onClick={() => handleSelectLocation(loc)}
                              className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {loc.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Unit Selector & Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            <div ref={unitsRef} className="relative">
              <button
                type="button"
                onClick={() => setUnitsOpen((o) => !o)}
                aria-label="Unit preferences"
                className="inline-flex items-center gap-1.5 h-9 px-3 text-xs font-mono font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
                <span>
                  °{units.temperature} · {units.windSpeed === 'kmh' ? 'km/h' : units.windSpeed === 'ms' ? 'm/s' : 'mph'} · {units.precipitation}
                </span>
              </button>

              {unitsOpen && (
                <div className="absolute right-0 mt-1.5 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg p-3.5 space-y-3 z-40">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Temperature</div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                      {(['C', 'F'] as const).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setUnits((u) => ({ ...u, temperature: t }))}
                          className={`py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                            units.temperature === t
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {t === 'C' ? 'Celsius (°C)' : 'Fahrenheit (°F)'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Wind Speed</div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                      {(
                        [
                          ['kmh', 'km/h'],
                          ['mph', 'mph'],
                          ['ms', 'm/s'],
                        ] as const
                      ).map(([val, lbl]) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setUnits((u) => ({ ...u, windSpeed: val }))}
                          className={`py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                            units.windSpeed === val
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">Precipitation</div>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-md">
                      {(['mm', 'in'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setUnits((u) => ({ ...u, precipitation: p }))}
                          className={`py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                            units.precipitation === p
                              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {p === 'mm' ? 'Millimeters (mm)' : 'Inches (in)'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>

        {/* Quiet Attribution Footer */}
        <footer className="mt-auto border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 lg:px-8 py-4">
          <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div>
              Global Weather &amp; Climate Data Explorer · Data from Open-Meteo (CC BY 4.0), ECMWF ERA5, CMIP6 HighResMIP, NASA POWER, and World Bank CCKP.
            </div>
            <div className="flex items-center gap-4 shrink-0">
              <button
                type="button"
                onClick={() => setActivePage('data-sources')}
                className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline cursor-pointer"
              >
                Data Sources &amp; Methodology
              </button>
              <button
                type="button"
                onClick={() => setActivePage('about')}
                className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline cursor-pointer"
              >
                About Project
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
