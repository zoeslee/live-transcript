'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  query,
  where,
  orderBy,
  addDoc,
  deleteDoc,
  doc,
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { TranscriptSegment } from '@/types/transcript';

const COLLECTION_NAME = 'transcriptions';
const EXPIRY_DAYS = 7;

export interface TranscriptionRecord {
  id: string;
  userId: string;
  fileName: string;
  language: string;
  segments: TranscriptSegment[];
  duration: number;
  speakers: string[];
  createdAt: Date;
  expiresAt: Date;
}

export interface TranscriptionMetadata {
  id: string;
  fileName: string;
  language: string;
  duration: number;
  speakerCount: number;
  segmentCount: number;
  createdAt: Date;
}

export function useTranscriptionHistory(userId: string | null) {
  const [records, setRecords] = useState<TranscriptionRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Subscribe to user's transcriptions
  useEffect(() => {
    if (!userId) {
      setRecords([]);
      setLoading(false);
      return;
    }

    // Simple query - just filter by userId, sort and filter expiry client-side
    const q = query(
      collection(db, COLLECTION_NAME),
      where('userId', '==', userId)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const now = new Date();
        const transcriptions: TranscriptionRecord[] = [];

        snapshot.forEach((docSnapshot) => {
          const data = docSnapshot.data();
          const expiresAt = data.expiresAt.toDate();

          // Filter out expired records client-side
          if (expiresAt > now) {
            transcriptions.push({
              id: docSnapshot.id,
              userId: data.userId,
              fileName: data.fileName,
              language: data.language,
              segments: data.segments,
              duration: data.duration,
              speakers: data.speakers,
              createdAt: data.createdAt.toDate(),
              expiresAt,
            });
          }
        });

        // Sort by createdAt descending (newest first)
        transcriptions.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setRecords(transcriptions);
        setLoading(false);
      },
      (error) => {
        console.error('[TranscriptionHistory] Error fetching:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [userId]);

  // Save a new transcription
  const saveTranscription = useCallback(
    async (
      fileName: string,
      language: string,
      segments: TranscriptSegment[],
      duration: number
    ): Promise<string | null> => {
      if (!userId) {
        console.warn('[TranscriptionHistory] Cannot save: user not logged in');
        return null;
      }

      try {
        const now = new Date();
        const expiresAt = new Date(now.getTime() + EXPIRY_DAYS * 24 * 60 * 60 * 1000);
        const speakers = [...new Set(segments.map((s) => s.speaker))];

        const docRef = await addDoc(collection(db, COLLECTION_NAME), {
          userId,
          fileName,
          language,
          segments,
          duration,
          speakers,
          createdAt: Timestamp.fromDate(now),
          expiresAt: Timestamp.fromDate(expiresAt),
        });

        console.log('[TranscriptionHistory] Saved:', docRef.id);
        return docRef.id;
      } catch (error) {
        console.error('[TranscriptionHistory] Save error:', error);
        return null;
      }
    },
    [userId]
  );

  // Delete a transcription
  const deleteTranscription = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        await deleteDoc(doc(db, COLLECTION_NAME, id));
        console.log('[TranscriptionHistory] Deleted:', id);
        return true;
      } catch (error) {
        console.error('[TranscriptionHistory] Delete error:', error);
        return false;
      }
    },
    []
  );

  // Get transcription by ID
  const getTranscription = useCallback(
    (id: string): TranscriptionRecord | null => {
      return records.find((r) => r.id === id) || null;
    },
    [records]
  );

  // Get metadata list for sidebar
  const getMetadataList = useCallback((): TranscriptionMetadata[] => {
    return records.map((r) => ({
      id: r.id,
      fileName: r.fileName,
      language: r.language,
      duration: r.duration,
      speakerCount: r.speakers.length,
      segmentCount: r.segments.length,
      createdAt: r.createdAt,
    }));
  }, [records]);

  // Calculate days remaining
  const getDaysRemaining = useCallback((expiresAt: Date): number => {
    const now = new Date();
    const diff = expiresAt.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (24 * 60 * 60 * 1000)));
  }, []);

  return {
    records,
    loading,
    saveTranscription,
    deleteTranscription,
    getTranscription,
    getMetadataList,
    getDaysRemaining,
  };
}
