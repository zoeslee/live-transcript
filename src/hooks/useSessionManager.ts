'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Session, SessionMetadata } from '@/types/session';
import { TranscriptData } from '@/types/transcript';
import { useSessionStorage } from './useSessionStorage';
import { exportSessionJson, exportSessionTxt } from '@/lib/storage';

function generateSessionTitle(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');

  return `Recording ${year}-${month}-${day} ${hours}:${minutes}`;
}

export function useSessionManager() {
  const storage = useSessionStorage();
  const storageRef = useRef(storage);
  storageRef.current = storage;

  const [sessions, setSessions] = useState<Session[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [storageInfo, setStorageInfo] = useState({ percentage: 0, isNearLimit: false });

  // Load sessions only on mount
  useEffect(() => {
    const allSessions = storageRef.current.getSessions();
    setSessions(allSessions);
    const savedCurrentId = storageRef.current.getCurrentSessionId();
    setCurrentSessionId(savedCurrentId);
    setStorageInfo(storageRef.current.getStorageInfo());
  }, []);

  const refreshSessions = useCallback(() => {
    const allSessions = storageRef.current.getSessions();
    setSessions(allSessions);
    setStorageInfo(storageRef.current.getStorageInfo());
  }, []);

  const createNewSession = useCallback(
    (transcriptData: TranscriptData, hasAudio: boolean = false): Session => {
      const sessionId = crypto.randomUUID();
      const now = new Date().toISOString();

      const session: Session = {
        id: sessionId,
        title: generateSessionTitle(),
        transcriptData,
        createdAt: now,
        updatedAt: now,
        hasAudio,
      };

      storageRef.current.saveSession(session);
      storageRef.current.setCurrentSessionId(sessionId);
      setCurrentSessionId(sessionId);
      refreshSessions();

      return session;
    },
    [refreshSessions]
  );

  const loadSession = useCallback((id: string): Session | null => {
    const session = storageRef.current.getSession(id);
    if (session) {
      storageRef.current.setCurrentSessionId(id);
      setCurrentSessionId(id);
    }
    return session;
  }, []);

  const saveCurrentSession = useCallback(
    (transcriptData: TranscriptData, hasAudio: boolean = false) => {
      if (!currentSessionId) {
        return createNewSession(transcriptData, hasAudio);
      }

      const existingSession = storageRef.current.getSession(currentSessionId);
      if (!existingSession) {
        return createNewSession(transcriptData, hasAudio);
      }

      storageRef.current.updateSession(currentSessionId, {
        transcriptData,
        hasAudio,
      });
      refreshSessions();

      return existingSession;
    },
    [currentSessionId, refreshSessions, createNewSession]
  );

  const renameSession = useCallback(
    (id: string, newTitle: string) => {
      storageRef.current.updateSession(id, { title: newTitle });
      refreshSessions();
    },
    [refreshSessions]
  );

  const deleteSession = useCallback(
    (id: string) => {
      storageRef.current.deleteSession(id);
      if (currentSessionId === id) {
        setCurrentSessionId(null);
      }
      refreshSessions();
    },
    [currentSessionId, refreshSessions]
  );

  const exportSession = useCallback((id: string, format: 'json' | 'txt' | 'both' = 'both') => {
    const session = storageRef.current.getSession(id);
    if (!session) {
      throw new Error(`Session ${id} not found`);
    }

    if (format === 'json' || format === 'both') {
      exportSessionJson(session);
    }
    if (format === 'txt' || format === 'both') {
      exportSessionTxt(session);
    }
  }, []);

  const searchSessions = useCallback(
    (query: string): Session[] => {
      if (!query.trim()) {
        return sessions;
      }

      const lowerQuery = query.toLowerCase();

      return sessions.filter((session) => {
        if (session.title.toLowerCase().includes(lowerQuery)) {
          return true;
        }

        const hasMatchingSegment = session.transcriptData.segments.some(
          (segment) =>
            segment.text.toLowerCase().includes(lowerQuery) ||
            segment.speaker.toLowerCase().includes(lowerQuery)
        );

        return hasMatchingSegment;
      });
    },
    [sessions]
  );

  const getSessionMetadata = useCallback((session: Session): SessionMetadata => {
    return {
      id: session.id,
      title: session.title,
      duration: session.transcriptData.metadata.duration,
      segmentCount: session.transcriptData.segments.length,
      speakers: session.transcriptData.metadata.speakers,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      hasAudio: session.hasAudio,
    };
  }, []);

  const getCurrentSession = useCallback((): Session | null => {
    if (!currentSessionId) return null;
    return storageRef.current.getSession(currentSessionId);
  }, [currentSessionId]);

  const filteredSessions = searchQuery ? searchSessions(searchQuery) : sessions;

  return {
    sessions: filteredSessions,
    allSessions: sessions,
    currentSessionId,
    currentSession: getCurrentSession(),
    searchQuery,
    setSearchQuery,
    createNewSession,
    loadSession,
    saveCurrentSession,
    renameSession,
    deleteSession,
    exportSession,
    searchSessions,
    getSessionMetadata,
    storageInfo,
  };
}
