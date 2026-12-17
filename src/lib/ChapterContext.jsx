import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CHAPTERS } from '../data/world';

const ChapterContext = createContext(null);

function getIndexFromHash(hash) {
  if (!hash) return 0;
  const clean = hash.replace(/^#/, '').toLowerCase();
  if (clean === 'hero') return 0;
  const idx = CHAPTERS.findIndex((chapter) => chapter.id === clean);
  return idx >= 0 ? idx : 0;
}

export function ChapterProvider({ children }) {
  const initialIndex = useMemo(() => getIndexFromHash(window.location.hash), []);

  const [target, setTarget] = useState(initialIndex);
  const [settled, setSettled] = useState(initialIndex);
  const [locked, setLocked] = useState(false);

  const targetRef = useRef(initialIndex);
  const lockRef = useRef(false);
  const failsafeRef = useRef(null);

  const clearFailsafe = useCallback(() => {
    if (failsafeRef.current !== null) {
      clearTimeout(failsafeRef.current);
      failsafeRef.current = null;
    }
  }, []);

  const unlock = useCallback(() => {
    clearFailsafe();
    if (lockRef.current) {
      lockRef.current = false;
      setLocked(false);
    }
  }, [clearFailsafe]);

  const lock = useCallback(() => {
    clearFailsafe();
    lockRef.current = true;
    setLocked(true);
    failsafeRef.current = setTimeout(() => {
      lockRef.current = false;
      setLocked(false);
      failsafeRef.current = null;
    }, 5000);
  }, [clearFailsafe]);

  const goTo = useCallback(
    (index) => {
      if (lockRef.current) return;
      if (index < 0 || index >= CHAPTERS.length) return;
      if (index === targetRef.current) return;

      lock();
      targetRef.current = index;
      setTarget(index);
    },
    [lock]
  );

  const next = useCallback(() => {
    const nextIdx = Math.min(CHAPTERS.length - 1, targetRef.current + 1);
    goTo(nextIdx);
  }, [goTo]);

  const prev = useCallback(() => {
    const prevIdx = Math.max(0, targetRef.current - 1);
    goTo(prevIdx);
  }, [goTo]);

  const markSettled = useCallback((index) => {
    setSettled(index);
    const chapter = CHAPTERS[index];
    if (chapter) {
      const nextHash = `#${chapter.id}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, '', nextHash);
      }
    }
  }, []);

  useEffect(() => {
    const handleHashChange = () => {
      const idx = getIndexFromHash(window.location.hash);
      goTo(idx);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('hashchange', handleHashChange);
      clearFailsafe();
    };
  }, [goTo, clearFailsafe]);

  const value = useMemo(
    () => ({
      target,
      settled,
      locked,
      goTo,
      next,
      prev,
      unlock,
      markSettled,
      initialIndex,
    }),
    [target, settled, locked, goTo, next, prev, unlock, markSettled, initialIndex]
  );

  return (
    <ChapterContext.Provider value={value}>{children}</ChapterContext.Provider>
  );
}

export function useChapter() {
  const ctx = useContext(ChapterContext);
  if (!ctx) {
    throw new Error('useChapter must be used inside ChapterProvider');
  }
  return ctx;
}
