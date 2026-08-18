'use strict';
/* ===================================================================
 * ⌨ WASD 이동 + 추적 카메라 + 좌클릭 광역 공격 — WASD 비교판 전용
 *
 * C:\game\temp 의 검증용 프로토타입을 본게임 객체(player·map)에 연결한 파일이다.
 * 위치 적분은 이 파일의 rAF가 Squad.tickVel 을 불러 본편 이동속도·한강 규칙으로 처리한다.
 * =================================================================== */
(function () {
  if (typeof wasdMode !== 'function' || !wasdMode()) return;

  function tune(key, fallback) {
    return typeof TUNE === 'object' ? (TUNE[key] ?? fallback) : fallback;
  }

  /* ---------- 입력 ---------- */
  const keys = new Set();
  const CAP = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1,
                ArrowUp: 1, ArrowLeft: 1, ArrowDown: 1, ArrowRight: 1 };
  addEventListener('keydown', e => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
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
  const cam = { bearing: 0, pitch: 0, zoom: 0, zoomTo: 0 };
  let orbit = null, holdUntil = 0, ready = false, grabAt = 0;
  let wasdCompassEl = null, wasdNavControl = null;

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
    const compass = btn('▲', '북쪽으로 정렬', () => { cam.bearing = 0; cam.pitch = 0; });
    compass.classList.add('wasd-compass');
    wasdNavControl = { onAdd: () => box, onRemove: () => box.remove() };
    map.addControl(wasdNavControl, 'top-right');
    wasdCompassEl = compass;
  }

  function grabCamera() {
    cam.bearing = map.getBearing();
    cam.pitch = Math.min(tune('WASD_PITCH_MAX', 60), map.getPitch());
    cam.zoom = cam.zoomTo = map.getZoom();
    map.dragPan.disable(); map.dragRotate.disable(); map.scrollZoom.disable();
    map.doubleClickZoom.disable(); map.keyboard.disable(); map.touchZoomRotate.disable();
    if (map.touchPitch) map.touchPitch.disable();
    swapNavControl();
  }

  function bindCamera() {
    const c = map.getContainer();
    c.addEventListener('pointerdown', e => {
      if (!ready) return;
      /* 2026-08-18 — 성·상점 등 기능 마커 클릭은 공격에서 빼되, 적과 몹 그림은 그대로
       * 공격 입력으로 받는다. 전부 막으면 큰 여우·곰은 그림을 정확히 누를수록 공격이 안 된다. */
      const marker = e.target && e.target.closest ? e.target.closest('.maplibregl-marker') : null;
      const attackMarker = marker && (marker.classList.contains('mob-marker')
        || marker.classList.contains('mob-lair-marker') || marker.classList.contains('enemy-unit'));
      if (marker && !attackMarker) return;
      if (e.button === 0) {
        attackHeld = true; aimAt(e);
        if (attackMarker) {
          swing();
          nextSwingAt = performance.now() + tune('WASD_ATK_CD', 0.45) * 1000;
        }
        return;
      }
      orbit = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { c.setPointerCapture(e.pointerId); } catch (_) {}
    });
    c.addEventListener('pointermove', e => {
      aimAt(e);
      if (!orbit || e.pointerId !== orbit.id) return;
      cam.bearing += (e.clientX - orbit.x) * 0.30;
      cam.pitch = Math.max(0, Math.min(tune('WASD_PITCH_MAX', 60),
        cam.pitch - (e.clientY - orbit.y) * 0.25));
      orbit.x = e.clientX; orbit.y = e.clientY;
    });
    const end = e => {
      if (e.button === 0) attackHeld = false;
      if (!orbit || e.pointerId !== orbit.id) return;
      try { c.releasePointerCapture(orbit.id); } catch (_) {}
      orbit = null;
      holdUntil = performance.now() + 120;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', e => {
      if (!ready) return;
      e.preventDefault();
      cam.zoomTo = Math.max(tune('WASD_ZOOM_MIN', 13),
        Math.min(tune('WASD_ZOOM_MAX', 19), cam.zoomTo - e.deltaY * 0.0025));
    }, { passive: false });
  }

  function applyCamera(dt) {
    /* 🎬 진행 중인 연출(flyTo·easeTo)에는 양보한다. 게임이 카메라 연출을 쓰는 곳이
     * 시작 flyTo 말고도 있다 — 튜토리얼 공성 이동의 카메라를 매 프레임 덮지 않는다.
     * 우리 자신의 jumpTo 는 동기 완료라 다음 프레임에는 isMoving 이 false 다. */
    if (typeof map.isMoving === 'function' && map.isMoving()) return;
    if (cam.bearing > 180) cam.bearing -= 360;
    else if (cam.bearing < -180) cam.bearing += 360;

    const z = cam.zoom + (cam.zoomTo - cam.zoom) * (1 - Math.exp(-12 * dt));
    cam.zoom = Math.abs(z - cam.zoomTo) < 0.0005 ? cam.zoomTo : z;

    const cur = map.getCenter();
    const a = 1 - Math.exp(-tune('WASD_CAM_K', 6) * dt);
    const lng = cur.lng + (player.pos[0] - cur.lng) * a;
    const lat = cur.lat + (player.pos[1] - cur.lat) * a;
    if (Math.abs(lng - cur.lng) < 1e-9 && Math.abs(lat - cur.lat) < 1e-9
        && cam.zoom === map.getZoom() && cam.bearing === map.getBearing()
        && cam.pitch === map.getPitch()) return;
    map.jumpTo({ center: [lng, lat], zoom: cam.zoom, bearing: cam.bearing, pitch: cam.pitch });
    if (wasdCompassEl) wasdCompassEl.style.transform = `rotate(${-cam.bearing}deg)`;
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
    const attackArc = tune('WASD_ATK_ARC', 240);
    const attackRange = tune('WASD_ATK_RANGE', 50);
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
    out.sort((a, b) => haversine(player.pos, a.foe.pos) - haversine(player.pos, b.foe.pos));
    return out;
  }

  function swing() {
    if (['dead', 'retreat', 'ferry'].includes(player.state)) return;
    const aimPos = aimPosNow();
    const hits = swingTargets(aimPos);
    const at = hits.length ? hits[0].foe.pos : (aimPos || player.pos);
    if (typeof player.playCombatMotion === 'function') {
      player.playCombatMotion('strike', at, 380,
        hits.length && hits[0].kind === 'squad' ? hits[0].foe : null);
    }
    if (!hits.length) return;

    const shown = Math.round(player.attackTotal || 0);
    let squadHitIdx = 0;
    for (const h of hits) {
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
  }

  /* ---------- 이동 ---------- */
  let walking = false;
  function movePlayer(realDt) {
    const v = attackHeld ? null : inputVec();
    if (!v) {
      player.vel = null;
      if (typeof player.tickStamina === 'function') player.tickStamina(realDt, false);
      if (walking) { player.el.classList.remove('walking'); walking = false; }
      return;
    }
    if (player.path) player.stop();
    if (typeof destMarker !== 'undefined' && destMarker) { destMarker.remove(); destMarker = null; }
    if (!walking) { player.el.classList.add('walking'); walking = true; }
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

    if (typeof player === 'undefined' || !player || !player.marker
        || player.state === 'dead' || !inGame()) {
      if (typeof player !== 'undefined' && player) player.vel = null;
      ready = false; grabAt = 0; return;
    }
    if (!ready) {
      if (!grabAt) { grabAt = ts + tune('WASD_CAM_GRAB_DELAY_MS', 2200); return; }
      if (ts < grabAt) return;
      ready = true; grabCamera();
    }

    if (typeof gamePaused !== 'undefined' && gamePaused) {
      player.vel = null;
      if (walking) { player.el.classList.remove('walking'); walking = false; }
      // 2026-08-18 — 일시정지는 이동·공격만 멈추며, 멈춘 판을 둘러보는 카메라는 유지한다.
      if (performance.now() >= holdUntil) applyCamera(dt);
      return;
    }

    movePlayer(dt);
    /* 적분은 60Hz(rAF)에서 — Squad.tick(20Hz)에 두면 추적 카메라와 박자가 어긋나
     * 캐릭터가 뚝뚝 끊긴다. running(게임오버)·gamePaused(일시정지)·배속은 본편 규칙을 따른다. */
    if (typeof running !== 'undefined' && running
        && typeof player.tickVel === 'function' && typeof timescale !== 'undefined') {
      player.tickVel(dt * timescale);
    }
    if (attackHeld && ts >= nextSwingAt) {
      nextSwingAt = ts + tune('WASD_ATK_CD', 0.45) * 1000;
      swing();
    }
    if (performance.now() >= holdUntil) applyCamera(dt);
  }

  addEventListener('load', () => {
    const help = document.getElementById('control-help');
    if (help) help.innerHTML = 'W·A·S·D 이동 · Shift 스태미너 질주 · 좌클릭 공격 · 드래그 시야 회전 · 휠 줌<br>×10 배속은 테스트용';
    /* 2026-08-18 — 스태미너 바는 WASD 판 전용이다. 원판에는 질주가 없으므로 숨겨 둔다.
     * 부모판 공유 파일인 hud.js에는 wasdMode 분기를 넣지 않는다. */
    const staminaFill = document.getElementById('hud-stamina-fill');
    const staminaBar = staminaFill && staminaFill.closest ? staminaFill.closest('.bar.stamina') : null;
    if (staminaBar) staminaBar.classList.remove('hidden');
    const wait = setInterval(() => {
      if (typeof map === 'undefined' || !map) return;
      clearInterval(wait);
      bindCamera();
      window.__wasd = { cam, aimPosNow, swingTargets, swing, get aim() { return aimPosNow(); } };
      console.info('[wasd] WASD 조작 활성 — 이동 / 드래그 회전 / 휠 줌 / 좌클릭 공격');
      requestAnimationFrame(frame);
    }, 100);
  });
})();
