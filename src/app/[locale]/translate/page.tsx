'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import { useDeepgramDual } from '@/hooks/useDeepgramDual';
import { useTranslation } from '@/hooks/useTranslation';
import { RecordingPanel } from '@/components/RecordingPanel';
import { TranslateView } from '@/components/TranslateView';
import { TranscriptSegment } from '@/types/transcript';
import Link from 'next/link';

export default function TranslatePage() {
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interimSegment, setInterimSegment] = useState<TranscriptSegment | null>(null);
  const [recordingDate, setRecordingDate] = useState<string | null>(null);

  const { detectAndTranslate } = useTranslation();

  // Handle transcript segments with translation
  const handleTranscript = useCallback(
    async (segment: TranscriptSegment) => {
      // Add real clock time
      const now = new Date();
      const realTime = now.toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      // Set recording date on first segment
      if (!recordingDate) {
        const dateStr = now.toLocaleDateString('ko-KR', {
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          weekday: 'long',
        });
        setRecordingDate(dateStr);
      }

      const segmentWithTime = { ...segment, realTime };

      if (segment.isFinal) {
        // Translate final segments
        try {
          const result = await detectAndTranslate(segment.text);
          const translatedSegment: TranscriptSegment = {
            ...segmentWithTime,
            detectedLanguage: result.detectedSourceLanguage as 'en' | 'ko',
            translatedText: result.translatedText,
          };

          setSegments((prev) => [...prev, translatedSegment]);
          setInterimSegment(null);
        } catch (error) {
          console.error('Translation error:', error);
          // Add segment without translation on error
          setSegments((prev) => [...prev, segmentWithTime]);
          setInterimSegment(null);
        }
      } else {
        // Show interim segment without translation
        setInterimSegment(segmentWithTime);
      }
    },
    [detectAndTranslate, recordingDate]
  );

  const {
    isConnected,
    isConnecting,
    connect,
    disconnect,
    sendAudio,
  } = useDeepgramDual({
    onTranscript: handleTranscript,
    onError: (error) => console.error('Deepgram error:', error),
  });

  // Use ref to always get the latest sendAudio function
  const sendAudioRef = useRef(sendAudio);
  useEffect(() => {
    sendAudioRef.current = sendAudio;
  }, [sendAudio]);

  const handleAudioData = useCallback((data: Blob) => {
    sendAudioRef.current(data);
  }, []);

  const {
    status,
    duration,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
  } = useAudioRecorder(handleAudioData);

  const handleStart = async () => {
    try {
      setSegments([]);
      setInterimSegment(null);
      setRecordingDate(null);
      await connect();
      await startRecording();
    } catch (error) {
      console.error('[Translate] Failed to start:', error);
      alert('녹음 시작 실패: ' + (error instanceof Error ? error.message : '알 수 없는 오류'));
    }
  };

  const handleStop = () => {
    stopRecording();
    disconnect();
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Header with Navigation */}
      <header className="flex-shrink-0 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
              실시간 번역 / Live Translation
            </h1>
          </div>
          {/* Navigation Tabs */}
          <nav className="flex gap-2">
            <Link
              href="/ko"
              className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Transcript
            </Link>
            <span className="px-4 py-2 rounded-lg text-sm font-medium bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">
              Translate
            </span>
            <Link
              href="/ko/upload"
              className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              Upload
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
          {/* Recording Panel */}
          <RecordingPanel
            status={status}
            duration={duration}
            isConnecting={isConnecting}
            onStart={handleStart}
            onStop={handleStop}
            onPause={pauseRecording}
            onResume={resumeRecording}
          />

          {/* Translate View - 2 columns */}
          <div className="h-[500px] md:h-[600px]">
            <TranslateView
              segments={segments}
              interimSegment={interimSegment}
              isRecording={status === 'recording'}
              recordingDate={recordingDate}
            />
          </div>

          {/* Instructions */}
          <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl p-4 text-sm text-zinc-600 dark:text-zinc-400">
            <h3 className="font-semibold mb-2 text-zinc-800 dark:text-zinc-200">
              사용 방법 / How to use
            </h3>
            <ul className="list-disc list-inside space-y-1">
              <li>영어와 한국어를 자동으로 인식합니다 / Automatically detects English and Korean</li>
              <li>왼쪽은 영어, 오른쪽은 한국어로 표시됩니다 / English on left, Korean on right</li>
              <li>굵은 글씨는 원본, 일반 글씨는 번역입니다 / Bold = original, regular = translation</li>
            </ul>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="flex-shrink-0 px-4 py-4 text-center text-sm text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800">
        <p>실시간 음성 인식 및 번역 / Real-time Speech Recognition & Translation</p>
      </footer>
    </div>
  );
}
