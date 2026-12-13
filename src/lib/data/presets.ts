import type { CountryOption, LocationInfo } from '../../types/climate';

export const DEFAULT_LOCATION: LocationInfo = {
  id: 'dhaka-bd',
  name: 'Dhaka',
  admin1: 'Dhaka Division',
  country: 'Bangladesh',
  countryCode: 'BD',
  latitude: 23.7104,
  longitude: 90.4074,
  timezone: 'Asia/Dhaka',
  elevation: 23,
  population: 10356500,
};

export const BANGLADESH_CITIES: Array<LocationInfo & { division: string; coastal: boolean }> = [
  { id: 'dhaka-bd', name: 'Dhaka', admin1: 'Dhaka Division', division: 'Dhaka', country: 'Bangladesh', countryCode: 'BD', latitude: 23.7104, longitude: 90.4074, timezone: 'Asia/Dhaka', elevation: 23, coastal: false },
  { id: 'chattogram-bd', name: 'Chattogram', admin1: 'Chattogram Division', division: 'Chattogram', country: 'Bangladesh', countryCode: 'BD', latitude: 22.3384, longitude: 91.8317, timezone: 'Asia/Dhaka', elevation: 15, coastal: true },
  { id: 'sylhet-bd', name: 'Sylhet', admin1: 'Sylhet Division', division: 'Sylhet', country: 'Bangladesh', countryCode: 'BD', latitude: 24.8949, longitude: 91.8687, timezone: 'Asia/Dhaka', elevation: 35, coastal: false },
  { id: 'rajshahi-bd', name: 'Rajshahi', admin1: 'Rajshahi Division', division: 'Rajshahi', country: 'Bangladesh', countryCode: 'BD', latitude: 24.3745, longitude: 88.6042, timezone: 'Asia/Dhaka', elevation: 23, coastal: false },
  { id: 'khulna-bd', name: 'Khulna', admin1: 'Khulna Division', division: 'Khulna', country: 'Bangladesh', countryCode: 'BD', latitude: 22.8456, longitude: 89.5403, timezone: 'Asia/Dhaka', elevation: 9, coastal: true },
  { id: 'barishal-bd', name: 'Barishal', admin1: 'Barishal Division', division: 'Barishal', country: 'Bangladesh', countryCode: 'BD', latitude: 22.701, longitude: 90.3535, timezone: 'Asia/Dhaka', elevation: 4, coastal: true },
  { id: 'rangpur-bd', name: 'Rangpur', admin1: 'Rangpur Division', division: 'Rangpur', country: 'Bangladesh', countryCode: 'BD', latitude: 25.7439, longitude: 89.2752, timezone: 'Asia/Dhaka', elevation: 34, coastal: false },
  { id: 'mymensingh-bd', name: 'Mymensingh', admin1: 'Mymensingh Division', division: 'Mymensingh', country: 'Bangladesh', countryCode: 'BD', latitude: 24.7471, longitude: 90.4203, timezone: 'Asia/Dhaka', elevation: 19, coastal: false },
  { id: 'coxs-bazar-bd', name: "Cox's Bazar", admin1: 'Chattogram Division', division: 'Chattogram', country: 'Bangladesh', countryCode: 'BD', latitude: 21.4272, longitude: 92.0058, timezone: 'Asia/Dhaka', elevation: 12, coastal: true },
];

export const GLOBAL_MONITORING_CITIES: Array<{
  id: string;
  name: string;
  country: string;
  countryCode: string;
  region: string;
  latitude: number;
  longitude: number;
  timezone: string;
}> = [
  { id: 'dhaka-bd', name: 'Dhaka', country: 'Bangladesh', countryCode: 'BD', region: 'South Asia', latitude: 23.7104, longitude: 90.4074, timezone: 'Asia/Dhaka' },
  { id: 'chattogram-bd', name: 'Chattogram', country: 'Bangladesh', countryCode: 'BD', region: 'South Asia', latitude: 22.3384, longitude: 91.8317, timezone: 'Asia/Dhaka' },
  { id: 'sylhet-bd', name: 'Sylhet', country: 'Bangladesh', countryCode: 'BD', region: 'South Asia', latitude: 24.8949, longitude: 91.8687, timezone: 'Asia/Dhaka' },
  { id: 'kolkata-in', name: 'Kolkata', country: 'India', countryCode: 'IN', region: 'South Asia', latitude: 22.5726, longitude: 88.3639, timezone: 'Asia/Kolkata' },
  { id: 'new-delhi-in', name: 'New Delhi', country: 'India', countryCode: 'IN', region: 'South Asia', latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata' },
  { id: 'mumbai-in', name: 'Mumbai', country: 'India', countryCode: 'IN', region: 'South Asia', latitude: 19.076, longitude: 72.8777, timezone: 'Asia/Kolkata' },
  { id: 'karachi-pk', name: 'Karachi', country: 'Pakistan', countryCode: 'PK', region: 'South Asia', latitude: 24.8607, longitude: 67.0011, timezone: 'Asia/Karachi' },
  { id: 'kathmandu-np', name: 'Kathmandu', country: 'Nepal', countryCode: 'NP', region: 'South Asia', latitude: 27.7172, longitude: 85.324, timezone: 'Asia/Kathmandu' },
  { id: 'colombo-lk', name: 'Colombo', country: 'Sri Lanka', countryCode: 'LK', region: 'South Asia', latitude: 6.9271, longitude: 79.8612, timezone: 'Asia/Colombo' },
  { id: 'bangkok-th', name: 'Bangkok', country: 'Thailand', countryCode: 'TH', region: 'Southeast Asia', latitude: 13.7563, longitude: 100.5018, timezone: 'Asia/Bangkok' },
  { id: 'singapore-sg', name: 'Singapore', country: 'Singapore', countryCode: 'SG', region: 'Southeast Asia', latitude: 1.3521, longitude: 103.8198, timezone: 'Asia/Singapore' },
  { id: 'jakarta-id', name: 'Jakarta', country: 'Indonesia', countryCode: 'ID', region: 'Southeast Asia', latitude: -6.2088, longitude: 106.8456, timezone: 'Asia/Jakarta' },
  { id: 'manila-ph', name: 'Manila', country: 'Philippines', countryCode: 'PH', region: 'Southeast Asia', latitude: 14.5995, longitude: 120.9842, timezone: 'Asia/Manila' },
  { id: 'tokyo-jp', name: 'Tokyo', country: 'Japan', countryCode: 'JP', region: 'East Asia', latitude: 35.6762, longitude: 139.6503, timezone: 'Asia/Tokyo' },
  { id: 'seoul-kr', name: 'Seoul', country: 'South Korea', countryCode: 'KR', region: 'East Asia', latitude: 37.5665, longitude: 126.978, timezone: 'Asia/Seoul' },
  { id: 'beijing-cn', name: 'Beijing', country: 'China', countryCode: 'CN', region: 'East Asia', latitude: 39.9042, longitude: 116.4074, timezone: 'Asia/Shanghai' },
  { id: 'shanghai-cn', name: 'Shanghai', country: 'China', countryCode: 'CN', region: 'East Asia', latitude: 31.2304, longitude: 121.4737, timezone: 'Asia/Shanghai' },
  { id: 'sydney-au', name: 'Sydney', country: 'Australia', countryCode: 'AU', region: 'Oceania', latitude: -33.8688, longitude: 151.2093, timezone: 'Australia/Sydney' },
  { id: 'auckland-nz', name: 'Auckland', country: 'New Zealand', countryCode: 'NZ', region: 'Oceania', latitude: -36.8509, longitude: 174.7645, timezone: 'Pacific/Auckland' },
  { id: 'london-gb', name: 'London', country: 'United Kingdom', countryCode: 'GB', region: 'Europe', latitude: 51.5074, longitude: -0.1278, timezone: 'Europe/London' },
  { id: 'paris-fr', name: 'Paris', country: 'France', countryCode: 'FR', region: 'Europe', latitude: 48.8566, longitude: 2.3522, timezone: 'Europe/Paris' },
  { id: 'berlin-de', name: 'Berlin', country: 'Germany', countryCode: 'DE', region: 'Europe', latitude: 52.52, longitude: 13.405, timezone: 'Europe/Berlin' },
  { id: 'madrid-es', name: 'Madrid', country: 'Spain', countryCode: 'ES', region: 'Europe', latitude: 40.4168, longitude: -3.7038, timezone: 'Europe/Madrid' },
  { id: 'rome-it', name: 'Rome', country: 'Italy', countryCode: 'IT', region: 'Europe', latitude: 41.9028, longitude: 12.4964, timezone: 'Europe/Rome' },
  { id: 'stockholm-se', name: 'Stockholm', country: 'Sweden', countryCode: 'SE', region: 'Europe', latitude: 59.3293, longitude: 18.0686, timezone: 'Europe/Stockholm' },
  { id: 'reykjavik-is', name: 'Reykjavik', country: 'Iceland', countryCode: 'IS', region: 'Europe', latitude: 64.1466, longitude: -21.9426, timezone: 'Atlantic/Reykjavik' },
  { id: 'istanbul-tr', name: 'Istanbul', country: 'Turkey', countryCode: 'TR', region: 'Middle East & Europe', latitude: 41.0082, longitude: 28.9784, timezone: 'Europe/Istanbul' },
  { id: 'dubai-ae', name: 'Dubai', country: 'United Arab Emirates', countryCode: 'AE', region: 'Middle East', latitude: 25.2048, longitude: 55.2708, timezone: 'Asia/Dubai' },
  { id: 'riyadh-sa', name: 'Riyadh', country: 'Saudi Arabia', countryCode: 'SA', region: 'Middle East', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh' },
  { id: 'cairo-eg', name: 'Cairo', country: 'Egypt', countryCode: 'EG', region: 'Africa', latitude: 30.0444, longitude: 31.2357, timezone: 'Africa/Cairo' },
  { id: 'lagos-ng', name: 'Lagos', country: 'Nigeria', countryCode: 'NG', region: 'Africa', latitude: 6.5244, longitude: 3.3792, timezone: 'Africa/Lagos' },
  { id: 'nairobi-ke', name: 'Nairobi', country: 'Kenya', countryCode: 'KE', region: 'Africa', latitude: -1.2921, longitude: 36.8219, timezone: 'Africa/Nairobi' },
  { id: 'cape-town-za', name: 'Cape Town', country: 'South Africa', countryCode: 'ZA', region: 'Africa', latitude: -33.9249, longitude: 18.4241, timezone: 'Africa/Johannesburg' },
  { id: 'new-york-us', name: 'New York', country: 'United States', countryCode: 'US', region: 'North America', latitude: 40.7128, longitude: -74.006, timezone: 'America/New_York' },
  { id: 'miami-us', name: 'Miami', country: 'United States', countryCode: 'US', region: 'North America', latitude: 25.7617, longitude: -80.1918, timezone: 'America/New_York' },
  { id: 'san-francisco-us', name: 'San Francisco', country: 'United States', countryCode: 'US', region: 'North America', latitude: 37.7749, longitude: -122.4194, timezone: 'America/Los_Angeles' },
  { id: 'toronto-ca', name: 'Toronto', country: 'Canada', countryCode: 'CA', region: 'North America', latitude: 43.6532, longitude: -79.3832, timezone: 'America/Toronto' },
  { id: 'mexico-city-mx', name: 'Mexico City', country: 'Mexico', countryCode: 'MX', region: 'North America', latitude: 19.4326, longitude: -99.1332, timezone: 'America/Mexico_City' },
  { id: 'sao-paulo-br', name: 'Sao Paulo', country: 'Brazil', countryCode: 'BR', region: 'South America', latitude: -23.5505, longitude: -46.6333, timezone: 'America/Sao_Paulo' },
  { id: 'buenos-aires-ar', name: 'Buenos Aires', country: 'Argentina', countryCode: 'AR', region: 'South America', latitude: -34.6037, longitude: -58.3816, timezone: 'America/Argentina/Buenos_Aires' },
  { id: 'anchorage-us', name: 'Anchorage', country: 'United States', countryCode: 'US', region: 'Arctic / North America', latitude: 61.2181, longitude: -149.9003, timezone: 'America/Anchorage' },
];

export const COMPARISON_COUNTRIES: CountryOption[] = [
  { iso3: 'BGD', iso2: 'BD', name: 'Bangladesh', region: 'South Asia', capital: 'Dhaka', latitude: 23.7104, longitude: 90.4074 },
  { iso3: 'IND', iso2: 'IN', name: 'India', region: 'South Asia', capital: 'New Delhi', latitude: 28.6139, longitude: 77.209 },
  { iso3: 'PAK', iso2: 'PK', name: 'Pakistan', region: 'South Asia', capital: 'Islamabad', latitude: 33.6844, longitude: 73.0479 },
  { iso3: 'USA', iso2: 'US', name: 'United States', region: 'North America', capital: 'Washington, D.C.', latitude: 38.9072, longitude: -77.0369 },
  { iso3: 'GBR', iso2: 'GB', name: 'United Kingdom', region: 'Europe', capital: 'London', latitude: 51.5074, longitude: -0.1278 },
  { iso3: 'DEU', iso2: 'DE', name: 'Germany', region: 'Europe', capital: 'Berlin', latitude: 52.52, longitude: 13.405 },
  { iso3: 'FRA', iso2: 'FR', name: 'France', region: 'Europe', capital: 'Paris', latitude: 48.8566, longitude: 2.3522 },
  { iso3: 'CAN', iso2: 'CA', name: 'Canada', region: 'North America', capital: 'Ottawa', latitude: 45.4215, longitude: -75.6972 },
  { iso3: 'AUS', iso2: 'AU', name: 'Australia', region: 'Oceania', capital: 'Canberra', latitude: -35.2809, longitude: 149.13 },
  { iso3: 'JPN', iso2: 'JP', name: 'Japan', region: 'East Asia', capital: 'Tokyo', latitude: 35.6762, longitude: 139.6503 },
  { iso3: 'CHN', iso2: 'CN', name: 'China', region: 'East Asia', capital: 'Beijing', latitude: 39.9042, longitude: 116.4074 },
  { iso3: 'BRA', iso2: 'BR', name: 'Brazil', region: 'South America', capital: 'Brasilia', latitude: -15.7975, longitude: -47.8919 },
  { iso3: 'IDN', iso2: 'ID', name: 'Indonesia', region: 'Southeast Asia', capital: 'Jakarta', latitude: -6.2088, longitude: 106.8456 },
  { iso3: 'EGY', iso2: 'EG', name: 'Egypt', region: 'Africa', capital: 'Cairo', latitude: 30.0444, longitude: 31.2357 },
  { iso3: 'KEN', iso2: 'KE', name: 'Kenya', region: 'Africa', capital: 'Nairobi', latitude: -1.2921, longitude: 36.8219 },
  { iso3: 'NOR', iso2: 'NO', name: 'Norway', region: 'Europe', capital: 'Oslo', latitude: 59.9139, longitude: 10.7522 },
  { iso3: 'MEX', iso2: 'MX', name: 'Mexico', region: 'North America', capital: 'Mexico City', latitude: 19.4326, longitude: -99.1332 },
  { iso3: 'ZAF', iso2: 'ZA', name: 'South Africa', region: 'Africa', capital: 'Pretoria', latitude: -25.7479, longitude: 28.2293 },
];

export const ISO2_TO_ISO3: Record<string, string> = Object.fromEntries(
  COMPARISON_COUNTRIES.map((c) => [c.iso2, c.iso3])
);

export const CMIP6_MODELS = [
  { id: 'CMCC_CM2_VHR4', label: 'CMCC-CM2-VHR4 (Italy · 30 km)', institution: 'CMCC' },
  { id: 'EC_Earth3P_HR', label: 'EC-Earth3P-HR (Europe · 29 km)', institution: 'EC-Earth Consortium' },
  { id: 'MRI_AGCM3_2_S', label: 'MRI-AGCM3-2-S (Japan · 20 km)', institution: 'MRI Japan' },
  { id: 'MPI_ESM1_2_XR', label: 'MPI-ESM1-2-XR (Germany · 51 km)', institution: 'Max Planck Institute' },
  { id: 'FGOALS_f3_H', label: 'FGOALS-f3-H (China · 28 km)', institution: 'CAS' },
  { id: 'HiRAM_SIT_HR', label: 'HiRAM-SIT-HR (Taiwan · 25 km)', institution: 'AS-RCEC' },
] as const;

export const CHART_COLORS = {
  temperature: '#EA580C',
  tempMax: '#DC2626',
  tempMin: '#2563EB',
  precipitation: '#0284C7',
  wind: '#0D9488',
  humidity: '#6366F1',
  solar: '#D97706',
  anomalyWarm: '#DC2626',
  anomalyCool: '#2563EB',
  seriesPalette: ['#0284C7', '#EA580C', '#0D9488', '#6366F1', '#D97706', '#BE123C'],
};
