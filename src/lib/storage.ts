import { TranscriptData } from '@/types/transcript';
import { Session, SessionExport } from '@/types/session';

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadAudio(blob: Blob) {
  const timestamp = getTimestamp();
  downloadBlob(blob, `recording_${timestamp}.webm`);
}

export function downloadTranscriptJson(data: TranscriptData) {
  const timestamp = getTimestamp();
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  downloadBlob(blob, `transcript_${timestamp}.json`);
}

export function downloadTranscriptTxt(data: TranscriptData) {
  const timestamp = getTimestamp();
  const lines = data.segments.map(
    (seg) => `[${formatTime(seg.start)}] ${seg.speaker}: ${seg.text}`
  );
  const header = [
    `Transcript`,
    `Created: ${data.metadata.created_at}`,
    `Duration: ${formatTime(data.metadata.duration)}`,
    `Speakers: ${data.metadata.speakers.join(', ')}`,
    '',
    '---',
    '',
  ];
  const text = [...header, ...lines].join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  downloadBlob(blob, `transcript_${timestamp}.txt`);
}

function getTimestamp(): string {
  const now = new Date();
  return now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function exportSessionJson(session: Session) {
  const timestamp = getTimestamp();
  const exportData: SessionExport = {
    session,
    exportedAt: new Date().toISOString(),
  };
  const json = JSON.stringify(exportData, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  downloadBlob(blob, `session_${session.title}_${timestamp}.json`);
}

export function exportSessionTxt(session: Session) {
  const timestamp = getTimestamp();
  const lines = session.transcriptData.segments.map(
    (seg) => `[${formatTime(seg.start)}] ${seg.speaker}: ${seg.text}`
  );
  const header = [
    `Session: ${session.title}`,
    `Created: ${session.createdAt}`,
    `Duration: ${formatTime(session.transcriptData.metadata.duration)}`,
    `Speakers: ${session.transcriptData.metadata.speakers.join(', ')}`,
    '',
    '---',
    '',
  ];
  const text = [...header, ...lines].join('\n');
  const blob = new Blob([text], { type: 'text/plain' });
  downloadBlob(blob, `session_${session.title}_${timestamp}.txt`);
}
