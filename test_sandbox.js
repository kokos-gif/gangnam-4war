/* ===================================================================
 * test_sandbox.js — 테스트 서버 전용 실험실  ⚠ 본판은 이 파일을 절대 부르지 않는다
 *
 * 무엇인가
 *   아직 게임에 없는 것(던전·공성전 등)을 '진짜 게임 위에서' 만들어 보는 자리.
 *   index_test.html의 [샌드박스 적재] 버튼을 누를 때만 iframe 안에 주입된다.
 *   프레임을 새로고침하면 흔적 없이 사라진다 — 본판 파일은 한 글자도 바뀌지 않는다.
 *
 * 왜 이렇게 하나
 *   새 시스템을 본판에 바로 넣으면, 재미없다고 판명났을 때 걷어내는 비용이 크고
 *   그 사이에 다른 곳(저장 스키마·0-diff 공유 파일·admin 커버리지)이 함께 오염된다.
 *   여기서 먼저 굴려 보고, 살아남은 것만 본판으로 옮긴다.
 *
 * 규칙
 *   1. 본판 함수를 '고치지' 말고 '감싸라'. 원본은 sb._orig에 보관해 되돌릴 수 있게.
 *   2. 새 전역은 전부 sb 아래에 둔다. 본판 이름과 충돌하면 즉시 티가 나야 한다.
 *   3. 여기서 검증된 것만 본판에 옮긴다. 옮길 때는 이 파일에서 지운다(두 벌 유지 금지).
 *   4. 이 파일은 서버 DEV_PAGES에 있어 `npm start`(공개)에서는 404다.
 * =================================================================== */
'use strict';
(function () {
  const sb = {
    _orig: {},
    log(msg, cls) { if (typeof log === 'function') log('🧪 ' + msg, cls || 't-info'); else console.log(msg); },
    help() {
      return 'sb.siege(동) · sb.dungeon(동) · sb.status() · sb.reset() — 자세히는 sb.commands()';
    },
    commands() {
      return [
        'sb.status()          현재 샌드박스 상태',
        'sb.siege("대치동")    공성전 프로토타입 시작 (성 내구도 소모)',
        'sb.siegeTick(n)      공성 n회 강제 진행 (관찰용)',
        'sb.dungeon("대치동")  던전 프로토타입 입장 (씬 오버레이)',
        'sb.dungeonExit()     던전 나가기',
        'sb.reset()           샌드박스가 바꾼 것 되돌리기',
      ].join('\n');
    },

    /* ============================================================
     * 공성전 프로토타입
     * 본판 상태: castleHP(동)이 값은 내지만 아무 데서도 소모되지 않는다
     *            (STARTSESSION '④ 성 내구도 공성 메커닉 — 값만 있고 미연결').
     * 여기서 시험하는 것: 내구도를 실제로 깎으면 점령이 재미있어지는가?
     *   · 지금 점령은 '거점 반경에 서 있으면 게이지가 찬다'(속도전)
     *   · 공성은 '성을 때려 내구도를 0으로 만들어야 점령이 시작된다'(공방전)
     *   → 둘 중 무엇이 나은지는 붙여 보고 굴려 봐야 안다.
     * ⚠ 밸런스 수치는 일부러 sb.cfg에 따로 뒀다. 본판 TUNE을 오염시키지 않는다.
     * ============================================================ */
    cfg: {
      hitPerStrike: 25,     // 1회 타격당 내구도 감소
      strikeInterval: 1.0,  // 타격 간격(게임초)
      range: 220,           // 공성 가능 거리(m)
      rewardGold: 30,       // 함락 보상
    },
    _siege: null,

    siege(gu) {
      if (typeof castleHP !== 'function') return '이 판에는 castleHP가 없습니다(강남판 전용)';
      if (!player) return '먼저 출정하세요';
      if (!GU_OFFICE[gu]) return `${gu}: 그런 영역이 없습니다`;
      if (guFaction(gu) === playerKingdom) return `${gu}은(는) 이미 아군 영토입니다`;
      const max = castleHP(gu);
      this._siege = { gu, hp: max, max, timer: 0, done: false };
      this.log(`공성 개시 — ${gu} 내구도 ${max}. ${this.cfg.range}m 안에 있으면 자동으로 때립니다`, 't-battle');
      this._hookLoop();
      return { 대상: gu, 내구도: max, 사거리: this.cfg.range };
    },
    siegeTick(n = 10) {
      if (!this._siege) return '진행 중인 공성이 없습니다';
      for (let i = 0; i < n && !this._siege.done; i++) this._strike(true);
      return this.status();
    },
    _strike(force) {
      const s = this._siege;
      if (!s || s.done) return;
      const d = haversine(player.pos, GU_OFFICE[s.gu]);
      if (!force && d > this.cfg.range) return;
      // 공격력 배수를 그대로 반영 — 무기 등급이 공성 속도에 드러나게
      const dmg = Math.max(1, Math.round(this.cfg.hitPerStrike * (player.atkMul || 1)));
      s.hp = Math.max(0, s.hp - dmg);
      if (typeof floatText === 'function') floatText(GU_OFFICE[s.gu], `-${dmg}`);
      if (s.hp <= 0) {
        s.done = true;
        const got = typeof addGold === 'function' ? addGold(this.cfg.rewardGold) : 0;
        this.log(`🏯 ${s.gu} 성문 돌파! 내구도 0 — +${got}냥. 이제 거점을 점령할 수 있습니다`, 't-win');
        if (typeof updateHUD === 'function') updateHUD();
      }
    },
    _hookLoop() {
      if (this._orig.tick) return;           // 이미 감싸둠
      this._orig.tick = window.tick || null;
      const self = this;
      // 본판 tick을 '감싼다' — 원본을 고치지 않는다(규칙 1)
      const origTick = tick;
      window.__sbTick = function () {
        origTick();
        const s = self._siege;
        if (!s || s.done || !player) return;
        s.timer += 1 / 20;                    // 루프가 50ms 간격이므로 근사
        if (s.timer >= self.cfg.strikeInterval) { s.timer = 0; self._strike(false); }
      };
      // setInterval을 갈아끼운다 (startLoop이 다시 걸면 다시 감싼다)
      if (typeof loopTimer !== 'undefined' && loopTimer) clearInterval(loopTimer);
      this._sbTimer = setInterval(window.__sbTick, 50);
      this.log('게임 루프를 샌드박스 루프로 교체했습니다 (sb.reset()으로 복구)');
    },

    /* ============================================================
     * 던전 프로토타입 (뼈대)
     * ⚠ 본격 설계는 보류 상태다 — 착수 전 결정할 것 4가지가 STARTSESSION에 있다:
     *    ① 입구를 어디에 붙일지(국제무역상 마커와 클릭 충돌)
     *    ② 지도 위인가 별도 씬인가 (헌법 3조: 몹은 직선 이동, 라우팅 금지)
     *    ③ 던전 실패 처리 (지금 규칙이면 부대 전멸 = 게임 오버라 너무 가혹)
     *    ④ 파워 커브 (5~8등급을 열면 야전이 시시해진다)
     * 여기서는 ②의 '별도 씬' 안을 눈으로 보기 위한 최소 뼈대만 만든다.
     *   지도와 분리된 DOM 오버레이 + 방 이동 + 몹 배치. 전투는 아직 붙이지 않았다.
     * ============================================================ */
    _dg: null,
    dungeon(gu) {
      if (this._dg) return '이미 던전 안입니다 — sb.dungeonExit()';
      const name = gu || (player && guAt(player.pos)) || '입구';
      const rooms = [
        { id: 0, name: '입구 계단', mobs: 0 },
        { id: 1, name: '지하 상가 통로', mobs: 3 },
        { id: 2, name: '창고 구역', mobs: 4 },
        { id: 3, name: '보스 방', mobs: 1, boss: true },
      ];
      const el = document.createElement('div');
      el.id = 'sb-dungeon';
      el.style.cssText = 'position:fixed;inset:0;z-index:9000;background:linear-gradient(180deg,#0a0d18,#141a2e);'
        + 'color:#e8edf7;font-family:inherit;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px';
      el.innerHTML = `
        <div style="font-size:13px;color:#8792ab">🧪 샌드박스 던전 프로토타입 — 본판에는 없습니다</div>
        <h2 style="font-size:22px">🏚 ${name} 지하</h2>
        <div id="sb-room" style="font-size:16px"></div>
        <div id="sb-mobs" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;max-width:520px;min-height:60px"></div>
        <div style="display:flex;gap:8px">
          <button id="sb-prev" style="padding:8px 16px;border:0;border-radius:8px;background:#2a3350;color:#fff;cursor:pointer">◀ 이전 방</button>
          <button id="sb-next" style="padding:8px 16px;border:0;border-radius:8px;background:#3b82f6;color:#fff;cursor:pointer">다음 방 ▶</button>
          <button id="sb-exit" style="padding:8px 16px;border:0;border-radius:8px;background:#7a2f2f;color:#fff;cursor:pointer">나가기</button>
        </div>
        <div style="font-size:12px;color:#8792ab;max-width:520px;text-align:center;line-height:1.6">
          지도와 분리된 씬이라 헌법 3조(몹 직선 이동·라우팅 금지)와 충돌하지 않는다.<br>
          전투·보상·실패 규칙은 아직 없다 — 결정 4가지가 끝난 뒤에 붙인다.
        </div>`;
      document.body.appendChild(el);
      this._dg = { rooms, idx: 0, el };
      const draw = () => {
        const r = rooms[this._dg.idx];
        el.querySelector('#sb-room').textContent = `${this._dg.idx + 1} / ${rooms.length} — ${r.name}`;
        const mb = el.querySelector('#sb-mobs');
        mb.innerHTML = '';
        const pool = Object.values(MOB_TYPES);
        for (let i = 0; i < r.mobs; i++) {
          const t = pool[Math.floor(Math.random() * pool.length)];
          const d = document.createElement('div');
          d.style.cssText = 'font-size:30px;filter:drop-shadow(0 3px 3px rgba(0,0,0,.5))';
          d.textContent = (r.boss ? '👑' : '') + t.icon;
          d.title = r.boss ? t.boss : t.name;
          mb.appendChild(d);
        }
      };
      el.querySelector('#sb-next').onclick = () => { if (this._dg.idx < rooms.length - 1) { this._dg.idx++; draw(); } };
      el.querySelector('#sb-prev').onclick = () => { if (this._dg.idx > 0) { this._dg.idx--; draw(); } };
      el.querySelector('#sb-exit').onclick = () => this.dungeonExit();
      draw();
      this.log(`던전 프로토타입 입장 — ${rooms.length}개 방`);
      return { 방: rooms.length, 이름: name };
    },
    dungeonExit() {
      if (!this._dg) return '던전 안이 아닙니다';
      this._dg.el.remove(); this._dg = null;
      this.log('던전에서 나왔습니다');
      return 'ok';
    },

    /* ============================================================ */
    status() {
      return {
        공성: this._siege ? { 대상: this._siege.gu, 내구도: `${Math.round(this._siege.hp)} / ${this._siege.max}`, 함락: this._siege.done } : null,
        던전: this._dg ? `${this._dg.idx + 1}/${this._dg.rooms.length}방` : null,
        루프교체: !!this._sbTimer,
        설정: this.cfg,
      };
    },
    reset() {
      if (this._sbTimer) { clearInterval(this._sbTimer); this._sbTimer = null; }
      if (typeof startLoop === 'function') startLoop();   // 본판 루프 복구
      this._siege = null;
      if (this._dg) this.dungeonExit();
      this.log('샌드박스 초기화 — 본판 루프로 복구했습니다');
      return 'ok';
    },
  };

  window.sb = sb;
  window.__sandbox = sb;   // index_test.html이 적재 여부를 확인하는 표식
  if (typeof log === 'function') log('🧪 샌드박스 적재됨 — sb.commands() 로 명령 목록', 't-win');
})();
