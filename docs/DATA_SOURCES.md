# Verified Data Sources & Scientific Methodology

## Active Zero-Key Data Sources (Verified Live)
1. **Open-Meteo Forecast API** (`https://api.open-meteo.com/v1/forecast`) — Current NWP weather, hourly & daily forecasts (1–16d), multi-city global map batching. License: CC BY 4.0 (non-commercial free tier).
2. **Open-Meteo Geocoding API** (`https://geocoding-api.open-meteo.com/v1/search`) — Global city, region, and coordinate lookup. License: CC BY 4.0.
3. **Open-Meteo Historical Weather API (ERA5 / ERA5-Land)** (`https://archive-api.open-meteo.com/v1/archive`) — Gridded daily reanalysis from 1940 to ~5 days before present (9–25 km resolution). License: CC BY 4.0 (contains modified Copernicus C3S ERA5 information).
4. **Open-Meteo CMIP6 HighResMIP Climate API** (`https://climate-api.open-meteo.com/v1/climate`) — Bias-corrected downscaled (10 km) daily simulations 1950–2050 across CMCC-CM2-VHR4, EC-Earth3P-HR, MRI-AGCM3-2-S, MPI-ESM1-2-XR, FGOALS-f3-H, and HiRAM-SIT-HR. License: CC BY 4.0.
5. **NASA POWER Daily Point API** (`https://power.larc.nasa.gov/api/temporal/daily/point`) — MERRA-2 meteorological assimilation and CERES solar radiation (1981–present, ~55 km grid). License: Public Domain (NASA Open Data).
6. **World Bank Climate Change Knowledge Portal (CCKP v1)** (`https://cckpapi.worldbank.org/cckp/v1/`) — National area-weighted ERA5 historical series (1950–2022) and CMIP6 ensemble median projections (SSP1-2.6, SSP2-4.5, SSP3-7.0, SSP5-8.5; 2020–2099). License: CC BY 4.0.

## Optional Credentialed Sources (Server-Side Env Vars)
- **NOAA Climate Data Online (CDO v2)**: Requires `NOAA_CDO_TOKEN`.
- **Copernicus Climate Data Store (CDS)**: Requires `CDS_API_KEY`.

## Core Calculations
- **Temperature Anomaly**: `T_annual(year) - Mean(T_annual over baseline period)` with ≥80% daily coverage required.
- **Linear Trend**: Ordinary Least Squares (OLS) slope per year, multiplied by 10 for change per decade, reported with R² and sample size `n`.
- **Quality Control**: Missing values remain `null` (never fabricated); `0 mm` precipitation is preserved as valid zero; NASA POWER `-999` fill sentinels are stripped to `null`.
