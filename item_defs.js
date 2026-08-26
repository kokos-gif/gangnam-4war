/* 아이템 표 — 2026-08-20부터 사람이 손으로 관리한다.
 * ⚠ char_make_tool의 [아이템 넣기]를 누르지 말 것: 이 파일을 통째로 덮어써서
 *   손으로 잡은 A/B/C 등급표가 사라진다. 아이템 파이프라인은 쓰지 않는다.
 * ⚠ 캐릭터 시트의 [게임에 넣기]는 그대로 쓴다. 중단한 것은 아이템 설치뿐이다.
 * ⚠ 수치는 화면에 표시할 %를 100으로 나눈 소수다 (5% → 0.05).
 *   ITEM_DEFS     = 장착 아이템
 *   POTION_DEFS   = 여러 개 보유하고 사용하는 소모품
 *   MATERIAL_DEFS = 옛 재료 표 호환용. 채집 재료는 FARMING_TYPES가 맡는다.
 *
 * tier = A 6 · B 3 · C 1. 파일명의 A/B/C는 등급 별명이고 게임은 숫자를 읽는다.
 * cat  = 장비 종류. 무기는 병종별이며 방패·투구·갑옷은 독립 칸, 나머지는 공용 장신구 칸을 쓴다.
 * row  = 시트 줄 번호 참고값.
 * 즉시형 소모품은 healRate·healInj·revive·maxUp·recruitPct·mp·permaAll 중 값이 있는 칸만 등록된다.
 */
window.ITEM_DEFS = [
  // 검 — 보병 전용
  { id: "worn_dagger", name: "보유세공 단검(保有稅工)", png: "img/item/sword/worn_dagger.png", tier: 1, cat: "sword", row: 3, stats: { atk: 0.05, critc: 0.02 } },
  { id: "sharp_sword", name: "양도세공 검(讓渡稅工)", png: "img/item/sword/B_sharp_sword.png", tier: 3, cat: "sword", row: 3, stats: { atk: 0.12, critc: 0.04 } },
  { id: "king_sword", name: "재초환격의 검(再超還擊)", png: "img/item/sword/A_king_sword.png", tier: 6, cat: "sword", row: 3, stats: { atk: 0.28, critc: 0.09 } },

  // 창 — 창병 전용
  { id: "iron_spear", name: "등기의 창(登記)", png: "img/item/spear/C_iron_spear.png", tier: 1, cat: "spear", row: 4, stats: { atk: 0.05, atkspd: 0.03 } },
  { id: "general_spear", name: "똘똘한 창", png: "img/item/spear/B_general_spear.png", tier: 3, cat: "spear", row: 4, stats: { atk: 0.12, atkspd: 0.06 } },
  { id: "hwando", name: "신고가의 창(新高價)", png: "img/item/spear/A_hwando.png", tier: 6, cat: "spear", row: 4, stats: { atk: 0.28, atkspd: 0.14 } },

  // 활 — 궁병 전용
  { id: "bamboo_bow", name: "분담궁(分擔弓)", png: "img/item/bow/C_bamboo_bow.png", tier: 1, cat: "bow", row: 5, stats: { atkspd: 0.05, critc: 0.02 } },
  { id: "horn_bow", name: "고점의 활(高點)", png: "img/item/bow/B_horn_bow.png", tier: 3, cat: "bow", row: 5, stats: { atkspd: 0.12, critc: 0.04 } },
  { id: "gold_bow", name: "상투잡이 궁", png: "img/item/bow/A_gold_bow.png", tier: 6, cat: "bow", row: 5, stats: { atkspd: 0.28, critc: 0.09 } },

  // 방패 — 공용 장신구
  { id: "ironwood_shield", name: "금속방패", png: "img/item/shield/C_ironwood_shield.png", tier: 1, cat: "shield", row: 4, stats: { def: 0.05, dodge: 0.02 } },
  { id: "guard_shield", name: "근위대 방패", png: "img/item/shield/B_guard_shield.png", tier: 3, cat: "shield", row: 4, stats: { def: 0.12, dodge: 0.04 } },
  { id: "black_shield", name: "검은방패", png: "img/item/shield/A_black_shield.png", tier: 6, cat: "shield", row: 4, stats: { def: 0.28, dodge: 0.09 } },

  // 투구 — 공용 (2026-08-22 신설. 아이콘은 원본 시트에서 절단)
  { id: "worn_helm", name: "낡은 투구", png: "img/item/helm/C_worn_helm.png", tier: 1, cat: "helm", row: 0, stats: { def: 0.02 } },
  { id: "guard_helm", name: "근위 투구", png: "img/item/helm/B_guard_helm.png", tier: 3, cat: "helm", row: 0, stats: { def: 0.03 } },
  { id: "general_helm", name: "장군 투구", png: "img/item/helm/A_general_helm.png", tier: 6, cat: "helm", row: 0, stats: { def: 0.04 } },

  // 갑옷 — 공용
  { id: "worn_armor", name: "낡은 갑옷", png: "img/item/armor/C_worn_armor.png", tier: 1, cat: "armor", row: 0, stats: { def: 0.02 } },
  { id: "guard_armor", name: "근위 갑옷", png: "img/item/armor/B_guard_armor.png", tier: 3, cat: "armor", row: 0, stats: { def: 0.03 } },
  { id: "general_armor", name: "장군 갑옷", png: "img/item/armor/A_general_armor.png", tier: 6, cat: "armor", row: 0, stats: { def: 0.04 } },

  // 인장 — 공용 장신구
  { id: "metal_stamp", name: "조합의 도장(組合)", png: "img/item/seal/C_metal_stamp.png", tier: 1, cat: "seal", row: 5, stats: { atk: 0.06, def: 0.06 } },
  { id: "rough_jadeseal", name: "취득의 옥세(取得玉稅)", png: "img/item/seal/B_rough_jadeseal.png", tier: 3, cat: "seal", row: 5, stats: { atk: 0.12, def: 0.12 } },
  { id: "royal_seal", name: "종부의 옥세(玉稅)", png: "img/item/seal/A_royal_seal.png", tier: 6, cat: "seal", row: 5, stats: { atk: 0.20, def: 0.20 } },

  // 지도 — 공용 장신구
  { id: "old_map", name: "한강지도(漢江)", png: "img/item/map/C_old_map.png", tier: 1, cat: "map", row: 1, stats: { move: 0.08, dodge: 0.04 } },
  { id: "general_map", name: "다주택의 지도(多住宅)", png: "img/item/map/B_general_map.png", tier: 3, cat: "map", row: 1, stats: { move: 0.16, dodge: 0.08 } },
  { id: "taesu_map", name: "신고가의 지도(新高價)", png: "img/item/map/A_taesu_map.png", tier: 6, cat: "map", row: 1, stats: { move: 0.32, dodge: 0.16 } },

  // 2026-08-22 — 주민 선물 생고기는 장착·드롭 풀에서 빼고 상점 매입만 허용한다.
  { id: "raw_meat", name: "생고기", png: "img/item/material/raw_meat.png", icon: "🥩", tier: 1, cat: "material", sell: 5 },
];

window.POTION_DEFS = [
  // 공력 물약 — 그림은 img/item/buff/potion/ 에 같은 파일명으로 나중에 넣는다
  { id: "mp_potion_s", name: "공력 물약 (소)", png: "img/item/buff/potion/mp_potion_s.png", icon: "🧪", cat: "buff", tier: 1, axis: null, v: 0, hold: 10, mp: 20, buy: 12 },
  { id: "mp_potion_m", name: "공력 물약 (중)", png: "img/item/buff/potion/mp_potion_m.png", icon: "🧪", cat: "buff", tier: 3, axis: null, v: 0, hold: 5, mp: 40, buy: 35 },
  { id: "mp_potion_l", name: "공력 물약 (대)", png: "img/item/buff/potion/mp_potion_l.png", icon: "🧪", cat: "buff", tier: 6, axis: null, v: 0, hold: 5, mp: 70, buy: 80 },

  // 기타 먹거리
  { id: "assorted_nuts", name: "모듬 견과류", png: "img/item/buff/etc/assorted_nuts.png", cat: "buff", tier: 1, axis: "atkspd", v: 0.15, dur: 30, stack: 3, hold: 5, buy: 12 },
  { id: "dried_rockfish", name: "건조 우럭", png: "img/item/buff/etc/dried_rockfish.png", cat: "buff", tier: 3, axis: "atkspd", v: 0.30, dur: 30, stack: 3, hold: 5, buy: 35 },
  { id: "ginseng_soup", name: "인삼탕", png: "img/item/buff/etc/ginseng_soup.png", cat: "buff", tier: 1, axis: "move", v: 0.15, dur: 30, stack: 3, hold: 5, buy: 12 },
  { id: "herbal_decoction", name: "고급 탕약", png: "img/item/buff/etc/herbal_decoction.png", cat: "buff", tier: 3, axis: null, v: 0, dur: 10, stack: 3, hold: 10, healRate: 3 },
  { id: "low_rice_ball", name: "저급 주먹밥", png: "img/item/buff/etc/low_rice_ball.png", cat: "buff", tier: 1, axis: "atk", v: 0.12, dur: 30, stack: 3, hold: 5, buy: 12 },
  { id: "premium_animal_meat", name: "상급 동물고기", png: "img/item/buff/etc/premium_animal_meat.png", cat: "buff", tier: 6, axis: "atk", v: 0.55, dur: 30, stack: 3, hold: 5, buy: 80 },

  // 탕약·환약 — 기존 복숭아와 축·티어가 겹치지 않는 치명타·회피 보완
  { id: "herbal_drink", name: "탕약", png: "img/item/buff/drug/herbal_drink.png", cat: "buff", tier: 1, axis: "critc", v: 0.06, dur: 30, stack: 3, hold: 5, buy: 12 },
  { id: "premium_herbal_drink", name: "고급 탕약물", png: "img/item/buff/drug/premium_herbal_drink.png", cat: "buff", tier: 3, axis: "dodge", v: 0.10, dur: 30, stack: 3, hold: 5, buy: 35 },
  { id: "premium_herbal_pill", name: "고급 환약", png: "img/item/buff/drug/premium_herbal_pill.png", cat: "buff", tier: 6, axis: "dodge", v: 0.16, dur: 30, stack: 3, hold: 5, buy: 80 },

  // 인삼
  { id: "black_ginseng", name: "흑삼", png: "img/item/buff/ginseng/black_ginseng.png", cat: "buff", tier: 6, axis: "move", v: 0.55, dur: 30, stack: 3, hold: 5, buy: 80 },
  { id: "high_quality_ginseng", name: "상급 인삼", png: "img/item/buff/ginseng/high_quality_ginseng.png", cat: "buff", tier: 3, axis: "move", v: 0.30, dur: 30, stack: 3, hold: 5, buy: 35 },
  { id: "high_quality_red_ginseng", name: "상급 홍삼", png: "img/item/buff/ginseng/high_quality_red_ginseng.png", cat: "buff", tier: 6, axis: "atkspd", v: 0.55, dur: 30, stack: 3, hold: 5, buy: 80 },

  // 복숭아
  { id: "dried_peach", name: "마른 복숭아", png: "img/item/buff/peach/dried_peach.png", cat: "buff", tier: 1, axis: "dodge", v: 0.06, dur: 30, stack: 3, hold: 5, buy: 12 },
  { id: "fresh_peaches", name: "싱싱한 복숭아", png: "img/item/buff/peach/fresh_peaches.png", cat: "buff", tier: 3, axis: "critc", v: 0.08, dur: 30, stack: 3, hold: 5, buy: 35 },
  { id: "nectarine", name: "천도 복숭아", png: "img/item/buff/peach/nectarine.png", cat: "buff", tier: 6, axis: "critm", v: 0.50, dur: 30, stack: 3, hold: 5, buy: 80 },

  // IDC 모병책 — 빠진 병력의 비율을 현지에서 즉시 충원
  { id: "recruit_book_c", name: "모병책 (하급)", png: "img/item/IDC_BOOK/C_farmers_secret_book.png", cat: "buff", tier: 1, axis: null, v: 0, dur: 0, stack: 1, hold: 5, recruitPct: 0.25 },
  { id: "recruit_book_b", name: "모병책 (중급)", png: "img/item/IDC_BOOK/B_general_order.png", cat: "buff", tier: 3, axis: null, v: 0, dur: 0, stack: 1, hold: 5, recruitPct: 0.50 },
  { id: "recruit_book_a", name: "모병책 (상급)", png: "img/item/IDC_BOOK/A_king_order.png", cat: "buff", tier: 6, axis: null, v: 0, dur: 0, stack: 1, hold: 5, recruitPct: 1.00 },

  // 2026-08-26 — 던전 최심부 상자 전용 영구 보상이라 상점 구매가는 두지 않는다.
  { id: "gold_hwanyak", name: "황금환약(黃金丸藥)", png: "img/goldbox/goldhwanyak.webp", icon: "💊", cat: "buff", tier: 6, axis: null, v: 0, dur: 0, stack: 1, hold: 2, permaAll: 0.10 },
];

window.MATERIAL_DEFS = [];
