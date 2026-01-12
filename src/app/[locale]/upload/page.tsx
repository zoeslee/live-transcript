'use client';

import { useState, useCallback, useRef } from 'react';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from 'firebase/storage';
import { storage } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from '@/hooks/useTranslation';
import { TranscriptSegment } from '@/types/transcript';
import { UserMenu } from '@/components/UserMenu';
import Link from 'next/link';

type UploadStatus = 'idle' | 'uploading' | 'transcribing' | 'translating' | 'complete' | 'error';

interface TranscriptResult {
  segments: TranscriptSegment[];
  metadata: {
    duration: number;
    channels: number;
    detectedLanguage: string;
    model: string;
  };
}

export default function UploadPage() {
  const { user } = useAuth();
  const { detectAndTranslate } = useTranslation();

  const [status, setStatus] = useState<UploadStatus>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [transcribeProgress, setTranscribeProgress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TranscriptResult | null>(null);
  const [translatedSegments, setTranslatedSegments] = useState<TranscriptSegment[]>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const storageRefPath = useRef<string | null>(null);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
      setResult(null);
      setTranslatedSegments([]);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      // Check file type
      const validTypes = ['audio/flac', 'audio/aac', 'audio/x-m4a', 'audio/mp4', 'audio/mpeg', 'audio/wav'];
      const ext = file.name.split('.').pop()?.toLowerCase();
      const validExts = ['flac', 'aac', 'm4a', 'mp3', 'wav', 'mp4'];

      if (!validTypes.includes(file.type) && !validExts.includes(ext || '')) {
        setError('지원하지 않는 파일 형식입니다. FLAC, AAC, M4A, MP3, WAV 파일을 업로드해주세요.');
        return;
      }

      setSelectedFile(file);
      setError(null);
      setResult(null);
      setTranslatedSegments([]);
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
        console.log('[Upload] Deleted temporary file from storage');
      } catch (err) {
        console.error('[Upload] Failed to delete temporary file:', err);
      }
      storageRefPath.current = null;
    }
  }, []);

  const translateSegments = useCallback(async (segments: TranscriptSegment[]) => {
    setStatus('translating');
    const translated: TranscriptSegment[] = [];

    for (let i = 0; i < segments.length; i++) {
      setTranscribeProgress(`번역 중... (${i + 1}/${segments.length})`);

      try {
        const result = await detectAndTranslate(segments[i].text);
        translated.push({
          ...segments[i],
          detectedLanguage: result.detectedSourceLanguage as 'en' | 'ko',
          translatedText: result.translatedText,
        });
      } catch (err) {
        // On error, just add without translation
        translated.push(segments[i]);
      }
    }

    setTranslatedSegments(translated);
    return translated;
  }, [detectAndTranslate]);

  const handleUpload = useCallback(async () => {
    if (!selectedFile) return;

    setStatus('uploading');
    setUploadProgress(0);
    setError(null);

    try {
      // Generate unique file path
      const timestamp = Date.now();
      const userId = user?.uid || 'anonymous';
      const filePath = `temp-uploads/${userId}/${timestamp}_${selectedFile.name}`;
      storageRefPath.current = filePath;

      // Upload to Firebase Storage
      const storageRef = ref(storage, filePath);
      const uploadTask = uploadBytesResumable(storageRef, selectedFile);

      // Track upload progress
      await new Promise<void>((resolve, reject) => {
        uploadTask.on(
          'state_changed',
          (snapshot) => {
            const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
            setUploadProgress(Math.round(progress));
          },
          (error) => {
            console.error('[Upload] Upload error:', error);
            reject(error);
          },
          () => {
            resolve();
          }
        );
      });

      // Get download URL
      const downloadUrl = await getDownloadURL(storageRef);
      console.log('[Upload] File uploaded, URL:', downloadUrl);

      // Start transcription
      setStatus('transcribing');
      setTranscribeProgress('Deepgram 처리 중...');

      const response = await fetch('/api/transcribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ audioUrl: downloadUrl }),
      });

      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || 'Transcription failed');
      }

      const transcriptResult: TranscriptResult = await response.json();
      setResult(transcriptResult);

      // Translate segments
      if (transcriptResult.segments.length > 0) {
        await translateSegments(transcriptResult.segments);
      }

      setStatus('complete');
      setTranscribeProgress('');

      // Cleanup: delete the temporary file
      await cleanupStorage();

    } catch (err) {
      console.error('[Upload] Error:', err);
      setError(err instanceof Error ? err.message : '오류가 발생했습니다');
      setStatus('error');
      await cleanupStorage();
    }
  }, [selectedFile, user, cleanupStorage, translateSegments]);

  const handleReset = useCallback(() => {
    setSelectedFile(null);
    setStatus('idle');
    setUploadProgress(0);
    setTranscribeProgress('');
    setError(null);
    setResult(null);
    setTranslatedSegments([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="flex flex-col h-screen overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-sm border-b border-zinc-200 dark:border-zinc-800">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-xl font-bold text-zinc-900 dark:text-white">
              파일 업로드 / Upload
            </h1>
          </div>
          <div className="flex items-center gap-4">
            {/* Navigation */}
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
            <UserMenu />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
          {/* Upload Area */}
          {status === 'idle' && (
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
          {(status === 'uploading' || status === 'transcribing' || status === 'translating') && (
            <div className="bg-white dark:bg-zinc-800 rounded-xl p-6 shadow-lg">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                  <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                </div>
                <div>
                  <p className="font-medium text-zinc-900 dark:text-white">
                    {status === 'uploading' && '업로드 중...'}
                    {status === 'transcribing' && '트랜스크립션 처리 중...'}
                    {status === 'translating' && '번역 중...'}
                  </p>
                  <p className="text-sm text-zinc-500">
                    {status === 'uploading' && `${uploadProgress}%`}
                    {(status === 'transcribing' || status === 'translating') && transcribeProgress}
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
          {status === 'complete' && result && (
            <div className="space-y-4">
              {/* Metadata */}
              <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">✅</span>
                    <div>
                      <p className="font-medium text-green-700 dark:text-green-400">트랜스크립션 완료</p>
                      <p className="text-sm text-green-600 dark:text-green-300">
                        {formatDuration(result.metadata.duration)} · {result.segments.length} 세그먼트 · 감지된 언어: {result.metadata.detectedLanguage}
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

              {/* Transcript */}
              <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-lg overflow-hidden">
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
                <div className="max-h-[500px] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                  {translatedSegments.map((segment, index) => {
                    const isKorean = segment.detectedLanguage === 'ko';
                    const englishText = isKorean ? segment.translatedText : segment.text;
                    const koreanText = isKorean ? segment.text : segment.translatedText;

                    return (
                      <div key={index} className="flex">
                        <div className="flex-1 px-4 py-3 border-r border-zinc-100 dark:border-zinc-800">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                              {segment.speaker}
                            </span>
                            <span className="text-xs text-zinc-400 font-mono">
                              {formatDuration(segment.start)}
                            </span>
                          </div>
                          <p className={`text-zinc-800 dark:text-zinc-200 ${!isKorean ? 'font-semibold' : 'text-zinc-600 dark:text-zinc-400'}`}>
                            {englishText || ''}
                          </p>
                        </div>
                        <div className="flex-1 px-4 py-3">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                              {segment.speaker}
                            </span>
                            <span className="text-xs text-zinc-400 font-mono">
                              {formatDuration(segment.start)}
                            </span>
                          </div>
                          <p className={`text-zinc-800 dark:text-zinc-200 ${isKorean ? 'font-semibold' : 'text-zinc-600 dark:text-zinc-400'}`}>
                            {koreanText || ''}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Instructions */}
          {status === 'idle' && !selectedFile && (
            <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-xl p-4 text-sm text-zinc-600 dark:text-zinc-400">
              <h3 className="font-semibold mb-2 text-zinc-800 dark:text-zinc-200">
                사용 방법 / How to use
              </h3>
              <ul className="list-disc list-inside space-y-1">
                <li>음성 파일을 드래그앤드롭 또는 클릭하여 선택</li>
                <li>FLAC, AAC, M4A, MP3, WAV 파일 지원</li>
                <li>영어/한국어 자동 감지 및 번역</li>
                <li>화자 구분 (Speaker Diarization) 지원</li>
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
  );
}
