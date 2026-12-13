import React from 'react';
import { AppShell } from './components/layout/AppShell';
import { AppProvider, useApp } from './context/AppContext';
import { AboutPage } from './pages/AboutPage';
import { BangladeshPage } from './pages/BangladeshPage';
import { ClimateProjectionsPage } from './pages/ClimateProjectionsPage';
import { ClimateTrendsPage } from './pages/ClimateTrendsPage';
import { CountryComparisonPage } from './pages/CountryComparisonPage';
import { DataExplorerPage } from './pages/DataExplorerPage';
import { DataSourcesPage } from './pages/DataSourcesPage';
import { ExtremesPage } from './pages/ExtremesPage';
import { ForecastPage } from './pages/ForecastPage';
import { GlobalMapPage } from './pages/GlobalMapPage';
import { HistoricalWeatherPage } from './pages/HistoricalWeatherPage';
import { InsightsPage } from './pages/InsightsPage';
import { LiveWeatherPage } from './pages/LiveWeatherPage';
import { OverviewPage } from './pages/OverviewPage';

function PageRouter() {
  const { activePage } = useApp();

  switch (activePage) {
    case 'overview':
      return <OverviewPage />;
    case 'live-weather':
      return <LiveWeatherPage />;
    case 'forecast':
      return <ForecastPage />;
    case 'global-map':
      return <GlobalMapPage />;
    case 'historical-weather':
      return <HistoricalWeatherPage />;
    case 'climate-trends':
      return <ClimateTrendsPage />;
    case 'climate-projections':
      return <ClimateProjectionsPage />;
    case 'country-comparison':
      return <CountryComparisonPage />;
    case 'bangladesh':
      return <BangladeshPage />;
    case 'extremes':
      return <ExtremesPage />;
    case 'data-explorer':
      return <DataExplorerPage />;
    case 'insights':
      return <InsightsPage />;
    case 'data-sources':
      return <DataSourcesPage />;
    case 'about':
      return <AboutPage />;
    default:
      return <OverviewPage />;
  }
}

export default function App() {
  return (
    <AppProvider>
      <AppShell>
        <PageRouter />
      </AppShell>
    </AppProvider>
  );
}
