# ClimaScope — Global Weather & Climate Data Explorer

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-0284c7.svg)](https://rifat-009.github.io/climascope-climate-explorer/)
[![License: MIT](https://img.shields.io/badge/License-MIT-16a34a.svg)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19-0ea5e9.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6.svg)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-16a34a.svg)](https://nodejs.org/)
[![Open Data](https://img.shields.io/badge/Data-Open--Meteo%20%7C%20ERA5%20%7C%20NASA%20POWER%20%7C%20World%20Bank-0f766e.svg)](#open-scientific-data-sources)

**Live Deployment:** [https://rifat-009.github.io/climascope-climate-explorer/](https://rifat-009.github.io/climascope-climate-explorer/)

**ClimaScope** is a full-stack environmental intelligence and meteorological analytics platform that I designed and built from scratch to unify real-time weather monitoring, interactive global mapping, multi-decade historical reanalysis, climate change anomaly detection, and CMIP6 climate model projections inside one scientifically rigorous interface.

Every metric, chart, table, and map marker in this application is driven by **100% real-world open scientific APIs**—zero mock datasets and zero API keys required for core weather and climate analysis. It supports both **full-stack Node.js + Express + SQLite mode** and **zero-backend static deployment (GitHub Pages)** via automatic CORS-enabled direct scientific API fallback.

---

## Live Visual Showcase

### 1. Global Weather & Climate Overview
Real-time KPI telemetry, 24-hour numerical weather prediction (NWP) temperature curves, 7-day daily outlooks, and global station rankings with live unit switching (`°C / °F`, `km/h / mph / m/s`, `mm / in`) and dual light/dark themes.

![ClimaScope Global Overview Dashboard](docs/screenshots/overview-dashboard.png)

---

### 2. Interactive Global Weather Map (Open-Meteo + Leaflet)
Live point-sampled weather across **41 major global cities** rendered on an interactive Leaflet map with color-coded numeric station badges, 6 meteorological layers (*Temperature, Precipitation, Wind Speed, Relative Humidity, Cloud Cover, Weather Conditions*), basemap switching (*Standard OSM, Terrain, Satellite*), in-map geocoding search, and **click-anywhere-on-Earth** real-time coordinate weather lookups.

![ClimaScope Interactive Global Weather Map](docs/screenshots/global-weather-map.png)

---

### 3. Long-Term Climate Trends & Temperature Anomalies (ECMWF ERA5)
Multi-decade reanalysis analysis (1940–Present) with configurable reference baselines (`1961–1990`, `1981–2010`, `1991–2020`), annual temperature anomaly bars, ordinary least squares (OLS) decadal warming slopes with $R^2$ goodness-of-fit, decadal distribution comparisons, and data coverage transparency.

![ClimaScope Climate Trends and Anomalies](docs/screenshots/climate-trends.png)

---

### 4. Dedicated Bangladesh Weather & Climate Hub
Regional environmental intelligence covering **9 major Bangladeshi cities and coastal hubs** (*Dhaka, Chattogram, Sylhet, Rajshahi, Khulna, Barishal, Rangpur, Mymensingh, Cox's Bazar*), pairing live Open-Meteo city conditions and local ERA5 reanalysis trends against national area-weighted World Bank CCKP benchmarks.

![ClimaScope Bangladesh Climate Insights](docs/screenshots/bangladesh-hub.png)

---

## Key Features (14 Integrated Modules)

| Category | Module | Capabilities |
| :--- | :--- | :--- |
| **Weather** | **Global Overview** | 6 live KPI cards, 24-hour temperature curve, 7-day forecast outlook, global station preview map, and warmest cities bar chart. |
| **Weather** | **Live Weather Explorer** | Real-time NWP atmospheric telemetry (temperature, feels-like, humidity, dew point context, wind speed/direction/gusts, pressure, visibility, UV index, sunrise/sunset). |
| **Weather** | **Weather Forecast (3–16 Days)** | Hourly and daily interactive charts for temperature, precipitation probability/sum, wind speed, humidity, and UV index. |
| **Weather** | **Global Weather Map** | 41 monitored cities in one batched free Open-Meteo call, 6 weather layers, 3 basemaps (OSM/Terrain/Satellite), region filtering, city search, and click-anywhere live coordinate weather lookup. |
| **Climate & Trends** | **Historical Weather Analysis** | Daily, monthly, annual, and climatology views powered by **ECMWF ERA5 / ERA5-Land** (1940–Present) and **NASA POWER** (1981–Present, including solar irradiance). |
| **Climate & Trends** | **Climate Trends & Anomalies** | Configurable analysis windows & WMO baselines, annual anomaly deviation charts, OLS linear regression rates (`°C/decade`, `mm/decade`), and decadal comparison tables. |
| **Climate & Trends** | **Climate Projections** | Multi-model **CMIP6 HighResMIP** daily-aggregated annual projections (1950–2050) alongside **World Bank CCKP** country-level SSP1-2.6, SSP2-4.5, SSP3-7.0, and SSP5-8.5 pathways. |
| **Climate & Trends** | **Country Comparison** | Side-by-side historical climate comparison across **18 countries** using true national area-weighted ERA5 averages from World Bank CCKP. |
| **Regional & Extremes** | **Bangladesh Insights** | 9 Bangladeshi divisions & coastal stations with live station map, monsoon seasonality, city ERA5 trends, and national BGD comparison. |
| **Regional & Extremes** | **Weather Extremes** | User-configurable extreme thresholds (hot days, cold days, heavy precipitation days, dry day cutoff), maximum consecutive dry/wet spell counters, and top extreme event logs. |
| **Data & Reference** | **Data Explorer** | Server-side SQLite-backed searchable, filterable, sortable, paginated archive of collected meteorological records. |
| **Data & Reference** | **Analytical Insights** | Deterministic statistical synthesis of ERA5 warming rates, seasonality, and anomalies, plus optional server-side narrative climate briefings. |
| **Data & Reference** | **Data Sources & Sync Logs** | Full provenance directory, spatial/temporal resolutions, licenses, and real-time API cache/sync status table. |
| **Data & Reference** | **About & Methodology** | Scientific documentation explaining NWP vs. reanalysis vs. climate projections, anomaly formulas, OLS regression, and quality-control rules. |

---

## Open Scientific Data Sources

All primary data sources work **out of the box without any API key**:

| Source | Dataset / Model | Coverage & Resolution | License |
| :--- | :--- | :--- | :--- |
| **Open-Meteo Forecast API** | Seamless Best-Match NWP (ECMWF / NOAA GFS / DWD ICON) | Global · 1–11 km · Current & 16-day forecast | CC BY 4.0 |
| **Open-Meteo Geocoding API** | GeoNames Global Place Search | Global cities & coordinate lookup | CC BY 4.0 |
| **Open-Meteo Historical API** | Copernicus ECMWF ERA5 & ERA5-Land Reanalysis | Global · 9–25 km · 1940–Present (daily) | CC BY 4.0 |
| **Open-Meteo Climate API** | CMIP6 HighResMIP Downscaled GCMs (7 models) | Global · ~10 km · 1950–2050 | CC BY 4.0 |
| **NASA POWER Daily API** | MERRA-2 & CERES Satellite Assimilation | Global · 0.5° × 0.625° · 1981–Present | Public Domain |
| **World Bank CCKP v1** | National ERA5 & CMIP6 SSP Ensemble Medians | National area-weighted · 1950–2099 | CC BY 4.0 |
| **OpenStreetMap & Esri Basemaps** | Standard OSM, World Topo, Dark Gray Canvas, World Imagery | Global interactive map tiles | ODbL / Esri |

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                     React 19 + TypeScript + Vite 8 SPA                       │
│   Tailwind CSS v4 · Recharts Analytics · Leaflet Interactive Weather Map     │
└────────────────────────────────────┬─────────────────────────────────────────┘
                                     │ Typed REST API (/api/*)
┌────────────────────────────────────▼─────────────────────────────────────────┐
│                    Express 4 Backend Server (server.ts)                      │
│  • Zod Request Validation & Coordinate Bounds Enforcement                    │
│  • Allowlisted HTTPS Upstream Client (Host Spacing + Retry-After Backoff)    │
│  • Scientific Analytics Engine (Anomalies, OLS Regression, Extremes, QC)     │
│  • Formula-Safe CSV & Multi-Sheet Excel (.xlsx) Export Engine                │
└───────────────┬──────────────────────────────────────────┬───────────────────┘
                │                                          │
┌───────────────▼────────────────────┐   ┌─────────────────▼───────────────────┐
│  Node 22 Built-in SQLite (WAL)     │   │    Verified Open Scientific APIs    │
│  • api_cache (TTL-based)           │   │  • Open-Meteo (Forecast/ERA5/CMIP6) │
│  • explorer_records (indexed)      │   │  • NASA POWER (MERRA-2 / CERES)     │
│  • saved_locations & sync_logs     │   │  • World Bank CCKP v1               │
└────────────────────────────────────┘   └─────────────────────────────────────┘
```

### Engineering & Scientific Rigor Highlights
- **Strict Data Separation**: Current weather (NWP), historical reanalysis (ERA5 / MERRA-2), and future climate scenarios (CMIP6) are explicitly labeled and never conflated.
- **Quality Control (`QC`) Pipeline**: Strips missing-value sentinels (such as NASA POWER `-999`), enforces physical meteorological bounds, preserves true `0.0 mm` precipitation values, and requires $\ge 80\%$ annual data coverage before computing OLS warming trends.
- **Resilient Server-Side Caching**: Built-in `node:sqlite` (WAL mode) with per-endpoint TTL caching (10 min for live forecasts, 24h for historical archives, 7 days for climate trends/projections), in-flight request deduplication, and automatic `Retry-After` backoff.
- **Security by Design**: Strict upstream domain allowlisting, Zod query/body schema validation, DOM-only Leaflet popup/marker construction (`document.createElement` + `textContent` — zero raw HTML string injection), and CSV/Excel formula-injection neutralization.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Recharts, Leaflet, Lucide Icons
- **Backend**: Node.js 22+, Express 4, Zod, SheetJS (`xlsx`), built-in `node:sqlite` (`DatabaseSync`)
- **Testing & Tooling**: Node.js native test runner (`tsx --test`), TypeScript strict type checking (`tsc --noEmit`)

---

## Getting Started

### Prerequisites
- **Node.js 22.5+** (required for built-in `node:sqlite`)
- **npm 10+**

### Installation & Local Development

```bash
# 1. Clone the repository
git clone https://github.com/Rifat-009/climascope-climate-explorer.git
cd climascope-climate-explorer

# 2. Install dependencies
npm install

# 3. (Optional) Configure environment variables
cp .env.example .env

# 4. Start the full-stack Express + Vite dev server on http://localhost:3000
npm run dev
```

### Deploying to GitHub Pages
This repository includes a preconfigured GitHub Actions workflow (`.github/workflows/deploy-pages.yml`):
1. Push your code to the `main` branch.
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. The workflow automatically builds the Vite static bundle with `VITE_BASE_PATH=/climascope-climate-explorer/` and `VITE_STATIC_MODE=true`, adds `.nojekyll` and `404.html`, and publishes to `https://rifat-009.github.io/climascope-climate-explorer/`.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Express API server with Vite middleware on port `3000`. |
| `npm run build` | Compiles the production frontend bundle into `dist/`. |
| `npm run start` | Runs the production Express server serving `dist/` and all `/api/*` endpoints. |
| `npm run lint` | Runs TypeScript static analysis (`tsc --noEmit`). |
| `npm test` | Runs automated unit tests for unit conversions, QC sanitization, anomalies, OLS trends, and extreme spell counters. |

### Environment Variables

All core weather, map, historical ERA5, NASA POWER, and World Bank climate features work **without setting any environment variables**. Optional settings in `.env.example`:

- `APP_URL` — Public URL of the deployed app (defaults to `http://localhost:3000`).
- `GEMINI_API_KEY` — Optional server-side key to enable narrative summaries of pre-calculated ERA5 climate statistics on the Analytical Insights page.

---

## API Reference

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/api/health` | `GET` | Server health check & capability status |
| `/api/locations/search?q=` | `GET` | Global city & coordinate geocoding via Open-Meteo |
| `/api/weather/summary` | `GET` | Combined location forecast + 41-city global map snapshot |
| `/api/weather/current` | `GET` | Current weather & 7-day forecast for a coordinate |
| `/api/weather/forecast` | `GET` | Hourly & daily NWP forecast (1–16 days) |
| `/api/weather/global-map` | `GET` | Batched live weather across 41 global monitoring cities |
| `/api/weather/point?lat=&lon=` | `GET` | Live Open-Meteo weather for any clicked or searched coordinates |
| `/api/weather/historical` | `GET` | Daily, monthly, annual & climatology series (ERA5 or NASA POWER) |
| `/api/climate/trends` | `GET` | Multi-decade anomalies, decadal comparisons & OLS warming trends |
| `/api/climate/projections` | `GET` | CMIP6 HighResMIP + World Bank CCKP multi-scenario projections |
| `/api/climate/compare` | `GET` | National area-weighted climate comparison across countries |
| `/api/analytics/extremes` | `GET` | Threshold exceedance counts, dry/wet spell analysis & extreme records |
| `/api/bangladesh/overview` | `GET` | Live conditions for 9 Bangladeshi cities + ERA5 & national BGD trends |
| `/api/explorer/records` | `GET` | Filtered, sorted & paginated SQLite archive of collected records |
| `/api/export` | `POST` | Generates formula-safe `.csv` or multi-sheet `.xlsx` exports with metadata |

---

## Project Structure

```text
├── server.ts                            # Express API routes, Zod schemas, export engine & Vite entry
├── src/
│   ├── App.tsx                          # App shell & 14-page navigation router
│   ├── context/AppContext.tsx           # Global location, unit system, theme & saved places state
│   ├── types/climate.ts                 # Shared TypeScript domain contracts
│   ├── lib/
│   │   ├── api/client.ts                # Typed frontend API client
│   │   ├── calculations/
│   │   │   ├── analytics.ts             # QC, aggregations, anomalies, OLS regression & extremes
│   │   │   └── units.ts                 # Unit conversions, WMO 4677 decoder & formatters
│   │   └── data/presets.ts              # 41 global cities, 9 Bangladesh hubs, 18 countries, CMIP6 models
│   ├── components/
│   │   ├── layout/AppShell.tsx          # Responsive sidebar, global search bar & unit/theme controls
│   │   ├── maps/WeatherMapCanvas.tsx    # Interactive Leaflet weather map engine
│   │   └── ui/Common.tsx                # Shared KPI cards, panels, export buttons & source banners
│   ├── pages/                           # 14 modular feature pages
│   └── server/
│       ├── db.ts                        # Node SQLite schema, WAL setup, cache & explorer queries
│       └── services/
│           ├── httpClient.ts            # Allowlisted HTTPS fetcher with caching & backoff
│           ├── weatherClimateService.ts # Open-Meteo, NASA POWER & World Bank CCKP adapters
│           └── geminiExplainer.ts       # Optional server-side statistical climate briefing engine
├── tests/unit/analytics.test.ts         # Automated unit tests for meteorological calculations
├── docs/
│   ├── DATA_SOURCES.md                  # Detailed data provenance & endpoint documentation
│   └── screenshots/                     # Live application screenshots
├── LICENSE                              # MIT License
└── README.md
```

---

## Author & Contribution

**Arafatullah Rifat** — *Creator, Full-Stack Developer & Data Architect*
- Email: `arafatullahrifat09@gmail.com`

### My Contributions
- **End-to-End Architecture & UI/UX Design**: Designed the 14-module responsive environmental analytics interface with consistent scientific typography, light/dark theme support, and live unit conversion across every visualization.
- **Multi-Source Open Data Integration**: Engineered the server-side Express + TypeScript integration layer unifying Open-Meteo (Forecast, Geocoding, ERA5 Archive, CMIP6 Climate), NASA POWER, and World Bank CCKP with allowlisted requests, SQLite TTL caching, and rate-limit resilience.
- **Interactive Geospatial Mapping**: Built the Leaflet-powered Global Weather Map supporting 41 monitored cities in a single batched API call, 6 switchable meteorological layers, multiple free basemaps, in-map geocoding search, and click-anywhere live coordinate weather queries.
- **Climate Analytics & Verification Engine**: Implemented and unit-tested meteorological quality control, monthly/annual aggregations, WMO baseline temperature anomaly calculations, OLS decadal trend regression, extreme weather spell detection, and formula-safe CSV/Excel export pipelines.

---

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for full details.
