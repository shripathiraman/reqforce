import { http, HttpResponse } from 'msw';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuditPage } from '@/pages/audit/AuditPage';
import { ConfigurationAuditPage } from '@/pages/audit/ConfigurationAuditPage';
import { findWcagViolations } from '../a11y/wcag';
import { server } from '../mocks/server';
import { createWrapper } from '../utils/testQueryWrapper';

const API = 'http://localhost:3000/api/v1/audit/logs';

const log = {
  id: 'a-1',
  userId: 'u-1',
  userName: 'Ada',
  userRole: 'admin',
  actionType: 'config_change',
  entityType: 'configuration',
  entityId: 'Budget',
  beforeSnapshot: { value: { monthly: 10 } },
  afterSnapshot: { value: { monthly: 20 } },
  ipAddress: '127.0.0.1',
  userAgent: 'Test',
  createdAt: '2026-12-30T10:00:00Z',
};

let asked: URLSearchParams;

beforeEach(() => {
  server.use(
    http.get(API, ({ request }) => {
      asked = new URL(request.url).searchParams;
      return HttpResponse.json({
        data: [log],
        pagination: { page: 1, pageSize: 25, total: 1, totalPages: 1 },
      });
    }),
    http.get(`${API}/stats`, () =>
      HttpResponse.json({
        totalLogs: 1,
        todayActivity: 1,
        configChangesToday: 1,
        uniqueUsers: 1,
        availableActions: ['config_change'],
        availableRoles: ['admin'],
        availableEntities: ['configuration'],
      }),
    ),
  );
});

describe.each([
  ['all logs', AuditPage],
  ['the configuration logs', ConfigurationAuditPage],
])('the page with %s', (_name, Page) => {
  async function open() {
    render(
      <MemoryRouter>
        <Page />
      </MemoryRouter>,
      { wrapper: createWrapper() },
    );
    await screen.findAllByText('Ada');
    return userEvent.setup();
  }

  it('has no accessibility violations', async () => {
    await open();
    expect(await findWcagViolations(document.body)).toEqual([]);
  });

  it('filters by its cards with the keyboard', async () => {
    const user = await open();

    screen.getByRole('button', { name: 'Config Changes Today' }).focus();
    await user.keyboard('{Enter}');

    await vi.waitFor(() => expect(asked.get('actionType')).toBe('config_change'));
    expect(asked.get('startDate')).toBe(asked.get('endDate'));
  });
});
