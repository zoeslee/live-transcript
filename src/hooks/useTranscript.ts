'use client';

import { useState, useCallback, useRef } from 'react';
import { TranscriptSegment, TranscriptData } from '@/types/transcript';

function getCurrentTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
}

function getCurrentDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

interface UseTranscriptReturn {
  segments: TranscriptSegment[];
  interimSegment: TranscriptSegment | null;
  recordingDate: string | null;
  addSegment: (segment: TranscriptSegment) => void;
  clearTranscript: () => void;
  loadTranscriptData: (data: TranscriptData) => void;
  getTranscriptData: (duration: number) => TranscriptData;
  getPlainText: () => string;
}

export function useTranscript(): UseTranscriptReturn {
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interimSegment, setInterimSegment] = useState<TranscriptSegment | null>(null);
  const [recordingDate, setRecordingDate] = useState<string | null>(null);
  const speakersRef = useRef<Set<string>>(new Set());

  const addSegment = useCallback((segment: TranscriptSegment) => {
    // Set recording date on first segment
    setRecordingDate((prev) => prev || getCurrentDate());

    // Add current time to segment
    const segmentWithTime = {
      ...segment,
      realTime: segment.realTime || getCurrentTime(),
    };

    if (segmentWithTime.isFinal) {
      speakersRef.current.add(segmentWithTime.speaker);
      setSegments((prev) => {
        // Check if we should merge with the previous segment
        const lastSegment = prev[prev.length - 1];
        if (
          lastSegment &&
          lastSegment.speaker === segmentWithTime.speaker &&
          segmentWithTime.start - lastSegment.end < 2 // Within 2 seconds
        ) {
          // Merge with previous segment (keep original realTime)
          const merged = {
            ...lastSegment,
            end: segmentWithTime.end,
            text: lastSegment.text + ' ' + segmentWithTime.text,
          };
          return [...prev.slice(0, -1), merged];
        }
        return [...prev, segmentWithTime];
      });
      setInterimSegment(null);
    } else {
      setInterimSegment(segmentWithTime);
    }
  }, []);

  const clearTranscript = useCallback(() => {
    setSegments([]);
    setInterimSegment(null);
    setRecordingDate(null);
    speakersRef.current.clear();
  }, []);

  const loadTranscriptData = useCallback((data: TranscriptData) => {
    setSegments(data.segments);
    setInterimSegment(null);
    setRecordingDate(data.metadata.recordingDate || null);
    speakersRef.current = new Set(data.metadata.speakers);
  }, []);

  const getTranscriptData = useCallback(
    (duration: number): TranscriptData => {
      return {
        metadata: {
          created_at: new Date().toISOString(),
          duration,
          speakers: Array.from(speakersRef.current),
          recordingDate: recordingDate || getCurrentDate(),
        },
        segments: segments.map(({ isFinal, ...rest }) => ({
          ...rest,
          isFinal,
        })),
      };
    },
    [segments, recordingDate]
  );

  const getPlainText = useCallback((): string => {
    const header = recordingDate ? `Date: ${recordingDate}\n\n` : '';
    const content = segments
      .map((seg) => {
        const time = seg.realTime ? ` (${seg.realTime})` : '';
        return `[${formatTime(seg.start)}]${time} ${seg.speaker}: ${seg.text}`;
      })
      .join('\n');
    return header + content;
  }, [segments, recordingDate]);

  return {
    segments,
    interimSegment,
    recordingDate,
    addSegment,
    clearTranscript,
    loadTranscriptData,
    getTranscriptData,
    getPlainText,
  };
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}
