'use client';

import { useState, useCallback } from 'react';

export type AudioSaveAction = 'save' | 'skip' | 'cancel';

interface AudioSavePromptState {
  isOpen: boolean;
  audioBlob: Blob | null;
  sessionId: string | null;
  resolve: ((action: AudioSaveAction) => void) | null;
}

export function useAudioSavePrompt() {
  const [promptState, setPromptState] = useState<AudioSavePromptState>({
    isOpen: false,
    audioBlob: null,
    sessionId: null,
    resolve: null,
  });

  const promptForAudioSave = useCallback(
    (audioBlob: Blob, sessionId?: string): Promise<AudioSaveAction> => {
      return new Promise((resolve) => {
        setPromptState({
          isOpen: true,
          audioBlob,
          sessionId: sessionId || null,
          resolve,
        });
      });
    },
    []
  );

  const handleAction = useCallback((action: AudioSaveAction) => {
    setPromptState((prev) => {
      if (prev.resolve) {
        prev.resolve(action);
      }
      return {
        isOpen: false,
        audioBlob: null,
        sessionId: null,
        resolve: null,
      };
    });
  }, []);

  const handleSave = useCallback(() => {
    handleAction('save');
  }, [handleAction]);

  const handleSkip = useCallback(() => {
    handleAction('skip');
  }, [handleAction]);

  const handleCancel = useCallback(() => {
    handleAction('cancel');
  }, [handleAction]);

  return {
    isOpen: promptState.isOpen,
    audioBlob: promptState.audioBlob,
    sessionId: promptState.sessionId,
    promptForAudioSave,
    handleSave,
    handleSkip,
    handleCancel,
  };
}
