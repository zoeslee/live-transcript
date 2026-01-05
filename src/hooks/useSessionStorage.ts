'use client';

import { useCallback, useEffect, useState } from 'react';
import { Session, SessionStorage } from '@/types/session';

const STORAGE_KEY = 'live-transcript-sessions';
const CURRENT_SESSION_KEY = 'live-transcript-current-session';
const STORAGE_VERSION = 1;

const MAX_STORAGE_BYTES = 5 * 1024 * 1024; // 5MB (conservative estimate)

function getStorageSize(): number {
  if (typeof window === 'undefined') return 0;

  let total = 0;
  for (const key in localStorage) {
    if (localStorage.hasOwnProperty(key)) {
      total += localStorage[key].length + key.length;
    }
  }
  return total;
}

function getDefaultStorage(): SessionStorage {
  return {
    version: STORAGE_VERSION,
    sessions: {},
    sessionOrder: [],
  };
}

export function useSessionStorage() {
  const [storageUsage, setStorageUsage] = useState(0);

  const updateStorageUsage = useCallback(() => {
    const usage = getStorageSize();
    setStorageUsage(usage);
  }, []);

  useEffect(() => {
    updateStorageUsage();
  }, [updateStorageUsage]);

  const getStorage = useCallback((): SessionStorage => {
    if (typeof window === 'undefined') {
      return getDefaultStorage();
    }

    try {
      const data = localStorage.getItem(STORAGE_KEY);
      if (!data) {
        return getDefaultStorage();
      }
      const parsed = JSON.parse(data) as SessionStorage;

      if (parsed.version !== STORAGE_VERSION) {
        console.warn('[SessionStorage] Version mismatch, resetting storage');
        return getDefaultStorage();
      }

      return parsed;
    } catch (error) {
      console.error('[SessionStorage] Failed to parse storage:', error);
      return getDefaultStorage();
    }
  }, []);

  const saveStorage = useCallback((storage: SessionStorage) => {
    if (typeof window === 'undefined') return;

    try {
      const data = JSON.stringify(storage);
      localStorage.setItem(STORAGE_KEY, data);
      updateStorageUsage();
    } catch (error) {
      if (error instanceof Error && error.name === 'QuotaExceededError') {
        throw new Error('Storage quota exceeded. Please delete some sessions.');
      }
      throw error;
    }
  }, [updateStorageUsage]);

  const getSessions = useCallback((): Session[] => {
    const storage = getStorage();
    return storage.sessionOrder.map((id) => storage.sessions[id]).filter(Boolean);
  }, [getStorage]);

  const getSession = useCallback((id: string): Session | null => {
    const storage = getStorage();
    return storage.sessions[id] || null;
  }, [getStorage]);

  const saveSession = useCallback((session: Session) => {
    const storage = getStorage();

    const isNew = !storage.sessions[session.id];

    storage.sessions[session.id] = session;

    if (isNew) {
      storage.sessionOrder.unshift(session.id);
    }

    saveStorage(storage);
  }, [getStorage, saveStorage]);

  const updateSession = useCallback((id: string, updates: Partial<Session>) => {
    const storage = getStorage();
    const existing = storage.sessions[id];

    if (!existing) {
      throw new Error(`Session ${id} not found`);
    }

    storage.sessions[id] = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    saveStorage(storage);
  }, [getStorage, saveStorage]);

  const deleteSession = useCallback((id: string) => {
    const storage = getStorage();

    delete storage.sessions[id];
    storage.sessionOrder = storage.sessionOrder.filter((sid) => sid !== id);

    saveStorage(storage);

    const currentId = localStorage.getItem(CURRENT_SESSION_KEY);
    if (currentId === id) {
      localStorage.removeItem(CURRENT_SESSION_KEY);
    }
  }, [getStorage, saveStorage]);

  const getCurrentSessionId = useCallback((): string | null => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(CURRENT_SESSION_KEY);
  }, []);

  const setCurrentSessionId = useCallback((id: string | null) => {
    if (typeof window === 'undefined') return;
    if (id) {
      localStorage.setItem(CURRENT_SESSION_KEY, id);
    } else {
      localStorage.removeItem(CURRENT_SESSION_KEY);
    }
  }, []);

  const getStorageInfo = useCallback(() => {
    const usage = getStorageSize();
    const percentage = (usage / MAX_STORAGE_BYTES) * 100;
    const isNearLimit = percentage > 80;

    return {
      usage,
      max: MAX_STORAGE_BYTES,
      percentage,
      isNearLimit,
    };
  }, []);

  return {
    getSessions,
    getSession,
    saveSession,
    updateSession,
    deleteSession,
    getCurrentSessionId,
    setCurrentSessionId,
    getStorageInfo,
    storageUsage,
  };
}
