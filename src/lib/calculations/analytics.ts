import type {
  AnalyticalInsight,
  AnnualAggregation,
  ClimatologyMonth,
  DecadalSummary,
  ExtremeAnnualPoint,
  HistoricalDailyRecord,
  HistoricalSummaryStats,
  LinearTrendResult,
  MonthlyAggregation,
} from '../../types/climate';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Quality-control sanity bounds for meteorological values.
 * Returns null for physically impossible outliers (e.g., NASA POWER -999 sentinel).
 */
export function sanitizeMeteorologicalValue(
  value: unknown,
  minBound: number,
  maxBound: number
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value <= -900) return null; // NASA POWER fill value (-999)
  if (value < minBound || value > maxBound) return null;
  return value;
}

export function calculateMean(values: Array<number | null | undefined>): number | null {
  let sum = 0;
  let count = 0;
  for (const v of values) {
    if (isValidNumber(v)) {
      sum += v;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

export function calculateSum(values: Array<number | null | undefined>): number | null {
  let sum = 0;
  let count = 0;
  for (const v of values) {
    if (isValidNumber(v)) {
      sum += v;
      count += 1;
    }
  }
  return count > 0 ? sum : null;
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function daysInYear(year: number): number {
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return isLeap ? 366 : 365;
}

export function countExpectedDays(startDate: string, endDate: string): number {
  const start = Date.parse(`${startDate.slice(0, 10)}T00:00:00Z`);
  const end = Date.parse(`${endDate.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.floor((end - start) / 86400000) + 1;
}

export function calculateCoveragePct(validCount: number, expectedCount: number): number {
  if (expectedCount <= 0) return 0;
  return Math.min(100, Math.round((validCount / expectedCount) * 1000) / 10);
}

export function calculateMonthlyAggregation(daily: HistoricalDailyRecord[]): MonthlyAggregation[] {
  const groups = new Map<string, HistoricalDailyRecord[]>();
  for (const rec of daily) {
    if (!rec.date || rec.date.length < 7) continue;
    const ym = rec.date.slice(0, 7);
    const list = groups.get(ym);
    if (list) list.push(rec);
    else groups.set(ym, [rec]);
  }

  const sortedKeys = Array.from(groups.keys()).sort();
  return sortedKeys.map((ym) => {
    const recs = groups.get(ym)!;
    const [year, month] = ym.split('-').map(Number);
    const expected = daysInMonth(year, month);
    const validTempDays = recs.filter((r) => isValidNumber(r.temperatureMean) || isValidNumber(r.precipitationSum)).length;

    return {
      yearMonth: ym,
      year,
      month,
      tempMean: roundOpt(calculateMean(recs.map((r) => r.temperatureMean)), 2),
      tempMax: roundOpt(calculateMean(recs.map((r) => r.temperatureMax)), 2),
      tempMin: roundOpt(calculateMean(recs.map((r) => r.temperatureMin)), 2),
      precipitationSum: roundOpt(calculateSum(recs.map((r) => r.precipitationSum)), 2),
      windSpeedMean: roundOpt(calculateMean(recs.map((r) => r.windSpeedMean ?? r.windSpeedMax)), 2),
      humidityMean: roundOpt(calculateMean(recs.map((r) => r.relativeHumidityMean)), 1),
      radiationMean: roundOpt(calculateMean(recs.map((r) => r.shortwaveRadiationSum)), 2),
      validDays: validTempDays,
      expectedDays: expected,
      coveragePct: calculateCoveragePct(validTempDays, expected),
    };
  });
}

export function calculateAnnualAggregation(
  daily: HistoricalDailyRecord[],
  baselineMeanTemp: number | null = null
): AnnualAggregation[] {
  const groups = new Map<number, HistoricalDailyRecord[]>();
  for (const rec of daily) {
    if (!rec.date || rec.date.length < 4) continue;
    const year = Number(rec.date.slice(0, 4));
    if (!Number.isInteger(year)) continue;
    const list = groups.get(year);
    if (list) list.push(rec);
    else groups.set(year, [rec]);
  }

  const years = Array.from(groups.keys()).sort((a, b) => a - b);
  return years.map((year) => {
    const recs = groups.get(year)!;
    const expected = daysInYear(year);
    const validDays = recs.filter((r) => isValidNumber(r.temperatureMean) || isValidNumber(r.precipitationSum)).length;
    const tempMean = calculateMean(recs.map((r) => r.temperatureMean));
    const anomaly =
      tempMean !== null && baselineMeanTemp !== null
        ? roundOpt(tempMean - baselineMeanTemp, 3)
        : null;

    return {
      year,
      tempMean: roundOpt(tempMean, 2),
      tempMax: roundOpt(calculateMean(recs.map((r) => r.temperatureMax)), 2),
      tempMin: roundOpt(calculateMean(recs.map((r) => r.temperatureMin)), 2),
      precipitationSum: roundOpt(calculateSum(recs.map((r) => r.precipitationSum)), 1),
      windSpeedMean: roundOpt(calculateMean(recs.map((r) => r.windSpeedMean ?? r.windSpeedMax)), 2),
      humidityMean: roundOpt(calculateMean(recs.map((r) => r.relativeHumidityMean)), 1),
      radiationMean: roundOpt(calculateMean(recs.map((r) => r.shortwaveRadiationSum)), 2),
      evapotranspirationSum: roundOpt(calculateSum(recs.map((r) => r.et0Evapotranspiration)), 1),
      validDays,
      expectedDays: expected,
      coveragePct: calculateCoveragePct(validDays, expected),
      tempAnomaly: anomaly,
    };
  });
}

export function calculateMonthlyClimatology(monthly: MonthlyAggregation[]): ClimatologyMonth[] {
  const result: ClimatologyMonth[] = [];
  for (let m = 1; m <= 12; m++) {
    const rows = monthly.filter((row) => row.month === m && row.coveragePct >= 50);
    result.push({
      month: m,
      monthLabel: MONTH_LABELS[m - 1],
      tempMean: roundOpt(calculateMean(rows.map((r) => r.tempMean)), 2),
      tempMax: roundOpt(calculateMean(rows.map((r) => r.tempMax)), 2),
      tempMin: roundOpt(calculateMean(rows.map((r) => r.tempMin)), 2),
      precipitationMean: roundOpt(calculateMean(rows.map((r) => r.precipitationSum)), 1),
      humidityMean: roundOpt(calculateMean(rows.map((r) => r.humidityMean)), 1),
      windSpeedMean: roundOpt(calculateMean(rows.map((r) => r.windSpeedMean)), 2),
      sampleYears: rows.length,
    });
  }
  return result;
}

export function calculateTemperatureAnomalies(
  annual: AnnualAggregation[],
  baselineStartYear: number,
  baselineEndYear: number,
  minCoveragePct = 80
): {
  baselineTempMean: number | null;
  baselinePrecipMean: number | null;
  baselineValidYears: number;
  annualWithAnomalies: AnnualAggregation[];
} {
  const baselineRows = annual.filter(
    (row) =>
      row.year >= baselineStartYear &&
      row.year <= baselineEndYear &&
      row.coveragePct >= minCoveragePct &&
      isValidNumber(row.tempMean)
  );
  const baselineTempMean = roundOpt(calculateMean(baselineRows.map((r) => r.tempMean)), 3);
  const baselinePrecipMean = roundOpt(
    calculateMean(
      annual
        .filter(
          (row) =>
            row.year >= baselineStartYear &&
            row.year <= baselineEndYear &&
            row.coveragePct >= minCoveragePct &&
            isValidNumber(row.precipitationSum)
        )
        .map((r) => r.precipitationSum)
    ),
    1
  );

  const annualWithAnomalies = annual.map((row) => ({
    ...row,
    tempAnomaly:
      baselineTempMean !== null && isValidNumber(row.tempMean)
        ? roundOpt(row.tempMean - baselineTempMean, 3)
        : null,
  }));

  return {
    baselineTempMean,
    baselinePrecipMean,
    baselineValidYears: baselineRows.length,
    annualWithAnomalies,
  };
}

/**
 * Ordinary Least Squares (OLS) linear trend over (year, value) pairs.
 * Reports slope per year, change per decade (slope * 10), and coefficient of determination (R²).
 */
export function calculateLinearTrend(
  points: Array<{ year: number; value: number | null }>,
  unitLabel: string
): LinearTrendResult {
  const valid = points.filter((p): p is { year: number; value: number } => isValidNumber(p.value) && Number.isInteger(p.year));
  const n = valid.length;
  if (n < 3) {
    return {
      slopePerYear: null,
      changePerDecade: null,
      intercept: null,
      rSquared: null,
      percentChangeOverPeriod: null,
      sampleCount: n,
      startYear: valid[0]?.year ?? null,
      endYear: valid[n - 1]?.year ?? null,
      method: 'Ordinary Least Squares (OLS) linear regression',
      note: 'Insufficient annual data points (minimum 3 valid years required for trend estimation).',
    };
  }

  let sumX = 0;
  let sumY = 0;
  for (const p of valid) {
    sumX += p.year;
    sumY += p.value;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let ssXY = 0;
  let ssXX = 0;
  let ssYY = 0;
  for (const p of valid) {
    const dx = p.year - meanX;
    const dy = p.value - meanY;
    ssXY += dx * dy;
    ssXX += dx * dx;
    ssYY += dy * dy;
  }

  if (ssXX === 0) {
    return {
      slopePerYear: null,
      changePerDecade: null,
      intercept: null,
      rSquared: null,
      percentChangeOverPeriod: null,
      sampleCount: n,
      startYear: valid[0].year,
      endYear: valid[n - 1].year,
      method: 'Ordinary Least Squares (OLS) linear regression',
      note: 'Zero temporal variance; linear slope undefined.',
    };
  }

  const slope = ssXY / ssXX;
  const intercept = meanY - slope * meanX;
  const rSquared = ssYY === 0 ? 0 : (ssXY * ssXY) / (ssXX * ssYY);
  const startYear = valid[0].year;
  const endYear = valid[n - 1].year;
  const startFitted = slope * startYear + intercept;
  const endFitted = slope * endYear + intercept;
  const pctChange =
    Math.abs(startFitted) > 0.5 && unitLabel !== '°C'
      ? ((endFitted - startFitted) / Math.abs(startFitted)) * 100
      : null;

  return {
    slopePerYear: roundOpt(slope, 4),
    changePerDecade: roundOpt(slope * 10, 3),
    intercept: roundOpt(intercept, 3),
    rSquared: roundOpt(rSquared, 3),
    percentChangeOverPeriod: roundOpt(pctChange, 1),
    sampleCount: n,
    startYear,
    endYear,
    method: 'Ordinary Least Squares (OLS) linear regression',
    note: `Descriptive statistical trend across ${n} valid years (${startYear}–${endYear}). Linear trends summarize historical direction in the selected dataset and do not by themselves establish causal attribution.`,
  };
}

export function calculateDecadalComparison(
  annual: AnnualAggregation[],
  baselineTempMean: number | null,
  minYearsPerDecade = 5
): DecadalSummary[] {
  const buckets = new Map<number, AnnualAggregation[]>();
  for (const row of annual) {
    if (row.coveragePct < 75) continue;
    const decStart = Math.floor(row.year / 10) * 10;
    const list = buckets.get(decStart);
    if (list) list.push(row);
    else buckets.set(decStart, [row]);
  }

  return Array.from(buckets.keys())
    .sort((a, b) => a - b)
    .map((decStart) => {
      const rows = buckets.get(decStart)!;
      const sufficient = rows.length >= minYearsPerDecade;
      const tempMean = sufficient ? roundOpt(calculateMean(rows.map((r) => r.tempMean)), 2) : null;
      const precipMean = sufficient ? roundOpt(calculateMean(rows.map((r) => r.precipitationSum)), 1) : null;
      const anomaly =
        sufficient && tempMean !== null && baselineTempMean !== null
          ? roundOpt(tempMean - baselineTempMean, 2)
          : null;

      return {
        decade: `${decStart}s`,
        startYear: decStart,
        endYear: decStart + 9,
        tempMean,
        precipitationMean: precipMean,
        anomalyVsBaseline: anomaly,
        validYears: rows.length,
        sufficientCoverage: sufficient,
      };
    });
}

export function calculateHistoricalSummary(
  daily: HistoricalDailyRecord[],
  startDate: string,
  endDate: string
): HistoricalSummaryStats {
  const expectedDays = countExpectedDays(startDate, endDate);
  const validDays = daily.filter((d) => isValidNumber(d.temperatureMean) || isValidNumber(d.precipitationSum)).length;

  let maxTemp: number | null = null;
  let maxTempDate: string | null = null;
  let minTemp: number | null = null;
  let minTempDate: string | null = null;

  for (const d of daily) {
    if (isValidNumber(d.temperatureMax) && (maxTemp === null || d.temperatureMax > maxTemp)) {
      maxTemp = d.temperatureMax;
      maxTempDate = d.date;
    }
    if (isValidNumber(d.temperatureMin) && (minTemp === null || d.temperatureMin < minTemp)) {
      minTemp = d.temperatureMin;
      minTempDate = d.date;
    }
  }

  const totalPrecip = calculateSum(daily.map((d) => d.precipitationSum));
  const yearSpan = Math.max(1 / 365, expectedDays / 365.25);

  return {
    avgTemperature: roundOpt(calculateMean(daily.map((d) => d.temperatureMean)), 2),
    maxTemperature: roundOpt(maxTemp, 1),
    maxTemperatureDate: maxTempDate,
    minTemperature: roundOpt(minTemp, 1),
    minTemperatureDate: minTempDate,
    totalPrecipitation: roundOpt(totalPrecip, 1),
    avgAnnualPrecipitation: totalPrecip !== null && expectedDays >= 300 ? roundOpt(totalPrecip / yearSpan, 1) : null,
    avgWindSpeed: roundOpt(calculateMean(daily.map((d) => d.windSpeedMean ?? d.windSpeedMax)), 1),
    avgHumidity: roundOpt(calculateMean(daily.map((d) => d.relativeHumidityMean)), 1),
    avgSolarRadiation: roundOpt(calculateMean(daily.map((d) => d.shortwaveRadiationSum)), 2),
    validDays,
    expectedDays,
    coveragePct: calculateCoveragePct(validDays, expectedDays),
  };
}

export function calculateExtremeWeatherMetrics(
  daily: HistoricalDailyRecord[],
  thresholds: { hotDayC: number; coldDayC: number; heavyPrecipMm: number; dryDayMm: number }
): {
  totals: {
    hotDays: number;
    coldDays: number;
    heavyPrecipDays: number;
    longestDrySpellDays: number;
    longestWetSpellDays: number;
    highestTempC: number | null;
    highestTempDate: string | null;
    lowestTempC: number | null;
    lowestTempDate: string | null;
    highestDailyPrecipMm: number | null;
    highestDailyPrecipDate: string | null;
    highestWindKmh: number | null;
    highestWindDate: string | null;
  };
  annual: ExtremeAnnualPoint[];
  hotDayTrend: LinearTrendResult;
  heavyPrecipTrend: LinearTrendResult;
} {
  let hotDays = 0;
  let coldDays = 0;
  let heavyPrecipDays = 0;
  let longestDry = 0;
  let currentDry = 0;
  let longestWet = 0;
  let currentWet = 0;

  let highestTempC: number | null = null;
  let highestTempDate: string | null = null;
  let lowestTempC: number | null = null;
  let lowestTempDate: string | null = null;
  let highestDailyPrecipMm: number | null = null;
  let highestDailyPrecipDate: string | null = null;
  let highestWindKmh: number | null = null;
  let highestWindDate: string | null = null;

  const byYear = new Map<number, HistoricalDailyRecord[]>();

  for (const d of daily) {
    const yr = Number(d.date.slice(0, 4));
    if (Number.isInteger(yr)) {
      const list = byYear.get(yr);
      if (list) list.push(d);
      else byYear.set(yr, [d]);
    }

    if (isValidNumber(d.temperatureMax)) {
      if (d.temperatureMax >= thresholds.hotDayC) hotDays += 1;
      if (highestTempC === null || d.temperatureMax > highestTempC) {
        highestTempC = d.temperatureMax;
        highestTempDate = d.date;
      }
    }
    if (isValidNumber(d.temperatureMin)) {
      if (d.temperatureMin <= thresholds.coldDayC) coldDays += 1;
      if (lowestTempC === null || d.temperatureMin < lowestTempC) {
        lowestTempC = d.temperatureMin;
        lowestTempDate = d.date;
      }
    }
    if (isValidNumber(d.precipitationSum)) {
      if (d.precipitationSum >= thresholds.heavyPrecipMm) heavyPrecipDays += 1;
      if (highestDailyPrecipMm === null || d.precipitationSum > highestDailyPrecipMm) {
        highestDailyPrecipMm = d.precipitationSum;
        highestDailyPrecipDate = d.date;
      }
      if (d.precipitationSum < thresholds.dryDayMm) {
        currentDry += 1;
        longestDry = Math.max(longestDry, currentDry);
        currentWet = 0;
      } else {
        currentWet += 1;
        longestWet = Math.max(longestWet, currentWet);
        currentDry = 0;
      }
    } else {
      currentDry = 0;
      currentWet = 0;
    }

    if (isValidNumber(d.windSpeedMax)) {
      if (highestWindKmh === null || d.windSpeedMax > highestWindKmh) {
        highestWindKmh = d.windSpeedMax;
        highestWindDate = d.date;
      }
    }
  }

  const annual: ExtremeAnnualPoint[] = Array.from(byYear.keys())
    .sort((a, b) => a - b)
    .map((year) => {
      const rows = byYear.get(year)!;
      let yHot = 0;
      let yCold = 0;
      let yHeavy = 0;
      let yMaxDry = 0;
      let yCurDry = 0;
      let yMaxWet = 0;
      let yCurWet = 0;
      let yMaxT: number | null = null;
      let yMinT: number | null = null;
      let yMaxP: number | null = null;
      let yMaxW: number | null = null;

      for (const r of rows) {
        if (isValidNumber(r.temperatureMax)) {
          if (r.temperatureMax >= thresholds.hotDayC) yHot += 1;
          yMaxT = yMaxT === null ? r.temperatureMax : Math.max(yMaxT, r.temperatureMax);
        }
        if (isValidNumber(r.temperatureMin)) {
          if (r.temperatureMin <= thresholds.coldDayC) yCold += 1;
          yMinT = yMinT === null ? r.temperatureMin : Math.min(yMinT, r.temperatureMin);
        }
        if (isValidNumber(r.precipitationSum)) {
          if (r.precipitationSum >= thresholds.heavyPrecipMm) yHeavy += 1;
          yMaxP = yMaxP === null ? r.precipitationSum : Math.max(yMaxP, r.precipitationSum);
          if (r.precipitationSum < thresholds.dryDayMm) {
            yCurDry += 1;
            yMaxDry = Math.max(yMaxDry, yCurDry);
            yCurWet = 0;
          } else {
            yCurWet += 1;
            yMaxWet = Math.max(yMaxWet, yCurWet);
            yCurDry = 0;
          }
        } else {
          yCurDry = 0;
          yCurWet = 0;
        }
        if (isValidNumber(r.windSpeedMax)) {
          yMaxW = yMaxW === null ? r.windSpeedMax : Math.max(yMaxW, r.windSpeedMax);
        }
      }

      return {
        year,
        hotDays: yHot,
        coldDays: yCold,
        heavyPrecipDays: yHeavy,
        maxConsecutiveDryDays: yMaxDry,
        maxConsecutiveWetDays: yMaxWet,
        maxTemp: roundOpt(yMaxT, 1),
        minTemp: roundOpt(yMinT, 1),
        maxDailyPrecip: roundOpt(yMaxP, 1),
        maxWindSpeed: roundOpt(yMaxW, 1),
        validDays: rows.length,
      };
    });

  const completeYears = annual.filter((a) => a.validDays >= 300);
  const hotDayTrend = calculateLinearTrend(
    completeYears.map((a) => ({ year: a.year, value: a.hotDays })),
    'days/yr'
  );
  const heavyPrecipTrend = calculateLinearTrend(
    completeYears.map((a) => ({ year: a.year, value: a.heavyPrecipDays })),
    'days/yr'
  );

  return {
    totals: {
      hotDays,
      coldDays,
      heavyPrecipDays,
      longestDrySpellDays: longestDry,
      longestWetSpellDays: longestWet,
      highestTempC: roundOpt(highestTempC, 1),
      highestTempDate,
      lowestTempC: roundOpt(lowestTempC, 1),
      lowestTempDate,
      highestDailyPrecipMm: roundOpt(highestDailyPrecipMm, 1),
      highestDailyPrecipDate,
      highestWindKmh: roundOpt(highestWindKmh, 1),
      highestWindDate,
    },
    annual,
    hotDayTrend,
    heavyPrecipTrend,
  };
}

export function generateInsightsFromTrends(params: {
  locationName: string;
  startYear: number;
  endYear: number;
  baselinePeriod: string;
  baselineTempMean: number | null;
  annual: AnnualAggregation[];
  climatology: ClimatologyMonth[];
  tempTrend: LinearTrendResult;
  precipTrend: LinearTrendResult;
  sourceName: string;
}): AnalyticalInsight[] {
  const {
    locationName,
    startYear,
    endYear,
    baselinePeriod,
    baselineTempMean,
    annual,
    climatology,
    tempTrend,
    precipTrend,
    sourceName,
  } = params;
  const insights: AnalyticalInsight[] = [];
  const periodLabel = `${startYear}–${endYear}`;
  const validAnnual = annual.filter((a) => a.coveragePct >= 75 && isValidNumber(a.tempMean));

  // 1. Warmest calendar month in climatology
  const validClimoTemp = climatology.filter((c) => isValidNumber(c.tempMean));
  if (validClimoTemp.length > 0) {
    const warmestMonth = validClimoTemp.reduce((best, cur) =>
      (cur.tempMean ?? -999) > (best.tempMean ?? -999) ? cur : best
    );
    const coolestMonth = validClimoTemp.reduce((best, cur) =>
      (cur.tempMean ?? 999) < (best.tempMean ?? 999) ? cur : best
    );
    const seasonalRange =
      warmestMonth.tempMean !== null && coolestMonth.tempMean !== null
        ? (warmestMonth.tempMean - coolestMonth.tempMean).toFixed(1)
        : null;
    insights.push({
      id: 'warmest-month',
      title: `Peak Thermal Month: ${warmestMonth.monthLabel}`,
      category: 'Temperature',
      finding: `Across ${periodLabel}, ${warmestMonth.monthLabel} averaged ${warmestMonth.tempMean?.toFixed(1)}°C (mean daily max ${warmestMonth.tempMax?.toFixed(1) ?? '—'}°C), whereas ${coolestMonth.monthLabel} was the coolest month at ${coolestMonth.tempMean?.toFixed(1)}°C${seasonalRange ? ` — a ${seasonalRange}°C annual thermal amplitude` : ''}.`,
      metricValue: `${warmestMonth.tempMean?.toFixed(1)}°C`,
      location: locationName,
      variable: '2m Mean Air Temperature',
      timePeriod: periodLabel,
      sampleSize: `${warmestMonth.sampleYears} valid ${warmestMonth.monthLabel} months`,
      source: sourceName,
      calculationMethod: 'Calendar-month climatological mean over months with ≥50% daily coverage.',
    });
  }

  // 2. Wettest calendar month in climatology
  const validClimoPrecip = climatology.filter((c) => isValidNumber(c.precipitationMean));
  if (validClimoPrecip.length > 0) {
    const wettest = validClimoPrecip.reduce((best, cur) =>
      (cur.precipitationMean ?? -1) > (best.precipitationMean ?? -1) ? cur : best
    );
    const driest = validClimoPrecip.reduce((best, cur) =>
      (cur.precipitationMean ?? 1e9) < (best.precipitationMean ?? 1e9) ? cur : best
    );
    const totalClimoAnnual = validClimoPrecip.reduce((acc, c) => acc + (c.precipitationMean ?? 0), 0);
    const sharePct = totalClimoAnnual > 0 ? (((wettest.precipitationMean ?? 0) / totalClimoAnnual) * 100).toFixed(1) : '0';
    insights.push({
      id: 'wettest-month',
      title: `Peak Precipitation Month: ${wettest.monthLabel}`,
      category: 'Precipitation',
      finding: `${wettest.monthLabel} recorded the highest average monthly precipitation at ${wettest.precipitationMean?.toFixed(1)} mm (${sharePct}% of the ${totalClimoAnnual.toFixed(0)} mm annual climatological mean), compared to ${driest.precipitationMean?.toFixed(1)} mm in ${driest.monthLabel}.`,
      metricValue: `${wettest.precipitationMean?.toFixed(1)} mm`,
      location: locationName,
      variable: 'Monthly Precipitation Sum',
      timePeriod: periodLabel,
      sampleSize: `${wettest.sampleYears} valid years`,
      source: sourceName,
      calculationMethod: 'Sum of daily precipitation per calendar month, then multi-year arithmetic mean.',
    });
  }

  // 3. Long-term temperature trend per decade
  if (tempTrend.changePerDecade !== null) {
    const direction = tempTrend.changePerDecade >= 0 ? 'warming' : 'cooling';
    insights.push({
      id: 'temp-trend',
      title: `Linear Temperature Rate (${direction})`,
      category: 'Trend',
      finding: `Annual mean temperature exhibits a linear rate of ${tempTrend.changePerDecade > 0 ? '+' : ''}${tempTrend.changePerDecade.toFixed(2)}°C per decade across ${tempTrend.startYear}–${tempTrend.endYear} (R² = ${tempTrend.rSquared?.toFixed(2) ?? '—'}).`,
      metricValue: `${tempTrend.changePerDecade > 0 ? '+' : ''}${tempTrend.changePerDecade.toFixed(2)}°C / dec`,
      location: locationName,
      variable: 'Annual Mean 2m Temperature',
      timePeriod: `${tempTrend.startYear}–${tempTrend.endYear}`,
      sampleSize: `${tempTrend.sampleCount} complete years`,
      source: sourceName,
      calculationMethod: 'Ordinary Least Squares (OLS) linear regression on annual means; slope × 10.',
    });
  }

  // 4. Recent 5-year anomaly vs baseline
  if (baselineTempMean !== null && validAnnual.length >= 6) {
    const recent5 = validAnnual.slice(-5);
    const recentMean = calculateMean(recent5.map((r) => r.tempMean));
    if (recentMean !== null) {
      const anomaly = recentMean - baselineTempMean;
      insights.push({
        id: 'recent-anomaly',
        title: `Recent 5-Year Departure vs ${baselinePeriod}`,
        category: 'Anomaly',
        finding: `The most recent 5 complete years (${recent5[0].year}–${recent5[recent5.length - 1].year}) averaged ${recentMean.toFixed(2)}°C — a departure of ${anomaly > 0 ? '+' : ''}${anomaly.toFixed(2)}°C relative to the ${baselinePeriod} baseline (${baselineTempMean.toFixed(2)}°C).`,
        metricValue: `${anomaly > 0 ? '+' : ''}${anomaly.toFixed(2)}°C`,
        location: locationName,
        variable: 'Temperature Anomaly',
        timePeriod: `${recent5[0].year}–${recent5[recent5.length - 1].year} vs ${baselinePeriod}`,
        sampleSize: `${recent5.length} recent years vs baseline`,
        source: sourceName,
        calculationMethod: 'Anomaly = Recent Period Mean Temperature − Baseline Period Mean Temperature.',
      });
    }
  }

  // 5. Warmest and coolest complete year in dataset
  if (validAnnual.length >= 5) {
    const warmestYr = validAnnual.reduce((best, cur) =>
      (cur.tempMean ?? -999) > (best.tempMean ?? -999) ? cur : best
    );
    const coolestYr = validAnnual.reduce((best, cur) =>
      (cur.tempMean ?? 999) < (best.tempMean ?? 999) ? cur : best
    );
    insights.push({
      id: 'extreme-years',
      title: `Warmest & Coolest Years in Selected Reanalysis`,
      category: 'Extremes',
      finding: `Within ${periodLabel}, ${warmestYr.year} was the warmest year in this reanalysis dataset (${warmestYr.tempMean?.toFixed(2)}°C, anomaly ${warmestYr.tempAnomaly !== null ? `${warmestYr.tempAnomaly > 0 ? '+' : ''}${warmestYr.tempAnomaly.toFixed(2)}°C` : '—'}), while ${coolestYr.year} was the coolest (${coolestYr.tempMean?.toFixed(2)}°C).`,
      metricValue: `${warmestYr.year} (${warmestYr.tempMean?.toFixed(1)}°C)`,
      location: locationName,
      variable: 'Annual Mean Temperature',
      timePeriod: periodLabel,
      sampleSize: `${validAnnual.length} valid years`,
      source: sourceName,
      calculationMethod: 'Extrema of annual arithmetic means over years with ≥75% daily coverage (reanalysis estimate, not official station record).',
    });
  }

  // 6. Precipitation trend
  if (precipTrend.changePerDecade !== null) {
    insights.push({
      id: 'precip-trend',
      title: `Annual Precipitation Trajectory`,
      category: 'Precipitation',
      finding: `Annual total precipitation shows a linear change of ${precipTrend.changePerDecade > 0 ? '+' : ''}${precipTrend.changePerDecade.toFixed(1)} mm per decade across ${precipTrend.startYear}–${precipTrend.endYear} (R² = ${precipTrend.rSquared?.toFixed(2) ?? '—'}), reflecting interannual hydroclimatic variability.`,
      metricValue: `${precipTrend.changePerDecade > 0 ? '+' : ''}${precipTrend.changePerDecade.toFixed(1)} mm / dec`,
      location: locationName,
      variable: 'Annual Total Precipitation',
      timePeriod: `${precipTrend.startYear}–${precipTrend.endYear}`,
      sampleSize: `${precipTrend.sampleCount} complete years`,
      source: sourceName,
      calculationMethod: 'OLS linear regression on annual precipitation sums; slope × 10.',
    });
  }

  return insights;
}

function roundOpt(value: number | null, decimals: number): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}
