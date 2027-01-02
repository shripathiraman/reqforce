import { describe, expect, it } from 'vitest';
import {
  TOKEN_METRICS,
  calculateTotalTokens,
  filterTokenUsageData,
  formatAbbreviatedCount,
  formatUtcAxisTick,
  formatUtcTooltipLabel,
  getAvailableDimensions,
  groupTokenUsageData,
  normalizeTokenUsagePoint,
} from '@/pages/dashboard/tokenUsageUtils';

describe('tokenUsageUtils', () => {
  it('defines all 7 required metrics with exact names and colors', () => {
    expect(TOKEN_METRICS.map((m) => [m.label, m.color])).toEqual([
      ['Input tokens', '#2F5BD3'],
      ['Input uncached tokens', '#6C8CEB'],
      ['Input cached tokens', '#1E9E89'],
      ['Cache write input tokens', '#E5A000'],
      ['Input audio tokens', '#8B5CF6'],
      ['Output tokens', '#2F8FF7'],
      ['Output audio tokens', '#D6336C'],
    ]);
  });

  it('defaults unavailable optional metrics to 0', () => {
    const normalized = normalizeTokenUsagePoint({
      date: '2026-12-01',
      inputTokens: 1200,
      outputTokens: 300,
      costEur: 0.05,
    });

    expect(normalized.inputTokens).toBe(1200);
    expect(normalized.outputTokens).toBe(300);
    expect(normalized.inputUncachedTokens).toBe(0);
    expect(normalized.inputCachedTokens).toBe(0);
    expect(normalized.cacheWriteInputTokens).toBe(0);
    expect(normalized.inputAudioTokens).toBe(0);
    expect(normalized.outputAudioTokens).toBe(0);
  });

  it('calculates total tokens without double-counting cached or uncached input tokens', () => {
    const rows = [
      normalizeTokenUsagePoint({
        date: '2026-12-01',
        inputTokens: 1000,
        inputUncachedTokens: 700,
        inputCachedTokens: 300,
        cacheWriteInputTokens: 200,
        inputAudioTokens: 50,
        outputTokens: 400,
        outputAudioTokens: 25,
      }),
    ];

    // 1000 (input) + 200 (cache write) + 50 (input audio) + 400 (output) + 25 (output audio) = 1675
    // Must NOT add 700 or 300 again.
    expect(calculateTotalTokens(rows)).toBe(1675);
  });

  it('filters by model, project, and UTC date range', () => {
    const rows = [
      normalizeTokenUsagePoint({
        date: '2026-12-01T00:00:00Z',
        model: 'gpt-4o',
        project: 'alpha',
        inputTokens: 100,
        outputTokens: 50,
      }),
      normalizeTokenUsagePoint({
        date: '2026-12-02T00:00:00Z',
        model: 'claude-3.5',
        project: 'beta',
        inputTokens: 200,
        outputTokens: 100,
      }),
      normalizeTokenUsagePoint({
        date: '2026-12-03T00:00:00Z',
        model: 'gpt-4o',
        project: 'alpha',
        inputTokens: 300,
        outputTokens: 150,
      }),
    ];

    expect(
      filterTokenUsageData(rows, {
        model: 'gpt-4o',
        project: 'alpha',
        startDate: '2026-12-02',
        endDate: '2026-12-03',
      }),
    ).toHaveLength(1);
    expect(filterTokenUsageData(rows, { model: 'claude-3.5' })[0]?.inputTokens).toBe(200);
  });

  it('detects available model and project dimensions', () => {
    const minimal = [normalizeTokenUsagePoint({ date: '2026-12-01', inputTokens: 10, outputTokens: 5 })];
    expect(getAvailableDimensions(minimal)).toEqual({
      models: [],
      projects: [],
      hasModel: false,
      hasProject: false,
    });

    const rich = [
      normalizeTokenUsagePoint({ date: '2026-12-01', model: 'gpt-4o', project: 'alpha', inputTokens: 10, outputTokens: 5 }),
      normalizeTokenUsagePoint({ date: '2026-12-02', model: 'claude-3.5', project: 'alpha', inputTokens: 20, outputTokens: 5 }),
    ];
    expect(getAvailableDimensions(rich)).toEqual({
      models: ['claude-3.5', 'gpt-4o'],
      projects: ['alpha'],
      hasModel: true,
      hasProject: true,
    });
  });

  it('groups rows by day and by model', () => {
    const rows = [
      normalizeTokenUsagePoint({ date: '2026-12-01T10:00:00Z', model: 'gpt-4o', inputTokens: 100, outputTokens: 50 }),
      normalizeTokenUsagePoint({ date: '2026-12-01T18:00:00Z', model: 'claude-3.5', inputTokens: 200, outputTokens: 75 }),
    ];

    const byDay = groupTokenUsageData(rows, 'day');
    expect(byDay).toHaveLength(1);
    expect(byDay[0]?.inputTokens).toBe(300);
    expect(byDay[0]?.outputTokens).toBe(125);

    const byModel = groupTokenUsageData(rows, 'model');
    expect(byModel).toHaveLength(2);
    expect(byModel.find((r) => r.label === 'gpt-4o')?.inputTokens).toBe(100);
    expect(byModel.find((r) => r.label === 'claude-3.5')?.inputTokens).toBe(200);
  });

  it('formats abbreviated Y-axis values and UTC timestamps', () => {
    expect(formatAbbreviatedCount(0)).toBe('0');
    expect(formatAbbreviatedCount(950)).toBe('950');
    expect(formatAbbreviatedCount(1500)).toBe('1.5K');
    expect(formatAbbreviatedCount(2_000_000)).toBe('2M');
    expect(formatAbbreviatedCount(1_250_000_000)).toBe('1.3B');

    expect(formatUtcAxisTick('2026-12-05')).toBe('Dec 5');
    expect(formatUtcTooltipLabel('2026-12-05')).toBe('Dec 5, 2026 UTC');
    expect(formatUtcTooltipLabel('2026-12-05T14:30:00Z')).toBe('Dec 5, 2026 14:30 UTC');
  });
});
