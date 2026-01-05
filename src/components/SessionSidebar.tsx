'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { SessionSearchBar } from './SessionSearchBar';
import { SessionListItem } from './SessionListItem';
import { SessionContextMenu } from './SessionContextMenu';
import { SessionMetadata } from '@/types/session';

interface SessionSidebarProps {
  sessions: SessionMetadata[];
  currentSessionId: string | null;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onNewSession: () => void;
  onLoadSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onExportSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  storagePercentage: number;
  isNearLimit: boolean;
  onClose?: () => void;
}

export function SessionSidebar({
  sessions,
  currentSessionId,
  searchQuery,
  onSearchChange,
  onNewSession,
  onLoadSession,
  onRenameSession,
  onExportSession,
  onDeleteSession,
  storagePercentage,
  isNearLimit,
  onClose,
}: SessionSidebarProps) {
  const t = useTranslations('session');
  const [contextMenu, setContextMenu] = useState<{
    sessionId: string;
    sessionTitle: string;
    position: { x: number; y: number };
  } | null>(null);

  const handleContextMenu = (
    e: React.MouseEvent,
    sessionId: string,
    sessionTitle: string
  ) => {
    e.preventDefault();
    setContextMenu({
      sessionId,
      sessionTitle,
      position: { x: e.clientX, y: e.clientY },
    });
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50 dark:bg-zinc-950 border-r border-zinc-200 dark:border-zinc-800">
      {/* Header */}
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-white">
            {t('title')}
          </h2>
          {onClose && (
            <button
              onClick={onClose}
              className="md:hidden p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                className="w-5 h-5 text-zinc-600 dark:text-zinc-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          )}
        </div>
        <button
          onClick={onNewSession}
          className="w-full px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-4 h-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 4v16m8-8H4"
            />
          </svg>
          {t('newSession')}
        </button>
        <div className="mt-3">
          <SessionSearchBar value={searchQuery} onChange={onSearchChange} />
        </div>
      </div>

      {/* Session List */}
      <div className="flex-1 overflow-y-auto p-2">
        {sessions.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center p-4">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-12 h-12 text-zinc-300 dark:text-zinc-700 mb-3"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
              />
            </svg>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              {searchQuery ? t('noResults') : t('noSessions')}
            </p>
          </div>
        ) : (
          <div className="space-y-1">
            {sessions.map((session) => (
              <SessionListItem
                key={session.id}
                session={session}
                isActive={session.id === currentSessionId}
                onClick={() => onLoadSession(session.id)}
                onContextMenu={(e) => handleContextMenu(e, session.id, session.title)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
        <div className="text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center justify-between mb-1">
            <span>
              {t('sessionCount', { count: sessions.length })}
            </span>
            <span>{storagePercentage.toFixed(0)}%</span>
          </div>
          <div className="w-full h-1.5 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all ${
                isNearLimit
                  ? 'bg-red-500'
                  : storagePercentage > 50
                  ? 'bg-yellow-500'
                  : 'bg-blue-500'
              }`}
              style={{ width: `${Math.min(storagePercentage, 100)}%` }}
            />
          </div>
          {isNearLimit && (
            <p className="mt-2 text-red-600 dark:text-red-400">
              {t('storageWarning')}
            </p>
          )}
        </div>
      </div>

      {/* Context Menu */}
      {contextMenu && (
        <SessionContextMenu
          sessionId={contextMenu.sessionId}
          sessionTitle={contextMenu.sessionTitle}
          isOpen={!!contextMenu}
          position={contextMenu.position}
          onClose={() => setContextMenu(null)}
          onRename={(newTitle) => {
            onRenameSession(contextMenu.sessionId, newTitle);
            setContextMenu(null);
          }}
          onExport={() => {
            onExportSession(contextMenu.sessionId);
            setContextMenu(null);
          }}
          onDelete={() => {
            onDeleteSession(contextMenu.sessionId);
            setContextMenu(null);
          }}
        />
      )}
    </div>
  );
}
