/* ===================================================================
 * 서울 점령전 — save.js: 저장본 형식 검증·구버전 정규화
 * localStorage의 JSON은 파싱 성공만으로 신뢰하지 않는다. app.js 앞에 로드한다.
 * =================================================================== */
'use strict';

function savePlainObject(v) {
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
}
function saveFinite(v, fallback = 0, min = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(min, n) : fallback;
}
function savePos(v) {
  if (!Array.isArray(v) || v.length < 2) return null;
  const lng = Number(v[0]), lat = Number(v[1]);
  return Number.isFinite(lng) && Number.isFinite(lat)
    && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : null;
}

/** 유효하지 않거나 미래 버전이면 null. v가 없는 옛 저장본은 v1 기본값으로 승계한다. */
function normalizeGameSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.v != null && raw.v !== 1) return null;
  const addr = savePlainObject(raw.addr), c = savePlainObject(raw.char);
  const pos = savePos(addr.pos);
  const rankIdx = Number(c.rankIdx);
  if (!pos || typeof addr.name !== 'string' || !addr.name.trim()) return null;
  if (!KINGDOMS[raw.kingdom] || raw.kingdom === 'neutral') return null;
  if (!TYPES[c.type] || TYPES[c.type].npc) return null;
  if (!Number.isInteger(rankIdx) || rankIdx < 0 || rankIdx >= RANKS.length) return null;
  const baseMax = Number(c.baseMax), troops = Number(c.troops);
  if (!Number.isFinite(baseMax) || baseMax <= 0 || !Number.isFinite(troops) || troops < 0) return null;

  return {
    ...raw,
    v: 1,
    ts: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : 0,
    addr: { name: addr.name.trim().slice(0, 80), pos },
    kingdom: raw.kingdom,
    homeland: !!raw.homeland,
    char: {
      ...c,
      type: c.type,
      rankIdx,
      rank: typeof c.rank === 'string' && c.rank ? c.rank : RANKS[rankIdx].name,
      elite: !!c.elite,
      mounted: !!c.mounted,
      baseMax,
      troops,
      injured: saveFinite(c.injured),
      permaLost: saveFinite(c.permaLost),
      research: savePlainObject(c.research),
      researchPending: savePlainObject(c.researchPending),
    },
    gold: saveFinite(raw.gold),
    weaponTier: Math.max(1, Math.floor(saveFinite(raw.weaponTier, 1, 1))),
    ginseng: saveFinite(raw.ginseng),
    jerky: saveFinite(raw.jerky),
    bag: savePlainObject(raw.bag),
    potionOn: savePlainObject(raw.potionOn),
    itemBag: savePlainObject(raw.itemBag),
    quickBar: Array.isArray(raw.quickBar) ? raw.quickBar : undefined,
    recruitStack: saveFinite(raw.recruitStack),
    recruitPct: saveFinite(raw.recruitPct),
    buck: saveFinite(raw.buck),
    tacticsBonus: saveFinite(raw.tacticsBonus),
    formationBonus: saveFinite(raw.formationBonus),
    academy: savePlainObject(raw.academy),
    wins: Math.round(saveFinite(raw.wins) * 100) / 100,
    fog: Array.isArray(raw.fog) ? raw.fog.filter(n => typeof n === 'string') : undefined,
  };
}
