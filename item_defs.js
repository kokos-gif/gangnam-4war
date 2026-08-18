/* 아이템 표 — char_make_tool 의 [게임에 넣기]가 **자동으로 적는다.**
 * ⚠ 손으로 고치지 말 것: 다음 설치 때 통째로 덮어쓴다. 수치는 툴의 아이템 밸런스 창에서.
 * ⚠ 수치는 툴 화면의 % 를 100 으로 나눈 소수다 (5% → 0.05).
 *   ITEM_DEFS     = 장착(하나만 낀다 · 낀 동안 계속)
 *   POTION_DEFS   = 버프템(여러 개 든다 · 먹는다) — 축·수치는 장착과 같은 규칙
 *   MATERIAL_DEFS = 재료·무명 (추후 사용) — **게임은 아직 안 읽는다.** 여기 있다는 것은
 *                   '그림은 들어왔고 쓰임은 안 정했다' 는 뜻이다. 장착 표에 섞으면
 *                   몹이 재료를 전리품으로 떨어뜨린다.
 *
 * tier = 시트의 칸 번호(1~6). **왼쪽이 저급, 오른쪽이 고급**이고 그리는 사람의 관례다.
 *        게임의 드롭표·상점 가격이 이 값을 읽는다 — 없으면 0 이라 어디에도 안 걸린다.
 * cat  = 종류(sword·spear·bow·dual·shield·axe·map·seal·book·food·potion).
 *        게임의 **병종 착용 제한**이 이 값을 읽는다.
 * row  = 시트의 줄 번호. 같은 종류를 줄로 더 가를 때 쓴다(지금은 참고용).
 * 즉시형 물약은 healInj·revive·maxUp 중 값이 있는 칸만 실린다(먹는 순간 한 번).
 */
window.ITEM_DEFS = [
  { id: "old_map", name: "낡은 지도", png: "img/item/map/old_map.png", tier: 1, cat: "map", row: 1, stats: {dodge: 0.02, move: 0.08} },
  { id: "hangang_map", name: "한강 지도", png: "img/item/map/hangang_map.png", tier: 2, cat: "map", row: 1, stats: {dodge: 0.03, move: 0.12} },
  { id: "advisor_map", name: "책사의 지도", png: "img/item/map/advisor_map.png", tier: 3, cat: "map", row: 1, stats: {dodge: 0.04, move: 0.16} },
  { id: "general_map", name: "장군의 지도", png: "img/item/map/general_map.png", tier: 4, cat: "map", row: 1, stats: {dodge: 0.06, move: 0.21} },
  { id: "taesu_map", name: "태수의 지도", png: "img/item/map/taesu_map.png", tier: 5, cat: "map", row: 1, stats: {dodge: 0.07, move: 0.26} },
  { id: "gold_map", name: "황금지도", png: "img/item/map/gold_map.png", tier: 6, cat: "map", row: 1, stats: {dodge: 0.09, move: 0.32} },
  { id: "old_dual_sword", name: "낡은 쌍검", png: "img/item/dual/old_dual_sword.png", tier: 1, cat: "dual", row: 2, stats: {atk: 0.05, critc: 0.02} },
  { id: "irontwin_swords", name: "쇠 쌍검", png: "img/item/dual/irontwin_swords.png", tier: 2, cat: "dual", row: 2, stats: {atk: 0.08, critc: 0.03} },
  { id: "tamed_twin_swords", name: "길들인 쌍검", png: "img/item/dual/tamed_twin_swords.png", tier: 3, cat: "dual", row: 2, stats: {atk: 0.12, critc: 0.04} },
  { id: "sharp_dual_swords", name: "날카로운 쌍검", png: "img/item/dual/sharp_dual_swords.png", tier: 4, cat: "dual", row: 2, stats: {atk: 0.17, critc: 0.06} },
  { id: "ornate_dual_swords", name: "장식된 쌍검", png: "img/item/dual/ornate_dual_swords.png", tier: 5, cat: "dual", row: 2, stats: {atk: 0.22, critc: 0.07} },
  { id: "king_dual_swords", name: "왕의 쌍검", png: "img/item/dual/king_dual_swords.png", tier: 6, cat: "dual", row: 2, stats: {atk: 0.28, critc: 0.09} },
  { id: "felling_axe", name: "벌목 도끼", png: "img/item/axe/felling_axe.png", tier: 1, cat: "axe", row: 3, stats: {atk: 0.06, critm: 0.02} },
  { id: "hunting_axe", name: "수렵 도끼", png: "img/item/axe/hunting_axe.png", tier: 2, cat: "axe", row: 3, stats: {atk: 0.09, critm: 0.03} },
  { id: "high_quality_axe", name: "고급 도끼", png: "img/item/axe/high_quality_axe.png", tier: 3, cat: "axe", row: 3, stats: {atk: 0.13, critm: 0.04} },
  { id: "golden_axe", name: "금장식 도끼", png: "img/item/axe/golden_axe.png", tier: 4, cat: "axe", row: 3, stats: {atk: 0.19, critm: 0.06} },
  { id: "alloy_axe", name: "합금 도끼", png: "img/item/axe/alloy_axe.png", tier: 5, cat: "axe", row: 3, stats: {atk: 0.24, critm: 0.07} },
  { id: "sacred_axe", name: "신성한 도끼", png: "img/item/axe/sacred_axe.png", tier: 6, cat: "axe", row: 3, stats: {atk: 0.31, critm: 0.09} },
  { id: "wooden_shield", name: "나무방패", png: "img/item/shield/wooden_shield.png", tier: 1, cat: "shield", row: 4, stats: {def: 0.05, dodge: 0.02} },
  { id: "ironwood_shield", name: "금속방패", png: "img/item/shield/ironwood_shield.png", tier: 2, cat: "shield", row: 4, stats: {def: 0.08, dodge: 0.03} },
  { id: "composite_shield", name: "복합방패", png: "img/item/shield/composite_shield.png", tier: 3, cat: "shield", row: 4, stats: {def: 0.12, dodge: 0.04} },
  { id: "rectangular_shield", name: "사각방패", png: "img/item/shield/rectangular_shield.png", tier: 4, cat: "shield", row: 4, stats: {def: 0.17, dodge: 0.06} },
  { id: "guard_shield", name: "근위대 방패", png: "img/item/shield/guard_shield.png", tier: 5, cat: "shield", row: 4, stats: {def: 0.22, dodge: 0.07} },
  { id: "black_shield", name: "검은방패", png: "img/item/shield/black_shield.png", tier: 6, cat: "shield", row: 4, stats: {def: 0.28, dodge: 0.09} },
  { id: "wooden_stamp", name: "나무도장", png: "img/item/seal/wooden_stamp.png", tier: 1, cat: "seal", row: 5, stats: {atk: 0.03, def: 0.05} },
  { id: "metal_stamp", name: "쇠도장", png: "img/item/seal/metal_stamp.png", tier: 2, cat: "seal", row: 5, stats: {atk: 0.04, def: 0.08} },
  { id: "rough_jadeseal", name: "거친 옥 도장", png: "img/item/seal/rough_jadeseal.png", tier: 3, cat: "seal", row: 5, stats: {atk: 0.06, def: 0.12} },
  { id: "general_seal", name: "장군의 도장", png: "img/item/seal/general_seal.png", tier: 4, cat: "seal", row: 5, stats: {atk: 0.09, def: 0.17} },
  { id: "empress_seal", name: "황후의 도장", png: "img/item/seal/empress_seal.png", tier: 5, cat: "seal", row: 5, stats: {atk: 0.11, def: 0.22} },
  { id: "royal_seal", name: "옥새", png: "img/item/seal/royal_seal.png", tier: 6, cat: "seal", row: 5, stats: {atk: 0.14, def: 0.28} },
  { id: "farmers_secret_book", name: "농민의 비법서", png: "img/item/book/farmers_secret_book.png", tier: 1, cat: "book", row: 1, stats: {critc: 0.03, critm: 0.02} },
  { id: "soldier_secret_manual", name: "병사의 비법서", png: "img/item/book/soldier_secret_manual.png", tier: 2, cat: "book", row: 1, stats: {critc: 0.05, critm: 0.03} },
  { id: "scholar_book", name: "학자의 비법서", png: "img/item/book/scholar_book.png", tier: 3, cat: "book", row: 1, stats: {critc: 0.08, critm: 0.04} },
  { id: "strategist_order", name: "책사의 명령서", png: "img/item/book/strategist_order.png", tier: 4, cat: "book", row: 1, stats: {critc: 0.11, critm: 0.06} },
  { id: "general_order", name: "장군의 명령서", png: "img/item/book/general_order.png", tier: 5, cat: "book", row: 1, stats: {critc: 0.14, critm: 0.07} },
  { id: "king_order", name: "군주의 명령서", png: "img/item/book/king_order.png", tier: 6, cat: "book", row: 1, stats: {critc: 0.18, critm: 0.09} },
  { id: "soldier_recordbook", name: "병사의 기록서", png: "img/item/book/soldier_recordbook.png", tier: 1, cat: "book", row: 2, stats: {critc: 0.03, critm: 0.02} },
  { id: "officer_recordbook", name: "장교의 기록서", png: "img/item/book/officer_recordbook.png", tier: 2, cat: "book", row: 2, stats: {critc: 0.05, critm: 0.03} },
  { id: "numeral_systems", name: "중급 진법책", png: "img/item/book/numeral_systems.png", tier: 3, cat: "book", row: 2, stats: {critc: 0.08, critm: 0.04} },
  { id: "military_strategy", name: "고급 병법서", png: "img/item/book/military_strategy.png", tier: 4, cat: "book", row: 2, stats: {critc: 0.11, critm: 0.06} },
  { id: "strategy_book", name: "참모의 책략", png: "img/item/book/strategy_book.png", tier: 5, cat: "book", row: 2, stats: {critc: 0.14, critm: 0.07} },
  { id: "records_king", name: "군주의 기록", png: "img/item/book/records_king.png", tier: 6, cat: "book", row: 2, stats: {critc: 0.18, critm: 0.09} },
  { id: "worn_dagger", name: "낡은 단검", png: "img/item/sword/worn_dagger.png", tier: 1, cat: "sword", row: 3, stats: {atk: 0.05, critc: 0.02} },
  { id: "dagger", name: "보통 단검", png: "img/item/sword/dagger.png", tier: 2, cat: "sword", row: 3, stats: {atk: 0.08, critc: 0.03} },
  { id: "silver_dagger", name: "은 단검", png: "img/item/sword/silver_dagger.png", tier: 3, cat: "sword", row: 3, stats: {atk: 0.12, critc: 0.04} },
  { id: "sharp_sword", name: "날카로운 검", png: "img/item/sword/sharp_sword.png", tier: 4, cat: "sword", row: 3, stats: {atk: 0.17, critc: 0.06} },
  { id: "golden_sword", name: "금장식 검", png: "img/item/sword/golden_sword.png", tier: 5, cat: "sword", row: 3, stats: {atk: 0.22, critc: 0.07} },
  { id: "king_sword", name: "군주의 검", png: "img/item/sword/king_sword.png", tier: 6, cat: "sword", row: 3, stats: {atk: 0.28, critc: 0.09} },
  { id: "wooden_spear", name: "나무 창", png: "img/item/spear/wooden_spear.png", tier: 1, cat: "spear", row: 4, stats: {atk: 0.05, atkspd: 0.03} },
  { id: "iron_spear", name: "철 창", png: "img/item/spear/iron_spear.png", tier: 2, cat: "spear", row: 4, stats: {atk: 0.08, atkspd: 0.04} },
  { id: "sharp_spear", name: "날카로운 창", png: "img/item/spear/sharp_spear.png", tier: 3, cat: "spear", row: 4, stats: {atk: 0.12, atkspd: 0.06} },
  { id: "multipurpose_spear", name: "다목적 창", png: "img/item/spear/multipurpose_spear.png", tier: 4, cat: "spear", row: 4, stats: {atk: 0.17, atkspd: 0.09} },
  { id: "hwando", name: "환도", png: "img/item/spear/hwando.png", tier: 5, cat: "spear", row: 4, stats: {atk: 0.22, atkspd: 0.11} },
  { id: "general_spear", name: "장군 창", png: "img/item/spear/general_spear.png", tier: 6, cat: "spear", row: 4, stats: {atk: 0.28, atkspd: 0.14} },
  { id: "bamboo_bow", name: "대나무 활", png: "img/item/bow/bamboo_bow.png", tier: 1, cat: "bow", row: 5, stats: {atkspd: 0.05, critc: 0.02} },
  { id: "oak_bow", name: "참나무 활", png: "img/item/bow/oak_bow.png", tier: 2, cat: "bow", row: 5, stats: {atkspd: 0.08, critc: 0.03} },
  { id: "bone_bow", name: "뼈 활", png: "img/item/bow/bone_bow.png", tier: 3, cat: "bow", row: 5, stats: {atkspd: 0.12, critc: 0.04} },
  { id: "buffalo_bow", name: "물소뿔 활", png: "img/item/bow/buffalo_bow.png", tier: 4, cat: "bow", row: 5, stats: {atkspd: 0.17, critc: 0.06} },
  { id: "horn_bow", name: "고급 각궁", png: "img/item/bow/horn_bow.png", tier: 5, cat: "bow", row: 5, stats: {atkspd: 0.22, critc: 0.07} },
  { id: "gold_bow", name: "금장식 활", png: "img/item/bow/gold_bow.png", tier: 6, cat: "bow", row: 5, stats: {atkspd: 0.28, critc: 0.09} },
];

window.POTION_DEFS = [
  { id: "low_grade_ginseng", name: "하급 인삼", png: "img/item/buff/low_grade_ginseng.png", cat: "buff", tier: 1, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "high_quality_ginseng", name: "상급 인삼", png: "img/item/buff/high_quality_ginseng.png", cat: "buff", tier: 2, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "premium_ginseng", name: "최고급 인삼", png: "img/item/buff/premium_ginseng.png", cat: "buff", tier: 3, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "low_grade_red_ginseng", name: "하급 홍삼", png: "img/item/buff/low_grade_red_ginseng.png", cat: "buff", tier: 4, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "high_quality_red_ginseng", name: "상급 홍삼", png: "img/item/buff/high_quality_red_ginseng.png", cat: "buff", tier: 5, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "black_ginseng", name: "흑삼", png: "img/item/buff/black_ginseng.png", cat: "buff", tier: 6, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "dried_peach", name: "마른 복숭아", png: "img/item/buff/dried_peach.png", cat: "buff", tier: 4, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "fresh_peaches", name: "싱싱한 복숭아", png: "img/item/buff/fresh_peaches.png", cat: "buff", tier: 5, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "nectarine", name: "천도 복숭아", png: "img/item/buff/nectarine.png", cat: "buff", tier: 6, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "jerky", name: "하급 육포", png: "img/item/buff/jerky.png", cat: "buff", tier: 1, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "beef_jerky", name: "상급 육포", png: "img/item/buff/beef_jerky.png", cat: "buff", tier: 2, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "premium_beef_jerky", name: "최상급 육포", png: "img/item/buff/premium_beef_jerky.png", cat: "buff", tier: 3, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "herbal_medicine", name: "한약첩", png: "img/item/buff/herbal_medicine.png", cat: "buff", tier: 1, axis: null, v: 0, dur: 30.0, stack: 3.0, hold: 5.0, healInj: 15.0 },
  { id: "herbal_decoction", name: "고급 탕약", png: "img/item/buff/herbal_decoction.png", cat: "buff", tier: 2, axis: null, v: 0, dur: 10.0, stack: 3.0, hold: 5.0, healRate: 3.0 },
  { id: "premium_herbal_pill", name: "고급 환약", png: "img/item/buff/premium_herbal_pill.png", cat: "buff", tier: 3, axis: null, v: 0, dur: 30.0, stack: 3.0, hold: 5.0, revive: 10.0 },
  { id: "low_rice_ball", name: "저급 주먹밥", png: "img/item/buff/low_rice_ball.png", cat: "buff", tier: 4, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "rice_ball", name: "주먹밥", png: "img/item/buff/rice_ball.png", cat: "buff", tier: 5, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "fancy_rice_ball", name: "화려한 주먹밥", png: "img/item/buff/fancy_rice_ball.png", cat: "buff", tier: 6, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "herbal_drink", name: "보약", png: "img/item/buff/herbal_drink.png", cat: "buff", tier: 4, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "premium_herbal_drink", name: "고급 보약", png: "img/item/buff/premium_herbal_drink.png", cat: "buff", tier: 5, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
  { id: "ginseng_soup", name: "인삼탕", png: "img/item/buff/ginseng_soup.png", cat: "buff", tier: 6, axis: null, v: 0, dur: 30, stack: 3, hold: 5 },
];

window.MATERIAL_DEFS = [
  { id: "dried_meat", name: "건조 고기", png: "img/item/material/dried_meat.png", cat: "material", tier: 1 },
  { id: "wild_animal_meat", name: "생고기", png: "img/item/material/wild_animal_meat.png", cat: "material", tier: 2 },
  { id: "premium_animal_meat", name: "상급 동물고기", png: "img/item/material/premium_animal_meat.png", cat: "material", tier: 3 },
  { id: "dried_fish", name: "건조 생선", png: "img/item/material/dried_fish.png", cat: "material", tier: 4 },
  { id: "dried_rockfish", name: "건조 우럭", png: "img/item/material/dried_rockfish.png", cat: "material", tier: 5 },
  { id: "dried_doldom", name: "건조 돌돔", png: "img/item/material/dried_doldom.png", cat: "material", tier: 6 },
  { id: "acorn", name: "도토리", png: "img/item/material/acorn.png", cat: "material", tier: 1 },
  { id: "chestnut", name: "알밤", png: "img/item/material/chestnut.png", cat: "material", tier: 2 },
  { id: "assorted_nuts", name: "모듬 견과류", png: "img/item/material/assorted_nuts.png", cat: "material", tier: 3 },
];
