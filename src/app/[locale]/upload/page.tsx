'use client';

import { useState, useCallback, useRef } from 'react';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { TranscriptSegment, TranscriptData } from '@/types/transcript';
import { UserMenu } from '@/components/UserMenu';
import { TranscriptView } from '@/components/TranscriptView';
import { ExportPanel } from '@/components/ExportPanel';
import { useTranscriptionHistory, TranscriptionRecord } from '@/hooks/useTranscriptionHistory';
import Link from 'next/link';

type UploadStatus = 'idle' | 'uploading' | 'transcribing' | 'complete' | 'error';

export default function UploadPage() {
  const { user } = useAuth();
  const {
    records,
    loading: historyLoading,
    saveTranscription,
    deleteTranscription,
    getTranscription,
    getMetadataList,
    getDaysRemaining,
  } = useTranscriptionHistory(user?.uid || null);

  const [status, setStatus] = useState<UploadStatus>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [transcribeProgress, setTranscribeProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [language, setLanguage] = useState('ko');
  const [recordingDate, setRecordingDate] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentRecordId, setCurrentRecordId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const storageRefPath = useRef<string | null>(null);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
      setSegments([]);
      setCurrentRecordId(null);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      const validTypes = ['audio/flac', 'audio/aac', 'audio/x-m4a', 'audio/mp4', 'audio/mpeg', 'audio/wav'];
      const ext = file.name.split('.').pop()?.toLowerCase();
      const validExts = ['flac', 'aac', 'm4a', 'mp3', 'wav', 'mp4'];

      if (!validTypes.includes(file.type) && !validExts.includes(ext || '')) {
        setError('지원하지 않는 파일 형식입니다. FLAC, AAC, M4A, MP3, WAV 파일을 업로드해주세요.');
        return;
      }

      setSelectedFile(file);
      setError(null);
      setSegments([]);
      setCurrentRecordId(null);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
  }, []);

  const cleanupStorage = useCallback(async () => {
    if (storageRefPath.current) {
      try {
        const fileRef = ref(storage, storageRefPath.current);
        await deleteObject(fileRef);
      } catch (err) {
        console.error('[Upload] Failed to delete temporary file:', err);
      }
      storageRefPath.current = null;
    }
  }, []);

  const handleUpload = useCallback(async () => {
    if (!selectedFile) return;

    setStatus('uploading');
    setUploadProgress(0);
    setError(null);

    try {
      const timestamp = Date.now();
      const userId = user?.uid || 'anonymous';
      const filePath = `temp-uploads/${userId}/${timestamp}_${selectedFile.name}`;
      storageRefPath.current = filePath;

      const storageRef = ref(storage, filePath);
      const uploadTask = uploadBytesResumable(storageRef, selectedFile);

      await new Promise<void>((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            setUploadProgress(Math.round(progress));
          },
          reject,
          resolve
        );
      });

      const downloadUrl = await getDownloadURL(storageRef);

      setStatus('transcribing');
      setTranscribeProgress('Deepgram 처리 중...');

      const response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioUrl: downloadUrl, language }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Transcription failed');
      }

      const transcriptResult = await response.json();

      const now = new Date();
      const dateStr = now.toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        weekday: 'long',
      });
      setRecordingDate(dateStr);
      setDuration(transcriptResult.metadata?.duration || 0);
      setSegments(transcriptResult.segments);
      setStatus('complete');
      setTranscribeProgress('');

      // Save to Firestore
      if (user) {
        const recordId = await saveTranscription(
          selectedFile.name,
          language,
          transcriptResult.segments,
          transcriptResult.metadata?.duration || 0
        );
        setCurrentRecordId(recordId);
      }

      await cleanupStorage();

    } catch (err) {
      console.error('[Upload] Error:', err);
      setError(err instanceof Error ? err.message : '오류가 발생했습니다');
      setStatus('error');
      await cleanupStorage();
    }
  }, [selectedFile, user, language, cleanupStorage, saveTranscription]);

  const handleReset = useCallback(() => {
    setSelectedFile(null);
    setStatus('idle');
    setUploadProgress(0);
    setTranscribeProgress('');
    setError(null);
    setSegments([]);
    setRecordingDate(null);
    setDuration(0);
    setCurrentRecordId(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleLoadRecord = useCallback((record: TranscriptionRecord) => {
    setSegments(record.segments);
    setDuration(record.duration);
    setRecordingDate(record.createdAt.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    }));
    setLanguage(record.language);
    setCurrentRecordId(record.id);
    setStatus('complete');
    setSelectedFile(null);
    setIsSidebarOpen(false);
  }, []);

  const handleDeleteRecord = useCallback(async (id: string) => {
    if (confirm('이 트랜스크립션을 삭제하시겠습니까?')) {
      await deleteTranscription(id);
      if (currentRecordId === id) {
        handleReset();
      }
    }
  }, [deleteTranscription, currentRecordId, handleReset]);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const speakers = [...new Set(segments.map(s => s.speaker))];
  const transcriptData: TranscriptData = {
    metadata: {
      created_at: new Date().toISOString(),
      duration,
      speakers,
      recordingDate: recordingDate || undefined,
    },
    segments,
  };

  const metadataList = getMetadataList();

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar - History */}
      {user && (
        <>
          {/* Desktop Sidebar */}
          <aside className="hidden md:flex w-72 flex-shrink-0 flex-col bg-zinc-50 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800">
            <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                트랜스크립션 기록
              </h2>
              <p className="text-xs text-zinc-500 mt-1">7일간 보관됩니다</p>
            </div>
            <div className="flex-1 overflow-y-auto">
              {historyLoading ? (
                <div className="p-4 text-center text-sm text-zinc-500">로딩 중...</div>
              ) : metadataList.length === 0 ? (
                <div className="p-4 text-center text-sm text-zinc-500">
                  저장된 기록이 없습니다
                </div>
              ) : (
                <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {records.map((record) => (
                    <div
                      key={record.id}
                      className={`p-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors ${
                        currentRecordId === record.id ? 'bg-zinc-100 dark:bg-zinc-800' : ''
                      }`}
                      onClick={() => handleLoadRecord(record)}
                    >
                      <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">
                        {record.fileName}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                        <span>{formatDuration(record.duration)}</span>
                        <span>·</span>
                        <span>{record.language.toUpperCase()}</span>
                        <span>·</span>
                        <span>{getDaysRemaining(record.expiresAt)}일 남음</span>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-xs text-zinc-400">
                          {record.createdAt.toLocaleDateString('ko-KR')}
                        </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteRecord(record.id);
                          }}
                          className="text-xs text-red-500 hover:text-red-600"
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>

          {/* Mobile Sidebar Overlay */}
          {isSidebarOpen && (
            <div className="md:hidden fixed inset-0 z-50">
              <div
                className="absolute inset-0 bg-black/50"
                onClick={() => setIsSidebarOpen(false)}
              />
              <aside className="absolute left-0 top-0 bottom-0 w-80 bg-white dark:bg-zinc-900 flex flex-col">
                <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                      트랜스크립션 기록
                    </h2>
                    <p className="text-xs text-zinc-500 mt-1">7일간 보관됩니다</p>
                  </div>
                  <button
                    onClick={() => setIsSidebarOpen(false)}
                    className="p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg"
                  >
                    ✕
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto">
                  {records.map((record) => (
                    <div
                      key={record.id}
                      className={`p-3 cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800 border-b border-zinc-100 dark:border-zinc-800 ${
                        currentRecordId === record.id ? 'bg-zinc-100 dark:bg-zinc-800' : ''
                      }`}
                      onClick={() => handleLoadRecord(record)}
                    >
                      <p className="text-sm font-medium text-zinc-900 dark:text-white truncate">
                        {record.fileName}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                        <span>{formatDuration(record.duration)}</span>
                        <span>·</span>
                        <span>{record.language.toUpperCase()}</span>
                        <span>·</span>
                        <span>{getDaysRemaining(record.expiresAt)}일 남음</span>
                      </div>
                    </div>
                  ))}
                </div>
              </aside>
            </div>
          )}
        </>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex-shrink-0 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
          <div className="px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* Mobile menu button */}
              {user && (
                <button
                  onClick={() => setIsSidebarOpen(true)}
                  className="md:hidden p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                  {records.length > 0 && (
                    <span className="ml-1 text-xs bg-blue-500 text-white px-1.5 py-0.5 rounded-full">
                      {records.length}
                    </span>
                  )}
                </button>
              )}
              <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
                파일 업로드
              </h1>
            </div>
            <div className="flex items-center gap-4">
              <nav className="hidden sm:flex gap-2">
                <Link
                  href="/ko"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Transcript
                </Link>
                <Link
                  href="/ko/translate"
                  className="px-4 py-2 rounded-lg text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Translate
                </Link>
                <span className="px-4 py-2 rounded-lg text-sm font-medium bg-zinc-900 dark:bg-white text-white dark:text-zinc-900">
                  Upload
                </span>
              </nav>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={status !== 'idle' && status !== 'complete'}
                className="px-3 py-1.5 bg-zinc-100 dark:bg-zinc-800 border-0 rounded-lg text-sm text-zinc-700 dark:text-zinc-300 focus:ring-2 focus:ring-zinc-500 disabled:opacity-50"
              >
                <option value="ko">한국어</option>
                <option value="en">English</option>
                <option value="ja">日本語</option>
                <option value="zh">中文</option>
              </select>
              <UserMenu />
            </div>
          </div>
        </header>

        {/* Main scrollable content */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
            {/* Upload Area */}
            {status === 'idle' && !selectedFile && (
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                className="border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl p-8 text-center hover:border-blue-500 dark:hover:border-blue-400 transition-colors cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".flac,.aac,.m4a,.mp3,.wav,.mp4,audio/*"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <div className="text-5xl mb-4">📁</div>
                <p className="text-lg font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  파일을 드래그하거나 클릭하여 선택
                </p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  FLAC, AAC, M4A, MP3, WAV 지원 (최대 300MB)
                </p>
                {!user && (
                  <p className="text-sm text-amber-600 dark:text-amber-400 mt-4">
                    로그인하면 트랜스크립션이 7일간 저장됩니다
                  </p>
                )}
              </div>
            )}

            {/* Selected File */}
            {selectedFile && status === 'idle' && (
              <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🎵</span>
                    <div>
                      <p className="font-medium text-zinc-900 dark:text-white">{selectedFile.name}</p>
                      <p className="text-sm text-zinc-500">{formatFileSize(selectedFile.size)}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handleReset}
                      className="px-4 py-2 text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                    >
                      취소
                    </button>
                    <button
                      onClick={handleUpload}
                      className="px-6 py-2 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      트랜스크립션 시작
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Progress */}
            {(status === 'uploading' || status === 'transcribing') && (
              <div className="bg-white dark:bg-zinc-800 rounded-xl p-6 shadow-lg">
                <div className="flex items-center gap-4 mb-4">
                  <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                    <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                  </div>
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-white">
                      {status === 'uploading' && '업로드 중...'}
                      {status === 'transcribing' && '트랜스크립션 처리 중...'}
                    </p>
                    <p className="text-sm text-zinc-500">
                      {status === 'uploading' && `${uploadProgress}%`}
                      {status === 'transcribing' && transcribeProgress}
                    </p>
                  </div>
                </div>
                {status === 'uploading' && (
                  <div className="w-full bg-zinc-200 dark:bg-zinc-700 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            )}

            {/* Error */}
            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-4">
                <div className="flex items-center gap-3">
                  <span className="text-2xl">❌</span>
                  <div>
                    <p className="font-medium text-red-700 dark:text-red-400">오류 발생</p>
                    <p className="text-sm text-red-600 dark:text-red-300">{error}</p>
                  </div>
                </div>
                <button
                  onClick={handleReset}
                  className="mt-4 px-4 py-2 text-sm font-medium bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 rounded-lg hover:bg-red-200 dark:hover:bg-red-900/50 transition-colors"
                >
                  다시 시도
                </button>
              </div>
            )}

            {/* Results */}
            {status === 'complete' && segments.length > 0 && (
              <>
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">✅</span>
                      <div>
                        <p className="font-medium text-green-700 dark:text-green-400">트랜스크립션 완료</p>
                        <p className="text-sm text-green-600 dark:text-green-300">
                          {segments.length} 세그먼트 · {formatDuration(duration)}
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={handleReset}
                      className="px-4 py-2 text-sm font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded-lg hover:bg-green-200 dark:hover:bg-green-900/50 transition-colors"
                    >
                      새 파일 업로드
                    </button>
                  </div>
                </div>

                <div className="h-[400px] md:h-[500px]">
                  <TranscriptView
                    segments={segments}
                    interimSegment={null}
                    isRecording={false}
                    recordingDate={recordingDate}
                  />
                </div>

                <ExportPanel audioBlob={null} transcriptData={transcriptData} />
              </>
            )}

            {/* Instructions */}
            {status === 'idle' && !selectedFile && (
              <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl p-4 text-sm text-zinc-600 dark:text-zinc-400">
                <h3 className="font-semibold mb-2 text-zinc-800 dark:text-zinc-200">
                  사용 방법
                </h3>
                <ul className="list-disc list-inside space-y-1">
                  <li>음성 파일을 드래그앤드롭 또는 클릭하여 선택</li>
                  <li>FLAC, AAC, M4A, MP3, WAV 파일 지원</li>
                  <li>상단에서 트랜스크립션 언어 선택</li>
                  <li>화자 구분 (Speaker Diarization) 지원</li>
                  {user && <li>트랜스크립션 결과는 7일간 저장됩니다</li>}
                </ul>
              </div>
            )}
          </div>
        </main>

        {/* Footer */}
        <footer className="flex-shrink-0 px-4 py-4 text-center text-sm text-zinc-500 dark:text-zinc-400 border-t border-zinc-200 dark:border-zinc-800">
          <p>음성 파일 트랜스크립션 / Audio File Transcription</p>
        </footer>
      </div>
    </div>
  );
}
