'use strict';
/* ===================================================================
 * ⌨ WASD 이동 + 추적 카메라 + 좌클릭 광역 공격 — WASD 비교판 전용
 *
 * C:\game\temp 의 검증용 프로토타입을 본게임 객체(player·map)에 연결한 파일이다.
 * 위치 적분은 이 파일의 rAF가 Squad.tickVel 을 불러 본편 이동속도·한강 규칙으로 처리한다.
 * =================================================================== */
(function () {
  function tune(key, fallback) {
    if ((key === 'WASD_ZOOM_MIN' || key === 'WASD_ZOOM_MAX')
        && typeof dungeonActive === 'function' && dungeonActive()) {
      return typeof TUNE === 'object' ? (TUNE.DUNGEON_FIXED_ZOOM ?? 18) : 18;
    }
    return typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
  }

  /* ---------- 입력 ---------- */
  const keys = new Set();
  const CAP = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1,
                ArrowUp: 1, ArrowLeft: 1, ArrowDown: 1, ArrowRight: 1 };
  function gameplayBlocked() {
    return typeof gameplayInputBlocked === 'function'
      ? gameplayInputBlocked()
      : (typeof gamePaused !== 'undefined' && gamePaused);
  }
  addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (gameplayBlocked()) {
      if (CAP[e.code] || e.code === 'ShiftLeft' || e.code === 'ShiftRight') e.preventDefault();
      return;
    }
    if (CAP[e.code]) { keys.add(e.code); e.preventDefault(); }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add('Shift');
  });
  addEventListener('keyup', e => {
    keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.delete('Shift');
  });
  addEventListener('blur', () => {
    keys.clear(); attackHeld = false;
    if (typeof player !== 'undefined' && player) player.vel = null;
  });
  addEventListener('pointerup', () => { attackHeld = false; });
  addEventListener('pointercancel', () => { attackHeld = false; });

  function inputVec() {
    let x = 0, y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (!x && !y) return null;
    const len = Math.hypot(x, y);
    return [x / len, y / len];
  }

  /* ---------- 카메라 ----------
   * jumpTo 는 진행 중인 MapLibre 제스처를 중단한다. 추적 중에는 기본 조작을 끄고
   * 중심·줌·방위·기울기를 한 번의 jumpTo 로 함께 넣어 카메라 주인을 하나로 둔다. */
  const cam = { bearing: 0, pitch: 0, zoom: 0, zoomTo: 0, offset: [0, 0] };
  let orbit = null, pan = null, holdUntil = 0, ready = false, grabAt = 0, cameraYieldAt = 0;
  let wasdCompassEl = null, wasdNavControl = null, defaultHelp = '';

  function inGame() {
    const hud = document.getElementById('hud');
    const start = document.getElementById('start-overlay');
    return !!hud && !hud.classList.contains('hidden')
      && (!start || start.classList.contains('hidden'));
  }

  /* 기본 NavigationControl 은 easeTo 라 추적 카메라(jumpTo)에 매 프레임 덮여 죽는다.
   * 같은 자리에 같은 모양의 버튼을 우리 손으로 달고, cam 값을 직접 바꾸게 한다.
   * ⚠ 안 하면 "보이는데 안 듣는 버튼" 이 되어 버그로 읽힌다. */
  function swapNavControl() {
    if (window.navControl && map.hasControl && map.hasControl(window.navControl)) {
      map.removeControl(window.navControl);
    }
    if (wasdNavControl && map.hasControl && map.hasControl(wasdNavControl)) {
      map.removeControl(wasdNavControl);
    }
    const box = document.createElement('div');
    box.className = 'maplibregl-ctrl maplibregl-ctrl-group wasd-nav';
    const btn = (label, title, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.title = title; b.setAttribute('aria-label', title);
      b.textContent = label;
      b.addEventListener('click', fn);
      box.appendChild(b);
      return b;
    };
    btn('+', '확대', () => {
      cam.zoomTo = Math.min(tune('WASD_ZOOM_MAX', 19), cam.zoomTo + 1);
    });
    btn('−', '축소', () => {
      cam.zoomTo = Math.max(tune('WASD_ZOOM_MIN', 13), cam.zoomTo - 1);
    });
    const compass = btn('▲', '북쪽으로 정렬·주인공 가운데', () => {
      cam.bearing = 0; cam.pitch = 0; cam.offset = [0, 0];
    });
    compass.classList.add('wasd-compass');
    wasdNavControl = { onAdd: () => box, onRemove: () => box.remove() };
    map.addControl(wasdNavControl, 'top-right');
    wasdCompassEl = compass;
  }

  function grabCamera() {
    cam.bearing = map.getBearing();
    cam.pitch = Math.min(tune('WASD_PITCH_MAX', 60), map.getPitch());
    cam.zoom = cam.zoomTo = map.getZoom();
    cam.offset = [0, 0];
    map.dragPan.disable(); map.dragRotate.disable(); map.scrollZoom.disable();
    map.doubleClickZoom.disable(); map.keyboard.disable(); map.touchZoomRotate.disable();
    if (map.touchPitch) map.touchPitch.disable();
    swapNavControl();
  }

  function setWasdUi(active) {
    const help = document.getElementById('control-help');
    if (help) {
      if (!defaultHelp) defaultHelp = help.innerHTML;
      help.innerHTML = active
        ? 'W·A·S·D 이동 · Shift 스태미너 질주 · 좌클릭 공격 · 우클릭 드래그 회전 · 휠 줌 · 휠버튼 드래그 팬<br>휠버튼 클릭은 주인공 가운데'
        : defaultHelp;
    }
    const staminaFill = document.getElementById('hud-stamina-fill');
    const staminaBar = staminaFill && staminaFill.closest ? staminaFill.closest('.bar.stamina') : null;
    if (staminaBar) staminaBar.classList.toggle('hidden', !active);
  }

  function releaseCamera() {
    keys.clear(); attackHeld = false; orbit = null; pan = null;
    if (typeof player !== 'undefined' && player) {
      player.vel = null;
      if (walking) { player.el.classList.remove('walking'); walking = false; }
    }
    updateArcherRangeGuide(false);
    if (wasdNavControl && map.hasControl && map.hasControl(wasdNavControl)) map.removeControl(wasdNavControl);
    if (window.navControl && map.hasControl && !map.hasControl(window.navControl)) map.addControl(window.navControl, 'top-right');
    map.dragPan.enable(); map.dragRotate.enable(); map.scrollZoom.enable();
    map.doubleClickZoom.enable(); map.keyboard.enable(); map.touchZoomRotate.enable();
    if (map.touchPitch) map.touchPitch.enable();
    ready = false; grabAt = 0; cameraYieldAt = 0;
    cam.offset = [0, 0];
    setWasdUi(false);
  }

  function refreshMode(immediate = false) {
    const active = typeof wasdMode === 'function' && wasdMode();
    if (!active) { releaseCamera(); return false; }
    setWasdUi(true);
    if (immediate && typeof player !== 'undefined' && player && player.marker && inGame()) {
      ready = true; grabAt = 0; grabCamera();
    } else if (!ready) grabAt = 0;
    return true;
  }

  function bindCamera() {
    const c = map.getContainer();
    c.addEventListener('pointerdown', e => {
      if (!ready || gameplayBlocked()) return;
      /* 2026-08-18 — 성·상점 등 기능 마커 클릭은 공격에서 빼되, 적과 몹 그림은 그대로
       * 공격 입력으로 받는다. 전부 막으면 큰 여우·곰은 그림을 정확히 누를수록 공격이 안 된다. */
      const marker = e.target && e.target.closest ? e.target.closest('.maplibregl-marker') : null;
      const attackMarker = marker && (marker.classList.contains('mob-marker')
        || marker.classList.contains('mob-lair-marker') || marker.classList.contains('enemy-unit')
        || marker.classList.contains('farming-node-marker'));
      if (marker && !attackMarker) return;
      if (e.button === 0) {
        attackHeld = true; aimAt(e);
        if (attackMarker) {
          const hit = swing();
          nextSwingAt = performance.now()
            + (hit === false ? 60 : tune('WASD_ATK_CD', 0.45) * 1000);
        }
        return;
      }
      if (e.button === 1) {
        e.preventDefault();
        pan = { id: e.pointerId, x: e.clientX, y: e.clientY,
          startX: e.clientX, startY: e.clientY, moved: false };
        try { c.setPointerCapture(e.pointerId); } catch (_) {}
        return;
      }
      if (e.button !== 2) return;
      e.preventDefault();
      orbit = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
    });
    c.addEventListener('pointermove', e => {
      aimAt(e);
      if (pan && e.pointerId === pan.id) {
        try {
          const before = map.unproject([pan.x, pan.y]);
          const after = map.unproject([e.clientX, e.clientY]);
          cam.offset = [cam.offset[0] + before.lng - after.lng,
            cam.offset[1] + before.lat - after.lat];
          if (Math.hypot(e.clientX - pan.startX, e.clientY - pan.startY) >= 2) pan.moved = true;
        } catch (_) {}
        pan.x = e.clientX; pan.y = e.clientY;
        return;
      }
      if (!orbit || e.pointerId !== orbit.id) return;
      cam.bearing += (e.clientX - orbit.x) * 0.30;
      cam.pitch = Math.max(0, Math.min(tune('WASD_PITCH_MAX', 60),
        cam.pitch - (e.clientY - orbit.y) * 0.25));
      orbit.x = e.clientX; orbit.y = e.clientY;
    });
    const end = e => {
      if (e.button === 0) attackHeld = false;
      if (pan && e.pointerId === pan.id) {
        try { c.releasePointerCapture(pan.id); } catch (_) {}
        if (!pan.moved) cam.offset = [0, 0]; // 휠 단독 클릭은 즉시 주인공 가운데로 복귀
        pan = null;
        holdUntil = performance.now() + 120;
        return;
      }
      if (!orbit || e.pointerId !== orbit.id) return;
      try { c.releasePointerCapture(orbit.id); } catch (_) {}
      orbit = null;
      holdUntil = performance.now() + 120;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('contextmenu', e => { if (ready) e.preventDefault(); });
    c.addEventListener('auxclick', e => { if (ready && e.button === 1) e.preventDefault(); });
    c.addEventListener('wheel', e => {
      if (!ready) return;
      e.preventDefault();
      cam.zoomTo = Math.max(tune('WASD_ZOOM_MIN', 13),
        Math.min(tune('WASD_ZOOM_MAX', 19), cam.zoomTo - e.deltaY * 0.0025));
    }, { passive: false });
  }

  function applyCamera(dt) {
    /* 🐎 토허족 대규모 침입의 4초 시선 이동 — 기본 양보 상한(2.2초)보다 길어
     * isMoving 양보만으로는 중간에 추적권을 되찾아 시선이 튄다. 그동안만 아예 멈춘다. */
    if (typeof toheoCameraHold === 'function' && toheoCameraHold()) return;
    /* 🎬 진행 중인 연출(flyTo·easeTo)에는 잠시 양보한다. 옛 코드는 isMoving이 풀릴 때까지
     * 상한 없이 return하여 간헐적으로 주인공만 움직였다. 연출의 최종 시점을 동기화하되
     * 실시간 상한 뒤에는 jumpTo가 남은 전환을 끊고 추적권을 되찾는다. */
    if (typeof map.isMoving === 'function' && map.isMoving()) {
      const now = performance.now();
      if (!cameraYieldAt) cameraYieldAt = now;
      cam.bearing = map.getBearing();
      cam.pitch = Math.min(tune('WASD_PITCH_MAX', 60), map.getPitch());
      cam.zoom = cam.zoomTo = map.getZoom();
      if (now - cameraYieldAt < tune('WASD_CAM_YIELD_MAX_MS', 2200)) return;
    } else cameraYieldAt = 0;
    if (cam.bearing > 180) cam.bearing -= 360;
    else if (cam.bearing < -180) cam.bearing += 360;

    const z = cam.zoom + (cam.zoomTo - cam.zoom) * (1 - Math.exp(-12 * dt));
    cam.zoom = Math.abs(z - cam.zoomTo) < 0.0005 ? cam.zoomTo : z;

    const cur = map.getCenter();
    const a = 1 - Math.exp(-tune('WASD_CAM_K', 6) * dt);
    const targetLng = player.pos[0] + cam.offset[0];
    const targetLat = player.pos[1] + cam.offset[1];
    const lng = cur.lng + (targetLng - cur.lng) * a;
    const lat = cur.lat + (targetLat - cur.lat) * a;
    if (Math.abs(lng - cur.lng) < 1e-9 && Math.abs(lat - cur.lat) < 1e-9
        && cam.zoom === map.getZoom() && cam.bearing === map.getBearing()
        && cam.pitch === map.getPitch()) return;
    map.jumpTo({ center: [lng, lat], zoom: cam.zoom, bearing: cam.bearing, pitch: cam.pitch });
    if (wasdCompassEl) wasdCompassEl.style.transform = `rotate(${-cam.bearing}deg)`;
  }

  /* ---------- 궁병·창병 공격 범위 ----------
   * 2026-08-18 — WASD 공격이 공통 50m만 써 궁병의 150m 사거리를 잃었다.
   * 2026-08-20 — 창병도 찌르기 거리를 읽을 수 있게 같은 점선 원을 쓴다.
   * 범위 표시는 화면 픽셀이 아니라 현재 위치에서 계산한 지리 좌표 원으로 유지한다. */
  const ARCHER_RANGE_SOURCE = 'wasd-archer-range';
  const ARCHER_RANGE_LAYER = 'wasd-archer-range-line';
  let archerRangeSig = '';

  function emptyArcherRangeData() {
    return { type: 'FeatureCollection', features: [] };
  }
  function wasdAttackRange(sq = null) {
    const unit = sq || (typeof player !== 'undefined' ? player : null);
    const melee = Math.max(0, tune('WASD_ATK_RANGE', 50));
    /* 2026-08-25 — 창병 리치를 늘렸으므로 좌클릭도 부대 사거리를 따라간다.
     * engageRange 는 기병 배수를 이미 품고 있다 — mountMul 을 또 곱하면 안 된다. */
    const reach = Number(unit && unit.engageRange);
    const own = Number.isFinite(reach) && reach > 0 ? reach : 0;
    const mountMul = unit && unit.mounted ? Math.max(1, tune('CAV_ATK_RANGE_MUL', 1)) : 1;
    if (!unit || unit.type !== 'arc') return Math.max(melee * mountMul, own);
    return own > 0 ? own : Math.max(0, tune('ARCHER_RANGE', 150));
  }
  function archerRangeData(sq) {
    if (!sq || !Array.isArray(sq.pos)
        || typeof offsetPoint !== 'function') return emptyArcherRangeData();
    const range = wasdAttackRange(sq);
    const coordinates = [];
    for (let i = 0; i <= 72; i++) coordinates.push(offsetPoint(sq.pos, range, i * 5));
    return { type: 'Feature', properties: { range },
      geometry: { type: 'LineString', coordinates } };
  }
  function ensureArcherRangeSource() {
    if (typeof map === 'undefined' || !map || typeof map.getSource !== 'function') return null;
    let source = map.getSource(ARCHER_RANGE_SOURCE);
    if (!source) {
      if (typeof map.addSource !== 'function'
          || (typeof map.isStyleLoaded === 'function' && !map.isStyleLoaded())) return null;
      map.addSource(ARCHER_RANGE_SOURCE, { type: 'geojson', data: emptyArcherRangeData() });
      source = map.getSource(ARCHER_RANGE_SOURCE);
    }
    if (typeof map.getLayer === 'function' && !map.getLayer(ARCHER_RANGE_LAYER)
        && typeof map.addLayer === 'function') {
      map.addLayer({
        id: ARCHER_RANGE_LAYER, type: 'line', source: ARCHER_RANGE_SOURCE,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        /* 2026-08-24 — 빨강이 지도를 덮지 않도록 색·굵기·점선은 유지하고 투명도만 낮춘다. */
        paint: { 'line-color': '#ff2d20', 'line-width': 3,
          'line-opacity': 0.42, 'line-dasharray': [1, 1.4] },
      });
    }
    return source;
  }
  function updateArcherRangeGuide(show = true) {
    const source = ensureArcherRangeSource();
    if (!source || typeof source.setData !== 'function') return;
    const unit = show && typeof player !== 'undefined' && player
      && Array.isArray(player.pos) ? player : null;
    const sig = unit
      ? `${unit.pos[0].toFixed(6)},${unit.pos[1].toFixed(6)},${wasdAttackRange(unit)}` : 'off';
    if (sig === archerRangeSig) return;
    archerRangeSig = sig;
    source.setData(unit ? archerRangeData(unit) : emptyArcherRangeData());
  }

  /* ---------- 좌클릭 공격 ---------- */
  let attackHeld = false, nextSwingAt = 0, mouseScreen = null;

  function aimAt(e) { mouseScreen = [e.clientX, e.clientY]; }
  function aimPosNow() {
    if (!mouseScreen) return null;
    try { return map.unproject(mouseScreen).toArray(); } catch (_) { return null; }
  }

  function swingTargets(aimPos) {
    const out = [];
    const attackArc = tune('WASD_ATK_ARC', 300);
    const attackRange = wasdAttackRange(player);
    const arc = attackArc / 2 * Math.PI / 180;
    const aim = (attackArc < 360 && aimPos)
      ? Math.atan2(aimPos[0] - player.pos[0], aimPos[1] - player.pos[1]) : null;
    const inArc = pos => {
      if (aim === null) return true;
      let d = Math.atan2(pos[0] - player.pos[0], pos[1] - player.pos[1]) - aim;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return Math.abs(d) <= arc;
    };
    if (typeof enemies !== 'undefined') {
      for (const e of enemies) {
        if (!e || e.state === 'dead' || e.state === 'retreat') continue;
        if (e.kingdom === playerKingdom) continue;
        if (haversine(player.pos, e.pos) > attackRange || !inArc(e.pos)) continue;
        out.push({ kind: 'squad', foe: e,
          battle: battles.find(b => (b.a === player && b.b === e) || (b.b === player && b.a === e)) || null });
      }
    }
    if (typeof mobs !== 'undefined') {
      for (const m of mobs) {
        if (!m || m.dead || m.isLair) continue;
        if (haversine(player.pos, m.pos) > attackRange || !inArc(m.pos)) continue;
        if (typeof playerCanAttackMob === 'function' && !playerCanAttackMob(m, true)) continue;
        out.push({ kind: 'mob', foe: m, battle: null });
      }
    }
    /* 🏚️ 소굴 목책 — mobs 배열이 아니라 MOB_LAIRS 에 따로 산다.
     * 예전엔 마커를 눌러 huntMob(lair) 로 붙었는데, WASD 판은 그 문을 닫았으므로
     * 여기에 넣어 주지 않으면 목책을 영영 못 부순다(소굴 = 아이템·전과 주 공급원).
     * 피해 경로는 새로 만들지 않는다 — damageMob 이 목책을 이미 처리한다(js/mob.js). */
    if (typeof MOB_LAIRS !== 'undefined') {
      for (const lair of MOB_LAIRS) {
        if (!lair || lair.dead || !lair.active) continue;
        if (haversine(player.pos, lair.pos) > attackRange || !inArc(lair.pos)) continue;
        out.push({ kind: 'mob', foe: lair, battle: null });
      }
    }
    if (typeof farmingNodes !== 'undefined') {
      const resourceRange = typeof farmingAttackRange === 'function' ? farmingAttackRange(player) : attackRange;
      for (const node of farmingNodes) {
        if (!node || node.depleted) continue;
        if (haversine(player.pos, node.pos) > resourceRange || !inArc(node.pos)) continue;
        out.push({ kind: 'resource', foe: node, battle: null });
      }
    }
    out.sort((a, b) => haversine(player.pos, a.foe.pos) - haversine(player.pos, b.foe.pos));
    return out;
  }

  function swing() {
    if (['dead', 'retreat', 'ferry'].includes(player.state)) return false;
    if (player.combatMotionTimer) return false;
    const aimPos = aimPosNow();
    const hits = swingTargets(aimPos);
    const primary = hits[0] || null;
    // 궁병은 유효 사거리 안의 대상이 있을 때만 활을 당긴다. 근접 병종의 빈 공간 휘두르기는 유지한다.
    if (!primary && player.type === 'arc') return false;
    const at = primary ? primary.foe.pos : (aimPos || player.pos);
    if (typeof player.strike === 'function') {
      if (player.strike(at, primary ? primary.foe : null) === false) return false;
    } else if (typeof player.playCombatMotion === 'function') {
      player.playCombatMotion('strike', at, 380,
        primary ? primary.foe : null);
    }
    if (!primary) return true;

    const shown = Math.round(player.attackTotal || 0);
    let squadHitIdx = 0;
    // 한 발을 그리는 궁병 평타는 조준한 한 대상에게만 적중한다. 근접 휩쓸기는 기존대로 유지한다.
    const damageHits = player.type === 'arc' ? [primary] : hits;
    for (const h of damageHits) {
      if (h.kind === 'resource') {
        if (typeof hitFarmingNode === 'function') hitFarmingNode(h.foe);
        continue;
      }
      if (h.kind === 'mob') {
        // 2026-08-18 — 잡몹을 쓸어 담는 속도에는 부대용 배수·감쇠를 걸지 않는다.
        if (h.foe.dead) continue;
        const mobDamage = typeof TUNE === 'object' ? (TUNE.MOB_PLAYER_DMG ?? 1) : 1;
        const dmg = Math.max(1, Math.round(mobDamage * player.atkMul));
        const c = player.critRoll(dmg);
        const killed = damageMob(h.foe, c.dmg, c.crit, shown);
        if (!killed) h.foe.aggro = true;
        continue;
      }
      if (h.foe.state === 'dead') continue;
      const fall = squadHitIdx === 0 ? 1
        : squadHitIdx === 1 ? tune('WASD_SWING_FALLOFF_2', 0.6)
        : tune('WASD_SWING_FALLOFF_3', 0.35);
      squadHitIdx++;
      const base = duelHitDamage(player, h.foe, tune('WASD_ATK_SQUAD_MUL', 0.5) * fall);
      const c = player.critRoll(base);
      h.foe.loseTroop(gangDmg(c.dmg, h.foe, h.battle), c.crit, player, shown);
    }
    return true;
  }

  /* ---------- 이동 ---------- */
  let walking = false;
  function movePlayer(realDt) {
    /* 2026-08-24 — 클릭을 놓은 뒤에도 남는 공격 모션 중에는 발이 나가지 않게 한다. */
    const v = (attackHeld || player.combatMotionTimer) ? null : inputVec();
    if (!v) {
      player.vel = null;
      if (typeof player.tickStamina === 'function') player.tickStamina(realDt, false);
      if (walking) { player.el.classList.remove('walking'); walking = false; }
      return;
    }
    if (player.path) player.stop();
    if (typeof destMarker !== 'undefined' && destMarker) { destMarker.remove(); destMarker = null; }
    /* 전투·정지 계통이 루트의 walking 클래스를 지워도 로컬 boolean은 그 사실을 모른다.
     * 이동 중에는 DOM을 매 프레임 진실로 맞춰 반복 Shift 뒤 1프레임 정지를 막는다. */
    player.el.classList.add('walking');
    walking = true;
    const br = map.getBearing() * Math.PI / 180;
    const sin = Math.sin(br), cos = Math.cos(br);
    const right = v[0], up = -v[1];
    const sprint = typeof player.tickStamina === 'function'
      ? player.tickStamina(realDt, keys.has('Shift')) : keys.has('Shift');
    player.vel = {
      east: up * sin + right * cos,
      north: up * cos - right * sin,
      sprint,
    };
  }

  /* ---------- 루프 ---------- */
  let last = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0;
    last = ts;
    if (!dt) return;

    if (typeof wasdMode !== 'function' || !wasdMode()) {
      if (ready || grabAt) releaseCamera();
      return;
    }

    if (typeof player === 'undefined' || !player || !player.marker
        || player.state === 'dead' || !inGame()) {
      updateArcherRangeGuide(false);
      if (typeof player !== 'undefined' && player) player.vel = null;
      ready = false; grabAt = 0; return;
    }
    if (!ready) {
      if (!grabAt) { grabAt = ts + tune('WASD_CAM_GRAB_DELAY_MS', 2200); return; }
      if (ts < grabAt) return;
      ready = true; grabCamera();
    }
    updateArcherRangeGuide(true);

    if (gameplayBlocked()) {
      keys.clear();
      attackHeld = false;
      player.vel = null;
      if (walking) { player.el.classList.remove('walking'); walking = false; }
      // 2026-08-21 — 일시정지·공성 메시지는 입력만 막고, 멈춘 판을 둘러보는 카메라는 유지한다.
      if (performance.now() >= holdUntil) applyCamera(dt);
      return;
    }

    /* 2026-08-18 — 자동 퇴각 중 누르고 있던 WASD가 movePlayer()로 들어가면 player.stop()이
     * 퇴각 경로만 지우고 state는 retreat로 남겨, 부활 없이 영원히 점멸했다. 퇴각 이동의 주인은
     * Squad.tick 하나뿐이며 여기서는 입력 속도만 비우고 카메라 추적만 계속한다. */
    if (player.state === 'retreat') {
      player.vel = null;
      if (walking) { player.el.classList.remove('walking'); walking = false; }
      if (performance.now() >= holdUntil) applyCamera(dt);
      return;
    }

    movePlayer(dt);
    /* 적분은 60Hz(rAF)에서 — Squad.tick(20Hz)에 두면 추적 카메라와 박자가 어긋나
     * 캐릭터가 뚝뚝 끊긴다. running(게임오버)·gamePaused(일시정지)·배속은 본편 규칙을 따른다.
     * 2026-08-20 — 던전은 지상 주인공 배수를 상쇄해 미로 설계 기준속도로 보정한다. */
    if (typeof running !== 'undefined' && running
        && typeof player.tickVel === 'function' && typeof timescale !== 'undefined') {
      const dungeonMul = typeof dungeonPlayerMoveMul === 'function' ? dungeonPlayerMoveMul() : 1;
      player.tickVel(dt * timescale * dungeonMul);
    }
    if (attackHeld && ts >= nextSwingAt) {
      /* 2026-08-21 — 예전에는 쿨다운을 먼저 올려 모션 중 입력은 사라지고 450ms만 밀렸다.
       * 못 휘둘렀으면 짧게 미뤄 모션이 끝난 직후 다시 시도한다. */
      nextSwingAt = ts + (swing() === false ? 60 : tune('WASD_ATK_CD', 0.45) * 1000);
    }
    if (performance.now() >= holdUntil) applyCamera(dt);
  }

  addEventListener('load', () => {
    const wait = setInterval(() => {
      if (typeof map === 'undefined' || !map) return;
      clearInterval(wait);
      bindCamera();
      window.__wasd = { cam, aimPosNow, wasdAttackRange, archerRangeData,
        swingTargets, swing, refreshMode, get active() { return ready; },
        get aim() { return aimPosNow(); } };
      refreshMode(false);
      console.info('[wasd] WASD 조작 준비 — 지상 비활성 / 던전 진입 시 자동 전환');
      requestAnimationFrame(frame);
    }, 100);
  });
})();
