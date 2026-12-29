import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '@/pages/auth/LoginPage';
import { AuthProvider } from '@/providers/AuthProvider';
import { findWcagViolations } from './wcag';

describe('WCAG 2.2 AA', () => {
  it('reports a form field that has no label', async () => {
    const { container } = render(<input type="text" />);
    expect(await findWcagViolations(container)).toEqual(['label']);
  });

  it('finds no violations on the login page', async () => {
    const { container } = render(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(await findWcagViolations(container)).toEqual([]);
  });
});
