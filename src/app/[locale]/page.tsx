'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import { useDeepgram } from '@/hooks/useDeepgram';
import { useTranscript } from '@/hooks/useTranscript';
import { useSessionManager } from '@/hooks/useSessionManager';
import { useFirestoreSessions } from '@/hooks/useFirestoreSessions';
import { useAudioSavePrompt } from '@/hooks/useAudioSavePrompt';
import { useAuth } from '@/contexts/AuthContext';
import { RecordingPanel } from '@/components/RecordingPanel';
import { TranscriptView } from '@/components/TranscriptView';
import { AudioPlayer } from '@/components/AudioPlayer';
import { ExportPanel } from '@/components/ExportPanel';
import { SessionSidebar } from '@/components/SessionSidebar';
import { MobileMenuToggle } from '@/components/MobileMenuToggle';
import { AudioSaveDialog } from '@/components/AudioSaveDialog';
import { UserMenu } from '@/components/UserMenu';
import Link from 'next/link';

export default function Home() {
  const t = useTranslations('app');
  const [transcriptLanguage, setTranscriptLanguage] = useState('ko');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const audioPlayerRef = useRef<{ seekTo: (time: number) => void } | null>(null);

  const { user } = useAuth();

  const {
    segments,
    interimSegment,
    recordingDate,
    addSegment,
    clearTranscript,
    loadTranscriptData,
    getTranscriptData,
  } = useTranscript();

  // Use Firestore when logged in, localStorage when not
  const localSessionManager = useSessionManager();
  const firestoreSessionManager = useFirestoreSessions();

  // Choose session manager based on auth state
  const isLoggedIn = !!user;
  const audioSavePrompt = useAudioSavePrompt();

  const {
    isConnected,
    isConnecting,
    connect,
    disconnect,
    sendAudio,
  } = useDeepgram({
    language: transcriptLanguage,
    onTranscript: addSegment,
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
    audioBlob,
    audioUrl,
    startRecording,
    stopRecording,
    pauseRecording,
    resumeRecording,
  } = useAudioRecorder(handleAudioData);

  const handleStart = async () => {
    try {
      // Check if we need to prompt for audio save before starting new recording
      if (audioBlob && status === 'stopped') {
        const action = await audioSavePrompt.promptForAudioSave(audioBlob);
        if (action === 'cancel') return;
      }

      clearTranscript();
      await connect();
      await startRecording();
    } catch (error) {
      console.error('[Page] Failed to start:', error);
      alert('녹음 시작 실패: ' + (error instanceof Error ? error.message : '알 수 없는 오류'));
    }
  };

  const handleStop = () => {
    stopRecording();
    disconnect();

    // Auto-save session after stopping
    setTimeout(() => {
      const transcriptData = getTranscriptData(duration);
      if (transcriptData.segments.length > 0) {
        if (isLoggedIn) {
          firestoreSessionManager.createSession(transcriptData, !!audioBlob);
        } else {
          localSessionManager.createNewSession(transcriptData, !!audioBlob);
        }
      }
    }, 500);
  };

  const handleTimestampClick = (time: number) => {
    // This would seek the audio player to the specified time
    const audio = document.querySelector('audio');
    if (audio) {
      audio.currentTime = time;
    }
  };

  const handleNewSession = async () => {
    // Check if we need to prompt for audio save
    if (audioBlob && status === 'stopped') {
      const action = await audioSavePrompt.promptForAudioSave(audioBlob);
      if (action === 'cancel') return;
    }

    clearTranscript();
    setIsSidebarOpen(false);
  };

  const handleLoadSession = async (sessionId: string) => {
    // Check if we need to prompt for audio save
    if (audioBlob && status === 'stopped') {
      const action = await audioSavePrompt.promptForAudioSave(audioBlob);
      if (action === 'cancel') return;
    }

    if (isLoggedIn) {
      const session = firestoreSessionManager.loadSession(sessionId);
      if (session) {
        loadTranscriptData(session.transcriptData);
        setIsSidebarOpen(false);
      }
    } else {
      const session = localSessionManager.loadSession(sessionId);
      if (session) {
        loadTranscriptData(session.transcriptData);
        setIsSidebarOpen(false);
      }
    }
  };

  const handleRenameSession = (id: string, title: string) => {
    if (isLoggedIn) {
      firestoreSessionManager.renameSession(id, title);
    } else {
      localSessionManager.renameSession(id, title);
    }
  };

  const handleExportSession = (id: string) => {
    if (isLoggedIn) {
      firestoreSessionManager.exportSession(id);
    } else {
      localSessionManager.exportSession(id);
    }
  };

  const handleDeleteSession = async (id: string) => {
    const currentSessionId = isLoggedIn
      ? firestoreSessionManager.currentSessionId
      : localSessionManager.currentSessionId;

    // If deleting current session and has audio, prompt
    if (id === currentSessionId && audioBlob && status === 'stopped') {
      const action = await audioSavePrompt.promptForAudioSave(audioBlob);
      if (action === 'cancel') return;
    }

    if (isLoggedIn) {
      firestoreSessionManager.deleteSession(id);
    } else {
      localSessionManager.deleteSession(id);
    }

    // Clear transcript if deleting current session
    if (id === currentSessionId) {
      clearTranscript();
    }
  };

  const transcriptData = getTranscriptData(duration);

  // Get sessions based on auth state
  const sessions = isLoggedIn ? firestoreSessionManager.sessions : localSessionManager.sessions;
  const currentSessionId = isLoggedIn
    ? firestoreSessionManager.currentSessionId
    : localSessionManager.currentSessionId;

  const sessionMetadata = isLoggedIn
    ? firestoreSessionManager.sessions.map((s) => firestoreSessionManager.getSessionMetadata(s))
    : localSessionManager.sessions.map((s) => localSessionManager.getSessionMetadata(s));

  return (
    <>
      <div className="flex h-screen overflow-hidden">
        {/* Desktop: Persistent sidebar */}
        <aside className="hidden md:block w-72 flex-shrink-0">
          <SessionSidebar
            sessions={sessionMetadata}
            currentSessionId={currentSessionId}
            searchQuery={localSessionManager.searchQuery}
            onSearchChange={localSessionManager.setSearchQuery}
            onNewSession={handleNewSession}
            onLoadSession={handleLoadSession}
            onRenameSession={handleRenameSession}
            onExportSession={handleExportSession}
            onDeleteSession={handleDeleteSession}
            storagePercentage={isLoggedIn ? 0 : localSessionManager.storageInfo.percentage}
            isNearLimit={isLoggedIn ? false : localSessionManager.storageInfo.isNearLimit}
          />
        </aside>

        {/* Mobile: Overlay sidebar */}
        {isSidebarOpen && (
          <div className="md:hidden fixed inset-0 z-50">
            <div
              className="absolute inset-0 bg-black/50"
              onClick={() => setIsSidebarOpen(false)}
            />
            <aside className="absolute left-0 top-0 bottom-0 w-80 bg-white dark:bg-zinc-900">
              <SessionSidebar
                sessions={sessionMetadata}
                currentSessionId={currentSessionId}
                searchQuery={localSessionManager.searchQuery}
                onSearchChange={localSessionManager.setSearchQuery}
                onNewSession={handleNewSession}
                onLoadSession={handleLoadSession}
                onRenameSession={handleRenameSession}
                onExportSession={handleExportSession}
                onDeleteSession={handleDeleteSession}
                storagePercentage={isLoggedIn ? 0 : localSessionManager.storageInfo.percentage}
                isNearLimit={isLoggedIn ? false : localSessionManager.storageInfo.isNearLimit}
                onClose={() => setIsSidebarOpen(false)}
              />
            </aside>
          </div>
        )}

        {/* Main content */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Header */}
          <header className="flex-shrink-0 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
            <div className="px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MobileMenuToggle
                  onClick={() => setIsSidebarOpen(true)}
                  sessionCount={sessions.length}
                />
                <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
                  {t('title')}
                </h1>
              </div>
              <div className="flex items-center gap-4">
                {/* Navigation Tabs */}
                <nav className="hidden sm:flex gap-2">
                  <span className="px-4 py-2 rounded-lg text-sm font-medium bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">
                    Transcript
                  </span>
                  <Link
                    href="/ko/translate"
                    className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Translate
                  </Link>
                  <Link
                    href="/ko/upload"
                    className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    Upload
                  </Link>
                </nav>
                {/* Language Select */}
                <select
                  value={transcriptLanguage}
                  onChange={(e) => setTranscriptLanguage(e.target.value)}
                  disabled={status === 'recording' || status === 'paused'}
                  className="px-3 py-1.5 bg-zinc-100 dark:bg-zinc-800 border-0 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 focus:ring-2 focus:ring-zinc-500 disabled:opacity-50"
                >
                  <option value="ko">한국어</option>
                  <option value="en">English</option>
                  <option value="ja">日本語</option>
                  <option value="zh">中文</option>
                </select>
                {/* User Menu */}
                <UserMenu />
              </div>
            </div>
          </header>

          {/* Main scrollable content */}
          <main className="flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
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

              {/* Transcript View */}
              <div className="h-[400px] md:h-[500px]">
                <TranscriptView
                  segments={segments}
                  interimSegment={interimSegment}
                  isRecording={status === 'recording'}
                  recordingDate={recordingDate}
                  onTimestampClick={status === 'stopped' ? handleTimestampClick : undefined}
                />
              </div>

              {/* Audio Player (shown after recording stops) */}
              {status === 'stopped' && audioUrl && (
                <AudioPlayer audioUrl={audioUrl} />
              )}

              {/* Export Panel */}
              {status === 'stopped' && (
                <ExportPanel audioBlob={audioBlob} transcriptData={transcriptData} />
              )}
            </div>
          </main>

          {/* Footer */}
          <footer className="flex-shrink-0 px-4 py-6 text-center text-sm text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800">
            <p>{t('description')}</p>
          </footer>
        </div>
      </div>

      {/* Audio Save Dialog */}
      <AudioSaveDialog
        isOpen={audioSavePrompt.isOpen}
        audioBlob={audioSavePrompt.audioBlob}
        onSave={audioSavePrompt.handleSave}
        onSkip={audioSavePrompt.handleSkip}
        onCancel={audioSavePrompt.handleCancel}
      />
    </>
  );
}
