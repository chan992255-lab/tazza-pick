import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Table3D } from './three/table3d.js';
import {
  TABLES, RANKS, CHANCES, SKINS, fmt, newMatch, legalActions, applyAction, showdown,
  nextRound, useChance, publicView, current, toCall, rankOf, takeLoan, repayLoan, loanPlan, MAX_LOANS,
} from './game/engine.js';
import { PERSONAS, aiDecide, aiChance, aiLoan } from './game/ai.js';
import { evaluate } from './game/runman.js';
import { audio } from './audio.js';
import {
  supabase, loadProfile, saveProfile, normalizeProfile, applyRanks, buyItem, addChips,
  pushCloud, pullCloud, authErrorMessage, loanProfile, repayProfileLoan, LOBBY_LOAN,
} from './store.js';
import { OnlineRoom, makeRoomCode, makeClientId } from './net/online.js';

const ROUND_OPTIONS = [
  { value: 3, label: '3라운드', sub: '짧고 굵게' },
  { value: 5, label: '5라운드', sub: '기본 승부' },
  { value: 0, label: '무제한', sub: '생존자 1명까지' },
];

function MiniCard({ n, s, back, small }) {
  if (back || n == null) {
    return <div className={`mini-card back ${small ? 'sm' : ''}`}><span>타짜</span></div>;
  }
  return (
    <div className={`mini-card n${n} ${small ? 'sm' : ''}`}>
      <b>{n}</b>
      {s === 1 && <em>·</em>}
    </div>
  );
}

function RoundPicker({ value, onChange }) {
  return (
    <div className="round-picker">
      {ROUND_OPTIONS.map((r) => (
        <button key={r.value} className={value === r.value ? 'sel' : ''} onClick={() => onChange(r.value)}>
          <b>{r.label}</b>
          <i>{r.sub}</i>
        </button>
      ))}
    </div>
  );
}

function ScoreBadge({ hand }) {
  if (!hand) return null;
  return (
    <div className={`score-badge ${hand.ddang ? 'ddang' : ''}`}>
      <span className="sb-icon">{hand.ddang ? '🔥' : '🃏'}</span>
      <span className="sb-text">
        공개 <b>{hand.open}</b> + 히든 <b>{hand.hidden}</b>
        <i>=</i>
        {hand.ddang ? <strong>{hand.open} 더블(땡)!</strong> : <strong>합 {hand.sum}</strong>}
      </span>
    </div>
  );
}

function RankBadge({ rank, small }) {
  return (
    <span className={`rank-badge ${small ? 'sm' : ''}`} style={{ '--rc': rank.color }}>
      <span className="dot" />{rank.name}
    </span>
  );
}

function Toast({ toast }) {
  if (!toast) return null;
  return <div className="toast" key={toast.id}>{toast.text}</div>;
}

export default function App() {
  const [profile, setProfile] = useState(() => loadProfile());
  const [screen, setScreen] = useState('lobby'); // lobby | ai | local | online | room | table | shop | auth
  const [overlay, setOverlay] = useState(null); // rules | result | match | pass | menu
  const [tick, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [muted, setMuted] = useState(() => audio.restoreMute());
  const [subtitle, setSubtitle] = useState(null);
  const [taunt, setTaunt] = useState(null);
  const [toast, setToast] = useState(null);
  const [passKey, setPassKey] = useState(null);
  const [peekHint, setPeekHint] = useState(false);
  const [user, setUser] = useState(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [onlineCode, setOnlineCode] = useState('');
  const [roomInfo, setRoomInfo] = useState(null);
  const [joinCode, setJoinCode] = useState('');
  const [localCount, setLocalCount] = useState(3);
  const [rounds, setRounds] = useState(5);
  const [myRevealed, setMyRevealed] = useState(false);
  const [tableId, setTableId] = useState('alley');
  const [busy, setBusy] = useState('');
  const [resultData, setResultData] = useState(null);
  const [matchData, setMatchData] = useState(null);
  const [nickname, setNickname] = useState(profile.nickname);
  const [authEmail, setAuthEmail] = useState('');
  const [authPw, setAuthPw] = useState('');
  const [authMode, setAuthMode] = useState('signin');

  const matchRef = useRef(null);
  const mySeatRef = useRef(0);
  const bankedRef = useRef(false);
  const canvasRef = useRef(null);
  const table3dRef = useRef(null);
  const roomRef = useRef(null);
  const myIdRef = useRef(makeClientId());
  const subtitleTimer = useRef(null);
  const tauntTimer = useRef(null);
  const onlineViewRef = useRef(null);
  const onlineHandRef = useRef(null);
  const onlinePeekRef = useRef(null);
  const hostRef = useRef(false);

  const match = matchRef.current;
  const online = !!roomRef.current;
  const mySeat = mySeatRef.current;

  // ---------- 프로필 저장 ----------
  const commitProfile = (next, opts) => {
    const saved = saveProfile(next, opts);
    setProfile(saved);
    return saved;
  };

  // ---------- 로그인 상태 ----------
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const u = data?.session?.user || null;
      setUser(u);
      if (u?.user_metadata?.tazzapick) {
        const cloud = normalizeProfile(u.user_metadata.tazzapick);
        const local = loadProfile();
        if (cloud.updatedAt > local.updatedAt) {
          setProfile(cloud);
          saveProfile(cloud, { cloud: false });
        }
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user || null);
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);

  // ---------- 토스트 ----------
  const showToast = (text) => setToast({ text, id: Date.now() });

  // ---------- 엔진 이벤트 처리 ----------
  const drain = (g, seatForView) => {
    const evs = g.events.splice(0, g.events.length);
    evs.forEach((ev) => {
      if (ev.type === 'sfx') audio.play(ev.name);
      if (ev.type === 'subtitle') {
        setSubtitle({ text: ev.text, id: Math.random() });
        clearTimeout(subtitleTimer.current);
        subtitleTimer.current = setTimeout(() => setSubtitle(null), 2400);
      }
      if (ev.type === 'taunt' && ev.seat != null && ev.text) {
        setTaunt({ seat: ev.seat, text: ev.text, id: Math.random() });
        clearTimeout(tauntTimer.current);
        tauntTimer.current = setTimeout(() => setTaunt(null), 2800);
      }
      if (ev.type === 'log') {
        g.log.push(ev.text);
        if (g.log.length > 40) g.log.shift();
      }
    });
    return seatForView;
  };

  // ---------- 3D 뷰 생성 ----------
  const buildView = (g, viewerSeat) => {
    if (!g) return null;
    const ordered = [...g.players.slice(viewerSeat), ...g.players.slice(0, viewerSeat)];
    return {
      pot: g.pot,
      tableSkin: profile.skins.table,
      cardSkin: profile.skins.cards,
      phase: g.phase,
      activeSeat: g.turn,
      dealer: g.dealer,
      seats: ordered.map((p) => ({
        seat: p.seat,
        name: p.name,
        isMe: p.seat === viewerSeat,
        chips: p.chips,
        bet: p.bet,
        folded: p.folded,
        allIn: p.allIn,
        out: p.out,
        cards: p.cards.map((c, i) => {
          const revealAll = g.phase === 'showdown' || g.phase === 'matchover';
          const peeked = !!g.peekedBy[viewerSeat]?.[p.seat];
          const mine = p.seat === viewerSeat;
          const visible = i === 0 || revealAll || peeked || mine;
          return {
            id: `${g.round}-${p.seat}-${i}-${c.id}`,
            n: visible ? c.n : null,
            s: c.s,
            known: visible,
            open: i === 0,
            revealed: revealAll,
          };
        }),
      })),
    };
  };

  const syncView = () => {
    if (!table3dRef.current) return;
    const g = matchRef.current;
    if (g) {
      table3dRef.current.update(buildView(g, mySeatRef.current));
      return;
    }
    const v = onlineViewRef.current;
    if (v) table3dRef.current.update(rotateView(v, mySeatRef.current));
  };

  // ---------- 3D 초기화 ----------
  useEffect(() => {
    if (screen !== 'table' || !canvasRef.current) return;
    const t = new Table3D(canvasRef.current, {
      onPeek: (kind) => {
        audio.play(kind === 'peek' ? 'peek' : 'flip');
      },
    });
    t.attachPointer(mySeatRef.current);
    t.setPeekEnabled(false);
    table3dRef.current = t;
    const ro = new ResizeObserver(() => t.resize());
    ro.observe(canvasRef.current.parentElement);
    syncView();
    return () => {
      ro.disconnect();
      t.dispose();
      table3dRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  useEffect(() => {
    if (table3dRef.current) syncView();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, profile.skins.table, profile.skins.cards]);

  useEffect(() => {
    if (!peekHint) return;
    const t = setTimeout(() => setPeekHint(false), 6500);
    return () => clearTimeout(t);
  }, [peekHint]);

  // ---------- 매치 시작 ----------
  const startAIMatch = (tableOverride = null, roundsOverride = null) => {
    const tid = tableOverride || tableId;
    const t = TABLES[tid];
    const ranks = applyRanks(profile);
    if (!ranks.tables.includes(tid)) {
      showToast('아직 잠긴 테이블이에요');
      return;
    }
    if (profile.chips < t.buyIn) {
      showToast('칩이 부족해요 · 상점에서 구제 지원이나 긴급 대출을 받아보세요');
      return;
    }
    audio.init();
    audio.play('click');
    const players = [
      { id: 'me', name: profile.nickname || '나', kind: 'human', chips: t.buyIn },
      { id: 'ai1', name: PERSONAS.grasshopper.name, kind: 'ai', persona: 'grasshopper', chips: t.buyIn },
      { id: 'ai2', name: PERSONAS.tiger.name, kind: 'ai', persona: 'tiger', chips: t.buyIn },
      { id: 'ai3', name: PERSONAS.giraffe.name, kind: 'ai', persona: 'giraffe', chips: t.buyIn },
    ];
    matchRef.current = newMatch({ mode: 'ai', tableId: tid, players, roundsLimit: roundsOverride ?? rounds });
    mySeatRef.current = 0;
    bankedRef.current = false;
    onlineViewRef.current = null;
    setMyRevealed(false);
    setScreen('table');
    setOverlay(null);
    setResultData(null);
    setMatchData(null);
    setPeekHint(true);
    setTick((x) => x + 1);
  };

  const startLocalMatch = () => {
    const t = TABLES[tableId] || TABLES.alley;
    audio.init();
    audio.play('click');
    const names = ['플레이어 1', '플레이어 2', '플레이어 3', '플레이어 4'];
    const players = names.slice(0, localCount).map((n, i) => ({ id: `local${i}`, name: n, kind: 'local', chips: t.buyIn }));
    matchRef.current = newMatch({ mode: 'local', tableId, players, roundsLimit: rounds });
    mySeatRef.current = 0;
    bankedRef.current = true;
    onlineViewRef.current = null;
    setScreen('table');
    setOverlay(null);
    setResultData(null);
    setMatchData(null);
    setTick((x) => x + 1);
  };

  // ---------- 방 ----------
  const meForRoom = () => ({ id: myIdRef.current, name: profile.nickname || '타짜' });

  const createRoom = async () => {
    audio.init();
    const code = makeRoomCode(4);
    const room = new OnlineRoom({
      code,
      me: meForRoom(),
      isHost: true,
      handlers: {
        onLobby: (roster) => setRoomInfo({ code, roster, isHost: true }),
        onAction: (payload) => handleGuestAction(payload),
      },
    });
    try {
      setBusy('방을 여는 중…');
      await room.connect();
      roomRef.current = room;
      hostRef.current = true;
      setRoomInfo({ code, roster: room.roster, isHost: true });
      setOnlineCode(code);
      setScreen('room');
    } catch (e) {
      showToast(e.message || '방을 만들지 못했어요');
    } finally {
      setBusy('');
    }
  };

  const joinRoom = async () => {
    const code = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) {
      showToast('4자리 방 코드를 입력해 주세요');
      return;
    }
    audio.init();
    const room = new OnlineRoom({
      code,
      me: meForRoom(),
      isHost: false,
      handlers: {
        onLobby: (roster, hostId) => setRoomInfo({ code, roster, isHost: false, hostId }),
        onStart: (state) => {
          onlineViewRef.current = state;
          mySeatRef.current = state.players.findIndex((p) => p.id === myIdRef.current);
          if (mySeatRef.current < 0) mySeatRef.current = state.players.length - 1;
          room.setMySeat(mySeatRef.current);
          setScreen('table');
          setTick((x) => x + 1);
        },
        onState: (state, pulse) => {
          onlineViewRef.current = mergeOwnHand(applyPeek(state, onlinePeekRef.current, mySeatRef.current), onlineHandRef.current, mySeatRef.current);
          if (pulse) {
            setSubtitle({ text: pulse, id: Math.random() });
            clearTimeout(subtitleTimer.current);
            subtitleTimer.current = setTimeout(() => setSubtitle(null), 2400);
          }
          if (state.result && state.phase !== 'betting') setResultData(state.result);
          setTick((x) => x + 1);
        },
        onHand: (cards) => {
          onlineHandRef.current = cards;
          if (onlineViewRef.current) {
            onlineViewRef.current = mergeOwnHand(onlineViewRef.current, cards, mySeatRef.current);
            setTick((x) => x + 1);
          }
        },
        onPeek: (payload) => {
          if (payload.seat !== mySeatRef.current) return;
          onlinePeekRef.current = payload;
          if (onlineViewRef.current) {
            onlineViewRef.current = applyPeek(onlineViewRef.current, payload, mySeatRef.current);
            setTick((x) => x + 1);
          }
        },
        onChance: (payload) => handleGuestChance(payload),
        onLoan: (payload) => handleGuestLoan(payload),
      },
    });
    try {
      setBusy('방에 들어가는 중…');
      await room.connect();
      roomRef.current = room;
      hostRef.current = false;
      setRoomInfo({ code, roster: [], isHost: false });
      setScreen('room');
    } catch (e) {
      showToast(e.message || '입장하지 못했어요');
    } finally {
      setBusy('');
    }
  };

  const mergeOwnHand = (state, cards, seat) => {
    if (!state || !cards || seat == null) return state;
    const players = state.players.map((p) => {
      if (p.seat !== seat) return p;
      return {
        ...p,
        isMe: true,
        cards: cards.map((c, i) => ({ id: `h${i}-${c.n}-${c.s}`, n: c.n, s: c.s, open: i === 0, known: true })),
      };
    });
    return { ...state, players };
  };

  const rotateView = (state, seat) => {
    if (!state || seat == null || seat <= 0) return state;
    return { ...state, seats: [...state.seats.slice(seat), ...state.seats.slice(0, seat)] };
  };

  const applyPeek = (state, peek, seat) => {
    if (!state || !peek || !peek.card || peek.seat !== seat) return state;
    const players = state.players.map((p) => {
      if (p.seat !== peek.target) return p;
      return { ...p, cards: p.cards.map((c, i) => (i === 1 ? { ...c, n: peek.card.n, s: peek.card.s, known: true } : c)) };
    });
    return { ...state, players };
  };

  const handleGuestChance = (payload) => {
    const g = matchRef.current;
    if (!g || !roomRef.current) return;
    if (g.phase !== 'betting') return;
    const res = useChance(g, payload.seat, payload.kind, null);
    if (!res.ok) return;
    if (payload.kind === 'peek' && res.ok) {
      roomRef.current.send('peek', { seat: payload.seat, target: res.target, card: res.card });
    }
    if (payload.kind === 'swap') pushOnlineHands();
    afterAction();
  };

  const handleGuestLoan = (payload) => {
    const g = matchRef.current;
    if (!g || !roomRef.current) return;
    const res = payload.repay ? repayLoan(g, payload.seat) : takeLoan(g, payload.seat);
    if (!res.ok) return;
    drain(g, mySeatRef.current);
    pushOnlineState();
    setTick((x) => x + 1);
  };

  const hostStartOnline = () => {
    const roster = roomRef.current?.roster || [];
    if (roster.length < 2) {
      showToast('2명 이상 모여야 시작할 수 있어요');
      return;
    }
    const players = roster.slice(0, 6).map((r) => ({ id: r.id, name: r.name, kind: 'human', chips: 1000 }));
    const g = newMatch({ mode: 'online', tableId: 'alley', players, roundsLimit: rounds });
    matchRef.current = g;
    mySeatRef.current = 0;
    bankedRef.current = true;
    setScreen('table');
    setTick((x) => x + 1);
    roomRef.current.onStartState = () => buildMaskedView(matchRef.current);
    roomRef.current.send('start', { state: buildMaskedView(g) });
    pushOnlineHands();
    pushOnlineState(true);
  };

  const pushOnlineHands = () => {
    const g = matchRef.current;
    if (!g || !roomRef.current) return;
    g.players.forEach((p) => roomRef.current.pushHand(p.seat, p.cards.map((c) => ({ n: c.n, s: c.s }))));
  };

  const pushOnlineState = (withPulse = false) => {
    const g = matchRef.current;
    if (!g || !roomRef.current) return;
    const masked = buildMaskedView(g);
    onlineViewRef.current = masked;
    roomRef.current.pushState(masked, withPulse ? '판이 시작됐다. 패를 쪼아봐!' : null);
  };

  const buildMaskedView = (g) => {
    const ordered = [...g.players];
    const all = g.phase === 'showdown' || g.phase === 'matchover';
    return {
      pot: g.pot,
      tableSkin: profile.skins.table,
      cardSkin: profile.skins.cards,
      phase: g.phase,
      activeSeat: g.turn,
      dealer: g.dealer,
      ante: g.ante,
      round: g.round,
      roundsLimit: g.roundsLimit,
      tableId: g.tableId,
      result: g.result,
      matchWinner: g.matchWinner,
      finalRanking: g.finalRanking,
      chanceUsed: g.chanceUsed,
      turnActions: g.phase === 'betting' ? legalActions(g) : [],
      seats: ordered.map((p) => ({
        seat: p.seat,
        id: p.id,
        name: p.name,
        isMe: false,
        persona: p.persona,
        chips: p.chips,
        bet: p.bet,
        folded: p.folded,
        allIn: p.allIn,
        out: p.out,
        debt: p.debt || 0,
        cards: p.cards.map((c, i) => ({
          id: `${g.round}-${p.seat}-${i}-${c.id}`,
          n: i === 0 || all ? c.n : null,
          s: c.s,
          open: i === 0,
          known: i === 0 || all,
          revealed: all,
        })),
      })),
    };
  };

  const handleGuestAction = (payload) => {
    const g = matchRef.current;
    if (!g || !roomRef.current) return;
    if (g.phase !== 'betting') return;
    const p = current(g);
    if (!p || p.seat !== payload.seat) return;
    const res = applyAction(g, payload.type, payload.seat);
    if (!res) return;
    afterAction();
  };

  const afterAction = () => {
    const g = matchRef.current;
    if (!g) return;
    drain(g, mySeatRef.current);
    if (g.phase === 'showdown') showdown(g);
    if (online) {
      pushOnlineState();
      if (g.phase === 'showdown') {
        setTimeout(() => pushOnlineState(false), 60);
      }
    }
    setTick((x) => x + 1);
  };

  // ---------- 액션 ----------
  const doAction = (type) => {
    const g = matchRef.current;
    if (!g || g.phase !== 'betting') return;
    audio.init();
    if (g.players[g.turn]?.seat !== mySeatRef.current && !online) return;
    if (online && roomRef.current && !hostRef.current) {
      roomRef.current.sendAction(mySeatRef.current, type);
      return;
    }
    const res = applyAction(g, type);
    if (!res) {
      audio.play('error');
      return;
    }
    afterAction();
  };

  const onChance = (kind) => {
    const g = matchRef.current;
    if (!g) return;
    const seat = mySeatRef.current;
    const isMine = g.players[seat]?.kind === 'human' && g.turn === seat;
    if (!isMine) {
      showToast('내 차례에만 쓸 수 있어요');
      return;
    }
    if (g.mode === 'online' && roomRef.current && !hostRef.current) {
      if ((g.chanceUsed?.[seat]?.[kind] || 0) >= 1) {
        showToast('이미 사용했어요');
        return;
      }
      roomRef.current.send('chance', { seat, kind });
      return;
    }
    if (g.mode === 'ai') {
      if ((profile.chance[kind] || 0) <= 0) {
        showToast('찬스권이 없어요 · 상점에서 구매하세요');
        return;
      }
    }
    const res = useChance(g, seat, kind, null);
    if (!res.ok) {
      showToast(res.reason || '사용할 수 없어요');
      return;
    }
    if (g.mode === 'online' && roomRef.current) {
      if (kind === 'peek') roomRef.current.send('peek', { seat, target: res.target, card: res.card });
      if (kind === 'swap') pushOnlineHands();
    }
    if (g.mode === 'ai') {
      commitProfile(normalizeProfile({ ...profile, chance: { ...profile.chance, [kind]: Math.max(0, (profile.chance[kind] || 0) - 1) } }), { cloud: true });
    }
    afterAction();
  };

  const onLoan = (repay = false) => {
    const g = matchRef.current;
    if (!g) return;
    const seat = mySeatRef.current;
    if (g.mode === 'online' && roomRef.current && !hostRef.current) {
      roomRef.current.sendLoan(seat, repay);
      return;
    }
    const res = repay ? repayLoan(g, seat) : takeLoan(g, seat);
    if (!res.ok) {
      showToast(res.reason || '지금은 대출할 수 없어요');
      audio.play('error');
      return;
    }
    audio.play('chip');
    drain(g, mySeatRef.current);
    if (g.mode === 'online') pushOnlineState();
    setTick((x) => x + 1);
  };

  // ---------- AI 턴 ----------
  useEffect(() => {
    if (screen !== 'table' || overlay) return;
    const g = matchRef.current;
    if (!g || g.phase !== 'betting') return;
    const p = current(g);
    if (!p || p.kind !== 'ai') return;
    const timer = setTimeout(() => {
      if (!matchRef.current || matchRef.current.phase !== 'betting') return;
      const gg = matchRef.current;
      const loanReq = aiLoan(gg);
      if (loanReq) {
        const lr = takeLoan(gg, gg.turn);
        if (lr.ok) {
          setTaunt({ seat: gg.turn, text: loanReq.taunt, id: Math.random() });
          clearTimeout(tauntTimer.current);
          tauntTimer.current = setTimeout(() => setTaunt(null), 2600);
          drain(gg, mySeatRef.current);
          setTick((x) => x + 1);
          return;
        }
      }
      const ch = aiChance(gg);
      if (ch) {
        const r = useChance(gg, gg.turn, ch.kind, null);
        if (r.ok) {
          if (ch.taunt) {
            setTaunt({ seat: gg.turn, text: ch.taunt, id: Math.random() });
            clearTimeout(tauntTimer.current);
            tauntTimer.current = setTimeout(() => setTaunt(null), 2600);
          }
          drain(gg, mySeatRef.current);
          setTick((x) => x + 1);
          return;
        }
      }
      const decision = aiDecide(gg);
      let res = decision ? applyAction(gg, decision.type) : null;
      if (!res) {
        // 어떤 이유로든 행동이 성립하지 않으면 합법 행동으로 반드시 한 수를 둔다 (멈춤 방지)
        const fallback = legalActions(gg);
        if (!fallback.length) return;
        res = applyAction(gg, fallback[fallback.length - 1].type);
        if (!res) return;
      }
      if (decision?.taunt && decision.type !== 'die') {
        setTaunt({ seat: gg.turn, text: decision.taunt, id: Math.random() });
        clearTimeout(tauntTimer.current);
        tauntTimer.current = setTimeout(() => setTaunt(null), 2800);
      }
      afterAction();
    }, 1000 + Math.random() * 800);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, screen, overlay]);

  // ---------- 쇼다운 → 결과 ----------
  useEffect(() => {
    if (screen !== 'table' || !matchRef.current) return;
    const g = matchRef.current;
    if (g.phase === 'showdown' && !resultData) {
      const timer = setTimeout(() => {
        const r = g.result;
        if (!r) return;
        setResultData(r);
        const me = r.entries.find((e) => e.seat === mySeatRef.current);
        audio.play(r.winners.includes(mySeatRef.current) ? 'win' : 'lose');
        if (r.pot >= tablesMatch() && r.winners.includes(mySeatRef.current)) {
          audio.play('boost');
        }
        if (online) pushOnlineState(false);
        refresh();
      }, 1500);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, screen]);

  const tablesMatch = () => (matchRef.current ? matchRef.current.ante * 6 : 999999);

  // ---------- 다음 판 / 매치 종료 ----------
  const goNextRound = () => {
    const g = matchRef.current;
    if (!g) return;
    setResultData(null);
    if (g.phase === 'matchover') {
      finishMatch();
      return;
    }
    nextRound(g);
    if (g.phase === 'matchover') {
      finishMatch();
      return;
    }
    if (online) {
      pushOnlineHands();
      pushOnlineState(true);
    }
    setPeekHint(g.round === 1);
    setTick((x) => x + 1);
  };

  const finishMatch = () => {
    const g = matchRef.current;
    if (!g) return;
    const seat = mySeatRef.current;
    if (bankedRef.current) {
      setMatchData({
        winnerSeat: g.matchWinner,
        meSeat: seat,
        standings: g.finalRanking || [],
        delta: 0,
        ranked: false,
      });
      setOverlay('match');
      return;
    }
    bankedRef.current = true;
    const me = g.players[seat];
    const net = (me?.chips || 0) - (me?.debt || 0);
    const delta = net - (me?.startChips || 0);
    const won = g.matchWinner === seat;
    const before = rankOf(profile.peak);
    let chipsAfter = Math.max(0, profile.chips + delta);
    let debtAfter = profile.debt || 0;
    let repaid = 0;
    if (debtAfter > 0 && chipsAfter >= debtAfter) {
      chipsAfter -= debtAfter;
      repaid = debtAfter;
      debtAfter = 0;
    }
    const next = normalizeProfile({
      ...profile,
      chips: chipsAfter,
      peak: Math.max(profile.peak, profile.chips + delta, chipsAfter),
      wins: profile.wins + (won ? 1 : 0),
      losses: profile.losses + (won ? 0 : 1),
      streak: won ? profile.streak + 1 : 0,
      bestStreak: Math.max(profile.bestStreak, won ? profile.streak + 1 : 0),
      roundsPlayed: profile.roundsPlayed + g.round,
      debt: debtAfter,
    });
    const after = rankOf(next.peak);
    commitProfile(next);
    setMatchData({
      winnerSeat: g.matchWinner,
      meSeat: seat,
      standings: g.finalRanking || [],
      delta,
      net,
      chips: me?.chips || 0,
      debt: me?.debt || 0,
      repaid,
      ranked: true,
      rankUp: after.min > before.min ? after : null,
      debtBust: net < 0,
    });
    setOverlay('match');
    audio.play(won ? 'win' : 'lose');
  };

  const leaveTable = () => {
    const g = matchRef.current;
    if (g && !bankedRef.current && g.mode === 'ai') {
      bankedRef.current = true;
      const me = g.players[mySeatRef.current];
      const net = (me?.chips || 0) - (me?.debt || 0);
      const delta = net - (me?.startChips || 0);
      if (delta !== 0) {
        const next = normalizeProfile({
          ...profile,
          chips: Math.max(0, profile.chips + delta),
          peak: Math.max(profile.peak, profile.chips + delta),
          roundsPlayed: profile.roundsPlayed + g.round,
        });
        commitProfile(next);
      }
    }
    if (roomRef.current) {
      roomRef.current.leave();
      roomRef.current = null;
    }
    matchRef.current = null;
    onlineViewRef.current = null;
    onlineHandRef.current = null;
    setOverlay(null);
    setResultData(null);
    setMatchData(null);
    setScreen('lobby');
    setTick((x) => x + 1);
  };

  // ---------- 로컬 패스 ----------
  useEffect(() => {
    if (screen !== 'table' || !matchRef.current) return;
    const g = matchRef.current;
    if (g.mode !== 'local' || g.phase !== 'betting') return;
    const p = current(g);
    if (!p) return;
    mySeatRef.current = p.seat;
    if (overlay === 'pass' || overlay) return;
    const key = `${g.round}:${p.seat}`;
    if (passKey?.key !== key) {
      setPassKey({ key, seat: p.seat, name: p.name });
      setOverlay('pass');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, screen]);

  const acceptPass = () => {
    setOverlay(null);
    audio.play('flip');
    setTick((x) => x + 1);
  };

  // ---------- 파생 값 ----------
  const oState = onlineViewRef.current;
  const viewForRender = match ? buildView(match, mySeatRef.current) : (oState ? rotateView(oState, mySeatRef.current) : null);
  const g = match;
  const playersUi = g ? g.players : (oState?.players || oState?.seats || []);
  const phaseUi = g ? g.phase : (oState?.phase || 'betting');
  const turnSeatUi = g ? g.turn : (oState?.activeSeat ?? -1);
  const potUi = g ? g.pot : (oState?.pot || 0);
  const roundUi = g ? g.round : (oState?.round || 0);
  const anteUi = g ? g.ante : (oState?.ante || 0);
  const myPlayer = playersUi.find((p) => p.seat === mySeat) || null;
  const turnPlayer = playersUi.find((p) => p.seat === turnSeatUi) || null;
  const myTurn = phaseUi === 'betting' && turnSeatUi === mySeat;
  const acts = myTurn ? (g ? legalActions(g) : (oState?.turnActions || [])) : [];
  const roundsLimitUi = g ? g.roundsLimit : (oState?.roundsLimit ?? 5);

  const myHand = (() => {
    const cs = myPlayer?.cards || [];
    if (cs.length === 2 && cs[0]?.n != null && cs[1]?.n != null) return evaluate(cs);
    return null;
  })();
  const myDebt = myPlayer?.debt || 0;
  const myLoans = myPlayer?.loans || 0;
  const loanLeft = MAX_LOANS - myLoans;
  const loanInfo = loanPlan(g ? g.tableId : (oState?.tableId || 'alley'));
  const finalRankingUi = g?.finalRanking || oState?.finalRanking || null;

  useEffect(() => {
    setMyRevealed(false);
  }, [roundUi]);
  const ranks = applyRanks(profile);
  const rank = ranks.rank;

  const subtitleNode = subtitle ? (
    <div className="caption" key={subtitle.id}>
      <span>{subtitle.text}</span>
    </div>
  ) : null;

  // 찬스 인벤토리 (로컬은 엔진 상태에서)
  const usedChance = g ? g.chanceUsed : (oState?.chanceUsed || {});
  const chanceLeft = (kind) => {
    if (!g && !oState) return 0;
    if ((g ? g.mode : 'online') !== 'ai') {
      return (usedChance?.[mySeat]?.[kind] || 0) >= 1 ? 0 : 1;
    }
    return profile.chance[kind] || 0;
  };

  return (
    <div className={`app ${screen === 'table' ? 'in-game' : ''}`}>
      {/* ============ 로비 ============ */}
      {screen === 'lobby' && (
        <div className="lobby">
          <div className="lobby-top">
            <button className="icon-btn ghost" onClick={() => { setMuted((m) => { audio.setMuted(!m); return !m; }); }}>
              {muted ? '🔇' : '🔊'}
            </button>
            <div className="brand">
              <div className="brand-sub">런닝맨 스타일 · 20장 카드게임</div>
              <h1>타짜픽</h1>
              <div className="brand-en">TAZZA PICK</div>
            </div>
            <button className="icon-btn ghost" onClick={() => setScreen('auth')}>
              {user ? '👤' : '로그인'}
            </button>
          </div>

          <div className="profile-card">
            <div className="avatar">🃏</div>
            <div className="profile-main">
              <div className="profile-name">
                {profile.nickname}
                {user && <span className="tag-cloud">☁️ 저장됨</span>}
              </div>
              <RankBadge rank={rank} />
            </div>
            <div className="chip-balance">
              <span className="chip-ico">●</span>
              <b>{fmt(profile.chips)}</b>
              <i>칩</i>
              {profile.debt > 0 && <span className="debt-tag">빚 {fmt(profile.debt)}</span>}
            </div>
          </div>

          <div className="stat-row">
            <div><b>{profile.wins}</b><span>승</span></div>
            <div><b>{profile.losses}</b><span>패</span></div>
            <div><b>{profile.streak}</b><span>연승</span></div>
            <div><b>{fmt(profile.peak)}</b><span>최고 칩</span></div>
          </div>

          <div className="next-rank">
            <div className="next-rank-label">
              {rank.key !== 'chairman' ? `다음 계급까지 ${fmt(RANKS[RANKS.indexOf(rank) + 1].min - profile.peak)}칩` : '최고 계급 달성!'}
            </div>
            <div className="next-rank-bar">
              <span style={{ width: `${Math.min(100, (profile.peak / (RANKS[Math.min(RANKS.length - 1, RANKS.indexOf(rank) + 1)]?.min || 25000)) * 100)}%` }} />
            </div>
          </div>

          {profile.chips < TABLES.alley.buyIn && (
            <div className="lobby-loan">
              <div className="ll-text">
                <b>💸 칩이 바닥났다!</b>
                <i>협회 긴급 대출로 다시 앉아보자 · 상환 {fmt(LOBBY_LOAN.repay)}칩</i>
              </div>
              <button
                className="ll-btn"
                onClick={() => {
                  const r = loanProfile(profile);
                  if (!r.ok) return showToast(r.reason);
                  commitProfile(r.profile);
                  audio.play('chip');
                  showToast(r.msg);
                }}
              >+{fmt(LOBBY_LOAN.amount)}칩</button>
            </div>
          )}

          <div className="mode-list">
            <button className="mode-card main" onClick={() => { audio.play('click'); startAIMatch(null); }}>
              <span className="mode-emoji">🏃</span>
              <span className="mode-text">
                <b>런닝맨 20장 타짜</b>
                <i>추천 · 1장 공개 1장 비밀 · {rounds > 0 ? `${rounds}라운드 승부` : '무제한 승부'}</i>
              </span>
              <span className="mode-arrow">›</span>
            </button>
            <button className="mode-card ai" onClick={() => { audio.play('click'); setScreen('ai'); }}>
              <span className="mode-emoji">🤖</span>
              <span className="mode-text">
                <b>테이블 고르기</b>
                <i>AI 타짜 3명과 대결</i>
              </span>
              <span className="mode-arrow">›</span>
            </button>
            <button className="mode-card online" onClick={() => { audio.play('click'); setScreen('online'); }}>
              <span className="mode-emoji">🔗</span>
              <span className="mode-text">
                <b>온라인 친구 대전</b>
                <i>방 코드로 각자 폰에서</i>
              </span>
              <span className="mode-arrow">›</span>
            </button>
            <button className="mode-card local" onClick={() => { audio.play('click'); setScreen('local'); }}>
              <span className="mode-emoji">📱</span>
              <span className="mode-text">
                <b>로컬 폰 돌리기</b>
                <i>한 폰으로 2~4인</i>
              </span>
              <span className="mode-arrow">›</span>
            </button>
          </div>

          <div className="quick-row">
            <button className="quick" onClick={() => setScreen('shop')}>🛒 칩 상점</button>
            <button className="quick" onClick={() => setOverlay('rules')}>📖 규칙</button>
            <button className="quick" onClick={() => setOverlay('rules')}>🏆 계급 안내</button>
          </div>

          <div className="foot-note">게임 속 포커 칩은 실제 금전이 아니며 환전되지 않습니다.</div>
        </div>
      )}

      {/* ============ AI 테이블 선택 ============ */}
      {screen === 'ai' && (
        <div className="sub-screen">
          <header className="sub-head">
            <button className="icon-btn ghost" onClick={() => setScreen('lobby')}>‹</button>
            <h2>AI 타짜 대결</h2>
            <div style={{ width: 40 }} />
          </header>
          <p className="sub-desc">1~10 카드 20장 중 2장! 1장은 모두에게 공개, 1장은 나만 봅니다. 합이 높으면 승리, 같은 숫자 두 장은 더블!</p>
          <div className="table-list">
            {Object.values(TABLES).map((t) => {
              const locked = !ranks.tables.includes(t.id);
              const afford = profile.chips >= t.buyIn;
              return (
                <button
                  key={t.id}
                  className={`table-card ${tableId === t.id ? 'sel' : ''} ${locked ? 'locked' : ''}`}
                  style={{ '--tc': t.accent }}
                  onClick={() => { if (locked) { showToast(`${fmt(t.unlock)} 최고 칩 달성 시 해금`); return; } audio.play('click'); setTableId(t.id); }}
                >
                  <div className="table-felt" />
                  <div className="table-info">
                    <b>{t.name} {locked && '🔒'}</b>
                    <i>{t.sub}</i>
                    <div className="table-meta">
                      <span>앤티 {fmt(t.ante)}</span>
                      <span>바이인 {fmt(t.buyIn)}</span>
                    </div>
                  </div>
                  {locked && <div className="lock-label">최고 {fmt(t.unlock)}칩 필요</div>}
                  {!locked && !afford && <div className="lock-label">칩 부족</div>}
                </button>
              );
            })}
          </div>
          <div className="round-block">
            <b className="round-label">몇 라운드 승부?</b>
            <RoundPicker value={rounds} onChange={(v) => { audio.play('click'); setRounds(v); }} />
          </div>
          <div className="table-preview">
            <div className={`felt-preview ${profile.skins.table}`} />
            <div>
              <b>착석 준비 완료</b>
              <i>보유 {fmt(profile.chips)}칩 · {profile.skins.table === 'green' ? '그린 펠트' : profile.skins.table === 'royal' ? '로열 레드' : '블랙 VIP'}</i>
            </div>
          </div>
          <button className="primary big" onClick={() => startAIMatch()}>테이블 입장 · {fmt(TABLES[tableId].buyIn)}칩</button>
          <button className="plain" onClick={() => setScreen('shop')}>찬스권 사러 가기 →</button>
        </div>
      )}

      {/* ============ 로컬 설정 ============ */}
      {screen === 'local' && (
        <div className="sub-screen">
          <header className="sub-head">
            <button className="icon-btn ghost" onClick={() => setScreen('lobby')}>‹</button>
            <h2>로컬 폰 돌리기</h2>
            <div style={{ width: 40 }} />
          </header>
          <p className="sub-desc">한 대의 폰을 돌려가며 즐깁니다. 턴이 바뀌면 패가 가려지고, 폰을 넘기는 화면이 나옵니다.</p>
          <div className="count-row">
            {[2, 3, 4].map((n) => (
              <button key={n} className={`count-btn ${localCount === n ? 'sel' : ''}`} onClick={() => setLocalCount(n)}>
                <b>{n}인</b>
                <i>{n === 2 ? '1:1 승부' : n === 3 ? '3인전' : '풀 테이블'}</i>
              </button>
            ))}
          </div>
          <div className="round-block">
            <b className="round-label">몇 라운드 승부?</b>
            <RoundPicker value={rounds} onChange={(v) => { audio.play('click'); setRounds(v); }} />
          </div>
          <div className="rule-mini">
            <b>진행 방식</b>
            <ul>
              <li>1~10 카드 20장에서 각자 2장, 1장은 공개·1장은 나만.</li>
              <li>합이 높으면 승리, 같은 숫자 두 장은 더블(땡)!</li>
              <li>콜·하프·더블·올인·다이로 칩을 겁니다.</li>
              <li>정해진 라운드가 끝나면 순칩(빚 제외) 1위가 우승.</li>
            </ul>
          </div>
          <button className="primary big" onClick={startLocalMatch}>{localCount}인 · {rounds > 0 ? `${rounds}라운드` : '무제한'} 시작</button>
        </div>
      )}

      {/* ============ 온라인 ============ */}
      {screen === 'online' && (
        <div className="sub-screen">
          <header className="sub-head">
            <button className="icon-btn ghost" onClick={() => setScreen('lobby')}>‹</button>
            <h2>온라인 친구 대전</h2>
            <div style={{ width: 40 }} />
          </header>
          <p className="sub-desc">방을 만들고 코드를 공유하면 각자 폰에서 같은 판에 앉습니다. 칩은 친선전이라 변동이 없어요.</p>
          <button className="primary big" onClick={createRoom} disabled={!!busy}>{busy || '방 만들기'}</button>
          <div className="or-line"><span>또는</span></div>
          <div className="join-box">
            <input
              className="code-input"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 4))}
              placeholder="방 코드 4자리"
              inputMode="text"
              maxLength={4}
            />
            <button className="secondary" onClick={joinRoom} disabled={!!busy}>참가</button>
          </div>
          <div className="online-note">
            <b>이런 점이 좋아요</b>
            <p>같은 와이파이가 아니어도 됩니다. 방 코드만 알려주면 어디서든 함께할 수 있어요.</p>
          </div>
        </div>
      )}

      {/* ============ 방 대기실 ============ */}
      {screen === 'room' && roomInfo && (
        <div className="sub-screen room">
          <header className="sub-head">
            <button className="icon-btn ghost" onClick={leaveTable}>‹</button>
            <h2>대기실</h2>
            <div style={{ width: 40 }} />
          </header>
          <div className="room-code-box">
            <span>방 코드</span>
            <div className="room-code">{roomInfo.code}</div>
            <button
              className="copy-btn"
              onClick={async () => {
                const link = `${location.origin}${location.pathname}?room=${roomInfo.code}`;
                try {
                  await navigator.clipboard.writeText(link);
                  showToast('초대 링크를 복사했어요');
                } catch (e) {
                  showToast(`링크: ${link}`);
                }
              }}
            >초대 링크 복사</button>
          </div>
          <div className="room-players">
            <div className="room-players-head">참가자 {roomInfo.roster.length}/6</div>
            {roomInfo.roster.map((r, i) => (
              <div className="room-player" key={r.id}>
                <span className="rp-av">{['🐯', '🦗', '🦒', '🐺', '🦊', '🐻'][i % 6]}</span>
                <b>{r.name}</b>
                {i === 0 && <span className="host-tag">방장</span>}
                {r.id === myIdRef.current && <span className="me-tag">나</span>}
              </div>
            ))}
            {roomInfo.roster.length < 2 && <div className="room-empty">친구를 기다리는 중…</div>}
          </div>
          {roomInfo.isHost ? (
            <>
              <div className="round-block">
                <b className="round-label">몇 라운드 승부?</b>
                <RoundPicker value={rounds} onChange={(v) => { audio.play('click'); setRounds(v); }} />
              </div>
              <button className="primary big" onClick={hostStartOnline} disabled={roomInfo.roster.length < 2}>게임 시작 · {rounds > 0 ? `${rounds}라운드` : '무제한'}</button>
            </>
          ) : (
            <div className="waiting">방장이 시작하기를 기다리는 중…</div>
          )}
          <button className="plain" onClick={leaveTable}>나가기</button>
        </div>
      )}

      {/* ============ 테이블 ============ */}
      {screen === 'table' && (
        <div className="table-screen">
          <div className="table-3d">
            <canvas ref={canvasRef} />
          </div>

          <header className="game-head">
            <button className="icon-btn" onClick={() => setOverlay('menu')}>☰</button>
            <div className="game-title">
              <b>{TABLES[g?.tableId || 'alley'].name}</b>
              <span>
                {roundUi} / {roundsLimitUi > 0 ? roundsLimitUi : '∞'} 라운드 · 앤티 {fmt(anteUi)}
                {online ? ' · 친선전' : ''}
              </span>
            </div>
            <button className="jokbo-btn" onClick={() => { audio.play('click'); setOverlay('rules'); }}>? 룰</button>
            <div className="pot-badge">
              <span>판돈</span>
              <b>{fmt(potUi)}</b>
            </div>
          </header>

          <div className="opponents">
            {playersUi.filter((p) => p.seat !== mySeat).map((p) => (
              <div
                key={p.seat}
                className={`opp ${turnSeatUi === p.seat && phaseUi === 'betting' ? 'active' : ''} ${p.folded ? 'folded' : ''} ${p.out ? 'out' : ''}`}
              >
                <div className="opp-av" style={{ '--pc': PERSONAS[p.persona]?.color || '#8fa0b0' }}>
                  {PERSONAS[p.persona]?.emoji || '👤'}
                </div>
                <div className="opp-body">
                  <div className="opp-name">{p.name}</div>
                  <div className="opp-chips">● {fmt(p.chips)}</div>
                  {p.cards?.[0]?.n != null && !p.folded && <div className="opp-open">공개 {p.cards[0].n}</div>}
                  {p.bet > 0 && !p.folded && <div className="opp-bet">베팅 {fmt(p.bet)}</div>}
                  {p.debt > 0 && <div className="opp-debt">빚 {fmt(p.debt)}</div>}
                  {p.folded && <div className="opp-bet folded-text">다이</div>}
                </div>
                {turnSeatUi === p.seat && phaseUi === 'betting' && <span className="thinking">…</span>}
                {p.folded && <span className="fold-tag">다이</span>}
                {p.allIn && !p.folded && !p.out && <span className="allin-tag">올인</span>}
              </div>
            ))}
          </div>

          {taunt && <div className="taunt" key={taunt.id}>“{taunt.text}”</div>}
          {subtitleNode}

          {peekHint && roundUi === 1 && (
            <div className="peek-hint">
              <span>🃏 공개 1장 + 비밀 1장 · 합이 높으면 승리!</span>
              <i>같은 숫자 두 장이면 더블(땡) 최강</i>
            </div>
          )}

          <div className="my-zone">
            <div className="chance-strip">
              {Object.values(CHANCES).map((c) => {
                const left = chanceLeft(c.key);
                return (
                  <button
                    key={c.key}
                    className={`chance-btn ${left ? '' : 'empty'}`}
                    onClick={() => onChance(c.key)}
                    disabled={!left || !myTurn}
                  >
                    <span>{c.icon}</span>
                    <b>{c.name}</b>
                    <i>{left}</i>
                  </button>
                );
              })}
            </div>

            <div className="my-panel">
              <div className="my-info">
                <div className="my-name">
                  {myPlayer?.name || profile.nickname}
                  <span className="my-chip">● {fmt(myPlayer?.chips ?? 0)}</span>
                  {myDebt > 0 && <span className="my-debt">빚 {fmt(myDebt)}</span>}
                </div>
                <div className="my-sub">
                  {myPlayer?.folded ? '다이 — 이번 판 관망' : myTurn ? '내 차례! 베팅하세요' : `${turnPlayer?.name || ''} 차례`}
                  {myPlayer && myPlayer.bet > 0 ? ` · 베팅 ${fmt(myPlayer.bet)}` : ''}
                </div>
              </div>

              <ScoreBadge hand={phaseUi === 'betting' || phaseUi === 'showdown' ? myHand : null} />

              <div className="loan-row">
                <button
                  className="loan-btn"
                  onClick={() => onLoan(false)}
                  disabled={phaseUi !== 'betting' || loanLeft <= 0 || myPlayer?.out}
                >
                  💸 긴급 대출 <i>+{fmt(loanInfo.amount)}</i>
                  <em>상환 {fmt(loanInfo.repay)}</em>
                </button>
                {myDebt > 0 && (
                  <button
                    className="repay-btn"
                    onClick={() => onLoan(true)}
                    disabled={(myPlayer?.chips || 0) < myDebt}
                  >빚 상환</button>
                )}
                <span className="loan-left">대출 {Math.max(0, loanLeft)}/{MAX_LOANS}</span>
              </div>

              <div className="action-grid">
                {myTurn ? (
                  <>
                    {acts.filter((a) => a.type === 'check' || a.type === 'call').map((a) => (
                      <button key={a.type} className="act primary" onClick={() => doAction(a.type)}>{a.label}</button>
                    ))}
                    {acts.filter((a) => a.type === 'half').map((a) => (
                      <button key="half" className="act raise" onClick={() => doAction('half')}>{a.label}</button>
                    ))}
                    {acts.filter((a) => a.type === 'double').map((a) => (
                      <button key="double" className="act raise" onClick={() => doAction('double')}>{a.label}</button>
                    ))}
                    {acts.filter((a) => a.type === 'allin').map((a) => (
                      <button key="allin" className="act allin" onClick={() => doAction('allin')}>{a.label}</button>
                    ))}
                    {acts.filter((a) => a.type === 'die').map((a) => (
                      <button key="die" className="act die" onClick={() => doAction('die')}>{a.label}</button>
                    ))}
                  </>
                ) : (
                  <div className="waiting-turn">
                    <span className="pulse-dot" />
                    {turnPlayer?.kind === 'ai' ? `${turnPlayer.name}이(가) 고민 중…` : `${turnPlayer?.name} 차례`}
                  </div>
                )}
              </div>
            </div>
          </div>

          {overlay === 'pass' && (
            <div className="pass-overlay">
              <div className="pass-card">
                <div className="pass-emoji">📱</div>
                <h3>폰을 넘겨주세요</h3>
                <p><b>{passKey?.name}</b> 차례입니다.<br />다른 사람에게 패가 보이지 않게 넘겨주세요.</p>
                <button className="primary big" onClick={acceptPass}>준비됐어요 · 패 보기</button>
              </div>
            </div>
          )}

          {overlay === 'menu' && (
            <div className="sheet-overlay" onClick={() => setOverlay(null)}>
              <div className="sheet" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-handle" />
                <h3>게임 메뉴</h3>
                <button className="menu-item" onClick={() => { setOverlay('rules'); }}>📖 규칙 보기</button>
                <button className="menu-item" onClick={() => { setMuted((m) => { audio.setMuted(!m); return !m; }); }}>{muted ? '🔇 소리 켜기' : '🔊 소리 끄기'}</button>
                {!online && <button className="menu-item" onClick={() => { setOverlay(null); setScreen('shop'); }}>🛒 칩 상점</button>}
                <button className="menu-item danger" onClick={leaveTable}>🚪 테이블 나가기</button>
              </div>
            </div>
          )}

          {resultData && overlay !== 'match' && (
            <div className="result-overlay">
              <div className="result-card">
                <div className="result-head">
                  <h3>{resultData.winners.includes(mySeat) ? (resultData.winners.length > 1 ? '판돈 분배' : '승리!') : '패배'}</h3>
                  <div className="result-pot">
                    {resultData.round ? `${resultData.round} / ${resultData.roundsLimit > 0 ? resultData.roundsLimit : '∞'} 라운드` : ''}
                    {resultData.round ? ' · ' : ''}판돈 {fmt(resultData.pot)}
                  </div>
                </div>
                <div className="result-entries">
                  {resultData.entries.map((e) => (
                    <div key={e.seat} className={`result-row ${resultData.winners.includes(e.seat) ? 'win' : ''} ${e.seat === mySeat ? 'me' : ''}`}>
                      <div className="rr-name">{e.name}{e.seat === mySeat ? ' (나)' : ''}</div>
                      <div className="rr-cards">
                        {e.cards.map((c, i) => <MiniCard key={i} n={c.n} s={c.s} small />)}
                      </div>
                      <div className={`rr-hand ${e.ddang ? 'ddang' : ''}`}>{e.hand}</div>
                      <div className="rr-won">{e.won > 0 ? `+${fmt(e.won)}` : '—'}</div>
                    </div>
                  ))}
                  {resultData.folded.map((seat) => {
                    const p = playersUi.find((x) => x.seat === seat) || { name: '플레이어' };
                    return (
                      <div key={`f${seat}`} className="result-row folded">
                        <div className="rr-name">{p.name}</div>
                        <div className="rr-cards"><MiniCard back small /><MiniCard back small /></div>
                        <div className="rr-hand">다이</div>
                        <div className="rr-won">—</div>
                      </div>
                    );
                  })}
                </div>
                <button
                  className="primary big"
                  onClick={() => {
                    if (online && !hostRef.current) {
                      setResultData(null);
                      if (phaseUi === 'matchover') {
                        setMatchData({ winnerSeat: oState?.matchWinner, meSeat: mySeat, standings: finalRankingUi || [], delta: 0, ranked: false });
                        setOverlay('match');
                      }
                      return;
                    }
                    goNextRound();
                  }}
                >
                  {phaseUi === 'matchover' ? '최종 결과 보기' : '다음 라운드'}
                </button>
              </div>
            </div>
          )}

          {overlay === 'match' && matchData && (
            <div className="result-overlay">
              <div className="result-card match">
                <div className="match-emoji">{matchData.winnerSeat === mySeat ? '🏆' : '💸'}</div>
                <h3>
                  {matchData.winnerSeat === mySeat ? '타짜 우승!' : matchData.winnerSeat == null ? '무승부' : `${(matchData.standings || []).find((s) => s.seat === matchData.winnerSeat)?.name || '상대'} 우승`}
                </h3>
                {matchData.ranked ? (
                  <div className={`delta ${matchData.delta >= 0 ? 'up' : 'down'}`}>
                    {matchData.delta >= 0 ? '+' : ''}{fmt(matchData.delta)} 칩
                  </div>
                ) : (
                  <div className="delta">친선전 · 칩 변동 없음</div>
                )}
                {matchData.debt > 0 && (
                  <div className="settle-note">최종 순칩 {fmt((matchData.chips || 0) - matchData.debt)} · 미상환 빚 {fmt(matchData.debt)}</div>
                )}
                {matchData.debtBust && <div className="debt-bust">💀 빚더미 탈락… 협회가 손목을 잡았다</div>}
                {matchData.repaid > 0 && <div className="settle-note">로비 빚 {fmt(matchData.repaid)}칩 자동 상환 완료</div>}
                {matchData.rankUp && <div className="rank-up">🎉 계급 승급 — {matchData.rankUp.name}</div>}
                {(matchData.standings || []).length > 0 && (
                  <div className="final-rank">
                    <div className="fr-head">최종 순위 · 순칩(빚 제외)</div>
                    {matchData.standings.map((s) => (
                      <div key={s.seat} className={`fr-row ${s.rank === 1 ? 'win' : ''} ${s.seat === mySeat ? 'me' : ''}`}>
                        <span className="fr-rank">{s.rank}</span>
                        <span className="fr-name">{s.name}{s.seat === mySeat ? ' (나)' : ''}</span>
                        <span className="fr-chips">● {fmt(s.chips)}</span>
                        {s.debt > 0 && <span className="fr-debt">빚 {fmt(s.debt)}</span>}
                        <span className={`fr-net ${s.net >= 0 ? 'up' : 'down'}`}>{s.net >= 0 ? '+' : ''}{fmt(s.net)}</span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="match-stats">
                  <span>보유 {fmt(profile.chips)}칩</span>
                  <span>최고 {fmt(profile.peak)}칩</span>
                </div>
                <button className="primary big" onClick={() => { setOverlay(null); setMatchData(null); bankedRef.current = false; leaveTable(); }}>로비로</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============ 상점 ============ */}
      {screen === 'shop' && (
        <div className="sub-screen shop">
          <header className="sub-head">
            <button className="icon-btn ghost" onClick={() => setScreen('lobby')}>‹</button>
            <h2>칩 상점</h2>
            <div className="shop-chips">● {fmt(profile.chips)}</div>
          </header>
          {profile.chips < 100 && (
            <button
              className="rescue"
              onClick={() => { commitProfile(addChips(profile, 500)); showToast('구제 지원 500칩 지급!'); audio.play('boost'); }}
            >
              🆘 파산 구제 지원 받기 (+500칩)
            </button>
          )}
          <div className="shop-section">
            <h3>💸 협회 긴급 대출</h3>
            <div className="shop-item loan-shop">
              <span className="si-ico">🏦</span>
              <div className="si-body">
                <b>긴급 대출 <em>+{fmt(LOBBY_LOAN.amount)}칩</em></b>
                <i>이자 30% · 상환 {fmt(LOBBY_LOAN.repay)}칩 · 남은 대출 {Math.max(0, LOBBY_LOAN.max - (profile.loans || 0))}회</i>
                {profile.debt > 0 && <i className="debt-line">현재 빚 {fmt(profile.debt)}칩</i>}
              </div>
              <div className="loan-shop-btns">
                <button
                  className="buy"
                  onClick={() => {
                    const r = loanProfile(profile);
                    if (!r.ok) return showToast(r.reason);
                    commitProfile(r.profile);
                    audio.play('chip');
                    showToast(r.msg);
                  }}
                >대출</button>
                {profile.debt > 0 && (
                  <button
                    className="buy repay"
                    onClick={() => {
                      const r = repayProfileLoan(profile);
                      if (!r.ok) return showToast(r.reason);
                      commitProfile(r.profile);
                      audio.play('chip');
                      showToast(r.msg);
                    }}
                  >상환</button>
                )}
              </div>
            </div>
          </div>
          <div className="shop-section">
            <h3>찬스권</h3>
            <div className="shop-list">
              {Object.values(CHANCES).map((c) => (
                <div className="shop-item" key={c.key}>
                  <span className="si-ico">{c.icon}</span>
                  <div className="si-body">
                    <b>{c.name} <em>보유 {profile.chance[c.key] || 0}</em></b>
                    <i>{c.desc}</i>
                  </div>
                  <button
                    className="buy"
                    onClick={() => {
                      const r = buyItem(profile, 'chance', c.key);
                      if (!r.ok) return showToast(r.reason);
                      commitProfile(r.profile); audio.play('chip'); showToast(r.msg);
                    }}
                  >{fmt(c.price)}칩</button>
                </div>
              ))}
            </div>
          </div>
          <div className="shop-section">
            <h3>3D 테이블 스킨</h3>
            <div className="skin-grid">
              {SKINS.table.map((s) => {
                const owned = profile.owned.table.includes(s.key);
                const equipped = profile.skins.table === s.key;
                return (
                  <button
                    key={s.key}
                    className={`skin-card ${equipped ? 'eq' : ''}`}
                    onClick={() => {
                      const r = buyItem(profile, 'table', s.key);
                      if (!r.ok) return showToast(r.reason);
                      commitProfile(r.profile); audio.play('click'); showToast(r.msg);
                    }}
                  >
                    <span className={`skin-prev ${s.key}`} />
                    <b>{s.name}</b>
                    <i>{equipped ? '장착 중' : owned ? '장착하기' : `${fmt(s.price)}칩`}</i>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="shop-section">
            <h3>3D 카드 스킨</h3>
            <div className="skin-grid">
              {SKINS.cards.map((s) => {
                const owned = profile.owned.cards.includes(s.key);
                const equipped = profile.skins.cards === s.key;
                return (
                  <button
                    key={s.key}
                    className={`skin-card ${equipped ? 'eq' : ''}`}
                    onClick={() => {
                      const r = buyItem(profile, 'cards', s.key);
                      if (!r.ok) return showToast(r.reason);
                      commitProfile(r.profile); audio.play('click'); showToast(r.msg);
                    }}
                  >
                    <span className={`card-prev ${s.key}`}>타짜</span>
                    <b>{s.name}</b>
                    <i>{equipped ? '장착 중' : owned ? '장착하기' : `${fmt(s.price)}칩`}</i>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="shop-foot">칩은 게임에서 벌어 씁니다. 계급이 오르면 고액 테이블이 열립니다.</div>
        </div>
      )}

      {/* ============ 계정 ============ */}
      {screen === 'auth' && (
        <div className="sub-screen auth">
          <header className="sub-head">
            <button className="icon-btn ghost" onClick={() => setScreen('lobby')}>‹</button>
            <h2>{user ? '내 계정' : '로그인 · 회원가입'}</h2>
            <div style={{ width: 40 }} />
          </header>

          {user ? (
            <div className="account-card">
              <div className="account-avatar">☁️</div>
              <b>{profile.nickname}</b>
              <i>{user.email}</i>
              <div className="account-sync">보유 칩·계급·스킨·전적이 계정에 저장됩니다.</div>
              <button className="secondary" onClick={async () => { await pushCloud(profile); showToast('계정에 저장했어요'); }}>지금 동기화</button>
              <button className="plain danger" onClick={async () => { await supabase.auth.signOut(); setUser(null); showToast('로그아웃했어요'); }}>로그아웃</button>
            </div>
          ) : (
            <>
              <div className="auth-tabs">
                <button className={authMode === 'signin' ? 'on' : ''} onClick={() => { setAuthMode('signin'); setAuthError(''); }}>로그인</button>
                <button className={authMode === 'signup' ? 'on' : ''} onClick={() => { setAuthMode('signup'); setAuthError(''); }}>회원가입</button>
              </div>
              {authMode === 'signup' && (
                <label className="field">
                  <span>닉네임</span>
                  <input value={nickname} onChange={(e) => setNickname(e.target.value.slice(0, 12))} placeholder="타짜 이름" />
                </label>
              )}
              <label className="field">
                <span>이메일</span>
                <input value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="you@example.com" inputMode="email" autoCapitalize="off" />
              </label>
              <label className="field">
                <span>비밀번호</span>
                <input type="password" value={authPw} onChange={(e) => setAuthPw(e.target.value)} placeholder="6자 이상" />
              </label>
              {authError && <div className="auth-error">{authError}</div>}
              <button
                className="primary big"
                disabled={authBusy}
                onClick={async () => {
                  setAuthError('');
                  setAuthBusy(true);
                  try {
                    if (authMode === 'signup') {
                      if (!authEmail.includes('@')) throw new Error('이메일 형식을 확인해 주세요.');
                      if (authPw.length < 6) throw new Error('비밀번호는 6자 이상이어야 해요.');
                      const nextProfile = { ...profile, nickname: nickname || '타짜' };
                      const { data, error } = await supabase.auth.signUp({
                        email: authEmail.trim(),
                        password: authPw,
                        options: { data: { tazzapick: nextProfile } },
                      });
                      if (error) throw error;
                      if (data.session) {
                        setUser(data.user);
                        commitProfile(nextProfile, { cloud: false });
                        await pushCloud(nextProfile);
                        showToast('가입 완료! 게스트 기록이 계정에 저장됐어요');
                        setScreen('lobby');
                      } else {
                        showToast('가입 확인 메일을 확인해 주세요');
                      }
                    } else {
                      const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPw });
                      if (error) throw error;
                      setUser(data.user);
                      const cloud = data.user?.user_metadata?.tazzapick;
                      if (cloud) {
                        const cp = normalizeProfile(cloud);
                        const local = loadProfile();
                        if (cp.updatedAt >= local.updatedAt) {
                          setProfile(cp);
                          saveProfile(cp, { cloud: false });
                        } else {
                          await pushCloud(local);
                        }
                      } else {
                        await pushCloud(loadProfile());
                      }
                      showToast('로그인 완료');
                      setScreen('lobby');
                    }
                  } catch (e) {
                    setAuthError(authErrorMessage(e.message));
                  } finally {
                    setAuthBusy(false);
                  }
                }}
              >{authBusy ? '처리 중…' : authMode === 'signup' ? '가입하고 이어하기' : '로그인'}</button>
              <div className="guest-note">
                <b>게스트로도 바로 시작할 수 있어요.</b>
                <p>지금 칩·전적은 이 기기에 저장되고, 나중에 로그인하면 그대로 계정에 옮겨집니다.</p>
                <button className="plain" onClick={() => setScreen('lobby')}>게스트로 계속하기</button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ============ 규칙 ============ */}
      {overlay === 'rules' && (
        <div className="sheet-overlay" onClick={() => setOverlay(null)}>
          <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h3>런닝맨 타짜 · 20장 게임</h3>
            <div className="rule-hero">
              <b>1~10 카드 20장 중 2장!</b>
              <p>1장은 모두에게 공개, 1장은 나만 보기.<br />합이 높으면 승리! (같은 숫자면 더블!)</p>
            </div>
            <div className="rule-block">
              <b>이기는 법</b>
              <p>
                · 두 장의 <b>합</b>이 높으면 승리 (최소 3 ~ 최대 19)<br />
                · 같은 숫자 두 장은 <b>더블(땡)</b> — 어떤 합보다 강함<br />
                · 더블끼리는 10 더블이 최강 (10 &gt; 9 &gt; … &gt; 1)<br />
                · 합이 같으면 <b>공개 카드가 높은 쪽</b> 승리, 공개 카드도 같으면 판돈 분배
              </p>
            </div>
            <div className="rule-block">
              <b>베팅</b>
              <p>체크 · 콜 · 하프(1.5배) · 더블(2배) · 올인 · 다이. 한 판에 레이즈는 3번까지.</p>
            </div>
            <div className="rule-block">
              <b>{rounds > 0 ? `${rounds}라운드 승부` : '무제한 승부'}</b>
              <p>정해진 라운드가 끝나거나 생존자가 1명만 남으면 종료.<br /><b>최종 순칩 = 보유 칩 − 미상환 대출(원금+이자)</b> 로 순위를 정합니다.</p>
            </div>
            <div className="rule-block">
              <b>💸 긴급 대출</b>
              <p>
                테이블별 원금 ({Object.values(TABLES).map((t) => `${t.name} +${fmt(loanPlan(t.id).amount)}`).join(' · ')})<br />
                이자 30% · 게임당 {MAX_LOANS}회 · 중도 상환 가능.<br />
                최종 정산에서 빚이 남으면 <b>빚더미 탈락</b>.
              </p>
            </div>
            <div className="rule-block">
              <b>찬스권</b>
              <p>👁️ 엿보기 — 상대 히든 카드 공개<br />🃏 밑장 빼기 — 내 히든 카드 교체<br />🔥 판돈 2배 — 이번 판 판돈 2배</p>
            </div>
            <div className="rule-block">
              <b>계급</b>
              <p>{RANKS.map((r) => `${r.name} ${fmt(r.min)}`).join(' → ')}</p>
            </div>
            <button className="primary big" onClick={() => setOverlay(null)}>이해했어요</button>
          </div>
        </div>
      )}

      <Toast toast={toast} />
    </div>
  );
}
