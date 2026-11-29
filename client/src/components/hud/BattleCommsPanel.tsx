import React, { useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import {
  RADIO_QUICK_MESSAGES,
  type BattleLogType,
  type ClientGameState,
  type RadioQuickMessageId,
} from '@naval-command/shared';

export interface BattleCommsPanelProps {
  gameState: ClientGameState;
  onSendRadio: (payload: { messageId?: RadioQuickMessageId; customText?: string }) => void;
  onClose?: () => void;
}

const QUICK_KEYS = Object.keys(RADIO_QUICK_MESSAGES) as RadioQuickMessageId[];

function logColor(type: BattleLogType): string {
  switch (type) {
    case 'hit':
      return 'text-rose-300 border-rose-500/30 bg-rose-500/10';
    case 'sunk':
      return 'text-amber-200 border-amber-400/40 bg-amber-500/15 font-medium';
    case 'mine':
      return 'text-orange-200 border-orange-400/40 bg-orange-500/15';
    case 'crate':
      return 'text-teal-200 border-teal-400/35 bg-teal-500/10';
    case 'sonar':
      return 'text-sky-200 border-sky-400/35 bg-sky-500/10';
    case 'napalm':
      return 'text-orange-300 border-orange-500/35 bg-orange-500/10';
    case 'radio':
      return 'text-indigo-200 border-indigo-400/35 bg-indigo-500/10';
    default:
      return 'text-slate-300 border-navy-800 bg-navy-950/70';
  }
}

export const BattleCommsPanel: React.FC<BattleCommsPanelProps> = ({
  gameState,
  onSendRadio,
  onClose,
}) => {
  const [text, setText] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [gameState.battleLog.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendRadio({ customText: trimmed });
    setText('');
  };

  return (
    <div className="h-full flex flex-col bg-navy-900 border-l border-navy-700 shadow-2xl">
      <div className="px-4 py-3 border-b border-navy-800 flex items-center justify-between shrink-0">
        <span className="text-sm font-semibold text-white">Nhật ký trận đấu & Liên lạc</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Scrollable Log */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
        {gameState.battleLog.length === 0 ? (
          <div className="text-xs text-slate-500 text-center py-8">
            Chưa có diễn biến nào được ghi nhận.
          </div>
        ) : (
          gameState.battleLog.map((entry) => (
            <div
              key={entry.id}
              className={`px-2.5 py-1.5 rounded-lg border text-xs leading-relaxed ${logColor(
                entry.type
              )}`}
            >
              <span className="font-mono text-[10px] opacity-60 mr-1.5">
                [L{entry.turn}]
              </span>
              <span>{entry.message}</span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Quick Radio + Input */}
      <div className="p-3 border-t border-navy-800 space-y-2 shrink-0 bg-navy-950/60">
        <div className="flex flex-wrap gap-1">
          {QUICK_KEYS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onSendRadio({ messageId: id })}
              className="px-2 py-1 rounded-md bg-navy-850 hover:bg-navy-800 border border-navy-700 text-[11px] text-slate-300 transition-colors"
            >
              {RADIO_QUICK_MESSAGES[id]}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            maxLength={80}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Nhập tin nhắn nhanh..."
            className="flex-1 h-9 px-3 rounded-lg bg-navy-900 border border-navy-700 focus:border-sky-400 focus:outline-none text-xs text-white placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs inline-flex items-center justify-center"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
