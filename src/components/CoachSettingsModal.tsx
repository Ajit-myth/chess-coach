import React, { useEffect, useState } from 'react';
import {
  Settings,
  X,
  Eye,
  EyeOff,
  Check,
  Trash2,
  ShieldAlert,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {
  clearStoredGeminiApiKey,
  getActiveCoachSource,
  getStoredGeminiApiKey,
  maskGeminiApiKey,
  setStoredGeminiApiKey,
} from '../services/aiCoach';
import type { CoachKeySource } from '../types/chess';

interface CoachSettingsModalProps {
  isOpen: boolean;
  isOffline: boolean;
  onClose: () => void;
  onKeyChanged: (source: CoachKeySource) => void;
}

const SOURCE_LABELS: Record<
  CoachKeySource,
  { label: string; badgeClass: string; note: string }
> = {
  localStorage: {
    label: 'Personal Key (Browser localStorage)',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
    note: 'Calls Gemini 2.5 Flash directly from this device using your saved key.',
  },
  server: {
    label: 'Server Proxy (/api/coach)',
    badgeClass: 'bg-sky-500/20 border-sky-400/40 text-sky-200',
    note: 'Uses the deployment’s private server-side GEMINI_API_KEY Secret.',
  },
  devEnv: {
    label: 'Local Dev Key (VITE_GEMINI_API_KEY)',
    badgeClass: 'bg-indigo-500/20 border-indigo-400/40 text-indigo-200',
    note: 'Reads your local .env.local key during desktop development.',
  },
  offline: {
    label: 'Offline Heuristic Coach',
    badgeClass: 'bg-slate-800 border-slate-700 text-slate-300',
    note: 'No API key active — using the built-in 100% offline positional analyzer.',
  },
};

export const CoachSettingsModal: React.FC<CoachSettingsModalProps> = ({
  isOpen,
  isOffline,
  onClose,
  onKeyChanged,
}) => {
  const [inputKey, setInputKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [storedKey, setStoredKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStoredKey(getStoredGeminiApiKey());
    setInputKey('');
    setShowKey(false);
    setFeedback(null);
  }, [isOpen]);

  if (!isOpen) return null;

  const activeSource = getActiveCoachSource();
  const sourceMeta = SOURCE_LABELS[activeSource];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputKey.trim();
    if (trimmed.length <= 10) {
      setFeedback({
        type: 'error',
        text: 'Paste a valid Gemini API key (more than 10 characters).',
      });
      return;
    }
    const saved = setStoredGeminiApiKey(trimmed);
    if (!saved) {
      setFeedback({
        type: 'error',
        text: 'Could not save to localStorage (check browser privacy settings).',
      });
      return;
    }
    setStoredKey(trimmed);
    setInputKey('');
    setShowKey(false);
    setFeedback({
      type: 'ok',
      text: 'Saved locally in this browser. Blunder & move coaching will use Gemini 2.5 Flash.',
    });
    onKeyChanged(getActiveCoachSource());
  };

  const handleClear = () => {
    clearStoredGeminiApiKey();
    setStoredKey(null);
    setInputKey('');
    setFeedback({
      type: 'ok',
      text: 'Removed personal key from this device. Falling back to server proxy or offline coach.',
    });
    onKeyChanged(getActiveCoachSource());
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      aria-label="Coach Settings"
    >
      <div className="w-full max-w-[420px] max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-700/90 shadow-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center">
              <Settings className="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-50">
                Coach Settings
              </h2>
              <p className="text-[11px] text-slate-400">
                Optional Gemini 2.5 Flash coaching key
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition"
            aria-label="Close Coach Settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Active Coaching Engine Status */}
        <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-sky-400" />
              Active Coach Mode
            </span>
            {isOffline && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-300">
                <WifiOff className="w-3 h-3" />
                Offline
              </span>
            )}
          </div>
          <span
            className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-lg border ${sourceMeta.badgeClass}`}
          >
            {sourceMeta.label}
          </span>
          <p className="text-[11px] text-slate-400 leading-snug">
            {sourceMeta.note}
          </p>
        </div>

        {/* Saved Key Display + Clear */}
        {storedKey && (
          <div className="rounded-xl bg-emerald-950/35 border border-emerald-500/35 p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Saved Browser Key
              </p>
              <p className="text-xs font-mono text-slate-100 truncate">
                {maskGeminiApiKey(storedKey)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleClear}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/70 border border-slate-700 hover:border-rose-500/40 text-[11px] font-semibold text-slate-200 hover:text-rose-200 transition active:scale-95"
            >
              <Trash2 className="w-3 h-3" />
              Clear Key
            </button>
          </div>
        )}

        {/* Paste / Replace Personal Gemini API Key Form */}
        <form onSubmit={handleSave} className="space-y-2.5">
          <label
            htmlFor="gemini-byok-input"
            className="block text-[11px] font-bold uppercase tracking-wider text-slate-400"
          >
            {storedKey ? 'Replace Personal Gemini API Key' : 'Add Personal Gemini API Key'}
          </label>
          <div className="relative">
            <input
              id="gemini-byok-input"
              type={showKey ? 'text' : 'password'}
              value={inputKey}
              onChange={(e) => {
                setInputKey(e.target.value);
                if (feedback) setFeedback(null);
              }}
              placeholder="Paste AIza... key for this device"
              autoComplete="off"
              spellCheck={false}
              className="w-full pl-3 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              className="absolute inset-y-0 right-1.5 px-2 flex items-center text-slate-400 hover:text-slate-200"
            >
              {showKey ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>

          <button
            type="submit"
            disabled={!inputKey.trim()}
            className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition active:scale-95"
          >
            <Check className="w-4 h-4" />
            Save Key Locally
          </button>
        </form>

        {feedback && (
          <div
            className={`rounded-xl p-2.5 text-xs border ${
              feedback.type === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/50 border-rose-500/40 text-rose-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Privacy / Storage Notice */}
        <div className="rounded-xl bg-amber-950/35 border border-amber-500/30 p-3 flex items-start gap-2 text-[11px] text-amber-100/90 leading-snug">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>
              Your key stays stored locally in this browser’s{' '}
              <code className="font-mono text-amber-200">localStorage</code>{' '}
              and is never hardcoded into the app bundle or sent to Chess Coach
              servers. Requests go directly from your device to Google’s Gemini
              REST API.
            </p>
            <p className="text-amber-200/75">
              Don’t save personal keys on shared devices. With no key, offline,
              or on rate limits, Chess Coach automatically falls back to its
              built-in heuristic analyzer.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
