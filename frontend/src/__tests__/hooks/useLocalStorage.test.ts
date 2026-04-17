import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useLocalStorage } from '@/hooks/useLocalStorage';

describe('useLocalStorage hook', () => {
  it('returns the initial value when nothing is stored', () => {
    const { result } = renderHook(() => useLocalStorage('test_key_init', 'default'));
    expect(result.current[0]).toBe('default');
  });

  it('stores and retrieves a string value', () => {
    const { result } = renderHook(() => useLocalStorage('test_key_str', ''));

    act(() => result.current[1]('hello'));

    expect(result.current[0]).toBe('hello');
    expect(localStorage.getItem('test_key_str')).toBe('"hello"');
  });

  it('stores and retrieves an object', () => {
    const { result } = renderHook(() => useLocalStorage<{ count: number }>('test_key_obj', { count: 0 }));

    act(() => result.current[1]({ count: 42 }));

    expect(result.current[0]).toEqual({ count: 42 });
  });

  it('supports functional updater', () => {
    const { result } = renderHook(() => useLocalStorage<number>('test_key_fn', 10));

    act(() => result.current[1]((prev) => prev + 5));

    expect(result.current[0]).toBe(15);
  });

  it('reads an existing value from localStorage on mount', () => {
    localStorage.setItem('test_key_existing', JSON.stringify('pre-stored'));
    const { result } = renderHook(() => useLocalStorage('test_key_existing', 'fallback'));
    expect(result.current[0]).toBe('pre-stored');
  });
});
