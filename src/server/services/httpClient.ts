import { getCacheEntry, recordSyncLog, setCacheEntry } from '../db';

const ALLOWED_HOSTS = new Set([
  'api.open-meteo.com',
  'geocoding-api.open-meteo.com',
  'archive-api.open-meteo.com',
  'climate-api.open-meteo.com',
  'power.larc.nasa.gov',
  'cckpapi.worldbank.org',
]);

const inFlight = new Map<string, Promise<{ data: unknown; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' }>>();
const hostLastRequestMs = new Map<string, number>();

export async function fetchCachedJson<T>(options: {
  url: string;
  cacheKey: string;
  sourceId: string;
  ttlSeconds: number;
  timeoutMs?: number;
  maxRetries?: number;
  countRecords?: (data: T) => number;
}): Promise<{ data: T; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' }> {
  const {
    url,
    cacheKey,
    sourceId,
    ttlSeconds,
    timeoutMs = 20000,
    maxRetries = 3,
    countRecords,
  } = options;

  // Validate allowlisted outbound URL to prevent SSRF
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
    throw new Error(`Disallowed upstream host: ${parsed.hostname}`);
  }

  // 1. Check SQLite persistent cache
  const cached = getCacheEntry<T>(cacheKey);
  if (cached) {
    return {
      data: cached.payload,
      fetchedAt: cached.createdAt,
      cacheStatus: 'CACHE_HIT',
    };
  }

  // 2. Deduplicate concurrent identical requests
  const existingPromise = inFlight.get(cacheKey);
  if (existingPromise) {
    const res = await existingPromise;
    return res as { data: T; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' };
  }

  const task = (async () => {
    const startedAt = new Date().toISOString();
    let lastError: Error | null = null;

    // Gentle per-host spacing (220ms) to stay well within free-tier burst limits
    const prev = hostLastRequestMs.get(parsed.hostname) ?? 0;
    const waitMs = Math.max(0, 220 - (Date.now() - prev));
    if (waitMs > 0) await sleep(waitMs);
    hostLastRequestMs.set(parsed.hostname, Date.now());

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'GlobalWeatherClimateExplorer/1.0 (Scientific Research & Educational Portfolio)',
          },
        });
        clearTimeout(timer);

        if (res.status === 429 || res.status >= 500) {
          const retryAfterSec = Number(res.headers.get('retry-after'));
          const backoffMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
            ? Math.min(8000, retryAfterSec * 1000)
            : 1200 * Math.pow(2, attempt);
          lastError = new Error(`Upstream API responded with HTTP ${res.status}`);
          if (attempt < maxRetries) {
            await sleep(backoffMs);
            continue;
          }
          throw lastError;
        }

        if (!res.ok) {
          const bodyText = await res.text().catch(() => '');
          throw new Error(`Upstream API error ${res.status}: ${bodyText.slice(0, 200)}`);
        }

        const json = (await res.json()) as T;
        const completedAt = new Date().toISOString();
        setCacheEntry(cacheKey, sourceId, json, ttlSeconds);

        recordSyncLog({
          sourceId,
          endpoint: `${parsed.hostname}${parsed.pathname}`,
          startedAt,
          completedAt,
          recordsReceived: countRecords ? countRecords(json) : 1,
          status: 'SUCCESS',
        });

        return {
          data: json,
          fetchedAt: completedAt,
          cacheStatus: 'LIVE' as const,
        };
      } catch (err) {
        clearTimeout(timer);
        lastError = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxRetries && (lastError.name === 'AbortError' || lastError.message.includes('fetch failed'))) {
          await sleep(1000 * Math.pow(2, attempt));
          continue;
        }
      }
    }

    const completedAt = new Date().toISOString();
    recordSyncLog({
      sourceId,
      endpoint: `${parsed.hostname}${parsed.pathname}`,
      startedAt,
      completedAt,
      recordsReceived: 0,
      status: 'ERROR',
      errorMessage: lastError?.message ?? 'Unknown upstream failure',
    });

    throw lastError ?? new Error('Upstream request failed');
  })();

  inFlight.set(cacheKey, task);
  try {
    return (await task) as { data: T; fetchedAt: string; cacheStatus: 'LIVE' | 'CACHE_HIT' };
  } finally {
    inFlight.delete(cacheKey);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
