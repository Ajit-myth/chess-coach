import React, { useState } from 'react';
import type { Color } from 'chess.js';
import {
  Users,
  Share2,
  Copy,
  Check,
  ShieldCheck,
  Flag,
  LogOut,
  RefreshCw,
  X,
  WifiOff,
  Undo2,
  Sparkles,
  Link2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  LiveConnectionStatus,
  LiveRoomRole,
} from '../types/chess';
import { buildInviteUrl, normalizeRoomCode } from '../services/p2pRoom';

interface LiveMatchModalProps {
  isOpen: boolean;
  isOffline: boolean;
  onClose: () => void;
  onCreateRoom: (choice: 'w' | 'b' | 'random', fairPlay: boolean) => void;
  onJoinRoom: (roomCode: string) => void;
}

export const LiveMatchModal: React.FC<LiveMatchModalProps> = ({
  isOpen,
  isOffline,
  onClose,
  onCreateRoom,
  onJoinRoom,
}) => {
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const [fairPlay, setFairPlay] = useState(true);
  const [joinInput, setJoinInput] = useState('');
  const [joinError, setJoinError] = useState('');

  if (!isOpen) return null;

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = normalizeRoomCode(joinInput);
    if (code.length < 4) {
      setJoinError('Enter a valid 6-character room code or invite link.');
      return;
    }
    setJoinError('');
    onJoinRoom(code);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Play a friend live"
    >
      <div className="w-full max-w-[420px] max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
              <Users className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-50">
                Play a Friend Live
              </h2>
              <p className="text-[11px] text-slate-400">
                Direct peer-to-peer link · no account required
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isOffline && (
          <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 p-3 text-xs text-amber-200 flex items-start gap-2">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              You are currently offline. Live friend matches require an internet
              connection, while solo Stockfish sparring and Strategy Labs work
              100% offline.
            </span>
          </div>
        )}

        {/* Create New Live Room */}
        <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 space-y-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
              Choose Your Side
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'w', label: 'White' },
                  { id: 'b', label: 'Black' },
                  { id: 'random', label: 'Random' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setColorChoice(opt.id)}
                  className={`py-2 rounded-lg text-xs font-bold border transition active:scale-95 ${
                    colorChoice === opt.id
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={fairPlay}
              onChange={(e) => setFairPlay(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
            />
            <div>
              <span className="text-xs font-bold text-slate-100 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Fair-Play Lock (Recommended)
              </span>
              <span className="block text-[11px] text-slate-400 leading-snug">
                Hides Stockfish eval &amp; hints during the match, then unlocks
                full post-game review when finished.
              </span>
            </div>
          </label>

          <button
            type="button"
            disabled={isOffline}
            onClick={() => onCreateRoom(colorChoice, fairPlay)}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95"
          >
            <Link2 className="w-4 h-4" />
            Create Shareable Invite Link
          </button>
        </div>

        {/* Join Existing Room by Code or Pasted URL */}
        <form onSubmit={handleJoinSubmit} className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Have an Invite Code or Link?
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={joinInput}
              onChange={(e) => {
                setJoinInput(e.target.value);
                if (joinError) setJoinError('');
              }}
              placeholder="Paste link or 6-char code"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              disabled={isOffline || !joinInput.trim()}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold transition active:scale-95 shrink-0"
            >
              Join
            </button>
          </div>
          {joinError && (
            <p className="text-[11px] text-rose-400">{joinError}</p>
          )}
        </form>
      </div>
    </div>
  );
};

interface LiveMatchBannerProps {
  roomCode: string;
  role: LiveRoomRole;
  status: LiveConnectionStatus;
  statusDetail: string;
  playerColor: Color;
  turn: Color;
  fairPlay: boolean;
  isGameOver: boolean;
  resignedBy: Color | null;
  rematchOfferedBy: Color | null;
  takebackRequestedBy: Color | null;
  alertsEnabled: boolean;
  onToggleAlerts: () => void;
  onResign: () => void;
  onOfferRematch: () => void;
  onAcceptRematch: () => void;
  onRespondTakeback: (accept: boolean) => void;
  onRetryConnect: () => void;
  onLeave: () => void;
}

export const LiveMatchCard: React.FC<LiveMatchBannerProps> = ({
  roomCode,
  role,
  status,
  statusDetail,
  playerColor,
  turn,
  fairPlay,
  isGameOver,
  resignedBy,
  rematchOfferedBy,
  takebackRequestedBy,
  alertsEnabled,
  onToggleAlerts,
  onResign,
  onOfferRematch,
  onAcceptRematch,
  onRespondTakeback,
  onRetryConnect,
  onLeave,
}) => {
  const [copied, setCopied] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);

  const inviteUrl = buildInviteUrl(roomCode);
  const myTurn = turn === playerColor && !isGameOver && status === 'connected';
  const opponentOfferedRematch =
    rematchOfferedBy !== null && rematchOfferedBy !== playerColor;
  const iOfferedRematch = rematchOfferedBy === playerColor;
  const opponentRequestedTakeback =
    takebackRequestedBy !== null && takebackRequestedBy !== playerColor;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback
      window.prompt('Copy this invite link:', inviteUrl);
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Play Chess Live with me on Chess Coach',
          text: `Join my live chess match (Room ${roomCode.toUpperCase()}):`,
          url: inviteUrl,
        });
        return;
      } catch {
        // User cancelled share sheet or unsupported -> copy link
      }
    }
    await handleCopy();
  };

  return (
    <div className="rounded-xl bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/40 p-3.5 space-y-2.5 shadow-lg">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              status === 'connected'
                ? 'bg-emerald-400'
                : status === 'error' || status === 'disconnected'
                  ? 'bg-rose-400'
                  : 'bg-amber-400 animate-pulse'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-slate-50">
                Live Friend Match
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-emerald-300">
                {roomCode.toUpperCase()}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              You play{' '}
              <strong className="text-slate-200">
                {playerColor === 'w' ? 'White' : 'Black'}
              </strong>{' '}
              · {fairPlay ? 'Fair-Play ON' : 'Teaching Mode'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleAlerts}
            title="Toggle move beep and vibration alerts"
            aria-label="Toggle move beep and vibration alerts"
            aria-pressed={alertsEnabled}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold transition active:scale-95 ${
              alertsEnabled
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-200'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-400'
            }`}
          >
            {alertsEnabled ? (
              <>
                <Volume2 className="w-3 h-3 text-emerald-400" />
                Alerts
              </>
            ) : (
              <>
                <VolumeX className="w-3 h-3 text-slate-400" />
                Muted
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-300 transition active:scale-95 shrink-0"
          >
            <LogOut className="w-3 h-3" />
            Leave
          </button>
        </div>
      </div>

      {/* Waiting / Invite Link Share UI */}
      {(status === 'creating' || status === 'waiting' || status === 'connecting') && (
        <div className="space-y-2">
          <p className="text-xs text-amber-200/95">{statusDetail}</p>
          {role === 'host' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share Link
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>
              <p className="text-[10px] text-slate-400 leading-snug">
                Keep this tab open while your friend taps the link so your
                browsers can connect directly.
              </p>
            </>
          )}
        </div>
      )}

      {/* Connection Error / Disconnect Recovery */}
      {(status === 'error' || status === 'disconnected') && (
        <div className="rounded-lg bg-rose-950/50 border border-rose-500/35 p-2.5 space-y-2">
          <p className="text-xs text-rose-200">{statusDetail}</p>
          <div className="flex gap-2">
            {role === 'guest' && (
              <button
                type="button"
                onClick={onRetryConnect}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-xs font-bold text-rose-100 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Connection
              </button>
            )}
            {role === 'host' && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? 'Copied!' : 'Copy Link Again'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Opponent Takeback Request Prompt */}
      {opponentRequestedTakeback && status === 'connected' && !isGameOver && (
        <div className="rounded-lg bg-sky-950/60 border border-sky-400/40 p-2.5 flex items-center justify-between gap-2">
          <span className="text-xs text-sky-100 font-semibold flex items-center gap-1.5">
            <Undo2 className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            Friend asked for a takeback
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onRespondTakeback(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-bold"
            >
              Decline
            </button>
            <button
              type="button"
              onClick={() => onRespondTakeback(true)}
              className="px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 text-[11px] font-extrabold"
            >
              Allow
            </button>
          </div>
        </div>
      )}

      {/* Active Connected Game Controls */}
      {status === 'connected' && !isGameOver && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
              myTurn
                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                : 'bg-slate-800/90 text-slate-300 border border-slate-700'
            }`}
          >
            {myTurn ? 'Your turn — tap a piece' : "Waiting for friend's move..."}
          </span>

          <div className="flex items-center gap-1.5">
            {!confirmResign ? (
              <button
                type="button"
                onClick={() => setConfirmResign(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/40 text-[11px] font-semibold text-slate-300 hover:text-rose-200 transition"
              >
                <Flag className="w-3 h-3" />
                Resign
              </button>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setConfirmResign(false)}
                  className="px-2 py-1 rounded-lg bg-slate-800 text-[11px] text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResign(false);
                    onResign();
                  }}
                  className="px-2 py-1 rounded-lg bg-rose-600 text-[11px] font-bold text-white"
                >
                  Confirm Resign
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Post-Game Review + Rematch Row */}
      {isGameOver && (
        <div className="rounded-lg bg-slate-950/75 border border-emerald-500/35 p-2.5 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {resignedBy
                ? `${resignedBy === playerColor ? 'You resigned' : 'Friend resigned'} — Stockfish eval unlocked!`
                : 'Match complete — Stockfish eval unlocked for review!'}
            </span>
          </div>

          {status === 'connected' && (
            <div className="flex items-center gap-2">
              {opponentOfferedRematch ? (
                <button
                  type="button"
                  onClick={onAcceptRematch}
                  className="flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Accept Rematch (Swap Colors)
                </button>
              ) : (
                <button
                  type="button"
                  disabled={iOfferedRematch}
                  onClick={onOfferRematch}
                  className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {iOfferedRematch
                    ? 'Rematch Offered — Waiting...'
                    : 'Rematch (Swap Colors)'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
