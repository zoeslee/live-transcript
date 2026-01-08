'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { TranscriptSegment } from '@/types/transcript';

interface UseDeepgramTranslateOptions {
  language?: 'ko' | 'en';
  onTranscript?: (segment: TranscriptSegment) => void;
  onError?: (error: Error) => void;
}

interface UseDeepgramTranslateReturn {
  isConnected: boolean;
  isConnecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => void;
  sendAudio: (audioData: Blob) => void;
}

// Deepgram response type for multi-language
interface DeepgramMultiLangResponse {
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
      languages?: string[];
    }>;
    detected_language?: string;
  };
}

export function useDeepgramTranslate(options: UseDeepgramTranslateOptions = {}): UseDeepgramTranslateReturn {
  const { language = 'ko', onTranscript, onError } = options;

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const keepAliveRef = useRef<NodeJS.Timeout | null>(null);

  const startKeepAlive = useCallback(() => {
    keepAliveRef.current = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'KeepAlive' }));
      }
    }, 10000);
  }, []);

  const stopKeepAlive = useCallback(() => {
    if (keepAliveRef.current) {
      clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
  }, []);

  const connect = useCallback(async () => {
    if (isConnected || isConnecting) return;

    setIsConnecting(true);

    try {
      // Get temporary API key from our backend
      const response = await fetch('/api/deepgram');
      if (!response.ok) {
        throw new Error('Failed to get Deepgram API key');
      }
      const { key } = await response.json();

      // Use nova-2 with specified language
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

      wsRef.current = ws;

      // Set up message handler
      ws.onmessage = (event) => {
        try {
          const data: DeepgramMultiLangResponse = JSON.parse(event.data);

          // Check for error messages
          if (data.type === 'Error') {
            console.error('[Deepgram] Error received:', data);
            onError?.(new Error(data.description || 'Deepgram error'));
            return;
          }

          if (data.type === 'Results' && data.channel?.alternatives?.[0]) {
            const alternative = data.channel.alternatives[0];
            const transcript = alternative.transcript;

            if (transcript) {
              // Get speaker from first word if available
              const speaker = alternative.words?.[0]?.speaker;

              // Detect language from Deepgram response or analyze text
              const detectedLang = data.channel.detected_language || detectLanguageFromText(transcript);

              const segment: TranscriptSegment = {
                speaker: speaker !== undefined ? `Speaker ${speaker + 1}` : 'Speaker 1',
                start: data.start || 0,
                end: (data.start || 0) + (data.duration || 0),
                text: transcript,
                isFinal: data.is_final || false,
                detectedLanguage: detectedLang,
              };

              onTranscript?.(segment);
            }
          }
        } catch (e) {
          console.error('Failed to parse Deepgram response:', e);
        }
      };

      ws.onclose = (event) => {
        if (event.code !== 1000) {
          console.warn('[Deepgram] Unexpected close. Code:', event.code, 'Reason:', event.reason);
        }
        wsRef.current = null;
        setIsConnected(false);
        setIsConnecting(false);
        stopKeepAlive();
      };

      // Wait for WebSocket to open
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('WebSocket connection timeout'));
        }, 10000);

        const handleOpen = () => {
          clearTimeout(timeout);
          setIsConnected(true);
          setIsConnecting(false);
          startKeepAlive();
          resolve();
        };

        const handleError = (event: Event) => {
          clearTimeout(timeout);
          console.error('[Deepgram] Connection error:', event);
          wsRef.current = null;
          setIsConnecting(false);
          onError?.(new Error('WebSocket connection error'));
          reject(new Error('WebSocket connection error'));
        };

        ws.addEventListener('open', handleOpen, { once: true });
        ws.addEventListener('error', handleError, { once: true });
      });

      // Add persistent error handler after connection
      ws.onerror = (event) => {
        console.error('[Deepgram] WebSocket error:', event);
        onError?.(new Error('WebSocket error'));
      };
    } catch (error) {
      console.error('[Deepgram] Connect failed:', error);
      wsRef.current = null;
      setIsConnecting(false);
      onError?.(error instanceof Error ? error : new Error('Connection failed'));
      throw error;
    }
  }, [isConnected, isConnecting, language, onTranscript, onError, startKeepAlive, stopKeepAlive]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'CloseStream' }));
      }
      wsRef.current.close();
      wsRef.current = null;
    }
    stopKeepAlive();
    setIsConnected(false);
  }, [stopKeepAlive]);

  const sendAudio = useCallback((audioData: Blob) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      audioData.arrayBuffer().then((buffer) => {
        wsRef.current?.send(buffer);
      });
    }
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

// Simple language detection based on Korean character analysis
function detectLanguageFromText(text: string): 'en' | 'ko' {
  const koreanChars = text.match(/[\u3131-\u314e\u314f-\u3163\uac00-\ud7a3]/g);
  const totalChars = text.replace(/\s/g, '').length;
  const koreanRatio = koreanChars ? koreanChars.length / totalChars : 0;
  return koreanRatio > 0.3 ? 'ko' : 'en';
}
