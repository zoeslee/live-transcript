'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { TranscriptSegment } from '@/types/transcript';

interface UseDeepgramDualOptions {
  onTranscript?: (segment: TranscriptSegment) => void;
  onError?: (error: Error) => void;
}

interface UseDeepgramDualReturn {
  isConnected: boolean;
  isConnecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  sendAudio: (audioData: Blob) => void;
}

interface DeepgramResponse {
  type: string;
  channel_index?: number[];
  duration?: number;
  start?: number;
  is_final?: boolean;
  speech_final?: boolean;
  description?: string;
  error?: string;
  channel?: {
    alternatives: Array<{
      transcript: string;
      confidence: number;
      words?: Array<{
        word: string;
        start: number;
        end: number;
        confidence: number;
        speaker?: number;
        punctuated_word?: string;
      }>;
    }>;
  };
}

// Detect language from text based on character analysis
function detectLanguageFromText(text: string): 'ko' | 'en' {
  const koreanChars = text.match(/[\u3131-\u314e\u314f-\u3163\uac00-\ud7a3]/g);
  const totalChars = text.replace(/\s/g, '').length;
  if (totalChars === 0) return 'en';
  const koreanRatio = koreanChars ? koreanChars.length / totalChars : 0;
  return koreanRatio > 0.3 ? 'ko' : 'en';
}

export function useDeepgramDual(options: UseDeepgramDualOptions = {}): UseDeepgramDualReturn {
  const { onTranscript, onError } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const wsKoRef = useRef<WebSocket | null>(null);
  const wsEnRef = useRef<WebSocket | null>(null);
  const keepAliveRef = useRef<NodeJS.Timeout | null>(null);

  // Track pending results for comparison - separate interim and final
  const pendingFinalRef = useRef<{
    ko: { transcript: string; confidence: number; start: number; duration: number; speaker?: number } | null;
    en: { transcript: string; confidence: number; start: number; duration: number; speaker?: number } | null;
    timeout: NodeJS.Timeout | null;
  }>({ ko: null, en: null, timeout: null });

  // Track last interim to avoid duplicates
  const lastInterimRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });

  const startKeepAlive = useCallback(() => {
    keepAliveRef.current = setInterval(() => {
      if (wsKoRef.current?.readyState === WebSocket.OPEN) {
        wsKoRef.current.send(JSON.stringify({ type: 'KeepAlive' }));
      }
      if (wsEnRef.current?.readyState === WebSocket.OPEN) {
        wsEnRef.current.send(JSON.stringify({ type: 'KeepAlive' }));
      }
    }, 10000);
  }, []);

  const stopKeepAlive = useCallback(() => {
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
  }, []);

  // Process final results from both channels
  const processFinalResults = useCallback(() => {
    const pending = pendingFinalRef.current;
    if (pending.timeout) {
      clearTimeout(pending.timeout);
      pending.timeout = null;
    }

    const koResult = pending.ko;
    const enResult = pending.en;

    // Clear pending
    pending.ko = null;
    pending.en = null;

    if (!koResult && !enResult) return;

    // Choose the better result based on language detection
    let chosenResult: typeof koResult = null;
    let detectedLanguage: 'ko' | 'en' = 'ko';

    if (koResult && enResult) {
      const koTextLang = detectLanguageFromText(koResult.transcript);
      const enTextLang = detectLanguageFromText(enResult.transcript);

      // Prefer the channel that matches the detected language
      if (koTextLang === 'ko') {
        chosenResult = koResult;
        detectedLanguage = 'ko';
      } else if (enTextLang === 'en') {
        chosenResult = enResult;
        detectedLanguage = 'en';
      } else {
        // Fallback: use the one with higher confidence
        chosenResult = koResult.confidence >= enResult.confidence ? koResult : enResult;
        detectedLanguage = detectLanguageFromText(chosenResult.transcript);
      }
    } else if (koResult) {
      chosenResult = koResult;
      detectedLanguage = detectLanguageFromText(koResult.transcript);
    } else if (enResult) {
      chosenResult = enResult;
      detectedLanguage = detectLanguageFromText(enResult.transcript);
    }

    if (chosenResult && chosenResult.transcript) {
      const segment: TranscriptSegment = {
        speaker: chosenResult.speaker !== undefined ? `Speaker ${chosenResult.speaker + 1}` : 'Speaker 1',
        start: chosenResult.start,
        end: chosenResult.start + chosenResult.duration,
        text: chosenResult.transcript,
        isFinal: true,
        detectedLanguage,
      };

      onTranscript?.(segment);
    }
  }, [onTranscript]);

  // Handle interim results - show immediately without waiting
  const handleInterimResult = useCallback((
    lang: 'ko' | 'en',
    transcript: string,
    start: number,
    duration: number,
    speaker?: number
  ) => {
    const now = Date.now();
    const lastInterim = lastInterimRef.current;

    // Debounce: skip if same text within 200ms
    if (transcript === lastInterim.text && now - lastInterim.time < 200) {
      return;
    }

    // Prefer Korean channel for interim if it looks like Korean
    const detectedLang = detectLanguageFromText(transcript);
    if (lang === 'en' && detectedLang === 'ko') {
      // Skip English channel's Korean-looking interim - Korean channel will handle it
      return;
    }
    if (lang === 'ko' && detectedLang === 'en') {
      // Skip Korean channel's English-looking interim - English channel will handle it
      return;
    }

    lastInterimRef.current = { text: transcript, time: now };

    const segment: TranscriptSegment = {
      speaker: speaker !== undefined ? `Speaker ${speaker + 1}` : 'Speaker 1',
      start: start,
      end: start + duration,
      text: transcript,
      isFinal: false,
      detectedLanguage: detectedLang,
    };

    onTranscript?.(segment);
  }, [onTranscript]);

  // Handle final results - wait for both channels to compare
  const handleFinalResult = useCallback((
    lang: 'ko' | 'en',
    transcript: string,
    confidence: number,
    start: number,
    duration: number,
    speaker?: number
  ) => {
    const pending = pendingFinalRef.current;

    pending[lang] = { transcript, confidence, start, duration, speaker };

    // If both results are in, process immediately
    if (pending.ko && pending.en) {
      processFinalResults();
    } else {
      // Wait up to 150ms for the other channel
      if (pending.timeout) clearTimeout(pending.timeout);
      pending.timeout = setTimeout(() => {
        processFinalResults();
      }, 150);
    }
  }, [processFinalResults]);

  // Handle incoming result from a channel
  const handleResult = useCallback((
    lang: 'ko' | 'en',
    transcript: string,
    confidence: number,
    start: number,
    duration: number,
    isFinal: boolean,
    speaker?: number
  ) => {
    if (isFinal) {
      handleFinalResult(lang, transcript, confidence, start, duration, speaker);
    } else {
      handleInterimResult(lang, transcript, start, duration, speaker);
    }
  }, [handleFinalResult, handleInterimResult]);

  const createWebSocket = useCallback(async (language: 'ko' | 'en', key: string): Promise<WebSocket> => {
    const params = new URLSearchParams({
      model: 'nova-2',
      language: language,
      smart_format: 'true',
      diarize: 'true',
      punctuate: 'true',
      interim_results: 'true',
      utterance_end_ms: '1000',
      vad_events: 'true',
      encoding: 'linear16',
      sample_rate: '16000',
      channels: '1',
    });

    const ws = new WebSocket(
      `wss://api.deepgram.com/v1/listen?${params.toString()}`,
      ['token', key]
    );

    ws.onmessage = (event) => {
      try {
        const data: DeepgramResponse = JSON.parse(event.data);

        if (data.type === 'Error') {
          console.error(`[Deepgram ${language}] Error:`, data);
          return;
        }

        if (data.type === 'Results' && data.channel?.alternatives?.[0]) {
          const alternative = data.channel.alternatives[0];
          const transcript = alternative.transcript;

          if (transcript) {
            const speaker = alternative.words?.[0]?.speaker;
            handleResult(
              language,
              transcript,
              alternative.confidence,
              data.start || 0,
              data.duration || 0,
              data.is_final || false,
              speaker
            );
          }
        }
      } catch (e) {
        console.error(`[Deepgram ${language}] Parse error:`, e);
      }
    };

    ws.onclose = (event) => {
      if (event.code !== 1000) {
        console.warn(`[Deepgram ${language}] Unexpected close:`, event.code);
      }
    };

    // Wait for connection
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Connection timeout')), 10000);

      ws.addEventListener('open', () => {
        clearTimeout(timeout);
        resolve();
      }, { once: true });

      ws.addEventListener('error', () => {
        clearTimeout(timeout);
        reject(new Error('Connection error'));
      }, { once: true });
    });

    return ws;
  }, [handleResult]);

  const connect = useCallback(async () => {
    if (isConnected || isConnecting) return;

    setIsConnecting(true);

    try {
      // Get API key
      const response = await fetch('/api/deepgram');
      if (!response.ok) throw new Error('Failed to get API key');
      const { key } = await response.json();

      // Create both connections in parallel
      const [wsKo, wsEn] = await Promise.all([
        createWebSocket('ko', key),
        createWebSocket('en', key),
      ]);

      wsKoRef.current = wsKo;
      wsEnRef.current = wsEn;

      setIsConnected(true);
      setIsConnecting(false);
      startKeepAlive();
    } catch (error) {
      console.error('[DeepgramDual] Connect failed:', error);
      wsKoRef.current = null;
      wsEnRef.current = null;
      setIsConnecting(false);
      onError?.(error instanceof Error ? error : new Error('Connection failed'));
      throw error;
    }
  }, [isConnected, isConnecting, createWebSocket, startKeepAlive, onError]);

  const disconnect = useCallback(() => {
    [wsKoRef, wsEnRef].forEach((ref) => {
      if (ref.current) {
        if (ref.current.readyState === WebSocket.OPEN) {
          ref.current.send(JSON.stringify({ type: 'CloseStream' }));
        }
        ref.current.close();
        ref.current = null;
      }
    });
    stopKeepAlive();
    setIsConnected(false);
  }, [stopKeepAlive]);

  const sendAudio = useCallback((audioData: Blob) => {
    audioData.arrayBuffer().then((buffer) => {
      // Send to both connections
      if (wsKoRef.current?.readyState === WebSocket.OPEN) {
        wsKoRef.current.send(buffer);
      }
      if (wsEnRef.current?.readyState === WebSocket.OPEN) {
        wsEnRef.current.send(buffer);
      }
    });
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    isConnected,
    isConnecting,
    connect,
    disconnect,
    sendAudio,
  };
}
