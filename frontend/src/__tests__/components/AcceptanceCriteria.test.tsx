import { render, screen } from '@testing-library/react';
import { AcceptanceCriteria, GherkinText } from '@/components/shared/AcceptanceCriteria';

const lines = () => Array.from(document.querySelectorAll('[data-kind]')).map((l) => l.textContent);
const keywords = () => Array.from(document.querySelectorAll('strong')).map((k) => k.textContent);

describe('Gherkin steps', () => {
  it('stand on their own lines with only the leading keyword in bold', () => {
    render(<GherkinText text={'Given a user\nWhen they sign in\nThen they see Given names\nAnd a menu\nBut no error'} />);

    expect(lines()).toEqual([
      'Given a user',
      'When they sign in',
      'Then they see Given names',
      'And a menu',
      'But no error',
    ]);
    expect(keywords()).toEqual(['Given', 'When', 'Then', 'And', 'But']);
    expect(screen.getByText('When').closest('[data-kind]')).toHaveAttribute('data-kind', 'step');
  });
});

describe('several scenarios', () => {
  const text = [
    'Normal use',
    'AC1. The connection works',
    'Given the details are correct',
    'Edge cases',
    'AC2: A read and write account',
    'Then it works',
  ].join('\n');

  it('keeps every line and identifier, in order, with headings above the titles', () => {
    render(<GherkinText text={text} />);

    expect(lines()).toEqual(text.split('\n'));
    expect(screen.getAllByRole('heading').map((h) => [h.dataset.kind, h.textContent])).toEqual([
      ['section', 'Normal use'],
      ['title', 'AC1. The connection works'],
      ['section', 'Edge cases'],
      ['title', 'AC2: A read and write account'],
    ]);
  });

  it('highlights the block keywords of a feature file, and keeps its tables', () => {
    render(
      <GherkinText
        text={[
          'Feature: Sign in',
          'Background:',
          'Scenario: Right password',
          'Scenario Outline: Wrong <field>',
          'Examples:',
          '| field    |',
          '| password |',
        ].join('\n')}
      />,
    );

    expect(keywords()).toEqual(['Feature', 'Background', 'Scenario', 'Scenario Outline', 'Examples']);
    expect(lines().slice(-2)).toEqual(['| field    |', '| password |']);
    expect(screen.getByText('| field |', { normalizer: (s) => s.replace(/\s+/g, ' ') })).toHaveAttribute(
      'data-kind',
      'table',
    );
  });
});

describe('other ways a criterion is written', () => {
  it('splits a scenario written on one line into its steps', () => {
    render(<GherkinText text="Given a user When they sign in Then they see the home page And a menu" />);

    expect(lines()).toEqual([
      'Given a user',
      'When they sign in',
      'Then they see the home page',
      'And a menu',
    ]);
  });

  it('leaves a sentence with these words whole', () => {
    const text = 'The page opens When the user asks And Then closes';
    render(<GherkinText text={text} />);

    expect(lines()).toEqual([text]);
    expect(keywords()).toEqual([]);
  });

  it('keeps a bullet or number in front of a keyword', () => {
    render(<GherkinText text={'- Given a user\n2. Then they leave'} />);

    expect(lines()).toEqual(['- Given a user', '2. Then they leave']);
    expect(keywords()).toEqual(['Given', 'Then']);
  });
});

describe('a list of criteria', () => {
  it('numbers several criteria', () => {
    render(<AcceptanceCriteria items={['Login works', 'Wrong password fails']} />);

    expect(screen.getAllByRole('listitem').map((i) => i.textContent)).toEqual([
      '1Login works',
      '2Wrong password fails',
    ]);
  });

  it('does not number a single one', () => {
    render(<AcceptanceCriteria items={['AC1. It works\nGiven a user']} />);

    expect(screen.getByRole('listitem').textContent).toBe('AC1. It worksGiven a user');
  });
});
