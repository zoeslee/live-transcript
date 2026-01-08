'use client';

import { useEffect, useRef } from 'react';
import { TranscriptSegment } from '@/types/transcript';

interface TranslateViewProps {
  segments: TranscriptSegment[];
  interimSegment: TranscriptSegment | null;
  isRecording: boolean;
  recordingDate?: string | null;
}

export function TranslateView({
  segments,
  interimSegment,
  isRecording,
  recordingDate,
}: TranslateViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [segments, interimSegment]);

  const isEmpty = segments.length === 0 && !interimSegment;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900 rounded-2xl shadow-lg overflow-hidden">
      {/* Header */}
      <div className="flex border-b border-zinc-200 dark:border-zinc-700">
        <div className="flex-1 px-4 py-3 border-r border-zinc-200 dark:border-zinc-700">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <span>🇺🇸</span> English
          </h2>
        </div>
        <div className="flex-1 px-4 py-3">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white flex items-center gap-2">
            <span>🇰🇷</span> 한국어
          </h2>
        </div>
      </div>

      {/* Content */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto"
      >
        {isEmpty ? (
          <div className="flex items-center justify-center h-full">
            <p className="text-zinc-500 dark:text-zinc-400 text-center">
              {isRecording ? '듣는 중... Listening...' : '녹음을 시작하세요 / Start recording'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {/* Recording date header */}
            {recordingDate && (
              <div className="flex">
                <div className="flex-1 px-4 py-2 text-center text-sm text-zinc-500 dark:text-zinc-400 border-r border-zinc-100 dark:border-zinc-800">
                  {recordingDate}
                </div>
                <div className="flex-1 px-4 py-2 text-center text-sm text-zinc-500 dark:text-zinc-400">
                  {recordingDate}
                </div>
              </div>
            )}

            {segments.map((segment, index) => (
              <SegmentRow key={index} segment={segment} />
            ))}
            {interimSegment && (
              <SegmentRow segment={interimSegment} isInterim />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

interface SegmentRowProps {
  segment: TranscriptSegment;
  isInterim?: boolean;
}

function SegmentRow({ segment, isInterim = false }: SegmentRowProps) {
  const isKorean = segment.detectedLanguage === 'ko';
  const englishText = isKorean ? segment.translatedText : segment.text;
  const koreanText = isKorean ? segment.text : segment.translatedText;
  const isEnglishOriginal = !isKorean;
  const isKoreanOriginal = isKorean;

  return (
    <div className={`flex ${isInterim ? 'opacity-60' : ''}`}>
      {/* English column */}
      <div className="flex-1 px-4 py-3 border-r border-zinc-100 dark:border-zinc-800">
        {segment.realTime && isEnglishOriginal && (
          <div className="text-xs text-zinc-400 dark:text-zinc-500 mb-1 font-mono">
            {segment.realTime}
          </div>
        )}
        <p
          className={`text-zinc-800 dark:text-zinc-200 ${
            isEnglishOriginal ? 'font-semibold' : 'text-zinc-600 dark:text-zinc-400'
          } ${isInterim ? 'italic' : ''}`}
        >
          {englishText || (isInterim ? '...' : '')}
        </p>
      </div>

      {/* Korean column */}
      <div className="flex-1 px-4 py-3">
        {segment.realTime && isKoreanOriginal && (
          <div className="text-xs text-zinc-400 dark:text-zinc-500 mb-1 font-mono">
            {segment.realTime}
          </div>
        )}
        <p
          className={`text-zinc-800 dark:text-zinc-200 ${
            isKoreanOriginal ? 'font-semibold' : 'text-zinc-600 dark:text-zinc-400'
          } ${isInterim ? 'italic' : ''}`}
        >
          {koreanText || (isInterim ? '...' : '')}
        </p>
      </div>
    </div>
  );
}
