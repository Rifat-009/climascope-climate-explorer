import React, { Suspense, lazy } from 'react';
import { AppShell } from './components/layout/AppShell';
import { LoadingGrid } from './components/ui/Common';
import { AppProvider, useApp } from './context/AppContext';
import { OverviewPage } from './pages/OverviewPage';

const LiveWeatherPage = lazy(() =>
  import('./pages/LiveWeatherPage').then((m) => ({ default: m.LiveWeatherPage }))
);
const ForecastPage = lazy(() =>
  import('./pages/ForecastPage').then((m) => ({ default: m.ForecastPage }))
);
const GlobalMapPage = lazy(() =>
  import('./pages/GlobalMapPage').then((m) => ({ default: m.GlobalMapPage }))
);
const HistoricalWeatherPage = lazy(() =>
  import('./pages/HistoricalWeatherPage').then((m) => ({ default: m.HistoricalWeatherPage }))
);
const ClimateTrendsPage = lazy(() =>
  import('./pages/ClimateTrendsPage').then((m) => ({ default: m.ClimateTrendsPage }))
);
const ClimateProjectionsPage = lazy(() =>
  import('./pages/ClimateProjectionsPage').then((m) => ({ default: m.ClimateProjectionsPage }))
);
const CountryComparisonPage = lazy(() =>
  import('./pages/CountryComparisonPage').then((m) => ({ default: m.CountryComparisonPage }))
);
const BangladeshPage = lazy(() =>
  import('./pages/BangladeshPage').then((m) => ({ default: m.BangladeshPage }))
);
const ExtremesPage = lazy(() =>
  import('./pages/ExtremesPage').then((m) => ({ default: m.ExtremesPage }))
);
const DataExplorerPage = lazy(() =>
  import('./pages/DataExplorerPage').then((m) => ({ default: m.DataExplorerPage }))
);
const InsightsPage = lazy(() =>
  import('./pages/InsightsPage').then((m) => ({ default: m.InsightsPage }))
);
const DataSourcesPage = lazy(() =>
  import('./pages/DataSourcesPage').then((m) => ({ default: m.DataSourcesPage }))
);
const AboutPage = lazy(() =>
  import('./pages/AboutPage').then((m) => ({ default: m.AboutPage }))
);

function PageRouter() {
  const { activePage } = useApp();

  const renderPage = () => {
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
  };

  return <Suspense fallback={<LoadingGrid cards={4} showChart />}>{renderPage()}</Suspense>;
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
