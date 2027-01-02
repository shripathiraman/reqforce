import { render, screen } from '@testing-library/react';
import { RequirementScoreBadge } from '@/components/jira/RequirementScoreBadge';

describe('The badge of a score', () => {
  it.each(['Ready', 'Needs a person', 'Too low'] as const)(
    'says in words that the ticket is "%s", not only by its colour',
    (label) => {
      render(<RequirementScoreBadge pct={67} label={label} />);

      expect(screen.getByText(`67% · ${label}`)).toBeInTheDocument();
    },
  );

  it('shows a dash for a ticket without a score', () => {
    render(<RequirementScoreBadge pct={null} label="Unscored" />);

    expect(screen.getByText('—')).toBeInTheDocument();
  });
});
