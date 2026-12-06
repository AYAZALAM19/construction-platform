import { useEffect, useState } from 'react';

// Returns `value` only after it has stopped changing for `ms`, so typing in a search box
// does not send one request per key press.
export function useDebounced<T>(value: T, ms = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}
