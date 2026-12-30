import { http, HttpResponse } from 'msw';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { LoginPage } from '@/pages/auth/LoginPage';
import { AuthProvider } from '@/providers/AuthProvider';
import { server } from '../mocks/server';

it('opens the landing page after signing in', async () => {
  server.use(
    http.post('http://localhost:3000/api/v1/auth/login', () =>
      HttpResponse.json({
        accessToken: 'token',
        user: { id: '1', email: 'asha@example.com', firstName: 'Asha', lastName: 'Rao', role: 'viewer' },
      }),
    ),
  );
  render(
    <MemoryRouter initialEntries={['/login']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/apps" element={<h1>Landing page</h1>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
  const user = userEvent.setup();

  await user.type(screen.getByLabelText(/email/i), 'asha@example.com');
  await user.type(screen.getByLabelText(/^password/i), 'Correct-horse-1');
  await user.click(screen.getByRole('button', { name: /sign in|log in/i }));

  expect(await screen.findByRole('heading', { name: 'Landing page' })).toBeInTheDocument();
  localStorage.clear();
});
