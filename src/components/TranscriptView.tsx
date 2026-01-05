'use client';

import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';
import { TranscriptSegment } from '@/types/transcript';
import { SpeakerLabel, getSpeakerColor } from './SpeakerLabel';

interface TranscriptViewProps {
  segments: TranscriptSegment[];
  interimSegment: TranscriptSegment | null;
  isRecording: boolean;
  recordingDate?: string | null;
  onTimestampClick?: (time: number) => void;
}

export function TranscriptView({
  segments,
  interimSegment,
  isRecording,
  recordingDate,
  onTimestampClick,
}: TranscriptViewProps) {
  const t = useTranslations('transcript');
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [segments, interimSegment]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const isEmpty = segments.length === 0 && !interimSegment;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900 rounded-2xl shadow-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-700">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
          {t('title')}
        </h2>
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 space-y-4"
      >
        {isEmpty ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-zinc-500 dark:text-zinc-400 text-center">
              {isRecording ? t('listening') : t('empty')}
            </p>
          </div>
        ) : (
          <>
            {/* Recording date header */}
            {recordingDate && (
              <div className="text-center text-sm text-zinc-500 dark:text-zinc-400 pb-2 border-b border-zinc-200 dark:border-zinc-700 mb-4">
                {recordingDate}
              </div>
            )}

            {segments.map((segment, index) => (
              <SegmentItem
                key={index}
                segment={segment}
                onTimestampClick={onTimestampClick}
                formatTime={formatTime}
              />
            ))}
            {interimSegment && (
              <SegmentItem
                segment={interimSegment}
                isInterim
                formatTime={formatTime}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

interface SegmentItemProps {
  segment: TranscriptSegment;
  isInterim?: boolean;
  onTimestampClick?: (time: number) => void;
  formatTime: (seconds: number) => string;
}

function SegmentItem({
  segment,
  isInterim = false,
  onTimestampClick,
  formatTime,
}: SegmentItemProps) {
  const borderColor = getSpeakerColor(segment.speaker);

  return (
    <div
      className={`pl-3 border-l-2 ${borderColor} ${
        isInterim ? 'opacity-60' : ''
      }`}
    >
      <div className="flex items-center gap-2 mb-1">
        <SpeakerLabel speaker={segment.speaker} />
        <button
          onClick={() => onTimestampClick?.(segment.start)}
          className="text-xs text-zinc-500 dark:text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors font-mono"
          disabled={!onTimestampClick}
        >
          {formatTime(segment.start)}
        </button>
        {segment.realTime && (
          <span className="text-xs text-zinc-400 dark:text-zinc-500 font-mono">
            ({segment.realTime})
          </span>
        )}
      </div>
      <p
        className={`text-zinc-800 dark:text-zinc-200 ${
          isInterim ? 'italic' : ''
        }`}
      >
        {segment.text}
      </p>
    </div>
  );
}
