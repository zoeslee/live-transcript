export interface TranscriptSegment {
  speaker: string;
  start: number;
  end: number;
  text: string;
  isFinal: boolean;
  realTime?: string; // Actual clock time when this segment was recorded (HH:MM:SS)
  detectedLanguage?: 'en' | 'ko' | string; // Detected language code
  translatedText?: string; // Translated text
}

export interface TranscriptMetadata {
  created_at: string;
  duration: number;
  speakers: string[];
  recordingDate?: string; // Date when recording started (YYYY-MM-DD)
}

export interface TranscriptData {
  metadata: TranscriptMetadata;
  segments: TranscriptSegment[];
}

export type RecordingStatus = 'idle' | 'recording' | 'paused' | 'stopped';

export interface DeepgramWord {
  word: string;
  start: number;
  end: number;
  confidence: number;
  speaker?: number;
  punctuated_word?: string;
}

export interface DeepgramAlternative {
  transcript: string;
  confidence: number;
  words: DeepgramWord[];
}

export interface DeepgramChannel {
  alternatives: DeepgramAlternative[];
}

export interface DeepgramResult {
  channel: DeepgramChannel;
  is_final: boolean;
  speech_final: boolean;
  start: number;
  duration: number;
}

export interface DeepgramResponse {
  type: string;
  channel_index?: number[];
  duration?: number;
  start?: number;
  is_final?: boolean;
  speech_final?: boolean;
  channel?: DeepgramChannel;
  description?: string; // For error messages
  error?: string; // Alternative error field
}
