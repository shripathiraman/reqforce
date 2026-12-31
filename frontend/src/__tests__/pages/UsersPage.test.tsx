import { http, HttpResponse } from 'msw';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { UsersPage } from '@/pages/admin/users/UsersPage';
import { AuthProvider } from '@/providers/AuthProvider';
import type { UserRole } from '@/providers/AuthProvider';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1';
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

const person = (id: string, name: string, role: UserRole, fields: object = {}) => ({
  id,
  name,
  email: `${name.toLowerCase()}@example.com`,
  role,
  status: 'active',
  lastSignedInAt: daysAgo(2),
  createdAt: '2026-12-01T00:00:00Z',
  projects: [] as string[],
  ...fields,
});
const ada = person('u-1', 'Ada', 'admin');
const lea = person('u-2', 'Lea', 'qa_lead');
const tess = person('u-3', 'Tess', 'qa_tester', { projects: ['DM', 'PAY'] });
const vic = person('u-4', 'Vic', 'viewer', { status: 'suspended', lastSignedInAt: null });

let sent: { method: string; path: string; body: Record<string, unknown> | null }[];
let searches: Record<string, string>[];
let total: number | undefined;

const answer = (method: 'post' | 'patch' | 'delete', path: string, body: object = {}, status = 200) =>
  server.use(
    http[method](`${API}${path}`, async ({ request }) => {
      const text = await request.text();
      sent.push({ method, path, body: text ? JSON.parse(text) : null });
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json(body, { status });
    }),
  );

const showPeople = (people: object[]) =>
  server.use(
    http.get(`${API}/users`, ({ request }) => {
      searches.push(Object.fromEntries(new URL(request.url).searchParams));
      return HttpResponse.json({ data: people, total: total ?? people.length });
    }),
  );

beforeEach(() => {
  sent = [];
  searches = [];
  total = undefined;
  showPeople([ada, lea, tess, vic]);
  server.use(
    http.get(`${API}/jira/projects`, () =>
      HttpResponse.json([
        { id: 'p-1', projectKey: 'DM', projectName: 'Demo' },
        { id: 'p-2', projectKey: 'PAY', projectName: 'Cards' },
      ]),
    ),
  );
});
afterEach(() => localStorage.clear());

function open(role: UserRole = 'admin', id = 'u-1', address = '/admin/users') {
  localStorage.setItem('access_token', 'token');
  localStorage.setItem('user', JSON.stringify({ id, email: 'a@example.com', role }));
  render(
    <MemoryRouter initialEntries={[address]}>
      <AuthProvider>
        <UsersPage />
        <Toaster />
      </AuthProvider>
    </MemoryRouter>,
    { wrapper: createWrapper() },
  );
  return userEvent.setup();
}

const panel = async (name?: string) => within(await screen.findByRole('dialog', { name }));

async function openPerson(name: string) {
  const user = open();
  await user.click(await screen.findByRole('button', { name: `Edit ${name}` }));
  return { user, sheet: await panel(name) };
}

describe('User Management', () => {
  it('describes each person in words', async () => {
    open();
    await screen.findByText('Tess');

    const list = within(screen.getByRole('list', { name: 'People' }));
    const lines = list.getAllByRole('listitem').map((item) => item.textContent);
    expect(lines[0]).toContain('Admin, sees every project, last signed in 2 days ago');
    expect(lines[1]).toContain('Lead BA, sees every project');
    expect(lines[2]).toContain('BA / QA, sees DM and PAY, last signed in 2 days ago');
    expect(lines[3]).toContain('Viewer, sees no project yet, has not signed in yet');
    expect(lines[3]).toContain('Blocked');
    expect(lines[2]).not.toContain('Blocked');
  });

  it('lets the server search and filter, and starts again at the first page', async () => {
    total = 45;
    const user = open();
    await user.click(await screen.findByRole('button', { name: 'Next' }));
    await waitFor(() => expect(searches.at(-1)).toMatchObject({ page: '2' }));

    await user.type(screen.getByRole('searchbox', { name: 'Find a person' }), 'tess');
    await waitFor(() => expect(searches.at(-1)).toEqual({ page: '1', pageSize: '20', search: 'tess' }));

    await user.click(screen.getByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: 'BA / QA' }));
    await user.click(screen.getByRole('combobox', { name: 'Project' }));
    await user.click(await screen.findByRole('option', { name: 'Demo (DM)' }));
    await user.click(screen.getByRole('combobox', { name: 'Access' }));
    await user.click(await screen.findByRole('option', { name: 'Blocked' }));

    await waitFor(() =>
      expect(searches.at(-1)).toEqual({
        page: '1',
        pageSize: '20',
        search: 'tess',
        role: 'qa_tester',
        project: 'DM',
        active: 'false',
      }),
    );
  });

  it('says so when nobody matches, and when the list cannot be loaded', async () => {
    showPeople([]);
    open();
    expect(await screen.findByText('Nobody matches.')).toBeInTheDocument();
  });

  it('offers to try again after an error', async () => {
    server.use(http.get(`${API}/users`, () => HttpResponse.json({}, { status: 500 })));
    const user = open();
    expect(await screen.findByRole('alert')).toHaveTextContent('The people could not be loaded.');

    showPeople([tess]);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Tess')).toBeInTheDocument();
  });

  describe('adding a person', () => {
    it('takes one form, and shows the temporary password once', async () => {
      answer('post', '/users', { ...tess, id: 'u-9', name: 'Bo', tempPassword: 'Temp-1' }, 201);
      const user = open();
      await user.click(await screen.findByRole('button', { name: 'Add a person' }));
      const sheet = await panel('Add a person');
      await user.type(sheet.getByLabelText('Name'), 'Bo');
      await user.type(sheet.getByLabelText('Email'), 'bo@example.com');
      expect(sheet.getByRole('radio', { name: /^BA \/ QA/ })).toBeChecked();
      await user.click(await sheet.findByRole('checkbox', { name: 'Demo (DM)' }));
      await user.click(sheet.getByRole('button', { name: 'Add person' }));

      const password = await panel('Temporary password for Bo');
      expect(password.getByText('Temp-1')).toBeInTheDocument();
      expect(password.getByText(/choose their own/)).toBeInTheDocument();
      expect(sent).toEqual([
        {
          method: 'post',
          path: '/users',
          body: { name: 'Bo', email: 'bo@example.com', role: 'qa_tester', projects: ['DM'] },
        },
      ]);
      await user.click(password.getByRole('button', { name: 'Copy password' }));
      expect(await navigator.clipboard.readText()).toBe('Temp-1');
      expect(await password.findByRole('status')).toHaveTextContent('Copied');

      await user.click(password.getByRole('button', { name: 'Done' }));
      expect(screen.queryByText('Temp-1')).not.toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Add a person' })).toHaveFocus());
    });

    it('says what is missing, and keeps the form when the email is taken', async () => {
      answer('post', '/users', { message: 'Someone with this email address is already here' }, 409);
      const user = open();
      await user.click(await screen.findByRole('button', { name: 'Add a person' }));
      const sheet = await panel('Add a person');
      await user.click(sheet.getByRole('button', { name: 'Add person' }));

      expect(await sheet.findByText('Enter a name.')).toBeInTheDocument();
      expect(sheet.getByLabelText('Email')).toHaveAccessibleDescription('Enter an email address.');
      expect(sent).toEqual([]);

      await user.type(sheet.getByLabelText('Name'), 'Tess');
      await user.type(sheet.getByLabelText('Email'), 'tess@example.com');
      await user.click(sheet.getByRole('button', { name: 'Add person' }));
      expect(await sheet.findByText('Someone with this email address is already here')).toBeVisible();
      expect(sheet.getByLabelText('Name')).toHaveValue('Tess');
    });

    it('asks for no projects when the role sees every project', async () => {
      const user = open();
      await user.click(await screen.findByRole('button', { name: 'Add a person' }));
      const sheet = await panel('Add a person');
      await sheet.findByRole('checkbox', { name: 'Demo (DM)' });

      await user.click(sheet.getByRole('radio', { name: /^Lead BA/ }));

      expect(sheet.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(sheet.getByText('This role sees every project.')).toBeInTheDocument();
    });
  });

  describe('changing a person', () => {
    it('saves the name, the role and the projects together', async () => {
      answer('patch', '/users/u-3', tess);
      const { user, sheet } = await openPerson('Tess');
      const name = sheet.getByLabelText('Name');
      await user.clear(name);
      await user.type(name, 'Tess B');
      await user.click(sheet.getByRole('radio', { name: /^Viewer/ }));
      await user.click(await sheet.findByRole('checkbox', { name: 'Cards (PAY)' }));
      await user.click(sheet.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Tess B saved')).toBeInTheDocument();
      expect(sent).toEqual([
        {
          method: 'patch',
          path: '/users/u-3',
          body: { name: 'Tess B', role: 'viewer', projects: ['DM'] },
        },
      ]);
    });

    it('asks before it throws changes away', async () => {
      const { user, sheet } = await openPerson('Tess');
      await user.type(sheet.getByLabelText('Name'), 'x');
      await user.click(sheet.getByRole('button', { name: 'Cancel' }));

      const question = await panel('Discard your changes?');
      await user.click(question.getByRole('button', { name: 'Discard changes' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('makes a new password after a question', async () => {
      answer('post', '/users/u-3/reset-password', { tempPassword: 'Temp-2' });
      const { user, sheet } = await openPerson('Tess');
      await user.click(sheet.getByRole('button', { name: 'New password' }));
      const question = await panel('Make a new password for Tess?');
      expect(sent).toEqual([]);
      await user.click(question.getByRole('button', { name: 'Make a new password' }));

      const password = await panel('Temporary password for Tess');
      expect(password.getByText('Temp-2')).toBeInTheDocument();
    });

    it('blocks and removes after a question', async () => {
      answer('patch', '/users/u-3', { ...tess, status: 'inactive' });
      answer('delete', '/users/u-3', {}, 204);
      const { user, sheet } = await openPerson('Tess');
      await user.click(sheet.getByRole('button', { name: 'Block' }));
      const question = await panel('Block Tess?');
      await user.click(question.getByRole('button', { name: 'Block' }));
      expect(await screen.findByText('Tess is blocked')).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      await user.click(screen.getByRole('button', { name: 'Edit Tess' }));
      await user.click((await panel('Tess')).getByRole('button', { name: 'Remove' }));
      await user.click(
        (await panel('Remove Tess?')).getByRole('button', { name: 'Remove' }),
      );
      expect(await screen.findByText('Tess is removed')).toBeInTheDocument();
      expect(sent.map(({ method, body }) => [method, body])).toEqual([
        ['patch', { status: 'inactive' }],
        ['delete', null],
      ]);
    });

    it('unblocks a person at once', async () => {
      answer('patch', '/users/u-4', { ...vic, status: 'active' });
      const { user, sheet } = await openPerson('Vic');
      expect(sheet.queryByRole('button', { name: 'Block' })).not.toBeInTheDocument();
      await user.click(sheet.getByRole('button', { name: 'Unblock' }));

      expect(await screen.findByText('Vic can sign in again')).toBeInTheDocument();
      expect(sent[0].body).toEqual({ status: 'active' });
    });

    it('does not let you lock yourself out', async () => {
      const { sheet } = await openPerson('Ada');

      expect(sheet.getByRole('button', { name: 'Previous person' })).toHaveAttribute('aria-disabled', 'true');
      expect(sheet.getByText(/This is your own account/)).toBeInTheDocument();
      expect(sheet.queryByRole('radio')).not.toBeInTheDocument();
      for (const name of ['New password', 'Block', 'Remove']) {
        expect(sheet.queryByRole('button', { name })).not.toBeInTheDocument();
      }
    });
  });

  describe('the arrows', () => {
    it('go through the people, also to the next page of the list', async () => {
      total = 22;
      const others = Array.from({ length: 19 }, (_, n) => person(`o-${n}`, `Other${n}`, 'viewer'));
      server.use(
        http.get(`${API}/users`, ({ request }) => {
          const page = new URL(request.url).searchParams.get('page');
          return HttpResponse.json({ data: page === '1' ? [...others, tess] : [ada, vic], total });
        }),
      );
      const { user, sheet } = await openPerson('Tess');
      const next = sheet.getByRole('button', { name: 'Next person' });
      expect(sheet.getByRole('status', { name: 'Position' })).toHaveTextContent('Tess, 20 of 22');

      await user.click(next);
      expect(await screen.findByRole('dialog', { name: 'Ada' })).toBeInTheDocument();
      expect(sheet.getByRole('status', { name: 'Position' })).toHaveTextContent('Ada, 21 of 22');
      await user.click(next);
      expect(await screen.findByRole('dialog', { name: 'Vic' })).toBeInTheDocument();
      expect(sheet.getByLabelText('Name')).toHaveValue('Vic');
      expect(sheet.getByRole('radio', { name: /^Viewer/ })).toBeChecked();
      expect(next).toHaveAttribute('aria-disabled', 'true');

      await user.click(sheet.getByRole('button', { name: 'Previous person' }));
      await screen.findByRole('dialog', { name: 'Ada' });
      await user.click(sheet.getByRole('button', { name: 'Previous person' }));
      expect(await screen.findByRole('dialog', { name: 'Tess' })).toBeInTheDocument();
    });

    it('ask before they throw changes away', async () => {
      const { user, sheet } = await openPerson('Tess');
      await user.type(sheet.getByLabelText('Name'), 'x');
      await user.click(sheet.getByRole('button', { name: 'Next person' }));

      const question = await panel('Discard your changes?');
      await user.click(question.getByRole('button', { name: 'Discard changes' }));
      expect(await screen.findByRole('dialog', { name: 'Vic' })).toBeInTheDocument();
      expect(sheet.getByLabelText('Name')).toHaveValue('Vic');
    });

    it('skip the people that a lead BA may not change', async () => {
      const user = open('qa_lead', 'u-2');
      await user.click(await screen.findByRole('button', { name: 'Edit Tess' }));
      const sheet = await panel('Tess');
      await user.click(sheet.getByRole('button', { name: 'Previous person' }));

      expect(await screen.findByText('There is nobody else that you may change.')).toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Tess' })).toBeInTheDocument();
    });
  });

  describe('giving access to a project', () => {
    beforeEach(() =>
      server.use(
        http.get(`${API}/jira/people`, () =>
          HttpResponse.json(
            [tess, vic].map(({ id, name, email, role, projects }) => ({ id, name, email, role, projects })),
          ),
        ),
      ),
    );

    it('takes several people in one save', async () => {
      answer('patch', '/jira/projects/PAY');
      const user = open();
      await user.click(await screen.findByRole('button', { name: 'Give access to a project' }));
      const sheet = await panel('Give access to a project');
      expect(sheet.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled();

      await user.click(sheet.getByRole('combobox', { name: 'Project' }));
      await user.click(await screen.findByRole('option', { name: 'Cards (PAY)' }));
      expect(await sheet.findByRole('checkbox', { name: /Tess/ })).toBeChecked();
      await user.click(sheet.getByRole('checkbox', { name: /Vic/ }));
      expect(sheet.getByText('2 people ticked')).toBeInTheDocument();
      await user.click(sheet.getByRole('button', { name: 'Save' }));

      expect(await screen.findByText('Access to Cards saved')).toBeInTheDocument();
      expect(sent[0].body).toEqual({ memberIds: ['u-3', 'u-4'] });
    });

    it('opens with the project that Connector Settings links to', async () => {
      const user = open('qa_lead', 'u-2', '/admin/users?access=DM');
      const sheet = await panel('Give access to a project');
      expect(await sheet.findByRole('checkbox', { name: /Tess/ })).toBeChecked();
      expect(sheet.getByRole('combobox', { name: 'Project' })).toHaveTextContent('Demo (DM)');
      expect(await findWcagViolations(document.body)).toEqual([]);

      await user.click(sheet.getByRole('checkbox', { name: /Vic/ }));
      await user.click(sheet.getByRole('button', { name: 'Cancel' }));
      await user.click(
        (await panel('Discard your changes?')).getByRole('button', { name: 'Discard changes' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('cannot be saved when the people could not be loaded', async () => {
      server.use(http.get(`${API}/jira/people`, () => HttpResponse.json({}, { status: 500 })));
      open('admin', 'u-1', '/admin/users?access=DM');
      const sheet = await panel('Give access to a project');
      expect(await sheet.findByRole('alert')).toHaveTextContent('The people could not be loaded.');
      expect(sheet.getByRole('button', { name: 'Save' })).toBeDisabled();
    });
  });

  it('lets a lead BA manage only BA / QA and viewers', async () => {
    const user = open('qa_lead', 'u-2');
    await screen.findByText('Tess');

    expect(screen.queryByRole('button', { name: 'Edit Ada' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit Lea' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Vic' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add a person' }));
    const roles = (await panel('Add a person')).getAllByRole('radio');
    expect(roles.map((role) => (role as HTMLInputElement).value)).toEqual(['qa_tester', 'viewer']);
  });

  it('has no WCAG 2.2 AA violations, also with the panel open', async () => {
    const { sheet } = await openPerson('Tess');
    await sheet.findByRole('checkbox', { name: 'Demo (DM)' });
    expect(await findWcagViolations(document.body)).toEqual([]);
  });
});
