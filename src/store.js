import { createClient } from '@supabase/supabase-js';
import { CHANCES, SKINS, rankOf } from './game/engine.js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://cwiftbtyfndnthzuutrx.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_TwZiTBYvuDmZZSRXDU_IoQ_ih9zs7bw';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

const KEY = 'tazzapick:v1';

export const DEFAULT_PROFILE = {
  nickname: '타짜',
  chips: 1500,
  peak: 1500,
  wins: 0,
  losses: 0,
  streak: 0,
  bestStreak: 0,
  roundsPlayed: 0,
  chance: { peek: 1, swap: 1, boost: 1 },
  skins: { table: 'green', cards: 'classic' },
  owned: { table: ['green'], cards: ['classic'] },
  unlockedTables: ['alley'],
  debt: 0,
  loans: 0,
  updatedAt: 0,
};

export const LOBBY_LOAN = { amount: 500, repay: 650, max: 3 };

export function normalizeProfile(p) {
  const base = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
  if (!p || typeof p !== 'object') return base;
  const out = { ...base, ...p };
  out.chance = { ...base.chance, ...(p.chance || {}) };
  out.skins = { ...base.skins, ...(p.skins || {}) };
  out.owned = {
    table: Array.from(new Set([...(p.owned?.table || []), 'green'])),
    cards: Array.from(new Set([...(p.owned?.cards || []), 'classic'])),
  };
  out.unlockedTables = Array.from(new Set([...(p.unlockedTables || []), 'alley']));
  out.chips = Math.max(0, Math.floor(out.chips || 0));
  out.peak = Math.max(out.chips, Math.floor(out.peak || 0));
  out.debt = Math.max(0, Math.floor(Number(out.debt) || 0));
  out.loans = Math.max(0, Math.floor(Number(out.loans) || 0));
  return out;
}

/** 로비 긴급 대출 — 칩 500을 빌리고 650을 갚는다. */
export function loanProfile(profile) {
  if ((profile.loans || 0) >= LOBBY_LOAN.max) {
    return { ok: false, reason: `로비 대출은 ${LOBBY_LOAN.max}회까지예요` };
  }
  const next = normalizeProfile({
    ...profile,
    chips: profile.chips + LOBBY_LOAN.amount,
    peak: Math.max(profile.peak, profile.chips + LOBBY_LOAN.amount),
    debt: (profile.debt || 0) + LOBBY_LOAN.repay,
    loans: (profile.loans || 0) + 1,
  });
  return { ok: true, profile: next, msg: `긴급 대출 +${LOBBY_LOAN.amount}칩 · 상환 ${LOBBY_LOAN.repay}칩` };
}

/** 로비 빚 상환 */
export function repayProfileLoan(profile) {
  if (!profile.debt) return { ok: false, reason: '갚을 빚이 없어요' };
  if (profile.chips < profile.debt) return { ok: false, reason: '칩이 부족해요' };
  const next = normalizeProfile({ ...profile, chips: profile.chips - profile.debt, debt: 0 });
  return { ok: true, profile: next, msg: '빚을 모두 갚았어요' };
}

export function loadProfile() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return normalizeProfile(null);
    return normalizeProfile(JSON.parse(raw));
  } catch (e) {
    return normalizeProfile(null);
  }
}

let saveTimer = null;
export function saveProfile(profile, { cloud = true } = {}) {
  const next = { ...profile, updatedAt: Date.now() };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch (e) {}
  if (cloud) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      pushCloud(next).catch(() => {});
    }, 1200);
  }
  return next;
}

export async function pushCloud(profile) {
  const { data } = await supabase.auth.getSession();
  if (!data?.session?.user) return { ok: false, reason: 'guest' };
  const payload = { tazzapick: profile };
  const { error } = await supabase.auth.updateUser({ data: payload });
  if (error) return { ok: false, reason: error.message };
  return { ok: true };
}

export async function pullCloud() {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) return null;
  return data.user.user_metadata?.tazzapick || null;
}

export function applyRanks(profile) {
  const rank = rankOf(profile.peak);
  const tables = ['alley'];
  if (profile.peak >= 5000) tables.push('vip');
  if (profile.peak >= 10000) tables.push('final');
  return { rank, tables };
}

export function addChips(profile, delta) {
  const chips = Math.max(0, profile.chips + delta);
  return normalizeProfile({ ...profile, chips, peak: Math.max(profile.peak, chips) });
}

export function buyItem(profile, kind, key) {
  if (kind === 'chance') {
    const c = CHANCES[key];
    if (!c) return { ok: false, reason: '없는 상품' };
    if (profile.chips < c.price) return { ok: false, reason: '칩이 부족해요' };
    const next = normalizeProfile({ ...profile, chips: profile.chips - c.price, chance: { ...profile.chance, [key]: (profile.chance[key] || 0) + 1 } });
    return { ok: true, profile: next, msg: `${c.name} 1장 구매 완료` };
  }
  if (kind === 'table' || kind === 'cards') {
    const list = SKINS[kind];
    const item = list.find((x) => x.key === key);
    if (!item) return { ok: false, reason: '없는 상품' };
    if (profile.owned[kind].includes(key)) {
      const next = normalizeProfile({ ...profile, skins: { ...profile.skins, [kind]: key } });
      return { ok: true, profile: next, msg: `${item.name} 장착 완료` };
    }
    if (profile.chips < item.price) return { ok: false, reason: '칩이 부족해요' };
    const next = normalizeProfile({
      ...profile,
      chips: profile.chips - item.price,
      skins: { ...profile.skins, [kind]: key },
      owned: { ...profile.owned, [kind]: [...profile.owned[kind], key] },
    });
    return { ok: true, profile: next, msg: `${item.name} 해금 완료` };
  }
  return { ok: false, reason: '알 수 없는 상품' };
}

export function authErrorMessage(message) {
  const t = (message || '').toLowerCase();
  if (t.includes('invalid login credentials')) return '이메일 또는 비밀번호가 올바르지 않아요.';
  if (t.includes('user already registered')) return '이미 가입된 이메일이에요. 로그인해 주세요.';
  if (t.includes('password should be at least')) return '비밀번호는 6자 이상이어야 해요.';
  if (t.includes('unable to validate email')) return '이메일 형식을 확인해 주세요.';
  if (t.includes('rate limit')) return '요청이 너무 많아요. 잠시 후 다시 시도해 주세요.';
  return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
}
