'use client';

import { useTranslations } from 'next-intl';
import { TranscriptData } from '@/types/transcript';
import {
  downloadAudio,
  downloadTranscriptJson,
  downloadTranscriptTxt,
} from '@/lib/storage';

interface ExportPanelProps {
  audioBlob: Blob | null;
  transcriptData: TranscriptData | null;
}

export function ExportPanel({ audioBlob, transcriptData }: ExportPanelProps) {
  const t = useTranslations('export');

  const hasContent = audioBlob || (transcriptData && transcriptData.segments.length > 0);

  if (!hasContent) {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2 p-4 bg-white dark:bg-zinc-900 rounded-2xl shadow-lg">
      <h3 className="w-full text-sm font-medium text-zinc-600 dark:text-zinc-400 mb-2">
        {t('title')}
      </h3>

      {audioBlob && (
        <button
          onClick={() => downloadAudio(audioBlob)}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg text-sm font-medium text-zinc-700 dark:text-zinc-300 transition-colors"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
            />
          </svg>
          WebM
        </button>
      )}

      {transcriptData && transcriptData.segments.length > 0 && (
        <>
          <button
            onClick={() => downloadTranscriptJson(transcriptData)}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg text-sm font-medium text-zinc-700 dark:text-zinc-300 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            {t('json')}
          </button>

          <button
            onClick={() => downloadTranscriptTxt(transcriptData)}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg text-sm font-medium text-zinc-700 dark:text-zinc-300 transition-colors"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            {t('txt')}
          </button>
        </>
      )}
    </div>
  );
}
