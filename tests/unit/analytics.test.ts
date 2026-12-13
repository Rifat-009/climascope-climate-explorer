import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateAnnualAggregation,
  calculateCoveragePct,
  calculateDecadalComparison,
  calculateExtremeWeatherMetrics,
  calculateHistoricalSummary,
  calculateLinearTrend,
  calculateMean,
  calculateMonthlyAggregation,
  calculateSum,
  calculateTemperatureAnomalies,
  sanitizeMeteorologicalValue,
} from '../../src/lib/calculations/analytics';
import {
  convertPrecipitation,
  convertTemperature,
  convertTemperatureDelta,
  convertWindSpeed,
  decodeWmoCode,
  degreesToCompass,
} from '../../src/lib/calculations/units';
import type { HistoricalDailyRecord } from '../../src/types/climate';

test('Unit conversions: temperature, delta, wind, precipitation', () => {
  assert.equal(convertTemperature(0, 'F'), 32);
  assert.equal(convertTemperature(100, 'F'), 212);
  assert.equal(convertTemperature(25, 'C'), 25);
  assert.equal(convertTemperature(null, 'F'), null);

  assert.equal(convertTemperatureDelta(1, 'F'), 1.8);
  assert.equal(convertTemperatureDelta(-2, 'C'), -2);

  assert.ok(Math.abs((convertWindSpeed(36, 'ms') ?? 0) - 10) < 1e-6);
  assert.ok(Math.abs((convertWindSpeed(100, 'mph') ?? 0) - 62.1371) < 1e-4);

  assert.ok(Math.abs((convertPrecipitation(25.4, 'in') ?? 0) - 1) < 1e-6);
  assert.equal(convertPrecipitation(0, 'mm'), 0);

  assert.equal(degreesToCompass(0), 'N');
  assert.equal(degreesToCompass(90), 'E');
  assert.equal(degreesToCompass(225), 'SW');
  assert.equal(decodeWmoCode(95).group, 'storm');
});

test('Quality control & missing data handling preserves 0 precipitation and strips -999 sentinels', () => {
  assert.equal(sanitizeMeteorologicalValue(-999, -90, 60), null);
  assert.equal(sanitizeMeteorologicalValue(0, 0, 2000), 0);
  assert.equal(sanitizeMeteorologicalValue(250, -90, 60), null);
  assert.equal(calculateMean([10, null, 20, undefined, 30]), 20);
  assert.equal(calculateSum([0, 0, null, 5.5]), 5.5);
  assert.equal(calculateCoveragePct(365, 365), 100);
  assert.equal(calculateCoveragePct(183, 366), 50);
});

test('Monthly & annual aggregations and temperature anomalies', () => {
  const makeYear = (year: number, tempC: number, dailyRain: number): HistoricalDailyRecord[] => {
    const out: HistoricalDailyRecord[] = [];
    for (let m = 1; m <= 12; m++) {
      const days = new Date(Date.UTC(year, m, 0)).getUTCDate();
      for (let d = 1; d <= days; d++) {
        const mm = String(m).padStart(2, '0');
        const dd = String(d).padStart(2, '0');
        out.push({
          date: `${year}-${mm}-${dd}`,
          temperatureMean: tempC,
          temperatureMax: tempC + 4,
          temperatureMin: tempC - 4,
          precipitationSum: dailyRain,
          windSpeedMax: 18,
          windSpeedMean: 12,
          windDirectionDominant: 180,
          relativeHumidityMean: 70,
          surfacePressureMean: 1010,
          cloudCoverMean: 40,
          shortwaveRadiationSum: 16,
          et0Evapotranspiration: 3,
          soilMoistureMean: 0.3,
        });
      }
    }
    return out;
  };

  const daily = [
    ...makeYear(1990, 20, 2),
    ...makeYear(1991, 20, 2),
    ...makeYear(1992, 20, 2),
    ...makeYear(2000, 21.5, 3),
    ...makeYear(2010, 22.0, 2.5),
  ];

  const monthly = calculateMonthlyAggregation(daily);
  assert.equal(monthly.length, 60);
  assert.equal(monthly[0].yearMonth, '1990-01');
  assert.equal(monthly[0].tempMean, 20);
  assert.equal(monthly[0].precipitationSum, 62); // 31 days * 2mm

  const annual = calculateAnnualAggregation(daily);
  assert.equal(annual.length, 5);
  assert.equal(annual[0].year, 1990);
  assert.equal(annual[0].coveragePct, 100);

  const { baselineTempMean, annualWithAnomalies } = calculateTemperatureAnomalies(annual, 1990, 1992);
  assert.equal(baselineTempMean, 20);
  const yr2010 = annualWithAnomalies.find((a) => a.year === 2010);
  assert.equal(yr2010?.tempAnomaly, 2);

  const summary = calculateHistoricalSummary(makeYear(2020, 25, 1), '2020-01-01', '2020-12-31');
  assert.equal(summary.avgTemperature, 25);
  assert.equal(summary.totalPrecipitation, 366);
  assert.equal(summary.coveragePct, 100);
});

test('OLS linear trend calculation and decadal coverage filtering', () => {
  // Exact linear warming of +0.02 °C/year = +0.20 °C/decade
  const points = Array.from({ length: 30 }, (_, i) => ({
    year: 1990 + i,
    value: 20 + i * 0.02,
  }));
  const trend = calculateLinearTrend(points, '°C');
  assert.equal(trend.slopePerYear, 0.02);
  assert.equal(trend.changePerDecade, 0.2);
  assert.equal(trend.rSquared, 1);
  assert.equal(trend.sampleCount, 30);

  // Insufficient points (<3) must return null slope
  const tiny = calculateLinearTrend([{ year: 2020, value: 25 }, { year: 2021, value: 26 }], '°C');
  assert.equal(tiny.slopePerYear, null);

  // Decadal comparison flags decades with <5 valid years
  const dec = calculateDecadalComparison(
    [
      { year: 1990, tempMean: 20, tempMax: 25, tempMin: 15, precipitationSum: 1000, windSpeedMean: 10, humidityMean: 70, radiationMean: 15, evapotranspirationSum: 1000, validDays: 365, expectedDays: 365, coveragePct: 100, tempAnomaly: 0 },
      { year: 1991, tempMean: 20.5, tempMax: 25, tempMin: 15, precipitationSum: 1000, windSpeedMean: 10, humidityMean: 70, radiationMean: 15, evapotranspirationSum: 1000, validDays: 365, expectedDays: 365, coveragePct: 100, tempAnomaly: 0.5 },
    ],
    20,
    5
  );
  assert.equal(dec[0].sufficientCoverage, false);
  assert.equal(dec[0].tempMean, null);
});

test('Extreme weather thresholds and consecutive dry/wet spell counters', () => {
  const sample: HistoricalDailyRecord[] = [
    { date: '2024-05-01', temperatureMean: 30, temperatureMax: 36, temperatureMin: 24, precipitationSum: 0, windSpeedMax: 20, windSpeedMean: 10, windDirectionDominant: 180, relativeHumidityMean: 70, surfacePressureMean: 1005, cloudCoverMean: 10, shortwaveRadiationSum: 22, et0Evapotranspiration: 5, soilMoistureMean: 0.2 },
    { date: '2024-05-02', temperatureMean: 31, temperatureMax: 37, temperatureMin: 25, precipitationSum: 0.2, windSpeedMax: 25, windSpeedMean: 12, windDirectionDominant: 180, relativeHumidityMean: 72, surfacePressureMean: 1004, cloudCoverMean: 15, shortwaveRadiationSum: 23, et0Evapotranspiration: 5, soilMoistureMean: 0.2 },
    { date: '2024-05-03', temperatureMean: 29, temperatureMax: 33, temperatureMin: 24, precipitationSum: 0, windSpeedMax: 18, windSpeedMean: 9, windDirectionDominant: 180, relativeHumidityMean: 74, surfacePressureMean: 1006, cloudCoverMean: 20, shortwaveRadiationSum: 20, et0Evapotranspiration: 4, soilMoistureMean: 0.2 },
    { date: '2024-05-04', temperatureMean: 26, temperatureMax: 29, temperatureMin: 22, precipitationSum: 65, windSpeedMax: 42, windSpeedMean: 22, windDirectionDominant: 190, relativeHumidityMean: 90, surfacePressureMean: 1001, cloudCoverMean: 95, shortwaveRadiationSum: 8, et0Evapotranspiration: 2, soilMoistureMean: 0.45 },
    { date: '2024-05-05', temperatureMean: 25, temperatureMax: 28, temperatureMin: 9, precipitationSum: 12, windSpeedMax: 30, windSpeedMean: 15, windDirectionDominant: 190, relativeHumidityMean: 85, surfacePressureMean: 1003, cloudCoverMean: 80, shortwaveRadiationSum: 11, et0Evapotranspiration: 2, soilMoistureMean: 0.42 },
  ];

  const ext = calculateExtremeWeatherMetrics(sample, {
    hotDayC: 35,
    coldDayC: 10,
    heavyPrecipMm: 50,
    dryDayMm: 1,
  });

  assert.equal(ext.totals.hotDays, 2);
  assert.equal(ext.totals.coldDays, 1);
  assert.equal(ext.totals.heavyPrecipDays, 1);
  assert.equal(ext.totals.longestDrySpellDays, 3);
  assert.equal(ext.totals.longestWetSpellDays, 2);
  assert.equal(ext.totals.highestTempC, 37);
  assert.equal(ext.totals.highestDailyPrecipMm, 65);
  assert.equal(ext.totals.highestWindKmh, 42);
});
