/* 2026-08-25 — 키프레임 안에서 처음 참조되는 전투 그림을 공격 전에 받아 깜빡임을 막는다. */
'use strict';

const preheatKeep = [];

function preheatCollectCssUrls() {
  const urls = new Set();
  for (const sheet of document.styleSheets) {
    let rules;
    try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const rule of rules) {
      const matches = (rule.cssText || '').matchAll(/url\(['"]?((?:img\/(?:sheet|png)\/)[^'")?]+)/g);
      for (const match of matches) urls.add(match[1]);
    }
  }
  return [...urls];
}

function preheatMobAtkUrls() {
  const urls = [];
  for (const type of Object.values(MOB_TYPES)) {
    const sheet = type.sheet;
    if (!sheet || !sheet.fam) continue;
    for (const variant of (sheet.atk || [])) {
      const prefix = variant ? `${variant}_` : '';
      urls.push(`img/sheet/mob/${sheet.fam}/${prefix}${sheet.fam}_atk_sheet_A.png`);
    }
    for (const variant of (sheet.bossAtk || [])) {
      const prefix = variant ? `${variant}_` : '';
      urls.push(`img/sheet/mob/${sheet.fam}/boss_${prefix}${sheet.fam}_atk_sheet_A.png`);
    }
  }
  // 2026-08-25 — raid.js 가 강제하는 변종은 MOB_TYPES 목록에 없어 위 반복이 못 집는다.
  urls.push('img/sheet/mob/dokkaebi/big_dokkaebi_atk_sheet_A.png');
  return urls;
}

function preheatCombatSheets(kingdom, unitType) {
  const dir = { wei: 'ban', shu: 'jam', wu: 'ap', jin: 'dae' }[kingdom] || '';
  const unitDir = { inf: 'footman', arc: 'archer', spear: 'spearman' }[unitType] || '';
  const all = preheatCollectCssUrls().concat(preheatMobAtkUrls());
  const stage = url =>
    (url.includes(`/army/${dir}/${unitDir}/`) || url.includes('/npc/hero/')) ? 0 :
    (url.includes(`/army/${dir}/`) || url.includes('/sheet/mob/')) ? 1 : 2;
  /* 2026-08-25 — 시즌0 비활성 지방성·군영·읍면 규칙의 없는 그림 3장은 예열에서만 제외한다. */
  const SKIP = ['img/png/vill.png', 'img/png/vill_barr.png', 'img/png/upmyun.png'];
  const queue = [...new Set(all)].filter(url => !SKIP.includes(url)).sort((a, b) => stage(a) - stage(b));
  let index = 0;
  const next = () => {
    if (index >= queue.length) return;
    const img = new Image();
    preheatKeep.push(img);
    img.onload = img.onerror = () => setTimeout(next, 30);
    img.src = queue[index++];
    if (img.decode) img.decode().catch(() => {});
  };
  next();
  next();
}
