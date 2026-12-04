import { makeDeck, evaluate, beats } from './runman.js';

export const TABLES = {
  alley: { id: 'alley', name: '동네 판', sub: '골목대장들의 첫 무대', buyIn: 500, ante: 25, unlock: 0, accent: '#3fae71' },
  vip: { id: 'vip', name: '강남 VIP룸', sub: '판돈이 다른 세계', buyIn: 2000, ante: 100, unlock: 5000, accent: '#c8405a' },
  final: { id: 'final', name: '협회장 결승전', sub: '타짜들의 마지막 무대', buyIn: 5000, ante: 300, unlock: 10000, accent: '#d9b23a' },
};

export const RANKS = [
  { key: 'rookie', name: '동네 풋내기', min: 0, color: '#9aa3ad' },
  { key: 'street', name: '골목 승부사', min: 2000, color: '#78c391' },
  { key: 'gangnam', name: '강남 타짜', min: 5000, color: '#6aa8ff' },
  { key: 'legend', name: '전국구 전설', min: 10000, color: '#c58bff' },
  { key: 'chairman', name: '타짜 협회장', min: 25000, color: '#ffcc45' },
];

export function rankOf(peakChips) {
  let r = RANKS[0];
  for (const x of RANKS) if (peakChips >= x.min) r = x;
  return r;
}

export const CHANCES = {
  peek: { key: 'peek', name: '엿보기', icon: '👁️', price: 300, desc: '상대의 히든 카드 1장을 이번 판 동안 본다' },
  swap: { key: 'swap', name: '밑장 빼기', icon: '🃏', price: 400, desc: '내 히든 카드 1장을 새 카드로 바꾼다' },
  boost: { key: 'boost', name: '판돈 2배', icon: '🔥', price: 350, desc: '이번 판 판돈을 2배로 불린다' },
};

export const SKINS = {
  table: [
    { key: 'green', name: '그린 펠트', price: 0, desc: '정통 타짜 판' },
    { key: 'royal', name: '로열 레드', price: 2500, desc: 'VIP룸의 붉은 융단' },
    { key: 'black', name: '블랙 VIP', price: 4000, desc: '심연의 검은 테이블' },
  ],
  cards: [
    { key: 'classic', name: '클래식 화투', price: 0, desc: '기본 패 뒷면' },
    { key: 'gold', name: '황금 에디션', price: 1500, desc: '금빛 각인 패 뒷면' },
  ],
};

/** 긴급 대출 (협회 사채) — 테이블별 원금, 이자 30% */
export const LOANS = {
  alley: { amount: 300, rate: 0.3 },
  vip: { amount: 1000, rate: 0.3 },
  final: { amount: 2500, rate: 0.3 },
};
export const MAX_LOANS = 2;

export function loanPlan(tableId) {
  const b = LOANS[tableId] || LOANS.alley;
  return { amount: b.amount, rate: b.rate, repay: Math.round(b.amount * (1 + b.rate)) };
}

export function fmt(n) {
  return Math.round(n).toLocaleString('ko-KR');
}

let _mid = 0;

export function newMatch({ mode = 'ai', tableId = 'alley', players, roundsLimit = 5 }) {
  _mid += 1;
  const t = TABLES[tableId] || TABLES.alley;
  const g = {
    id: `m${Date.now()}_${_mid}`,
    mode,
    variant: 'runman',
    tableId,
    table: t,
    ante: t.ante,
    baseAnte: t.ante,
    roundsLimit: roundsLimit == null ? 5 : roundsLimit,
    round: 0,
    dealer: players.length - 1,
    turn: 0,
    phase: 'betting',
    pot: 0,
    currentBet: 0,
    raises: 0,
    players: players.map((p, i) => ({
      seat: i,
      id: p.id || `p${i}`,
      name: p.name,
      kind: p.kind || 'human',
      persona: p.persona || null,
      chips: p.chips,
      startChips: p.chips,
      bet: 0,
      cards: [],
      folded: false,
      allIn: false,
      acted: false,
      out: false,
      connected: true,
      debt: 0,
      loans: 0,
    })),
    deck: [],
    log: [],
    events: [],
    result: null,
    matchWinner: null,
    finalRanking: null,
    chanceUsed: {},
    peekedBy: {},
  };
  // 시트 번호를 항상 0..n-1 로 보정
  g.players.forEach((p, i) => {
    p.seat = i;
    g.chanceUsed[i] = { peek: 0, swap: 0, boost: 0 };
    g.peekedBy[i] = {};
  });
  startRound(g);
  return g;
}

export function activePlayers(g) {
  return g.players.filter((p) => !p.out);
}

export function emit(g, ev) {
  g.events.push(ev);
}

function nextAlive(g, from) {
  const n = g.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (!g.players[i].out) return i;
  }
  return from;
}

function aliveCount(g) {
  return g.players.filter((p) => !p.out).length;
}

function roundsLeft(g) {
  return g.roundsLimit > 0 ? g.roundsLimit - g.round : Infinity;
}

export function startRound(g) {
  g.round += 1;
  if (g.round > 1) g.dealer = nextAlive(g, g.dealer);
  // 무제한 모드에서 5판마다 앤티가 2배로 오른다 (5라운드 승부에서는 그대로)
  g.ante = Math.min((g.baseAnte || g.ante) * Math.pow(2, Math.floor((g.round - 1) / 5)), (g.baseAnte || g.ante) * 8);
  g.deck = makeDeck();
  g.pot = 0;
  g.currentBet = 0;
  g.raises = 0;
  g.phase = 'betting';
  g.result = null;
  g.players.forEach((p) => {
    p.bet = 0;
    p.cards = [];
    p.folded = p.out;
    p.allIn = false;
    p.acted = false;
    p.hand = null;
    p.revealed = false;
    g.chanceUsed[p.seat] = { peek: 0, swap: 0, boost: 0 };
    g.peekedBy[p.seat] = {};
  });
  const live = activePlayers(g);
  // 한 장씩 돌려 각자 '공개 카드'와 '히든 카드'를 받는다.
  for (let k = 0; k < 2; k++) {
    for (const p of live) p.cards.push(g.deck.pop());
  }
  // 앤티
  for (const p of live) {
    const a = Math.min(g.ante, p.chips);
    p.chips -= a;
    p.bet += a;
    g.pot += a;
    if (p.chips <= 0) p.allIn = true;
  }
  g.currentBet = Math.max(...live.map((p) => p.bet));
  live.forEach((p) => {
    p.hand = evaluate(p.cards);
  });
  g.turn = nextAlive(g, g.dealer);
  emit(g, { type: 'roundStart', round: g.round });
  emit(g, { type: 'subtitle', text: '20장 중 2장! 한 장은 공개, 한 장은 나만 본다' });

  // 아무도 베팅할 수 없으면(전원 올인) 바로 쇼다운
  const canAct = g.players.some((p) => !p.out && !p.folded && !p.allIn);
  if (!canAct) {
    showdown(g);
  }
}

export function current(g) {
  return g.players[g.turn];
}

export function toCall(g, p) {
  return Math.max(0, g.currentBet - p.bet);
}

export function legalActions(g) {
  const p = current(g);
  if (!p || g.phase !== 'betting' || p.folded || p.out) return [];
  const need = toCall(g, p);
  const res = [];
  if (need <= 0) res.push({ type: 'check', label: '체크' });
  else if (need < p.chips) res.push({ type: 'call', label: `콜 ${fmt(need)}`, amount: need });
  else res.push({ type: 'call', label: `콜 (올인 ${fmt(p.chips)})`, amount: p.chips, allInCall: true });

  if (g.raises < 3 && p.chips > need) {
    const halfTarget = g.currentBet + Math.ceil(g.currentBet / 2);
    const halfCost = halfTarget - p.bet;
    const dblTarget = g.currentBet * 2;
    const dblCost = dblTarget - p.bet;
    if (halfCost > need && halfCost < p.chips) res.push({ type: 'half', label: `하프 ${fmt(halfCost)}`, amount: halfCost, target: halfTarget });
    if (dblCost > need && dblCost < p.chips) res.push({ type: 'double', label: `더블 ${fmt(dblCost)}`, amount: dblCost, target: dblTarget });
  }
  if (p.chips > 0) res.push({ type: 'allin', label: '올인!', amount: p.chips });
  res.push({ type: 'die', label: '다이' });
  return res;
}

const TAUNT = {
  allin: ['묻고 더블로 가!', '전 재산 걸었다', '받아라, 올인이다!'],
  raise: ['쫄리면 죽던가!', '여기서 접으면 반칙이야', '이 판은 내가 먹는다'],
  low: ['야 너 쫄았지?', '겁나냐? ㅋㅋ'],
  die: ['오늘은 여기까지', '이 판은 포기한다'],
  win: ['사쿠라네?!'],
};

export function applyAction(g, type, fromSeat = null) {
  const p = current(g);
  if (!p) return null;
  if (fromSeat != null && p.seat !== fromSeat) return null;
  const actions = legalActions(g);
  const legal = actions.find((a) => a.type === type);
  if (!legal) return null;

  let spent = 0;
  if (type === 'check') {
    p.acted = true;
    emit(g, { type: 'sfx', name: 'knock' });
    emit(g, { type: 'log', text: `${p.name} — 체크` });
  } else if (type === 'call') {
    spent = Math.min(legal.amount, p.chips);
    p.chips -= spent;
    p.bet += spent;
    if (p.chips <= 0) p.allIn = true;
    p.acted = true;
    emit(g, { type: 'sfx', name: 'chip' });
    emit(g, { type: 'log', text: `${p.name} — 콜 ${fmt(spent)}` });
  } else if (type === 'half' || type === 'double') {
    const target = legal.target;
    spent = Math.min(target - p.bet, p.chips);
    p.chips -= spent;
    p.bet += spent;
    if (p.chips <= 0) p.allIn = true;
    g.currentBet = Math.max(g.currentBet, p.bet);
    g.raises += 1;
    resetActed(g, p.seat);
    p.acted = true;
    emit(g, { type: 'sfx', name: 'raise' });
    emit(g, { type: 'log', text: `${p.name} — ${type === 'half' ? '하프' : '더블'} ${fmt(spent)}` });
    emit(g, { type: 'taunt', seat: p.seat, text: pick(TAUNT.raise) });
    if (type === 'double') emit(g, { type: 'subtitle', text: pick(['묻고 더블로 가!', '동작 그만, 밑장 빼기냐!']) });
  } else if (type === 'allin') {
    spent = p.chips;
    p.chips = 0;
    p.bet += spent;
    p.allIn = true;
    if (p.bet > g.currentBet) {
      g.currentBet = p.bet;
      g.raises += 1;
      resetActed(g, p.seat);
    }
    p.acted = true;
    emit(g, { type: 'sfx', name: 'allin' });
    emit(g, { type: 'log', text: `${p.name} — 올인 ${fmt(spent)}!` });
    emit(g, { type: 'subtitle', text: pick(['묻고 더블로 가!', '올인! 전 재산이다', '여기서 끝을 보자']) });
    emit(g, { type: 'taunt', seat: p.seat, text: pick(TAUNT.allin) });
  } else if (type === 'die') {
    p.folded = true;
    p.acted = true;
    emit(g, { type: 'sfx', name: 'fold' });
    emit(g, { type: 'log', text: `${p.name} — 다이` });
  }
  g.pot += spent;
  if (p.chips < 0) p.chips = 0;

  const next = findNext(g);
  if (next === -1) {
    g.phase = 'showdown';
  } else {
    g.turn = next;
  }
  return { spent };
}

function resetActed(g, exceptSeat) {
  g.players.forEach((p) => {
    if (p.seat !== exceptSeat && !p.folded && !p.out && !p.allIn) p.acted = false;
  });
}

function findNext(g) {
  const n = g.players.length;
  for (let step = 1; step <= n; step++) {
    const i = (g.turn + step) % n;
    const p = g.players[i];
    if (p.out || p.folded || p.allIn) continue;
    if (!p.acted || p.bet < g.currentBet) return i;
  }
  return -1;
}

/** 쇼다운 결과 확정. result 를 g.result 에 넣고 칩을 분배한다. */
export function showdown(g) {
  const live = g.players.filter((p) => !p.out && !p.folded);
  live.forEach((p) => {
    p.hand = evaluate(p.cards);
    p.revealed = true;
  });
  let winners = [];
  if (live.length === 1) {
    winners = [live[0]];
  } else if (live.length > 1) {
    let bestHand = live[0].hand;
    for (let i = 1; i < live.length; i++) {
      if (beats(live[i].hand, bestHand) > 0) bestHand = live[i].hand;
    }
    winners = live.filter((p) => beats(p.hand, bestHand) === 0);
  }
  const pot = g.pot;
  const share = winners.length ? Math.floor(pot / winners.length) : 0;
  let remainder = pot - share * winners.length;
  winners.forEach((w, i) => {
    const add = share + (i < remainder ? 1 : 0);
    w.chips += add;
  });
  g.pot = 0;
  g.phase = 'showdown';
  g.result = {
    pot,
    winners: winners.map((w) => w.seat),
    entries: live.map((p) => ({
      seat: p.seat,
      name: p.name,
      cards: p.cards.map((c) => ({ n: c.n, s: c.s })),
      hand: p.hand.name,
      short: p.hand.short,
      sum: p.hand.sum,
      ddang: p.hand.ddang,
      desc: p.hand.desc,
      won: winners.includes(p) ? share : 0,
    })),
    folded: g.players.filter((p) => !p.out && p.folded).map((p) => p.seat),
    round: g.round,
    roundsLimit: g.roundsLimit,
  };
  const names = winners.map((w) => w.name).join(', ');
  emit(g, { type: 'sfx', name: 'win' });
  if (winners.length > 1) emit(g, { type: 'subtitle', text: '동점! 판돈을 나눠 갖는다' });
  else emit(g, { type: 'subtitle', text: `${names} 승리!` });
  if (winners.length === 1 && winners[0].hand.ddang) {
    emit(g, { type: 'subtitle', text: '더블! 사쿠라네?!' });
  }
  emit(g, { type: 'log', text: `판돈 ${fmt(pot)} → ${names}` });

  // 파산 처리
  g.players.forEach((p) => {
    if (!p.out && p.chips <= 0) {
      p.out = true;
      emit(g, { type: 'log', text: `${p.name} 파산!` });
      emit(g, { type: 'subtitle', text: `${p.name} 파산!` });
    }
  });

  endCheck(g);
  return g.result;
}

function humanBusted(g) {
  return g.mode === 'ai' && g.players.some((p) => p.kind === 'human' && p.out);
}

/** 라운드 종료 후 매치를 끝낼지 판단한다. */
function endCheck(g) {
  // 혼자 하기에서 내가 파산하면 곧바로 최종 정산으로 넘어간다 (AI끼리 도는 판 방지)
  const needStop = humanBusted(g) || aliveCount(g) <= 1 || (g.roundsLimit > 0 && g.round >= g.roundsLimit);
  if (needStop) finalizeMatch(g);
}

export function finalizeMatch(g) {
  if (g.phase === 'matchover') return g.finalRanking;
  g.phase = 'matchover';
  const rows = g.players.map((p) => ({
    seat: p.seat,
    name: p.name,
    chips: p.chips,
    debt: p.debt || 0,
    net: p.chips - (p.debt || 0),
    startChips: p.startChips,
    delta: p.chips - (p.debt || 0) - p.startChips,
    out: p.out,
    loans: p.loans || 0,
  }));
  rows.sort((a, b) => b.net - a.net || b.chips - a.chips);
  rows.forEach((r, i) => {
    r.rank = i + 1;
    r.debtBust = r.net < 0;
  });
  g.finalRanking = rows;
  g.matchWinner = rows.length ? rows[0].seat : null;
  const champ = rows[0];
  if (champ) {
    emit(g, { type: 'subtitle', text: `${champ.name} 최종 우승!` });
    emit(g, { type: 'log', text: `최종 순칩 1위 ${champ.name} (${fmt(champ.net)})` });
  }
  const busted = rows.find((r) => r.debtBust);
  if (busted) {
    emit(g, { type: 'subtitle', text: `${busted.name} 빚더미 탈락…` });
    emit(g, { type: 'log', text: `${busted.name} 빚더미 탈락 (${fmt(busted.net)})` });
  }
  return g.finalRanking;
}

export function nextRound(g) {
  if (g.phase === 'matchover') return;
  if (humanBusted(g) || aliveCount(g) <= 1 || (g.roundsLimit > 0 && g.round >= g.roundsLimit)) {
    finalizeMatch(g);
    return;
  }
  startRound(g);
}

/** 긴급 대출 — 칩을 빌리고 원금+이자를 빚으로 기록한다. */
export function takeLoan(g, seat) {
  const p = g.players[seat];
  if (!p) return { ok: false, reason: '없는 자리예요' };
  if (p.out) return { ok: false, reason: '이미 파산했어요' };
  if (g.phase !== 'betting') return { ok: false, reason: '베팅 중에만 대출할 수 있어요' };
  if ((p.loans || 0) >= MAX_LOANS) return { ok: false, reason: `대출은 게임당 ${MAX_LOANS}회까지예요` };
  const plan = loanPlan(g.tableId);
  p.chips += plan.amount;
  p.debt = (p.debt || 0) + plan.repay;
  p.loans = (p.loans || 0) + 1;
  if (p.allIn && p.chips > 0) {
    p.allIn = false;
    p.acted = false;
  }
  emit(g, { type: 'sfx', name: 'chip' });
  emit(g, { type: 'log', text: `${p.name} — 긴급 대출 ${fmt(plan.amount)} (상환 ${fmt(plan.repay)})` });
  emit(g, { type: 'subtitle', text: `협회 긴급 대출 발동! 이자는 30%다…` });
  return { ok: true, ...plan };
}

/** 중도 상환 — 빚 전액을 칩으로 갚는다. */
export function repayLoan(g, seat) {
  const p = g.players[seat];
  if (!p) return { ok: false, reason: '없는 자리예요' };
  if (!p.debt) return { ok: false, reason: '갚을 빚이 없어요' };
  if (p.chips < p.debt) return { ok: false, reason: '칩이 부족해요' };
  const paid = p.debt;
  p.chips -= paid;
  p.debt = 0;
  emit(g, { type: 'sfx', name: 'chip' });
  emit(g, { type: 'log', text: `${p.name} — 빚 상환 ${fmt(paid)}` });
  emit(g, { type: 'subtitle', text: '빚을 갚았다! 이제 깨끗한 타짜' });
  return { ok: true, paid };
}

/** 찬스 사용 */
export function useChance(g, seat, kind, targetSeat = null) {
  const p = g.players[seat];
  if (!p || p.out || p.folded) return { ok: false, reason: '지금은 쓸 수 없어요' };
  if (g.phase !== 'betting') return { ok: false, reason: '베팅 중에만 쓸 수 있어요' };
  if ((g.chanceUsed[seat]?.[kind] || 0) >= 1) return { ok: false, reason: '이미 사용했어요' };

  if (kind === 'peek') {
    const targets = g.players.filter((q) => q.seat !== seat && !q.out && !q.folded);
    if (!targets.length) return { ok: false, reason: '엿볼 상대가 없어요' };
    const t = targetSeat != null ? g.players[targetSeat] : targets[Math.floor(Math.random() * targets.length)];
    if (!t || t.out || t.folded) return { ok: false, reason: '엿볼 상대가 없어요' };
    g.peekedBy[seat][t.seat] = true;
    g.chanceUsed[seat].peek = 1;
    emit(g, { type: 'sfx', name: 'peek' });
    emit(g, { type: 'log', text: `${p.name} — 엿보기` });
    emit(g, { type: 'subtitle', text: '슬쩍 엿봤다…!' });
    return { ok: true, target: t.seat, card: t.cards[1] };
  }
  if (kind === 'swap') {
    if (!g.deck.length) return { ok: false, reason: '바꿀 패가 없어요' };
    const old = p.cards[1];
    const fresh = g.deck.pop();
    p.cards[1] = fresh;
    g.deck.unshift(old);
    p.hand = evaluate(p.cards);
    g.chanceUsed[seat].swap = 1;
    emit(g, { type: 'sfx', name: 'peek' });
    emit(g, { type: 'log', text: `${p.name} — 밑장 빼기` });
    emit(g, { type: 'subtitle', text: '동작 그만, 밑장 빼기냐!' });
    return { ok: true, card: fresh };
  }
  if (kind === 'boost') {
    const before = g.pot;
    g.pot = Math.floor(g.pot * 2);
    g.chanceUsed[seat].boost = 1;
    emit(g, { type: 'sfx', name: 'boost' });
    emit(g, { type: 'log', text: `${p.name} — 판돈 2배 (${fmt(before)} → ${fmt(g.pot)})` });
    emit(g, { type: 'subtitle', text: '판돈 2배! 이 판은 크다' });
    return { ok: true, pot: g.pot };
  }
  return { ok: false };
}

export function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function roundsLeftOf(g) {
  return roundsLeft(g);
}

/** 네트워크/뷰 전달용 스냅샷. viewerSeat 기준으로 숨은 패를 가린다. */
export function publicView(g, viewerSeat) {
  const showAll = g.phase === 'showdown' || g.phase === 'matchover';
  return {
    id: g.id,
    mode: g.mode,
    tableId: g.tableId,
    ante: g.ante,
    round: g.round,
    roundsLimit: g.roundsLimit,
    dealer: g.dealer,
    turn: g.turn,
    phase: g.phase,
    pot: g.pot,
    currentBet: g.currentBet,
    raises: g.raises,
    result: g.result,
    matchWinner: g.matchWinner,
    finalRanking: g.finalRanking,
    players: g.players.map((p) => {
      const mine = p.seat === viewerSeat;
      return {
        seat: p.seat,
        name: p.name,
        kind: p.kind,
        persona: p.persona,
        chips: p.chips,
        bet: p.bet,
        folded: p.folded,
        allIn: p.allIn,
        out: p.out,
        connected: p.connected,
        debt: p.debt || 0,
        loans: p.loans || 0,
        handName: showAll && !p.folded ? p.hand?.name : null,
        cards: p.cards.map((c, i) => {
          const open = i === 0;
          const peeked = g.peekedBy[viewerSeat]?.[p.seat];
          if (open || showAll || mine || peeked) return { id: c.id, n: c.n, s: c.s, open, known: true };
          return { id: c.id, n: null, s: null, open: false, known: false };
        }),
      };
    }),
  };
}
