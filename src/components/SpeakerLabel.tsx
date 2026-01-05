'use client';

const SPEAKER_COLORS = [
  'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200',
  'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200',
  'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200',
  'bg-pink-100 text-pink-800 dark:bg-pink-900 dark:text-pink-200',
  'bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200',
];

interface SpeakerLabelProps {
  speaker: string;
  className?: string;
}

export function SpeakerLabel({ speaker, className = '' }: SpeakerLabelProps) {
  // Extract speaker number from "Speaker X" format
  const speakerNum = parseInt(speaker.replace(/\D/g, ''), 10) || 0;
  const colorClass = SPEAKER_COLORS[speakerNum % SPEAKER_COLORS.length];

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${colorClass} ${className}`}
    >
      {speaker}
    </span>
  );
}

export function getSpeakerColor(speaker: string): string {
  const speakerNum = parseInt(speaker.replace(/\D/g, ''), 10) || 0;
  const colors = [
    'border-blue-400',
    'border-green-400',
    'border-purple-400',
    'border-orange-400',
    'border-pink-400',
    'border-teal-400',
  ];
  return colors[speakerNum % colors.length];
}
