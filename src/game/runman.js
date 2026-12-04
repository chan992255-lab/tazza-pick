// 런닝맨 타짜 — 1~10 숫자 카드 두 장씩, 총 20장.
// 한 장은 모두에게 공개, 한 장은 자기만 본다. 두 장의 합이 높으면 승리, 같은 숫자 두 장은 더블(땡)로 최강.
export const DECK_SIZE = 20;
export const MAX_N = 10;

export function makeDeck() {
  const deck = [];
  for (let n = 1; n <= MAX_N; n++) {
    for (let s = 0; s < 2; s++) deck.push({ id: `${n}-${s}`, n, s });
  }
  return shuffle(deck);
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const EMPTY = { key: 'none', name: '—', short: '—', score: -1, sum: 0, open: 0, hidden: 0, ddang: false, desc: '' };

/**
 * 두 장의 패를 평가한다. cards[0] = 공개 카드, cards[1] = 히든 카드.
 * 반환: { key, name, short, score, sum, open, hidden, ddang, desc }
 * score: 더블이면 100+n, 아니면 두 수의 합(3~19). 점수가 클수록 강하다.
 */
export function evaluate(cards) {
  if (!cards || cards.length < 2) return { ...EMPTY };
  const open = cards[0]?.n;
  const hidden = cards[1]?.n;
  if (open == null || hidden == null) return { ...EMPTY };
  if (open === hidden) {
    return {
      key: `ddang${open}`,
      name: `${open} 더블(땡)!`,
      short: `${open} 더블`,
      score: 100 + open,
      sum: open + hidden,
      open,
      hidden,
      ddang: true,
      desc: '같은 숫자 2장 — 최강',
    };
  }
  const sum = open + hidden;
  return {
    key: `sum${sum}`,
    name: `합 ${sum}`,
    short: `합 ${sum}`,
    score: sum,
    sum,
    open,
    hidden,
    ddang: false,
    desc: `공개 ${open} + 히든 ${hidden}`,
  };
}

/**
 * a가 b를 이기면 1, 지면 -1, 비기면 0.
 * 더블 > 합. 합이 같으면 공개 카드가 높은 쪽 승리, 공개 카드까지 같으면 무승부.
 */
export function beats(a, b) {
  if (!a || !b) return 0;
  if (a.score < 0 || b.score < 0) return 0;
  if (a.ddang !== b.ddang) return a.ddang ? 1 : -1;
  if (a.sum !== b.sum) return a.sum > b.sum ? 1 : -1;
  if (a.open !== b.open) return a.open > b.open ? 1 : -1;
  return 0;
}

/** 내 패가 이길 확률 추정 (0~1). 상대 공개 카드와 남은 덱 분포를 사용한다. */
export function winChance(hand, opponents = [], myCards = []) {
  if (!hand || hand.score < 0) return 0.5;
  const counts = {};
  for (let n = 1; n <= MAX_N; n++) counts[n] = 2;
  const take = (n) => {
    if (n >= 1 && n <= MAX_N) counts[n] = Math.max(0, counts[n] - 1);
  };
  (myCards || []).forEach((c) => take(c?.n));
  const live = opponents.filter((o) => o && o.open != null).map((o) => {
    take(o.open);
    return o;
  });
  if (!live.length) return 1;
  let chance = 1;
  for (const opp of live) {
    let total = 0;
    let beat = 0;
    let tie = 0;
    for (let v = 1; v <= MAX_N; v++) {
      const c = counts[v];
      if (!c) continue;
      total += c;
      const r = beats(evaluate([{ n: opp.open }, { n: v }]), hand);
      if (r > 0) beat += c;
      else if (r === 0) tie += c;
    }
    if (!total) {
      chance *= 0.5;
      continue;
    }
    chance *= Math.max(0, 1 - (beat + tie * 0.35) / total);
  }
  return Math.max(0.02, Math.min(0.99, chance));
}
