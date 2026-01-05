'use client';

import { useTranslations } from 'next-intl';
import { RecordingStatus } from '@/types/transcript';

interface RecordingPanelProps {
  status: RecordingStatus;
  duration: number;
  isConnecting: boolean;
  onStart: () => void;
  onStop: () => void;
  onPause: () => void;
  onResume: () => void;
}

export function RecordingPanel({
  status,
  duration,
  isConnecting,
  onStart,
  onStop,
  onPause,
  onResume,
}: RecordingPanelProps) {
  const t = useTranslations('recording');

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusText = () => {
    if (isConnecting) return t('idle');
    switch (status) {
      case 'recording':
        return t('recording');
      case 'paused':
        return t('paused');
      default:
        return t('idle');
    }
  };

  const getStatusColor = () => {
    switch (status) {
      case 'recording':
        return 'bg-red-500';
      case 'paused':
        return 'bg-yellow-500';
      default:
        return 'bg-gray-400';
    }
  };

  return (
    <div className="flex flex-col items-center gap-6 p-6 bg-white dark:bg-zinc-900 rounded-2xl shadow-lg">
      {/* Status Indicator */}
      <div className="flex items-center gap-3">
        <span
          className={`w-3 h-3 rounded-full ${getStatusColor()} ${
            status === 'recording' ? 'animate-pulse' : ''
          }`}
        />
        <span className="text-lg font-medium text-zinc-700 dark:text-zinc-300">
          {getStatusText()}
        </span>
      </div>

      {/* Duration */}
      <div className="text-4xl font-mono font-bold text-zinc-900 dark:text-white">
        {formatDuration(duration)}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4">
        {status === 'idle' || status === 'stopped' ? (
          <button
            onClick={onStart}
            disabled={isConnecting}
            className="flex items-center justify-center w-16 h-16 bg-red-500 hover:bg-red-600 disabled:bg-gray-400 rounded-full text-white transition-colors shadow-lg"
            aria-label={t('start')}
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-8 h-8"
              fill="currentColor"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="6" />
            </svg>
          </button>
        ) : (
          <>
            {status === 'recording' ? (
              <button
                onClick={onPause}
                className="flex items-center justify-center w-12 h-12 bg-yellow-500 hover:bg-yellow-600 rounded-full text-white transition-colors shadow-md"
                aria-label={t('pause')}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            ) : (
              <button
                onClick={onResume}
                className="flex items-center justify-center w-12 h-12 bg-green-500 hover:bg-green-600 rounded-full text-white transition-colors shadow-md"
                aria-label={t('resume')}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="w-6 h-6 ml-1"
                  fill="currentColor"
                  viewBox="0 0 24 24"
                >
                  <polygon points="6,4 20,12 6,20" />
                </svg>
              </button>
            )}
            <button
              onClick={onStop}
              className="flex items-center justify-center w-16 h-16 bg-zinc-700 hover:bg-zinc-800 rounded-full text-white transition-colors shadow-lg"
              aria-label={t('stop')}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-6 h-6"
                fill="currentColor"
                viewBox="0 0 24 24"
              >
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
