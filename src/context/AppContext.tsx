import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { fetchSavedLocationsApi, removeSavedLocationApi, saveLocationApi } from '../lib/api/client';
import { DEFAULT_LOCATION } from '../lib/data/presets';
import type { LocationInfo, PageId, UnitPreferences } from '../types/climate';

interface AppContextValue {
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedLocation: LocationInfo;
  setSelectedLocation: (loc: LocationInfo) => void;
  recentLocations: LocationInfo[];
  savedLocations: LocationInfo[];
  toggleSavedLocation: (loc: LocationInfo) => Promise<void>;
  isLocationSaved: (loc: LocationInfo) => boolean;
  units: UnitPreferences;
  setUnits: (updater: UnitPreferences | ((prev: UnitPreferences) => UnitPreferences)) => void;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}

const VALID_PAGES = new Set<PageId>([
  'overview',
  'live-weather',
  'forecast',
  'global-map',
  'historical-weather',
  'climate-trends',
  'climate-projections',
  'country-comparison',
  'bangladesh',
  'extremes',
  'data-explorer',
  'insights',
  'data-sources',
  'about',
]);

function readPageFromHash(): PageId {
  const hash = window.location.hash.replace(/^#\/?/, '') as PageId;
  return VALID_PAGES.has(hash) ? hash : 'overview';
}

function locIdFor(loc: LocationInfo): string {
  return loc.id || `${loc.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${loc.latitude.toFixed(2)}-${loc.longitude.toFixed(2)}`;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activePage, setActivePageState] = useState<PageId>(() => readPageFromHash());

  const [selectedLocation, setSelectedLocationState] = useState<LocationInfo>(() => {
    try {
      const stored = localStorage.getItem('climascope_location');
      if (stored) {
        const parsed = JSON.parse(stored) as LocationInfo;
        if (typeof parsed.latitude === 'number' && typeof parsed.longitude === 'number') return parsed;
      }
    } catch {
      // ignore storage failure
    }
    return DEFAULT_LOCATION;
  });

  const [recentLocations, setRecentLocations] = useState<LocationInfo[]>(() => {
    try {
      const stored = localStorage.getItem('climascope_recent');
      if (stored) return JSON.parse(stored) as LocationInfo[];
    } catch {
      // ignore
    }
    return [DEFAULT_LOCATION];
  });

  const [savedLocations, setSavedLocations] = useState<LocationInfo[]>([]);

  const [units, setUnitsState] = useState<UnitPreferences>(() => {
    try {
      const stored = localStorage.getItem('climascope_units');
      if (stored) return JSON.parse(stored) as UnitPreferences;
    } catch {
      // ignore
    }
    return { temperature: 'C', windSpeed: 'kmh', precipitation: 'mm' };
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const stored = localStorage.getItem('climascope_theme');
      if (stored === 'dark' || stored === 'light') return stored;
    } catch {
      // ignore
    }
    return 'light';
  });

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('climascope_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Sync hash navigation
  useEffect(() => {
    const onHash = () => setActivePageState(readPageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Load saved locations from SQLite backend
  useEffect(() => {
    fetchSavedLocationsApi()
      .then((list) => setSavedLocations(list))
      .catch(() => {
        // non-blocking
      });
  }, []);

  const setActivePage = useCallback((page: PageId) => {
    setActivePageState(page);
    if (window.location.hash !== `#/${page}`) {
      window.location.hash = `#/${page}`;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const setSelectedLocation = useCallback((loc: LocationInfo) => {
    const normalized: LocationInfo = { ...loc, id: locIdFor(loc) };
    setSelectedLocationState(normalized);
    try {
      localStorage.setItem('climascope_location', JSON.stringify(normalized));
    } catch {
      // ignore
    }
    setRecentLocations((prev) => {
      const filtered = prev.filter((item) => locIdFor(item) !== normalized.id);
      const next = [normalized, ...filtered].slice(0, 8);
      try {
        localStorage.setItem('climascope_recent', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const isLocationSaved = useCallback(
    (loc: LocationInfo) => {
      const id = locIdFor(loc);
      return savedLocations.some((s) => locIdFor(s) === id);
    },
    [savedLocations]
  );

  const toggleSavedLocation = useCallback(
    async (loc: LocationInfo) => {
      const normalized: LocationInfo = { ...loc, id: locIdFor(loc) };
      const exists = savedLocations.some((s) => locIdFor(s) === normalized.id);
      try {
        if (exists) {
          const updated = await removeSavedLocationApi(normalized.id!);
          setSavedLocations(updated);
        } else {
          const updated = await saveLocationApi(normalized);
          setSavedLocations(updated);
        }
      } catch {
        // fallback optimistic update
        setSavedLocations((prev) =>
          exists ? prev.filter((s) => locIdFor(s) !== normalized.id) : [normalized, ...prev]
        );
      }
    },
    [savedLocations]
  );

  const setUnits = useCallback((updater: UnitPreferences | ((prev: UnitPreferences) => UnitPreferences)) => {
    setUnitsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('climascope_units', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'light' ? 'dark' : 'light'));
  }, []);

  return (
    <AppContext.Provider
      value={{
        activePage,
        setActivePage,
        selectedLocation,
        setSelectedLocation,
        recentLocations,
        savedLocations,
        toggleSavedLocation,
        isLocationSaved,
        units,
        setUnits,
        theme,
        toggleTheme,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
