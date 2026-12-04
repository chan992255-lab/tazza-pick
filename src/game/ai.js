import { legalActions, toCall, current, pick } from './engine.js';
import { evaluate, winChance } from './runman.js';

export const PERSONAS = {
  grasshopper: {
    key: 'grasshopper',
    name: '메뚜기 꾼',
    tag: '신중한 계산파',
    emoji: '🦗',
    color: '#7fd3a0',
    aggr: 0.22,
    bluff: 0.06,
    lines: {
      win: ['계산대로 됐군.', '이 정도면 충분해.'],
      raise: ['음… 한 번 올려볼까.', '합이 좋아서 말이지.'],
      allin: ['여기서 전부 걸겠네.', '계산 끝났어. 올인.'],
      die: ['아쉽지만 접지.', '이 판은 넘기겠네.'],
      peek: ['잠깐만… 패 좀 보자고.'],
      idle: ['차분하게 가자고.', '급할수록 돌아가야 해.'],
      loan: ['협회 돈 좀 빌리지.', '이자는 갚으면 되지.'],
    },
  },
  tiger: {
    key: 'tiger',
    name: '호랑이 꾼',
    tag: '올인 승부사',
    emoji: '🐯',
    color: '#ff9f5a',
    aggr: 0.82,
    bluff: 0.28,
    lines: {
      win: ['타짜는 한 방이야!', '하하하, 내가 먹었다!'],
      raise: ['판을 키워보자!', '쫄리면 죽던가!'],
      allin: ['올인이다! 다 걸어!', '묻고 더블로 가!'],
      die: ['이 판은 봐준다.', '운이 없군.'],
      peek: ['너 패 좀 보자!'],
      idle: ['덤벼라!', '오늘 판은 내 거다!'],
      loan: ['돈이 없으면 빌리면 되지!', '사채 좀 써보자!'],
    },
  },
  giraffe: {
    key: 'giraffe',
    name: '기린 꾼',
    tag: '허세 블러퍼',
    emoji: '🦒',
    color: '#c9a2ff',
    aggr: 0.52,
    bluff: 0.55,
    lines: {
      win: ['목이 길어서 다 보여.', '사쿠라네?!'],
      raise: ['야 너 쫄았지? ㅋㅋ', '이걸 받아? 배짱 좋은데?'],
      allin: ['전 재산 걸었다!', '동작 그만, 밑장 빼기냐!'],
      die: ['흥, 오늘은 여기까지.', '다음 판은 다르다?'],
      peek: ['슬쩍~ 엿보기다.'],
      idle: ['어이, 긴장돼?', '너 표정이 다 보여.'],
      loan: ['빌려서라도 끝을 본다!', '이번 판에 다 갚을 거야.'],
    },
  },
};

function chooseBy(actions, type) {
  return actions.find((a) => a.type === type) || null;
}

/** AI가 이번 턴에 할 행동을 고른다. 상대 공개 카드로 승산을 계산한다. */
export function aiDecide(g) {
  const p = current(g);
  const persona = PERSONAS[p.persona] || PERSONAS.grasshopper;
  const acts = legalActions(g);
  if (!acts.length) return null;
  const hand = p.hand || evaluate(p.cards);
  const opponents = g.players
    .filter((q) => q.seat !== p.seat && !q.folded && !q.out)
    .map((q) => ({ open: q.cards[0]?.n }));
  const w = winChance(hand, opponents, p.cards);
  const need = toCall(g, p);
  const ante = g.ante;
  const pot = Math.max(1, g.pot);
  const pressure = need / pot;
  const aggr = persona.aggr;
  const bluff = persona.bluff;
  const r = Math.random();

  // 아주 강한 패 (더블 또는 높은 합)
  if (w >= 0.7) {
    if (chooseBy(acts, 'allin') && aggr > 0.6 && r < 0.38) return { type: 'allin', taunt: pick(persona.lines.allin) };
    if (chooseBy(acts, 'double') && r < 0.4 + aggr * 0.45) return { type: 'double', taunt: pick(persona.lines.raise) };
    if (chooseBy(acts, 'half') && r < 0.8) return { type: 'half', taunt: pick(persona.lines.raise) };
    return { type: need > 0 ? 'call' : 'check', taunt: null };
  }

  // 중간 패
  if (w >= 0.45) {
    if (need === 0) {
      if (r < 0.2 + aggr * 0.3 && chooseBy(acts, 'half')) return { type: 'half', taunt: pick(persona.lines.raise) };
      return { type: 'check' };
    }
    if (need <= ante * 2 || pressure < 0.3) {
      if (r < 0.12 + bluff * 0.25 && chooseBy(acts, 'double')) return { type: 'double', taunt: pick(persona.lines.raise) };
      return { type: 'call' };
    }
    if (r < bluff * 0.5 && chooseBy(acts, 'half')) return { type: 'half', taunt: pick(persona.lines.raise) };
    if (r < 0.55) return { type: 'die', taunt: pick(persona.lines.die) };
    return { type: 'call' };
  }

  // 약한 패
  if (need === 0) {
    if (r < bluff * 0.45 && chooseBy(acts, 'half')) return { type: 'half', taunt: pick(persona.lines.raise) };
    return { type: 'check' };
  }
  if (need <= ante * 0.8) return { type: 'call' };
  if (r < bluff * 0.55 && chooseBy(acts, 'half')) return { type: 'half', taunt: pick(persona.lines.raise) };
  if (r < 0.9) return { type: 'die', taunt: pick(persona.lines.die) };
  return { type: 'call' };
}

/** AI가 찬스를 쓸지 결정 */
export function aiChance(g) {
  const p = current(g);
  const persona = PERSONAS[p.persona] || PERSONAS.grasshopper;
  const used = g.chanceUsed[p.seat] || {};
  const hand = p.hand || evaluate(p.cards);
  const r = Math.random();
  if (r > 0.16) return null;
  // 약한 패면 밑장, 애매하면 엿보기
  if (!hand.ddang && hand.sum < 10 && !used.swap && r < 0.08) return { kind: 'swap', taunt: pick(persona.lines.peek) };
  if (!used.peek && r < 0.12) return { kind: 'peek', taunt: pick(persona.lines.peek) };
  return null;
}

/** AI가 대출을 고려한다. 칩이 마르면 협회 돈을 쓴다. */
export function aiLoan(g) {
  const p = current(g);
  const persona = PERSONAS[p.persona] || PERSONAS.grasshopper;
  if (!p || (p.loans || 0) >= 2) return null;
  if (p.chips > g.ante * 2) return null;
  if (Math.random() > 0.35 + persona.aggr * 0.2) return null;
  return { taunt: pick(persona.lines.loan) };
}
