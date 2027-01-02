import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TokenUsageChart } from '@/pages/dashboard/TokenUsageChart';
import type { TokenUsageData } from '@/types/dashboard.types';

const sampleData: TokenUsageData[] = [
  {
    date: '2026-12-01T00:00:00Z',
    model: 'gpt-4o',
    project: 'Qyntra Core',
    inputTokens: 1000,
    inputUncachedTokens: 700,
    inputCachedTokens: 300,
    cacheWriteInputTokens: 200,
    inputAudioTokens: 50,
    outputTokens: 400,
    outputAudioTokens: 25,
    costEur: 0.12,
  },
  {
    date: '2026-12-02T00:00:00Z',
    model: 'claude-3.5',
    project: 'Billing',
    inputTokens: 2000,
    inputUncachedTokens: 1500,
    inputCachedTokens: 500,
    cacheWriteInputTokens: 100,
    inputAudioTokens: 0,
    outputTokens: 800,
    outputAudioTokens: 0,
    costEur: 0.24,
  },
];

describe('TokenUsageChart', () => {
  it('renders header, Total tokens label, and comma-formatted non-double-counted total', () => {
    render(<TokenUsageChart data={sampleData} />);

    expect(screen.getByText('Usage')).toBeInTheDocument();
    expect(screen.getByText('Total tokens')).toBeInTheDocument();
    // Day 1: 1000 + 200 + 50 + 400 + 25 = 1675
    // Day 2: 2000 + 100 + 0 + 800 + 0 = 2900
    // Total = 4,575
    expect(screen.getByText('4,575')).toBeInTheDocument();
  });

  it('synchronizes legend toggles with the Metrics button count badge', async () => {
    const user = userEvent.setup();
    render(<TokenUsageChart data={sampleData} />);

    const metricsButton = screen.getByRole('button', { name: /metrics/i });
    expect(metricsButton).toHaveTextContent('7');

    const inputAudioLegendBtn = screen.getByRole('button', { name: 'Input audio tokens' });
    expect(inputAudioLegendBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(inputAudioLegendBtn);
    expect(inputAudioLegendBtn).toHaveAttribute('aria-pressed', 'false');
    expect(metricsButton).toHaveTextContent('6');

    await user.click(metricsButton);
    const checkbox = screen.getByRole('checkbox', { name: /input audio tokens/i });
    expect(checkbox).toHaveAttribute('aria-checked', 'false');

    await user.click(checkbox);
    expect(checkbox).toHaveAttribute('aria-checked', 'true');
    expect(metricsButton).toHaveTextContent('7');
  });

  it('toggles between Line (default) and Bar chart modes', async () => {
    const user = userEvent.setup();
    render(<TokenUsageChart data={sampleData} />);

    const lineBtn = screen.getByRole('button', { name: 'Line chart' });
    const barBtn = screen.getByRole('button', { name: 'Bar chart' });

    expect(lineBtn).toHaveAttribute('aria-pressed', 'true');
    expect(barBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(barBtn);
    expect(lineBtn).toHaveAttribute('aria-pressed', 'false');
    expect(barBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('filters total tokens by model via the Filter popover', async () => {
    const user = userEvent.setup();
    render(<TokenUsageChart data={sampleData} />);

    expect(screen.getByText('4,575')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /filter/i }));
    const modelSelect = screen.getByLabelText('Model');
    await user.selectOptions(modelSelect, 'gpt-4o');

    expect(screen.getByText('1,675')).toBeInTheDocument();
  });

  it('renders loading, empty, and error states cleanly', () => {
    const { rerender } = render(<TokenUsageChart data={[]} isLoading />);
    expect(screen.getByLabelText('Loading usage chart')).toBeInTheDocument();

    rerender(<TokenUsageChart data={[]} isError />);
    expect(screen.getByRole('alert')).toHaveTextContent(/failed to load/i);

    rerender(<TokenUsageChart data={[]} />);
    expect(screen.getByText(/no token usage yet/i)).toBeInTheDocument();
  });
});
