'use client';

import { useCallback, useRef } from 'react';

interface TranslationResult {
  translatedText: string;
  detectedSourceLanguage: string;
}

interface TranslationCache {
  [key: string]: TranslationResult;
}

export function useTranslation() {
  const cacheRef = useRef<TranslationCache>({});
  const pendingRef = useRef<Map<string, Promise<TranslationResult>>>(new Map());

  const translate = useCallback(
    async (
      text: string,
      targetLanguage: 'en' | 'ko',
      sourceLanguage?: string
    ): Promise<TranslationResult> => {
      if (!text.trim()) {
        return { translatedText: '', detectedSourceLanguage: sourceLanguage || '' };
      }

      // Check cache
      const cacheKey = `${text}:${targetLanguage}:${sourceLanguage || ''}`;
      if (cacheRef.current[cacheKey]) {
        return cacheRef.current[cacheKey];
      }

      // Check if already pending
      if (pendingRef.current.has(cacheKey)) {
        return pendingRef.current.get(cacheKey)!;
      }

      // Make API call
      const promise = (async () => {
        try {
          const response = await fetch('/api/translate', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              text,
              targetLanguage,
              sourceLanguage,
            }),
          });

          if (!response.ok) {
            throw new Error('Translation failed');
          }

          const result: TranslationResult = await response.json();

          // Cache the result
          cacheRef.current[cacheKey] = result;

          return result;
        } catch (error) {
          console.error('[useTranslation] Error:', error);
          return { translatedText: text, detectedSourceLanguage: sourceLanguage || '' };
        } finally {
          pendingRef.current.delete(cacheKey);
        }
      })();

      pendingRef.current.set(cacheKey, promise);
      return promise;
    },
    []
  );

  const detectAndTranslate = useCallback(
    async (text: string): Promise<TranslationResult & { targetLanguage: 'en' | 'ko' }> => {
      if (!text.trim()) {
        return { translatedText: '', detectedSourceLanguage: '', targetLanguage: 'ko' };
      }

      // Simple language detection based on character analysis
      const koreanChars = text.match(/[\u3131-\u314e\u314f-\u3163\uac00-\ud7a3]/g);
      const totalChars = text.replace(/\s/g, '').length;
      const koreanRatio = koreanChars ? koreanChars.length / totalChars : 0;

      const isKorean = koreanRatio > 0.3;
      const targetLanguage = isKorean ? 'en' : 'ko';
      const sourceLanguage = isKorean ? 'ko' : 'en';

      const result = await translate(text, targetLanguage, sourceLanguage);

      return {
        ...result,
        detectedSourceLanguage: sourceLanguage,
        targetLanguage,
      };
    },
    [translate]
  );

  const clearCache = useCallback(() => {
    cacheRef.current = {};
  }, []);

  return {
    translate,
    detectAndTranslate,
    clearCache,
  };
}
