import { supabase } from '../store.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function makeRoomCode(len = 4) {
  let s = '';
  for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return s;
}

export function makeClientId() {
  return `c${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
}

/**
 * Supabase Realtime Broadcast 기반 방.
 * 호스트가 게임 상태의 단일 소스이고, 게스트는 액션만 보낸다.
 */
export class OnlineRoom {
  constructor({ code, me, isHost, handlers = {} }) {
    this.code = code;
    this.me = me;
    this.isHost = isHost;
    this.h = handlers;
    this.channel = null;
    this.roster = isHost ? [{ id: me.id, name: me.name, host: true }] : [];
    this.closed = false;
    this.seq = 0;
  }

  async connect() {
    const channelName = `tazza:${this.code}`;
    this.channel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false, ack: false },
        presence: { key: this.me.id },
      },
    });

    this.channel.on('broadcast', { event: 'hello' }, ({ payload }) => {
      if (!this.isHost || this.closed) return;
      this.addPlayer(payload);
      this.send('lobby', { players: this.roster, hostId: this.me.id, code: this.code });
      if (this.onStartState) this.send('start', { state: this.onStartState(), code: this.code });
    });

    this.channel.on('broadcast', { event: 'lobby' }, ({ payload }) => {
      if (this.isHost) return;
      this.roster = payload.players || [];
      this.h.onLobby?.(this.roster, payload.hostId);
    });

    this.channel.on('broadcast', { event: 'start' }, ({ payload }) => {
      if (this.isHost) return;
      this.h.onStart?.(payload.state);
    });

    this.channel.on('broadcast', { event: 'state' }, ({ payload }) => {
      if (this.isHost) return;
      this.h.onState?.(payload.state, payload.pulse, payload.mid);
    });

    this.channel.on('broadcast', { event: 'hand' }, ({ payload }) => {
      if (this.isHost) return;
      if (payload.seat === this.mySeat) this.h.onHand?.(payload.cards);
    });

    this.channel.on('broadcast', { event: 'action' }, ({ payload }) => {
      if (!this.isHost) return;
      this.h.onAction?.(payload);
    });

    this.channel.on('broadcast', { event: 'chance' }, ({ payload }) => {
      if (!this.isHost) return;
      this.h.onChance?.(payload);
    });

    this.channel.on('broadcast', { event: 'peek' }, ({ payload }) => {
      if (this.isHost) return;
      this.h.onPeek?.(payload);
    });

    this.channel.on('broadcast', { event: 'loan' }, ({ payload }) => {
      if (!this.isHost) return;
      this.h.onLoan?.(payload);
    });

    this.channel.on('broadcast', { event: 'bye' }, ({ payload }) => {
      if (!this.isHost) return;
      this.removePlayer(payload.id);
      this.send('lobby', { players: this.roster, hostId: this.me.id, code: this.code });
    });

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('실시간 서버 연결이 지연되고 있어요. 잠시 후 다시 시도해 주세요.')), 12000);
      this.channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timeout);
          resolve('ok');
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(timeout);
          reject(new Error('실시간 서버에 연결하지 못했어요. 네트워크를 확인하고 다시 시도해 주세요.'));
        }
      });
    });

    this.channel.track({ id: this.me.id, name: this.me.name, host: this.isHost });
    if (!this.isHost) this.send('hello', { id: this.me.id, name: this.me.name });
    return true;
  }

  addPlayer(p) {
    if (!p || !p.id) return;
    if (this.roster.find((x) => x.id === p.id)) return;
    if (this.roster.length >= 6) return;
    this.roster.push({ id: p.id, name: p.name || '타짜' });
    this.h.onLobby?.(this.roster, this.me.id);
  }

  removePlayer(id) {
    this.roster = this.roster.filter((x) => x.id !== id);
    this.h.onLobby?.([...this.roster], this.me.id);
  }

  send(event, payload) {
    if (!this.channel || this.closed) return;
    this.channel.send({ type: 'broadcast', event, payload });
  }

  pushLobby() {
    this.send('lobby', { players: this.roster, hostId: this.me.id, code: this.code });
  }

  pushHand(seat, cards) {
    this.send('hand', { seat, cards });
  }

  pushState(state, pulse = null) {
    this.send('state', { state, pulse, mid: `${this.me.id}:${++this.seq}` });
  }

  sendAction(seat, type) {
    this.send('action', { seat, type, id: this.me.id });
  }

  sendLoan(seat, repay = false) {
    this.send('loan', { seat, repay, id: this.me.id });
  }

  setMySeat(seat) {
    this.mySeat = seat;
  }

  leave() {
    if (this.closed) return;
    this.send('bye', { id: this.me.id });
    this.closed = true;
    try {
      this.channel?.unsubscribe();
    } catch (e) {}
  }
}
