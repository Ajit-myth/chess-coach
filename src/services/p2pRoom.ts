import Peer from 'peerjs';
import type { DataConnection } from 'peerjs';
import type { LiveConnectionStatus, P2PMessage } from '../types/chess';

const PEER_PREFIX = 'chesscoach-v1-';
const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export interface P2PRoomCallbacks {
  onStatusChange: (status: LiveConnectionStatus, detail?: string) => void;
  onPeerConnected: () => void;
  onPeerDisconnected: () => void;
  onMessage: (msg: P2PMessage) => void;
}

export function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^.*[?&]room=([a-z0-9-]+).*$/i, '$1')
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
}

export function buildInviteUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.pathname = '/';
  url.searchParams.set('room', roomCode.toLowerCase());
  return url.toString();
}

export function getRoomCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('room');
    if (!raw) return null;
    const cleaned = normalizeRoomCode(raw);
    return cleaned.length >= 4 ? cleaned : null;
  } catch {
    return null;
  }
}

export function clearRoomCodeFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore history API restrictions
  }
}

class P2PChessRoomService {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private callbacks: P2PRoomCallbacks | null = null;
  private connectTimer: number | null = null;
  private activeSessionId = 0;

  private clearTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  private bindConnection(conn: DataConnection, sessionId: number): void {
    if (this.conn && this.conn !== conn) {
      try {
        this.conn.close();
      } catch {
        // Ignore
      }
    }
    this.conn = conn;

    const onOpen = () => {
      if (sessionId !== this.activeSessionId) return;
      this.clearTimer();
      this.callbacks?.onStatusChange('connected', 'Connected live');
      this.callbacks?.onPeerConnected();
    };

    if (conn.open) {
      onOpen();
    } else {
      conn.on('open', onOpen);
    }

    conn.on('data', (payload) => {
      if (sessionId !== this.activeSessionId) return;
      if (payload && typeof payload === 'object' && 'type' in payload) {
        this.callbacks?.onMessage(payload as P2PMessage);
      }
    });

    conn.on('close', () => {
      if (sessionId !== this.activeSessionId) return;
      this.callbacks?.onStatusChange(
        'disconnected',
        'Opponent disconnected — waiting for reconnect',
      );
      this.callbacks?.onPeerDisconnected();
    });

    conn.on('error', (err) => {
      if (sessionId !== this.activeSessionId) return;
      this.callbacks?.onStatusChange(
        'error',
        err instanceof Error ? err.message : 'Connection error',
      );
    });
  }

  hostRoom(roomCode: string, callbacks: P2PRoomCallbacks): void {
    this.disconnect();
    const sessionId = ++this.activeSessionId;
    this.callbacks = callbacks;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      callbacks.onStatusChange(
        'error',
        'You are offline. Connect to the internet to play a friend live.',
      );
      return;
    }

    callbacks.onStatusChange('creating', 'Opening live room...');

    const hostPeerId = `${PEER_PREFIX}${roomCode}-host`;
    const peer = new Peer(hostPeerId, {
      debug: 0,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    this.connectTimer = window.setTimeout(() => {
      if (sessionId !== this.activeSessionId) return;
      if (!peer.open) {
        callbacks.onStatusChange(
          'error',
          'Could not reach PeerJS signaling server. Check your connection and try again.',
        );
      }
    }, 12000);

    peer.on('open', () => {
      if (sessionId !== this.activeSessionId) return;
      this.clearTimer();
      callbacks.onStatusChange('waiting', 'Waiting for your friend to open the link...');
    });

    peer.on('connection', (incomingConn) => {
      if (sessionId !== this.activeSessionId) return;
      this.bindConnection(incomingConn, sessionId);
    });

    peer.on('disconnected', () => {
      if (sessionId !== this.activeSessionId) return;
      // Attempt signaling reconnect automatically so host stays reachable
      try {
        if (!peer.destroyed) peer.reconnect();
      } catch {
        // Ignore
      }
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      if (sessionId !== this.activeSessionId) return;
      this.clearTimer();
      const friendly =
        err?.type === 'unavailable-id'
          ? 'That room code is already active — try creating a new link.'
          : err?.type === 'network' || err?.type === 'server-error'
            ? 'Network unreachable. Live matches require an internet connection.'
            : err?.message || 'Could not start live room.';
      callbacks.onStatusChange('error', friendly);
    });
  }

  joinRoom(roomCode: string, callbacks: P2PRoomCallbacks): void {
    this.disconnect();
    const sessionId = ++this.activeSessionId;
    this.callbacks = callbacks;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      callbacks.onStatusChange(
        'error',
        'You are offline. Connect to the internet to join a live match.',
      );
      return;
    }

    callbacks.onStatusChange('connecting', `Connecting to room ${roomCode.toUpperCase()}...`);

    const guestNonce = generateRoomCode(4);
    const guestPeerId = `${PEER_PREFIX}${roomCode}-g-${guestNonce}`;
    const hostPeerId = `${PEER_PREFIX}${roomCode}-host`;

    const peer = new Peer(guestPeerId, {
      debug: 0,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    this.connectTimer = window.setTimeout(() => {
      if (sessionId !== this.activeSessionId) return;
      if (!this.conn?.open) {
        callbacks.onStatusChange(
          'error',
          'Could not connect to host. Make sure your friend has the room open, then tap Retry.',
        );
      }
    }, 14000);

    peer.on('open', () => {
      if (sessionId !== this.activeSessionId) return;
      const conn = peer.connect(hostPeerId, { reliable: true });
      this.bindConnection(conn, sessionId);
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      if (sessionId !== this.activeSessionId) return;
      this.clearTimer();
      const friendly =
        err?.type === 'peer-unavailable'
          ? `Room ${roomCode.toUpperCase()} not found — ask your friend to keep their Chess Coach tab open.`
          : err?.type === 'network' || err?.type === 'server-error'
            ? 'Network error connecting to live room. Check your connection and retry.'
            : err?.message || 'Failed to join live room.';
      callbacks.onStatusChange('error', friendly);
    });
  }

  send(msg: P2PMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  isConnected(): boolean {
    return Boolean(this.conn?.open);
  }

  disconnect(): void {
    this.activeSessionId++;
    this.clearTimer();
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // Ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
    this.callbacks = null;
  }
}

export const p2pRoom = new P2PChessRoomService();
