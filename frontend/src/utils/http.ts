import type { PaginatedResponse } from '@/types/api.types';

type ErrorWithMessage = {
  response?: {
    data?: {
      message?: string;
    };
  };
};

export function getErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'response' in error
  ) {
    const candidate = error as ErrorWithMessage;
    if (candidate.response?.data?.message) {
      return candidate.response.data.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

export function getPaginatedItems<T>(response?: PaginatedResponse<T>): T[] {
  if (!response) {
    return [];
  }

  return response.data ?? response.items ?? [];
}