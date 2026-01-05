'use client';

import { useTranslations } from 'next-intl';
import { downloadAudio } from '@/lib/storage';

interface AudioSaveDialogProps {
  isOpen: boolean;
  audioBlob: Blob | null;
  onSave: () => void;
  onSkip: () => void;
  onCancel: () => void;
}

export function AudioSaveDialog({
  isOpen,
  audioBlob,
  onSave,
  onSkip,
  onCancel,
}: AudioSaveDialogProps) {
  const t = useTranslations('session.audioPrompt');

  if (!isOpen) return null;

  const handleSave = () => {
    if (audioBlob) {
      downloadAudio(audioBlob);
    }
    onSave();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50"
        onClick={onCancel}
      />

      {/* Dialog */}
      <div className="relative bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl max-w-md w-full mx-4 p-6">
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0 w-12 h-12 bg-blue-100 dark:bg-blue-900/30 rounded-full flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-6 h-6 text-blue-600 dark:text-blue-400"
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
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-white mb-2">
              {t('title')}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {t('message')}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 mt-6">
          <button
            onClick={handleSave}
            className="w-full px-4 py-2.5 bg-blue-500 hover:bg-blue-600 text-white font-medium rounded-lg transition-colors"
          >
            {t('saveButton')}
          </button>
          <button
            onClick={onSkip}
            className="w-full px-4 py-2.5 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 font-medium rounded-lg transition-colors"
          >
            {t('skipButton')}
          </button>
          <button
            onClick={onCancel}
            className="w-full px-4 py-2.5 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 font-medium transition-colors"
          >
            {t('cancelButton')}
          </button>
        </div>
      </div>
    </div>
  );
}
