import { describe, it, expect } from 'vitest';
import { formatTimeSaved, MINUTES_PER_TEST_CASE } from '@/utils/timeSaved';

describe('formatTimeSaved', () => {
  it('returns "0 mins" for 0 test cases', () => {
    const result = formatTimeSaved(0);
    expect(result.value).toBe('0');
    expect(result.unit).toBe('mins');
    expect(result.display).toBe('0 mins');
    expect(result.totalMinutes).toBe(0);
    expect(result.subLabel).toBe('0 test cases × 30 min avg');
  });

  it('returns "30 mins" for 1 test case', () => {
    const result = formatTimeSaved(1);
    expect(result.display).toBe('30 mins');
    expect(result.totalMinutes).toBe(30);
  });

  it('returns "1 hrs" for 2 test cases (60 min = 1 hr)', () => {
    const result = formatTimeSaved(2);
    expect(result.value).toBe('1');
    expect(result.unit).toBe('hrs');
    expect(result.display).toBe('1 hrs');
    expect(result.totalMinutes).toBe(60);
  });

  it('returns "14.5 hrs" for 29 test cases (870 min)', () => {
    const result = formatTimeSaved(29);
    expect(result.value).toBe('14.5');
    expect(result.unit).toBe('hrs');
    expect(result.display).toBe('14.5 hrs');
    expect(result.totalMinutes).toBe(870);
    expect(result.subLabel).toBe('29 test cases × 30 min avg');
  });

  it('returns "1 days" for 48 test cases (1440 min = 24h)', () => {
    const result = formatTimeSaved(48);
    expect(result.value).toBe('1');
    expect(result.unit).toBe('days');
    expect(result.display).toBe('1 days');
    expect(result.totalMinutes).toBe(1440);
  });

  it('returns "2.1 days" for 100 test cases (3000 min = 50h ≈ 2.1 days)', () => {
    const result = formatTimeSaved(100);
    expect(result.unit).toBe('days');
    // 3000 min / 60 = 50 hrs / 24 = 2.0833... → toFixed(1) = "2.1"
    expect(result.value).toBe('2.1');
    expect(result.display).toBe('2.1 days');
    expect(result.totalMinutes).toBe(3000);
  });

  it('clamps negative input to 0', () => {
    const result = formatTimeSaved(-5);
    expect(result.value).toBe('0');
    expect(result.unit).toBe('mins');
    expect(result.totalMinutes).toBe(0);
  });

  it('uses custom minutesPerCase when provided', () => {
    const result = formatTimeSaved(1, 60);
    expect(result.display).toBe('1 hrs');
    expect(result.subLabel).toBe('1 test cases × 60 min avg');
  });

  it('MINUTES_PER_TEST_CASE constant is 30', () => {
    expect(MINUTES_PER_TEST_CASE).toBe(30);
  });
});
