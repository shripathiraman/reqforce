import axios from 'axios';
import { apiConfig, endpoints } from '@/config/api.config';
import { clearSession, reasonForEnd } from '@/utils/session';

export const apiClient = axios.create({
  baseURL: apiConfig.baseURL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to attach JWT token
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// The API refuses a session that has ended
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      const token = localStorage.getItem('access_token');
      const isCurrent = error.config?.headers?.Authorization === `Bearer ${token}`;
      // A late answer to an earlier session says nothing about this one
      if (token && !isCurrent) return Promise.reject(error);
      if (token && error.config?.url !== endpoints.auth.login) {
        clearSession(reasonForEnd() ?? 'ended');
      }
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
