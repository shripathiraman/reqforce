export const MINUTES_PER_TEST_CASE = 30;

export interface TimeSavedResult {
  value: string;
  unit: 'mins' | 'hrs' | 'days';
  /** Combined display string, e.g. "14.5 hrs" */
  display: string;
  subLabel: string;
  totalMinutes: number;
}

/**
 * Calculates estimated QA time saved by auto-generating test cases.
 * Industry benchmark: ~30 minutes to manually author one test case.
 */
export function formatTimeSaved(
  totalTestCases: number,
  minutesPerCase: number = MINUTES_PER_TEST_CASE,
): TimeSavedResult {
  const safeCases = Math.max(0, totalTestCases);
  const totalMinutes = safeCases * minutesPerCase;
  const totalHours = totalMinutes / 60;
  const totalDays = totalHours / 24;

  let value: string;
  let unit: 'mins' | 'hrs' | 'days';

  if (totalMinutes === 0) {
    value = '0';
    unit = 'mins';
  } else if (totalHours < 1) {
    value = totalMinutes.toFixed(0);
    unit = 'mins';
  } else if (totalHours < 24) {
    value = totalHours % 1 === 0 ? totalHours.toFixed(0) : totalHours.toFixed(1);
    unit = 'hrs';
  } else {
    value = totalDays % 1 === 0 ? totalDays.toFixed(0) : totalDays.toFixed(1);
    unit = 'days';
  }

  return {
    value,
    unit,
    display: `${value} ${unit}`,
    subLabel: `${safeCases} test cases × ${minutesPerCase} min avg`,
    totalMinutes,
  };
}
