'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { TranscriptData } from '@/types/transcript';
import { SessionMetadata } from '@/types/session';

export interface FirestoreSession {
  id: string;
  title: string;
  transcriptData: TranscriptData;
  hasAudio: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function useFirestoreSessions() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<FirestoreSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Fetch sessions from Firestore
  const fetchSessions = useCallback(async () => {
    if (!user) {
      setSessions([]);
      setLoading(false);
      return;
    }

    try {
      const sessionsRef = collection(db, 'users', user.uid, 'sessions');
      const q = query(sessionsRef, orderBy('createdAt', 'desc'));
      const snapshot = await getDocs(q);

      const fetchedSessions: FirestoreSession[] = snapshot.docs.map((doc) => {
        const data = doc.data();
        return {
          id: doc.id,
          title: data.title,
          transcriptData: data.transcriptData,
          hasAudio: data.hasAudio || false,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
        };
      });

      setSessions(fetchedSessions);
    } catch (error) {
      console.error('Error fetching sessions:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  // Create new session
  const createSession = useCallback(
    async (transcriptData: TranscriptData, hasAudio: boolean = false): Promise<string | null> => {
      if (!user) return null;

      try {
        const sessionsRef = collection(db, 'users', user.uid, 'sessions');
        const firstSegment = transcriptData.segments[0];
        const title = firstSegment?.text.slice(0, 50) || '새 세션';

        const docRef = await addDoc(sessionsRef, {
          title,
          transcriptData,
          hasAudio,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await fetchSessions();
        setCurrentSessionId(docRef.id);
        return docRef.id;
      } catch (error) {
        console.error('Error creating session:', error);
        return null;
      }
    },
    [user, fetchSessions]
  );

  // Update session
  const updateSession = useCallback(
    async (sessionId: string, updates: Partial<Pick<FirestoreSession, 'title' | 'transcriptData'>>) => {
      if (!user) return;

      try {
        const sessionRef = doc(db, 'users', user.uid, 'sessions', sessionId);
        await updateDoc(sessionRef, {
          ...updates,
          updatedAt: serverTimestamp(),
        });
        await fetchSessions();
      } catch (error) {
        console.error('Error updating session:', error);
      }
    },
    [user, fetchSessions]
  );

  // Delete session
  const deleteSession = useCallback(
    async (sessionId: string) => {
      if (!user) return;

      try {
        const sessionRef = doc(db, 'users', user.uid, 'sessions', sessionId);
        await deleteDoc(sessionRef);

        if (currentSessionId === sessionId) {
          setCurrentSessionId(null);
        }

        await fetchSessions();
      } catch (error) {
        console.error('Error deleting session:', error);
      }
    },
    [user, fetchSessions, currentSessionId]
  );

  // Rename session
  const renameSession = useCallback(
    async (sessionId: string, newTitle: string) => {
      await updateSession(sessionId, { title: newTitle });
    },
    [updateSession]
  );

  // Load session
  const loadSession = useCallback(
    (sessionId: string): FirestoreSession | null => {
      const session = sessions.find((s) => s.id === sessionId);
      if (session) {
        setCurrentSessionId(sessionId);
      }
      return session || null;
    },
    [sessions]
  );

  // Get session metadata for sidebar
  const getSessionMetadata = useCallback((session: FirestoreSession): SessionMetadata => {
    const segments = session.transcriptData.segments;
    const speakers = session.transcriptData.metadata.speakers || [];

    return {
      id: session.id,
      title: session.title,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
      duration: session.transcriptData.metadata.duration,
      segmentCount: segments.length,
      speakers,
      hasAudio: session.hasAudio,
    };
  }, []);

  // Export session as JSON
  const exportSession = useCallback(
    (sessionId: string) => {
      const session = sessions.find((s) => s.id === sessionId);
      if (!session) return;

      const dataStr = JSON.stringify(session.transcriptData, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${session.title.replace(/[^a-zA-Z0-9가-힣]/g, '_')}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
    [sessions]
  );

  return {
    sessions,
    loading,
    currentSessionId,
    createSession,
    updateSession,
    deleteSession,
    renameSession,
    loadSession,
    exportSession,
    getSessionMetadata,
    refresh: fetchSessions,
  };
}
