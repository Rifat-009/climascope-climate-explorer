import type { PrecipitationUnit, TemperatureUnit, WindSpeedUnit } from '../../types/climate';

export function convertTemperature(valueC: number | null | undefined, unit: TemperatureUnit): number | null {
  if (valueC === null || valueC === undefined || !Number.isFinite(valueC)) return null;
  if (unit === 'F') {
    return (valueC * 9) / 5 + 32;
  }
  return valueC;
}

export function convertTemperatureDelta(deltaC: number | null | undefined, unit: TemperatureUnit): number | null {
  if (deltaC === null || deltaC === undefined || !Number.isFinite(deltaC)) return null;
  if (unit === 'F') {
    return (deltaC * 9) / 5;
  }
  return deltaC;
}

export function convertWindSpeed(valueKmh: number | null | undefined, unit: WindSpeedUnit): number | null {
  if (valueKmh === null || valueKmh === undefined || !Number.isFinite(valueKmh)) return null;
  if (unit === 'mph') return valueKmh * 0.621371;
  if (unit === 'ms') return valueKmh / 3.6;
  return valueKmh;
}

export function convertPrecipitation(valueMm: number | null | undefined, unit: PrecipitationUnit): number | null {
  if (valueMm === null || valueMm === undefined || !Number.isFinite(valueMm)) return null;
  if (unit === 'in') return valueMm / 25.4;
  return valueMm;
}

export function temperatureUnitSymbol(unit: TemperatureUnit): string {
  return unit === 'F' ? '°F' : '°C';
}

export function windSpeedUnitSymbol(unit: WindSpeedUnit): string {
  if (unit === 'mph') return 'mph';
  if (unit === 'ms') return 'm/s';
  return 'km/h';
}

export function precipitationUnitSymbol(unit: PrecipitationUnit): string {
  return unit === 'in' ? 'in' : 'mm';
}

export function formatNumber(value: number | null | undefined, decimals = 1, fallback = '—'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  return value.toFixed(decimals);
}

export function formatSignedNumber(value: number | null | undefined, decimals = 2, fallback = '—'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return fallback;
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}`;
}

export function formatTemperature(valueC: number | null | undefined, unit: TemperatureUnit, decimals = 1): string {
  const converted = convertTemperature(valueC, unit);
  if (converted === null) return '—';
  return `${converted.toFixed(decimals)}${temperatureUnitSymbol(unit)}`;
}

export function formatTemperatureDelta(deltaC: number | null | undefined, unit: TemperatureUnit, decimals = 2): string {
  const converted = convertTemperatureDelta(deltaC, unit);
  if (converted === null) return '—';
  const sign = converted > 0 ? '+' : '';
  return `${sign}${converted.toFixed(decimals)}${temperatureUnitSymbol(unit)}`;
}

export function formatWindSpeed(valueKmh: number | null | undefined, unit: WindSpeedUnit, decimals = 1): string {
  const converted = convertWindSpeed(valueKmh, unit);
  if (converted === null) return '—';
  return `${converted.toFixed(decimals)} ${windSpeedUnitSymbol(unit)}`;
}

export function formatPrecipitation(valueMm: number | null | undefined, unit: PrecipitationUnit, decimals = 1): string {
  const converted = convertPrecipitation(valueMm, unit);
  if (converted === null) return '—';
  return `${converted.toFixed(decimals)} ${precipitationUnitSymbol(unit)}`;
}

export function degreesToCompass(deg: number | null | undefined): string {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) return '—';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const normalized = ((deg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 22.5) % 16];
}

/**
 * WMO Weather Interpretation Codes (WW 4677) used by Open-Meteo.
 */
export function decodeWmoCode(code: number | null | undefined): { label: string; group: 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm' | 'unknown' } {
  if (code === null || code === undefined || !Number.isFinite(code)) {
    return { label: 'Unavailable', group: 'unknown' };
  }
  switch (code) {
    case 0: return { label: 'Clear sky', group: 'clear' };
    case 1: return { label: 'Mainly clear', group: 'clear' };
    case 2: return { label: 'Partly cloudy', group: 'cloudy' };
    case 3: return { label: 'Overcast', group: 'cloudy' };
    case 45: return { label: 'Fog', group: 'fog' };
    case 48: return { label: 'Depositing rime fog', group: 'fog' };
    case 51: return { label: 'Light drizzle', group: 'rain' };
    case 53: return { label: 'Moderate drizzle', group: 'rain' };
    case 55: return { label: 'Dense drizzle', group: 'rain' };
    case 56: return { label: 'Light freezing drizzle', group: 'rain' };
    case 57: return { label: 'Dense freezing drizzle', group: 'rain' };
    case 61: return { label: 'Slight rain', group: 'rain' };
    case 63: return { label: 'Moderate rain', group: 'rain' };
    case 65: return { label: 'Heavy rain', group: 'rain' };
    case 66: return { label: 'Light freezing rain', group: 'rain' };
    case 67: return { label: 'Heavy freezing rain', group: 'rain' };
    case 71: return { label: 'Slight snowfall', group: 'snow' };
    case 73: return { label: 'Moderate snowfall', group: 'snow' };
    case 75: return { label: 'Heavy snowfall', group: 'snow' };
    case 77: return { label: 'Snow grains', group: 'snow' };
    case 80: return { label: 'Slight rain showers', group: 'rain' };
    case 81: return { label: 'Moderate rain showers', group: 'rain' };
    case 82: return { label: 'Violent rain showers', group: 'rain' };
    case 85: return { label: 'Slight snow showers', group: 'snow' };
    case 86: return { label: 'Heavy snow showers', group: 'snow' };
    case 95: return { label: 'Thunderstorm', group: 'storm' };
    case 96: return { label: 'Thunderstorm with slight hail', group: 'storm' };
    case 99: return { label: 'Thunderstorm with heavy hail', group: 'storm' };
    default: return { label: `Weather code ${code}`, group: 'unknown' };
  }
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const parts = iso.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function formatHourLabel(iso: string): string {
  if (!iso || iso.length < 16) return iso;
  return iso.slice(11, 16);
}
