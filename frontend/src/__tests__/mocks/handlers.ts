import { http, HttpResponse } from 'msw';

const BASE = 'http://localhost:3000/api/v1';

export const handlers = [
  // Auth
  http.get(`${BASE}/auth/me`, () =>
    HttpResponse.json({ id: '1', name: 'Test User', email: 'test@example.com', role: 'user' })
  ),
  http.post(`${BASE}/auth/login`, () =>
    HttpResponse.json({ accessToken: 'mock-token', user: { id: '1', name: 'Test User', email: 'test@example.com', role: 'user' } })
  ),
  http.post(`${BASE}/auth/register`, () =>
    HttpResponse.json({ accessToken: 'mock-token', user: { id: '2', name: 'New User', email: 'new@example.com', role: 'user' } })
  ),
  http.post(`${BASE}/auth/logout`, () => HttpResponse.json({ success: true })),

  // Dashboard
  http.get(`${BASE}/dashboard`, () =>
    HttpResponse.json({ totalTickets: 42, pendingTests: 5, generatedTests: 37, budgetUsed: 0.75 })
  ),
  http.get(`${BASE}/dashboard/activity`, () =>
    HttpResponse.json([{ id: '1', action: 'test case generated', timestamp: '2024-01-01T00:00:00Z' }])
  ),
  http.get(`${BASE}/dashboard/token-usage`, () =>
    HttpResponse.json({ used: 10000, limit: 50000, dailyBreakdown: [] })
  ),
  http.get(`${BASE}/dashboard/token-usage-trend`, () =>
    HttpResponse.json([{ date: '2024-01-01', tokens: 1000 }])
  ),

  // Chatbot
  http.get(`${BASE}/chatbot/sessions`, () =>
    HttpResponse.json([{ id: 'sess-1', title: 'Test Session', createdAt: '2024-01-01T00:00:00Z' }])
  ),
  http.get(`${BASE}/chatbot/sessions/:id/messages`, () =>
    HttpResponse.json([{ id: '1', role: 'user', content: 'Hello', timestamp: '2024-01-01T00:00:00Z' }])
  ),
  http.post(`${BASE}/chatbot/sessions/:id/messages`, () =>
    HttpResponse.json({ id: '2', role: 'assistant', content: 'Hi there!', timestamp: '2024-01-01T00:00:01Z' })
  ),
  http.delete(`${BASE}/chatbot/sessions/:id`, () => HttpResponse.json({ success: true })),

  // Jira
  http.get(`${BASE}/jira/tickets`, () =>
    HttpResponse.json({ data: [{ id: 'T-1', title: 'Test ticket', status: 'new' }], total: 1, page: 1, limit: 10 })
  ),
  http.get(`${BASE}/jira/tickets/:id`, ({ params }) =>
    HttpResponse.json({ id: params['id'], title: 'Test ticket', status: 'new', description: 'desc' })
  ),
  http.get(`${BASE}/jira/projects`, () =>
    HttpResponse.json([{ id: 'P-1', name: 'Test Project', key: 'TP' }])
  ),
  http.get(`${BASE}/jira/projects/:id`, ({ params }) =>
    HttpResponse.json({ id: params['id'], name: 'Test Project', key: 'TP' })
  ),
  http.post(`${BASE}/jira/projects/sync`, () => HttpResponse.json({ synced: 5, projects: ['P-1'], errors: [] })),
];
