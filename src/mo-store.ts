import { useEffect, useState } from 'react';
import { seedMOs, type MO } from './production-data';

export const EXTRA_MO_KEY = 'mo.extra.v1';
const EVENT = 'mo-extra-change';

function readExtra(): MO[] {
  try {
    const value = JSON.parse(localStorage.getItem(EXTRA_MO_KEY) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function useExtraMOs() {
  const [extra, setExtraState] = useState<MO[]>(readExtra);
  useEffect(() => {
    const sync = () => setExtraState(readExtra());
    const storage = (event: StorageEvent) => event.key === EXTRA_MO_KEY && sync();
    window.addEventListener(EVENT, sync);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener('storage', storage);
    };
  }, []);
  const setExtra = (next: MO[] | ((current: MO[]) => MO[])) => {
    const value = typeof next === 'function' ? next(readExtra()) : next;
    localStorage.setItem(EXTRA_MO_KEY, JSON.stringify(value));
    setExtraState(value);
    window.dispatchEvent(new Event(EVENT));
  };
  return [extra, setExtra] as const;
}

export function nextMONumber(extra: MO[]) {
  const number = Math.max(0, ...[...seedMOs, ...extra].map((mo) => Number(mo.id) || 0)) + 1;
  return String(number).padStart(5, '0');
}
