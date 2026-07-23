import { useState, useEffect } from 'react';

/**
 * Hook that provides a debounced version of a value.
 * Useful for delaying expensive operations (filtering, search) until the user stops typing.
 * 
 * @param value - The input value to debounce
 * @param delay - Debounce delay in milliseconds (default: 150ms)
 * @returns The debounced value
 */
export function useDebouncedValue<T>(value: T, delay: number = 150): T {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    // If the value is empty/falsy, update immediately for instant clear
    if (!value) {
      setDebouncedValue(value);
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}
