import { TranscriptData } from './transcript';

export interface Session {
  id: string;
  title: string;
  transcriptData: TranscriptData;
  createdAt: string;
  updatedAt: string;
  hasAudio: boolean;
}

export interface SessionMetadata {
  id: string;
  title: string;
  duration: number;
  segmentCount: number;
  speakers: string[];
  createdAt: string;
  updatedAt: string;
  hasAudio: boolean;
}

export interface SessionStorage {
  version: number;
  sessions: Record<string, Session>;
  sessionOrder: string[];
}

export interface SessionExport {
  session: Session;
  exportedAt: string;
}
