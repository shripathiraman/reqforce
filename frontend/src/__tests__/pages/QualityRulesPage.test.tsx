import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { QualityRulesPage } from '@/pages/quality-rules/QualityRulesPage';
import { AuthProvider } from '@/providers/AuthProvider';
import type { UserRole } from '@/providers/AuthProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const URL = 'http://localhost:3000/api/v1/quality-rules';

const has3 = {
  id: 'c-1',
  name: 'Has at least 3 acceptance criteria',
  enabled: true,
  mustHave: true,
  conditions: [{ field: 'acceptanceCriteria', operator: 'greaterThan', value: '2' }],
  logicJoin: null,
};
const wrong = {
  id: 'c-2',
  name: 'Covers errors',
  enabled: true,
  mustHave: false,
  conditions: [
    { field: 'acceptanceCriteria', operator: 'contains', value: 'error' },
    { field: 'acceptanceCriteria', operator: 'contains', value: 'invalid' },
  ],
  logicJoin: 'OR',
};
const old = {
  id: 'c-3',
  name: 'Refund first',
  enabled: true,
  mustHave: false,
  conditions: [{ field: 'title', operator: 'startsWith', value: 'Refund' }],
  logicJoin: null,
};
const page = {
  standard: { id: 's', name: 'Company standard', checks: [has3, wrong], instructions: '', version: 4, updatedAt: '' },
  ruleSets: [
    {
      id: 'r-1',
      name: 'Payments',
      checks: [old],
      instructions: 'Amounts are in EUR.',
      version: 2,
      updatedAt: '',
    },
  ],
  projects: [
    { id: 'p-1', key: 'DM', name: 'Demo', ruleSetId: null },
    { id: 'p-2', key: 'PAY', name: 'Cards', ruleSetId: 'r-1' },
  ],
  limits: { rejectedUpTo: 3, readyFrom: 8 },
};

let sent: { method: string; path: string; body: unknown }[];

function open(role: UserRole = 'qa_lead', data: object = page) {
  localStorage.setItem('access_token', 'token');
  localStorage.setItem('user', JSON.stringify({ id: '1', email: 'a@example.com', role }));
  server.use(http.get(URL, () => HttpResponse.json(data)));
  const view = render(
    <MemoryRouter>
      <AuthProvider>
        <QualityRulesPage />
      </AuthProvider>
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  return { ...view, user: userEvent.setup() };
}

const answer = (method: 'post' | 'put' | 'delete', path: string, status: number, body: object = {}) =>
  server.use(
    http[method](`${URL}${path}`, async ({ request }) => {
      const text = await request.text();
      sent.push({ method, path, body: text ? JSON.parse(text) : null });
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json(body, { status });
    }),
  );

const panel = async () => within(await screen.findByRole('dialog'));

beforeEach(() => {
  sent = [];
});
afterEach(() => localStorage.clear());

describe('Quality Rules', () => {
  it('explains the checks in words, without points or conditions', async () => {
    open();

    const standard = within(await screen.findByRole('region', { name: 'Company standard' }));
    expect(standard.getByText('Every project gets these 2 checks.')).toBeInTheDocument();
    expect(standard.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Has at least 3 acceptance criteriaMust have',
      'Covers errors',
    ]);
    const sets = within(screen.getByRole('region', { name: 'Rule sets' }));
    expect(sets.getByRole('listitem')).toHaveTextContent('Payments');
    expect(sets.getByRole('listitem')).toHaveTextContent('1 extra check');
    expect(sets.getByRole('listitem')).toHaveTextContent('Cards');
  });

  it('duplicates a rule set in three steps: Duplicate, tick a project, Save', async () => {
    answer('post', '/rule-sets', 201);
    const { user } = open();

    await user.click(await screen.findByRole('button', { name: 'Duplicate Payments' }));
    const editor = await panel();
    expect(editor.getByLabelText('Name')).toHaveValue('Copy of Payments');
    expect(editor.getByRole('checkbox', { name: /Cards/ })).not.toBeChecked();
    await user.click(editor.getByRole('checkbox', { name: /Demo/ }));
    await user.click(editor.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([
      {
        method: 'post',
        path: '/rule-sets',
        body: {
          name: 'Copy of Payments',
          checks: [old],
          instructions: 'Amounts are in EUR.',
          projectIds: ['p-1'],
          copyOf: 'r-1',
        },
      },
    ]);
  });

  it('saves what the AI should know about the projects, with the rule set', async () => {
    answer('put', '/rule-sets/r-1', 200);
    const { user } = open();

    await user.click(await screen.findByRole('button', { name: 'Edit Payments' }));
    const editor = await panel();
    const field = editor.getByRole('textbox', { name: 'About these projects' });
    expect(field).toHaveValue('Amounts are in EUR.');
    expect(field).toHaveAccessibleDescription(/when it scores their tickets/);
    await user.clear(field);
    await user.type(field, 'Card payments');
    await user.click(editor.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent[0]?.body).toMatchObject({ instructions: 'Card payments', version: 2 });
  });

  it('has no text about projects for the company standard', async () => {
    const { user } = open();

    await user.click(await screen.findByRole('button', { name: 'Edit company standard' }));
    const editor = await panel();

    expect(editor.queryByRole('textbox', { name: 'About these projects' })).not.toBeInTheDocument();
  });

  it('adds a must-have check to the standard and says how many projects it affects', async () => {
    answer('put', '/standard', 200);
    const { user } = open();

    await user.click(await screen.findByRole('button', { name: 'Edit company standard' }));
    const editor = await panel();
    expect(editor.getByText('This applies to 2 projects.')).toBeInTheDocument();
    await user.click(editor.getByRole('button', { name: 'Add a check' }));
    await user.type(editor.getByLabelText('Words, separated by commas'), 'refund, money back');
    expect(editor.getByLabelText('Name of the check')).toHaveValue(
      'Title mentions "refund" or "money back"',
    );
    await user.click(editor.getByRole('button', { name: 'Add check' }));
    await user.click(
      editor.getByRole('checkbox', { name: 'Must have: Title mentions "refund" or "money back"' }),
    );
    await user.click(editor.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({
      version: 4,
      checks: [
        has3,
        wrong,
        {
          id: expect.any(String),
          name: 'Title mentions "refund" or "money back"',
          enabled: true,
          mustHave: true,
          conditions: [
            { field: 'title', operator: 'contains', value: 'refund' },
            { field: 'title', operator: 'contains', value: 'money back' },
          ],
          logicJoin: 'OR',
        },
      ],
    });
  });

  it('changes a minimum number and removes a check', async () => {
    answer('put', '/standard', 200);
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Edit company standard' }));
    const editor = await panel();

    await user.click(editor.getByRole('button', { name: 'Remove Covers errors' }));
    await user.click(
      editor.getByRole('button', { name: 'Change Has at least 3 acceptance criteria' }),
    );
    const number = editor.getByLabelText('How many');
    expect(number).toHaveValue(3);
    await user.clear(number);
    await user.type(number, '5');
    await user.clear(editor.getByLabelText('Name of the check'));
    await user.type(editor.getByLabelText('Name of the check'), 'Has 5 criteria');
    await user.click(editor.getByRole('button', { name: 'Update check' }));
    await user.click(editor.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toMatchObject({
      checks: [
        {
          id: 'c-1',
          name: 'Has 5 criteria',
          mustHave: true,
          conditions: [{ field: 'acceptanceCriteria', operator: 'greaterThan', value: '4' }],
        },
      ],
    });
  });

  it('keeps the condition of an older check that is only renamed', async () => {
    answer('put', '/rule-sets/r-1', 200);
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Edit Payments' }));
    const editor = await panel();

    await user.click(editor.getByRole('button', { name: 'Change Refund first' }));
    expect(editor.getByText('Title starts with "Refund"')).toBeInTheDocument();
    await user.type(editor.getByLabelText('Name of the check'), '!');
    await user.click(editor.getByRole('button', { name: 'Update check' }));
    await user.click(editor.getByRole('checkbox', { name: /Cards/ }));
    expect(editor.getByText(/1 project goes back to the company standard/)).toBeInTheDocument();
    await user.click(editor.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({
      name: 'Payments',
      version: 2,
      projectIds: [],
      instructions: 'Amounts are in EUR.',
      checks: [{ ...old, name: 'Refund first!' }],
    });
  });

  it('previews the effect with the changes that are not saved yet', async () => {
    answer('post', '/preview', 200, {
      projects: 2,
      tickets: [
        {
          key: 'DM-1',
          title: 'Log in',
          before: { met: 7, total: 7, score: 9, next: 'generation_queued' },
          after: { met: 6, total: 8, score: 7, next: 'review_required' },
        },
      ],
    });
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Edit company standard' }));
    const editor = await panel();
    await user.click(editor.getByRole('button', { name: 'Remove Covers errors' }));

    await user.click(editor.getByRole('button', { name: 'Preview the effect' }));

    const row = await editor.findByRole('row', { name: /DM-1/ });
    expect(row).toHaveTextContent('7 of 7');
    expect(row).toHaveTextContent('Test cases');
    expect(row).toHaveTextContent('6 of 8');
    expect(row).toHaveTextContent('Review');
    expect(sent[0].body).toEqual({ standard: true, checks: [has3] });
    // It belongs to the checks that were previewed
    await user.click(
      editor.getByRole('checkbox', { name: 'Must have: Has at least 3 acceptance criteria' }),
    );
    expect(editor.queryByRole('row', { name: /DM-1/ })).not.toBeInTheDocument();
  });

  it('says why a save was refused and keeps the changes', async () => {
    answer('put', '/standard', 409, { message: 'Someone else changed these checks.' });
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Edit company standard' }));
    const editor = await panel();
    await user.click(editor.getByRole('button', { name: 'Remove Covers errors' }));

    await user.click(editor.getByRole('button', { name: 'Save' }));

    expect(await editor.findByRole('alert')).toHaveTextContent('Someone else changed these checks.');
    expect(editor.queryByText('Covers errors')).not.toBeInTheDocument();
  });

  it('asks before it throws changes away', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'Edit company standard' }));
    await user.click((await panel()).getByRole('button', { name: 'Remove Covers errors' }));

    await user.keyboard('{Escape}');

    await user.click(await screen.findByRole('button', { name: 'Discard changes' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('does not save a rule set without a name', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'New rule set' }));
    const editor = await panel();

    await user.click(editor.getByRole('button', { name: 'Save' }));

    expect(await editor.findByText('Enter a name.')).toBeInTheDocument();
    expect(editor.getByLabelText('Name')).toBeInvalid();
    expect(editor.getByLabelText('Name')).toHaveFocus();
  });

  it('deletes a rule set after saying what happens to its projects', async () => {
    answer('delete', '/rule-sets/r-1', 204);
    const { user } = open();

    await user.click(await screen.findByRole('button', { name: 'Delete Payments' }));
    expect(
      await screen.findByText(/1 project goes back to the company standard/),
    ).toBeInTheDocument();
    server.use(http.get(URL, () => HttpResponse.json({ ...page, ruleSets: [] })));
    await user.click(screen.getByRole('button', { name: 'Delete rule set' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    // Its button is gone, so the focus moves to the list
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Rule sets' })).toHaveFocus());
  });

  it('changes the score limits of the company', async () => {
    answer('put', '/limits', 200, { rejectedUpTo: 2, readyFrom: 7 });
    const { user } = open();
    const limits = within(await screen.findByRole('region', { name: 'After scoring' }));
    expect(limits.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '0 to 3Rejected',
      '4 to 7A person reviews the ticket',
      '8 to 9Test cases are written',
    ]);

    await user.click(limits.getByRole('button', { name: 'Edit score limits' }));
    const editor = await panel();
    const choose = async (name: string, option: string) => {
      editor.getByRole('combobox', { name }).focus();
      await user.keyboard('{Enter}');
      await user.click(await screen.findByRole('option', { name: option }));
    };
    await choose('Reject a ticket up to', '8');
    await user.click(editor.getByRole('button', { name: 'Save' }));
    expect(await editor.findByRole('alert')).toHaveTextContent('must be higher');
    expect(sent).toEqual([]);

    await choose('Reject a ticket up to', '2');
    await choose('Write test cases from', '7');
    expect(await findWcagViolations(screen.getByRole('dialog'))).toEqual([]);
    await user.click(editor.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({ rejectedUpTo: 2, readyFrom: 7 });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Edit score limits' })).toHaveFocus(),
    );
  });

  it('leaves out the review when no score is between the limits', async () => {
    open('qa_lead', { ...page, limits: { rejectedUpTo: 0, readyFrom: 1 } });

    const limits = within(await screen.findByRole('region', { name: 'After scoring' }));
    expect(limits.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '0Rejected',
      '1 to 9Test cases are written',
    ]);
  });

  it('shows a BA what the AI is told about a rule set', async () => {
    const { user } = open('qa_tester');

    await user.click(await screen.findByRole('button', { name: 'View Payments' }));
    const editor = await panel();

    expect(editor.getByRole('region', { name: 'About these projects' })).toHaveTextContent(
      'Amounts are in EUR.',
    );
    expect(editor.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('lets a BA look at everything and change nothing', async () => {
    const { user } = open('qa_tester');

    await user.click(await screen.findByRole('button', { name: 'View Payments' }));
    const viewer = await panel();
    expect(viewer.getByText('Refund first')).toBeInTheDocument();
    expect(viewer.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(viewer.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');

    for (const name of [/^Edit/, /^Duplicate/, /^Delete/, 'New rule set']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  const refunds = {
    id: 'r-2',
    name: 'Refunds',
    checks: [has3],
    instructions: '',
    version: 7,
    updatedAt: '',
  };
  const twoSets = { ...page, ruleSets: [...page.ruleSets, refunds] };

  it('steps from one rule set to the next without closing the editor', async () => {
    answer('put', '/rule-sets/r-2', 200);
    const { user } = open('qa_lead', twoSets);
    await user.click(await screen.findByRole('button', { name: 'Edit Payments' }));
    const editor = await panel();
    expect(editor.getByRole('status', { name: 'Position' })).toHaveTextContent('1 of 2');

    await user.click(editor.getByRole('button', { name: 'Next rule set' }));

    expect(screen.getByRole('dialog', { name: 'Refunds' })).toBeInTheDocument();
    expect(editor.getByLabelText('Name')).toHaveValue('Refunds');
    expect(editor.queryByText('Refund first')).not.toBeInTheDocument();
    expect(editor.getByRole('checkbox', { name: /Cards/ })).not.toBeChecked();
    expect(editor.getByRole('status', { name: 'Position' })).toHaveTextContent('2 of 2');
    await user.click(editor.getByRole('checkbox', { name: /Demo/ }));
    await user.click(editor.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].body).toEqual({
      name: 'Refunds',
      version: 7,
      projectIds: ['p-1'],
      instructions: '',
      checks: [has3],
    });
  });

  it('asks before the arrows throw changes away', async () => {
    const { user } = open('qa_lead', twoSets);
    await user.click(await screen.findByRole('button', { name: 'Edit Payments' }));
    const editor = await panel();
    await user.type(editor.getByLabelText('Name'), ' 2');

    await user.click(editor.getByRole('button', { name: 'Next rule set' }));
    await user.click(await screen.findByRole('button', { name: 'Keep editing' }));
    expect(editor.getByLabelText('Name')).toHaveValue('Payments 2');

    await user.click(editor.getByRole('button', { name: 'Next rule set' }));
    await user.click(await screen.findByRole('button', { name: 'Discard changes' }));
    expect(await screen.findByRole('dialog', { name: 'Refunds' })).toBeInTheDocument();
    expect((await panel()).getByLabelText('Name')).toHaveValue('Refunds');
  });

  it('closes an open check when the arrows move on', async () => {
    const { user } = open('qa_lead', twoSets);
    await user.click(await screen.findByRole('button', { name: 'Edit Payments' }));
    const editor = await panel();
    await user.click(editor.getByRole('button', { name: 'Add a check' }));

    await user.click(editor.getByRole('button', { name: 'Next rule set' }));
    await user.click(await screen.findByRole('button', { name: 'Discard changes' }));

    const next = within(await screen.findByRole('dialog', { name: 'Refunds' }));
    expect(next.queryByLabelText('Name of the check')).not.toBeInTheDocument();
  });

  it('lets a BA step through the rule sets too', async () => {
    const { user } = open('qa_tester', twoSets);
    await user.click(await screen.findByRole('button', { name: 'View Payments' }));
    const viewer = await panel();

    await user.click(viewer.getByRole('button', { name: 'Next rule set' }));

    expect(screen.getByRole('dialog', { name: 'Refunds' })).toBeInTheDocument();
    expect(viewer.getByText('Has at least 3 acceptance criteria')).toBeInTheDocument();
  });

  it('has no arrows for a new rule set or for the company standard', async () => {
    const { user } = open('qa_lead', twoSets);
    for (const name of ['New rule set', 'Duplicate Payments', 'Edit company standard']) {
      await user.click(await screen.findByRole('button', { name }));
      const editor = await panel();
      expect(editor.queryByRole('button', { name: /Next/ })).not.toBeInTheDocument();
      await user.click(editor.getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }
  });

  it('says that the rules could not be loaded', async () => {
    const view = open();
    server.use(http.get(URL, () => HttpResponse.json({}, { status: 500 })));
    view.unmount();
    render(
      <AuthProvider>
        <QualityRulesPage />
      </AuthProvider>,
      { wrapper: createWrapper() },
    );

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('gives the keyboard focus back after the editor or a question closes', async () => {
    const { user } = open();
    const edit = await screen.findByRole('button', { name: 'Edit Payments' });
    await user.click(edit);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(edit).toHaveFocus());

    const remove = screen.getByRole('button', { name: 'Delete Payments' });
    await user.click(remove);
    await user.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(remove).toHaveFocus());
  });

  it('meets WCAG 2.2 AA, with the editor and the check form open', async () => {
    const { container, user } = open();
    await screen.findByRole('region', { name: 'Company standard' });
    expect(await findWcagViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Edit Payments' }));
    // The arrows come first, but reading starts at the name of the rule set
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveFocus());
    await user.click((await panel()).getByRole('button', { name: 'Add a check' }));
    expect(await findWcagViolations(screen.getByRole('dialog'))).toEqual([]);
  });
});
