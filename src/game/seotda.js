// 섯다(Seotda) card rules — 1~10 화투 숫자패 2장씩, 총 20장
export const MONTHS = ['', '송학', '매화', '벚꽃', '흑싸리', '난초', '모란', '홍싸리', '공산', '국화', '단풍'];

export function makeDeck() {
  const deck = [];
  for (let n = 1; n <= 10; n++) {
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

const DDANG_NAME = { 10: '장땡', 9: '구땡', 8: '팔땡', 7: '칠땡', 6: '육땡', 5: '오땡', 4: '사땡', 3: '삼땡', 2: '이땡', 1: '일땡' };

/**
 * 두 장의 패를 평가한다.
 * 반환: { key, name, score, desc, ddang, gwang }
 */
export function evaluate(cards) {
  if (!cards || cards.length < 2) return { key: 'none', name: '—', score: -1, desc: '', ddang: false, gwang: false };
  const x = cards[0].n;
  const y = cards[1].n;
  const lo = Math.min(x, y);
  const hi = Math.max(x, y);

  // 광땡
  if (lo === 3 && hi === 8) return { key: 'gwang38', name: '삼팔광땡', score: 3013, desc: '광땡 중 최강', ddang: true, gwang: true };
  if (lo === 1 && hi === 8) return { key: 'gwang18', name: '일팔광땡', score: 3012, desc: '광땡', ddang: true, gwang: true };
  if (lo === 1 && hi === 3) return { key: 'gwang13', name: '일삼광땡', score: 3011, desc: '광땡', ddang: true, gwang: true };

  // 땡
  if (x === y) {
    return {
      key: `ddang${x}`,
      name: DDANG_NAME[x],
      score: 2000 + x,
      desc: '같은 숫자 두 장',
      ddang: true,
      gwang: false,
    };
  }

  // 특수 족보
  if (lo === 1 && hi === 2) return { key: 'alli', name: '알리', score: 1900, desc: '1·2 — 땡 아래 최강', ddang: false, gwang: false };
  if (lo === 1 && hi === 4) return { key: 'doksa', name: '독사', score: 1850, desc: '1·4', ddang: false, gwang: false };
  if (lo === 1 && hi === 9) return { key: 'guping', name: '구삥', score: 1800, desc: '1·9', ddang: false, gwang: false };
  if (lo === 1 && hi === 10) return { key: 'jangping', name: '장삥', score: 1750, desc: '1·10', ddang: false, gwang: false };
  if (lo === 4 && hi === 10) return { key: 'jangsa', name: '장사', score: 1700, desc: '4·10', ddang: false, gwang: false };
  if (lo === 4 && hi === 6) return { key: 'seryuk', name: '세륙', score: 1650, desc: '4·6', ddang: false, gwang: false };

  // 역전 족보
  if (lo === 3 && hi === 7) {
    return { key: 'ddangjabi', name: '땡잡이', score: 137, desc: '땡을 잡는다! (광땡·일반패에는 패배)', ddang: false, gwang: false };
  }
  if (lo === 4 && hi === 7) {
    return { key: 'amhaeng', name: '암행어사', score: 147, desc: '광땡(삼팔 제외)·땡잡이를 잡는다', ddang: false, gwang: false };
  }

  const sum = x + y;
  const kkeut = sum % 10;
  if (kkeut === 0) return { key: 'mangtong', name: '망통', score: 0, desc: `${x}·${y} — 0끗`, ddang: false, gwang: false };
  const names = { 9: '갑오', 8: '여덟끗', 7: '일곱끗', 6: '여섯끗', 5: '다섯끗', 4: '네끗', 3: '세끗', 2: '두끗', 1: '한끗' };
  return {
    key: `kkeut${kkeut}`,
    name: kkeut === 9 ? '갑오' : names[kkeut],
    score: kkeut * 10,
    desc: `${sum % 10}끗`,
    ddang: false,
    gwang: false,
  };
}

/** a가 b를 이기면 1, 지면 -1, 비기면 0 */
export function beats(a, b) {
  if (!a || !b) return 0;
  if (a.key === b.key && a.score === b.score) return 0;
  if (a.key === 'amhaeng') {
    if (b.key === 'ddangjabi' || b.key === 'gwang13' || b.key === 'gwang18') return 1;
    return -1;
  }
  if (b.key === 'amhaeng') {
    if (a.key === 'ddangjabi' || a.key === 'gwang13' || a.key === 'gwang18') return -1;
    return 1;
  }
  if (a.key === 'ddangjabi') {
    if (b.ddang && !b.gwang) return 1;
    return -1;
  }
  if (b.key === 'ddangjabi') {
    if (a.ddang && !a.gwang) return -1;
    return 1;
  }
  if (a.score > b.score) return 1;
  if (a.score < b.score) return -1;
  return 0;
}

/** AI가 쓰는 0~1 패 강도 추정 (공개패 + 내 비공개패 기준) */
export function strength(hand) {
  if (!hand) return 0;
  if (hand.ddang || hand.gwang) return 1;
  if (hand.score >= 1650) return 0.92;
  if (hand.key === 'amhaeng') return 0.42;
  if (hand.key === 'ddangjabi') return 0.3;
  return Math.max(0.05, Math.min(0.85, hand.score / 120));
}
