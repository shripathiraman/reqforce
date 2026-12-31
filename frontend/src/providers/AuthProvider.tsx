/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '@/services/auth.service';
import type { SessionLimits } from '@/types/user.types';
import { clearSession, forgetSignedOutReason, saveLimits } from '@/utils/session';
import type { SignedOutReason } from '@/utils/session';

export type UserRole = 'admin' | 'qa_lead' | 'qa_tester' | 'viewer';

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, userData: User, session?: SessionLimits) => void;
  /** Give a reason if the session ended by itself. */
  logout: (reason?: SignedOutReason) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session] = useState(() => {
    const token = localStorage.getItem('access_token');
    const storedUser = localStorage.getItem('user');

    if (!token || !storedUser) {
      return { user: null as User | null, isAuthenticated: false };
    }

    try {
      return {
        user: JSON.parse(storedUser) as User,
        isAuthenticated: true,
      };
    } catch {
      console.error('Failed to parse user from storage');
      localStorage.removeItem('access_token');
      localStorage.removeItem('user');
      return { user: null as User | null, isAuthenticated: false };
    }
  });
  const [user, setUser] = useState<User | null>(session.user);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(session.isAuthenticated);
  const [isLoading] = useState<boolean>(false);

  const login = (token: string, userData: User, session?: SessionLimits) => {
    localStorage.setItem('access_token', token);
    if (session) saveLimits(session);
    forgetSignedOutReason();
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
    setIsAuthenticated(true);
  };

  const logout = useCallback((reason?: SignedOutReason) => {
    if (!reason) {
      authService.logout().catch(() => {
        // Without an answer, the session ends on the server after 30 minutes
      });
    }
    clearSession(reason);
    setUser(null);
    setIsAuthenticated(false);
  }, []);

  // Signing out in one tab signs out all of them
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'access_token' || event.newValue !== null) return;
      setUser(null);
      setIsAuthenticated(false);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, isLoading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
