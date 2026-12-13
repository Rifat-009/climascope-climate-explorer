import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import type { ClimateBriefingPayload } from '../../types/climate';
import { getCacheEntry, setCacheEntry } from '../db';

const MODEL_NAME = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface ClimateExplainInput {
  locationName: string;
  country: string;
  latitude: number;
  longitude: number;
  startYear: number;
  endYear: number;
  baselinePeriod: string;
  baselineTempMeanC: number | null;
  baselinePrecipMeanMm: number | null;
  tempChangePerDecadeC: number | null;
  tempTrendRSquared: number | null;
  precipChangePerDecadeMm: number | null;
  sampleYears: number;
  overallCoveragePct: number;
  warmestMonth?: string;
  wettestMonth?: string;
  recent5YearAnomalyC?: number | null;
  sourceName: string;
}

export async function generateClimateBriefing(input: ClimateExplainInput): Promise<ClimateBriefingPayload> {
  const hash = crypto.createHash('sha256').update(JSON.stringify(input)).digest('hex').slice(0, 16);
  const cacheKey = `gemini-briefing:${MODEL_NAME}:${hash}`;
  const cached = getCacheEntry<ClimateBriefingPayload>(cacheKey);
  if (cached) {
    return {
      ...cached.payload,
      cacheStatus: 'CACHE_HIT',
    };
  }

  const ai = getGeminiClient();

  const prompt = [
    'Interpret ONLY the following verified, already-calculated ERA5 climate statistics.',
    'Rules:',
    '1. Never invent, extrapolate, or cite any weather measurements, station records, or climate figures not listed below.',
    '2. Explicitly reference the location, time period, baseline period, and sample size.',
    '3. Distinguish descriptive statistical trends in gridded reanalysis from formal causal attribution or official station records.',
    '4. Keep the tone concise, empirical, and accessible to researchers and students.',
    '',
    'Calculated Data Payload:',
    JSON.stringify(input, null, 2),
  ].join('\n');

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a climate data analyst explaining pre-computed meteorological reanalysis statistics. Never fabricate numbers or claim certainty beyond the supplied data. Return concise, plain-language JSON matching the requested schema.',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description: '2-3 sentence executive summary interpreting the provided statistics accurately.',
          },
          keyTakeaways: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 to 4 concise bullet takeaways strictly grounded in the provided numbers.',
          },
          regionalContext: {
            type: Type.STRING,
            description: '2 sentences explaining how the location latitude/seasonality relates to the computed temperature and precipitation pattern.',
          },
          scientificCaveats: {
            type: Type.STRING,
            description: '1-2 sentences noting reanalysis grid resolution, coverage, and descriptive trend limits.',
          },
        },
        required: ['summary', 'keyTakeaways', 'regionalContext', 'scientificCaveats'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('Model returned an empty briefing response.');
  }

  const parsed = JSON.parse(rawText) as {
    summary: string;
    keyTakeaways: string[];
    regionalContext: string;
    scientificCaveats: string;
  };

  const payload: ClimateBriefingPayload = {
    summary: parsed.summary,
    keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways : [],
    regionalContext: parsed.regionalContext,
    scientificCaveats: parsed.scientificCaveats,
    model: MODEL_NAME,
    generatedAt: new Date().toISOString(),
    cacheStatus: 'LIVE',
  };

  // Cache for 12 hours
  setCacheEntry(cacheKey, 'gemini-explainer', payload, 43200);
  return payload;
}
