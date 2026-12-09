import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../services/api';

export interface LocationSearchItem {
  name: string;
  state: string;
  lat: number;
  lng: number;
  kind: string;
  zoom?: number;
  source?: string;
}

/**
 * Reusable debounced Pan-India location search hook with click-outside, Escape, and timer cleanup.
 */
export function useLocationSearch(disabled = false) {
  const [results, setResults] = useState<LocationSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const timerRef = useRef<number | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const searchNow = useCallback(
    async (queryText: string, level = 'all') => {
      if (disabled) return;
      setSearching(true);
      setShowDropdown(true);
      try {
        const res = await apiFetch<{ results: LocationSearchItem[] }>(
          `/locations/search?q=${encodeURIComponent(queryText.trim())}&level=${encodeURIComponent(level)}`
        );
        setResults(Array.isArray(res.results) ? res.results : []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    },
    [disabled]
  );

  const scheduleSearch = useCallback(
    (queryText: string, level = 'all', delayMs = 240) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        searchNow(queryText, level);
      }, delayMs);
    },
    [searchNow]
  );

  return {
    results,
    searching,
    showDropdown,
    setShowDropdown,
    dropdownRef,
    searchNow,
    scheduleSearch,
  };
}
