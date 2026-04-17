/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useState } from 'react';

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
  login: (token: string, userData: User, refreshToken?: string) => void;
  logout: () => void;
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

  const login = (token: string, userData: User, refreshToken?: string) => {
    localStorage.setItem('access_token', token);
    if (refreshToken) {
      localStorage.setItem('refresh_token', refreshToken);
    }
    localStorage.setItem('user', JSON.stringify(userData));
    setUser(userData);
    setIsAuthenticated(true);
  };

  const logout = () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    setUser(null);
    setIsAuthenticated(false);
  };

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
