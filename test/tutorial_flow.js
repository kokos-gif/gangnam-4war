'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const vm = require('vm');
const { loadGameJoined, ITEM_FILES, LAIR_FILES, TERRITORY_FILES } = require('./_load');
let pendingSheetFailure = null;

const tutorialSource = readSrc(path.join(__dirname, '..', 'js', 'tutorial.js'));
const indexSource = readSrc(path.join(__dirname, '..', 'index.html'));
const introSource = readSrc(path.join(__dirname, '..', 'js', 'intro.js'));
const indexV2Source = readSrc(path.join(__dirname, '..', 'index_v2.html'));
const tuneSource = readSrc(path.join(__dirname, '..', 'tune_defaults.js'));
const squadSource = readSrc(path.join(__dirname, '..', 'js', 'squad.js'));
const styleSource = readSrc(path.join(__dirname, '..', 'style.css'));
const combatSource = readSrc(path.join(__dirname, '..', 'js', 'combat.js'));
const hudSource = readSrc(path.join(__dirname, '..', 'js', 'hud.js'));
const dataSource = readSrc(path.join(__dirname, '..', 'js', 'data.js'));
const defsSource = readSrc(path.join(__dirname, '..', 'item_defs.js'));
const appSource = readSrc(path.join(__dirname, '..', 'js', 'app.js'));
const quickSource = readSrc(path.join(__dirname, '..', 'js', 'quick.js'));
const controlsGuideSource = readSrc(path.join(__dirname, '..', 'js', 'controls_guide.js'));
const advisorSource = readSrc(path.join(__dirname, '..', 'js', 'advisor.js'));
const siegeAlertSource = readSrc(path.join(__dirname, '..', 'js', 'siege_alert.js'));
const vodSource = readSrc(path.join(__dirname, '..', 'js', 'vodcheat.js'));
const iconSource = readSrc(path.join(__dirname, '..', 'js', 'icons.js'));
const audioSource = readSrc(path.join(__dirname, '..', 'js', 'audio.js'));
const hitFxSource = readSrc(path.join(__dirname, '..', 'js', 'hit_fx.js'));
const streakSource = readSrc(path.join(__dirname, '..', 'js', 'streak.js'));
const mobSource = readSrc(path.join(__dirname, '..', 'js', 'mob.js'));
const utilSource = readSrc(path.join(__dirname, '..', 'js', 'util.js'));
const loopSource = readSrc(path.join(__dirname, '..', 'js', 'loop.js'));
const preheatSource = readSrc(path.join(__dirname, '..', 'js', 'preheat.js'));
const raidSource = readSrc(path.join(__dirname, '..', 'js', 'raid.js'));
const toheoSource = readSrc(path.join(__dirname, '..', 'js', 'toheo.js'));
const questSource = readSrc(path.join(__dirname, '..', 'js', 'quests.js'));
const territorySource = readSrc(path.join(__dirname, '..', 'js', 'territory.js'));
const sitesSource = readSrc(path.join(__dirname, '..', 'js', 'sites.js'));
const powerSource = readSrc(path.join(__dirname, '..', 'js', 'power.js'));
const dungeonSource = readSrc(path.join(__dirname, '..', 'js', 'dungeon.js'));
const farmingSource = readSrc(path.join(__dirname, '..', 'js', 'farming.js'));
const saveSource = readSrc(path.join(__dirname, '..', 'js', 'save.js'));
const npcSource = readSrc(path.join(__dirname, '..', 'js', 'npcs.js'));
const diagSource = readSrc(path.join(__dirname, '..', 'js', 'diag.js'));
const dollSource = readSrc(path.join(__dirname, '..', 'js', 'doll.js'));
const wasdSource = readSrc(path.join(__dirname, '..', 'js', 'wasd_move.js'));
const indexV2ScriptSource = readSrc(path.join(__dirname, '..', 'js', 'index_v2.js'));
const deployHeadersSource = readSrc(path.join(__dirname, '..', '_headers'));
const deployBuild = require(path.join(__dirname, '..', 'tools', 'build_dist.js'));
const offlineStylePath = path.join(__dirname, '..', 'map-style.json');
assert(fs.existsSync(offlineStylePath), '오프라인 지도 폴백 map-style.json 누락');
const offlineStyle = JSON.parse(readSrc(offlineStylePath));
assert(offlineStyle.sources.offline
    && offlineStyle.sources.offline.tiles.includes('map_tiles/{z}/{x}/{y}.pbf')
    && offlineStyle.sources.offline.minzoom === 9
    && offlineStyle.sources.offline.maxzoom === 12
    && offlineStyle.layers.length === 10
    && offlineStyle.layers.every(layer => layer.id.startsWith('off-') && layer.type !== 'symbol'),
  '대체지도 소스·z9~12·무라벨 10레이어 계약이 깨졌다');
const mapTileRoot = path.join(__dirname, '..', 'map_tiles');
const mapTileFiles = fs.readdirSync(mapTileRoot).flatMap(z =>
  fs.readdirSync(path.join(mapTileRoot, z)).flatMap(x =>
    fs.readdirSync(path.join(mapTileRoot, z, x)).map(y => path.join(mapTileRoot, z, x, y))));
const mapTileBytes = mapTileFiles.reduce((sum, file) => sum + fs.statSync(file).size, 0);
assert(mapTileFiles.length === 16 && mapTileFiles.every(file => file.endsWith('.pbf'))
    && mapTileBytes > 1.3 * 1048576 && mapTileBytes < 1.5 * 1048576,
  `대체지도 타일이 16장·약 1.36MiB가 아니다 (${mapTileFiles.length}장·${mapTileBytes}바이트)`);
assert(deployBuild.TRACKED_DIRS.includes('map_tiles'), '배포 허용 폴더에 map_tiles가 없다');
assert(fs.existsSync(path.join(__dirname, '..', 'tools', 'fetch_map_tiles.js')),
  '대체지도 재생성 스크립트가 없다');
assert(indexV2Source.includes('js/index_v2.js?v=20260818-wasd1'));
assert(indexV2ScriptSource.includes("location.replace('index.html?wasd=1' + location.hash)"));
assert(indexSource.includes('js/wasd_move.js?v=20260826-toheo1'));
const wasdModeContract = /function wasdMode\(\) \{[\s\S]*?\n\}/.exec(utilSource)?.[0] || '';
assert(wasdModeContract.includes('classic=1') && wasdModeContract.includes('return true;')
    && !wasdModeContract.includes('index_v2\\.html') && !wasdModeContract.includes('dungeonActive'),
  '기본 진입이 WASD 판이 아니거나 index_v2.html 경로에 의존한다');
assert(utilSource.includes('const M_PER_DEG_LAT = 111320'));
assert(utilSource.includes('function mPerDegLng(lat)'));
assert(wasdSource.includes("if (typeof wasdMode !== 'function' || !wasdMode()) {"));
const forbiddenDeployEntries = new Set(['server.js', 'admin.html', 'test.html', 'index_test.html', 'test_sandbox.js']);
assert(![...deployBuild.ROOT_FILES, ...deployBuild.TRACKED_DIRS].some(file => forbiddenDeployEntries.has(file)),
  '정적 배포 허용목록에 개발 파일이 들어갔다');
const deployHosts = [...new Set([...deployHeadersSource.matchAll(/https:\/\/([a-z0-9.-]+)/gi)].map(match => match[1]))].sort();
assert(!deployHeadersSource.includes("'unsafe-eval'")
    && /^\/$/m.test(deployHeadersSource) && /^\/index\.html$/m.test(deployHeadersSource)
    && /^\/\*\.html$/m.test(deployHeadersSource),
  '정적 CSP에 unsafe-eval이 있거나 루트·HTML 헤더 규칙이 빠졌다');
assert.deepStrictEqual(deployHosts, [
  'nominatim.openstreetmap.org', 'router.project-osrm.org',
  'routing.openstreetmap.de', 'tiles.openfreemap.org',
], '정적 CSP 외부 호스트가 실제 사용처 4곳과 다르다');
assert(wasdSource.includes('function swapNavControl()'));
assert(wasdSource.includes('map.removeControl(wasdNavControl)'));
assert(wasdSource.includes("tune('WASD_CAM_YIELD_MAX_MS', 2200)"));
assert(wasdSource.includes('cam.zoom = cam.zoomTo = map.getZoom()'));
assert(wasdSource.includes("tune('WASD_CAM_GRAB_DELAY_MS', 2200)"));
assert(wasdSource.includes("btn('+', '확대'"));
assert(wasdSource.includes("btn('−', '축소'"));
assert(wasdSource.includes("btn('▲', '북쪽으로 정렬·주인공 가운데'"));
assert(wasdSource.includes('if (e.button === 1)'));
assert(wasdSource.includes('cam.offset = [cam.offset[0] + before.lng - after.lng'));
assert(wasdSource.includes("c.addEventListener('contextmenu'"));
assert(appSource.includes('window.navControl = navControl'));
assert(indexSource.includes('<span class="menu-title">지도</span>')
    && indexSource.includes('id="tilt-btn" class="mini-btn">2D / 3D</button>')
    && indexSource.includes('id="basemap-btn" class="mini-btn" type="button">지도변경</button>'),
  '메뉴 지도 줄이 2D/3D와 대체지도 버튼으로 나뉘지 않았다');
assert(appSource.includes("const REMOTE_MAP_SOURCES = ['openmaptiles', 'ne2_shaded']")
    && appSource.includes('function withAbsoluteTiles(')
    && appSource.includes('async function ensureOfflineBase(')
    && appSource.includes('async function setBaseMap(offline)')
    && appSource.includes('function watchBaseMapTiles()'),
  '대체지도 절대 URL·준비·양방향 전환·밴 감지 골격이 없다');
assert(appSource.includes("remoteVisBackup[l.id] = map.getLayoutProperty(l.id, 'visibility') || 'visible'")
    && appSource.includes("map.setLayoutProperty(l.id, 'visibility', remoteVisBackup[l.id])")
    && appSource.includes('onlineMinZoomBackup = map.getMinZoom()')
    && appSource.includes('map.setMinZoom(onlineMinZoomBackup)')
    && appSource.includes("caches[id].reload()"),
  '온라인 복귀가 라벨 가시성·최소 줌·실패 타일 캐시를 복원하지 않는다');
assert(appSource.includes("map.addLayer({\n              id: 'base-water-fill'")
    && appSource.includes("}, 'off-rail');"),
  '로컬 한강 폴백이 대체지도 도로 위를 덮는다');
assert(appSource.includes("document.getElementById('basemap-btn').addEventListener('click'")
    && appSource.includes('setBaseMap(!offlineBaseOn)')
    && appSource.includes('bmBtn.disabled = true')
    && !appSource.includes('map.setStyle('),
  '지도변경 버튼·로컬 부팅 잠금이 없거나 setStyle로 게임 레이어를 지운다');
assert(appSource.includes("if (typeof wasdMode === 'function' && wasdMode() && window.__wasd)"));
assert(styleSource.includes('.wasd-nav button {'));
assert(appSource.includes("if (typeof wasdMode === 'function' && wasdMode()) return;")
  && appSource.includes('commandMove([ev.lngLat.lng, ev.lngLat.lat]);'));
assert(mobSource.includes('WASD 판에서는 몹 마커 클릭 자동추격을 쓰지 않는다'));
assert(mobSource.includes("if (typeof wasdMode === 'function' && wasdMode()) return;\n    // 아직 접근 중"));
assert(wasdSource.includes("if (typeof MOB_LAIRS !== 'undefined')"));
assert(wasdSource.includes("out.push({ kind: 'mob', foe: lair, battle: null })"));
assert(wasdSource.includes("console.info('[wasd] WASD 조작 준비"));
assert(wasdSource.includes('function refreshMode(immediate = false)'));
assert(wasdSource.includes("marker.classList.contains('mob-marker')"));
assert(wasdSource.includes("marker.classList.contains('mob-lair-marker')"));
assert(wasdSource.includes("marker.classList.contains('enemy-unit')"));
assert(wasdSource.includes('if (marker && !attackMarker) return;'));
assert(wasdSource.includes('function wasdAttackRange(sq = null)'));
assert(wasdSource.includes("if (!unit || unit.type !== 'arc') return Math.max(melee * mountMul, own);"));
assert(!wasdSource.includes("!['arc', 'spear'].includes(sq.type)"));
assert(!wasdSource.includes("['arc', 'spear'].includes(player.type)"));
assert(wasdSource.includes("tune('ARCHER_RANGE', 150)"));
assert(wasdSource.includes("if (!primary && player.type === 'arc') return false;"));
assert(wasdSource.includes('player.strike(at, primary ? primary.foe : null)'));
assert(wasdSource.includes("const ARCHER_RANGE_SOURCE = 'wasd-archer-range'"));
/* 2026-08-24 — 빨강이 지도를 덮지 않도록 투명도만 낮추고 색·점선은 유지한다. */
assert(wasdSource.includes("'line-opacity': 0.42, 'line-dasharray': [1, 1.4]"),
  '공격범위 투명도가 다시 올라갔다 — 지도가 빨강에 덮인다');
/* 2026-08-24 — 클릭을 놓은 뒤 남은 공격 모션 중 이동이 새지 않게 한다. */
assert(/const v = \(attackHeld \|\| player\.combatMotionTimer\) \? null : inputVec\(\)/.test(wasdSource),
  '공격 모션 중에 이동이 살아 있다 — 쏘면서 달린다');
assert(!/const v = attackHeld \? null : inputVec\(\)/.test(wasdSource),
  '옛 반쪽 이동 게이트가 남아 있다');
assert(wasdSource.includes("geometry: { type: 'LineString', coordinates }"));
assert(indexSource.includes('id="control-help"'));
const controlsGuideAsset = path.join(__dirname, '..', 'img', 'ui', 'controls_guide.webp');
const skillIconAsset = path.join(__dirname, '..', 'img', 'ui', 'skill_icons_12.png');
assert(indexSource.includes('id="controls-guide"') && indexSource.includes('id="controls-guide-ok"')
    && indexSource.includes('id="controls-guide-btn"')
    && indexSource.includes('img/ui/controls_guide.webp?v=20260826-guide1')
    && indexSource.includes('js/controls_guide.js?v=20260826-guide1'),
  '조작 안내 그림·실제 확인 버튼·메뉴 재열기 배선이 빠졌다');
assert(fs.existsSync(controlsGuideAsset) && fs.statSync(controlsGuideAsset).size < 1048576
    && fs.existsSync(skillIconAsset) && fs.statSync(skillIconAsset).size < 1048576,
  '조작 안내 또는 12칸 스킬 시트가 없거나 1MiB를 넘는다');
const tutorialSkipHandlerAt = tutorialSource.indexOf("getElementById('tutorial-skip-btn').addEventListener");
const tutorialSkipGuideAt = tutorialSource.indexOf('await showControlsGuideBeforeTutorial()', tutorialSkipHandlerAt);
const tutorialSkipDoneAt = tutorialSource.indexOf('tutorialMarkDone(null)', tutorialSkipHandlerAt);
const tutorialBeginHandlerAt = tutorialSource.indexOf('async function tutorialBeginPicked()');
const controlsGuideAwaitAt = tutorialSource.indexOf('await showControlsGuideBeforeTutorial()', tutorialBeginHandlerAt);
const tutorialStartAt = tutorialSource.indexOf('await startGame(');
assert(controlsGuideAwaitAt >= 0 && tutorialStartAt > controlsGuideAwaitAt
    && tutorialSkipHandlerAt >= 0 && tutorialSkipGuideAt > tutorialSkipHandlerAt
    && tutorialSkipDoneAt > tutorialSkipGuideAt
    && (tutorialSource.match(/await showControlsGuideBeforeTutorial\(\)/g) || []).length === 2
    && controlsGuideSource.includes('function showControlsGuideBeforeTutorial()')
    && controlsGuideSource.includes("ov.addEventListener('keydown'")
    && controlsGuideSource.includes('e.preventDefault();')
    && controlsGuideSource.includes('e.stopPropagation();')
    && !controlsGuideSource.includes('localStorage') && !loopSource.includes('showControlsGuideOnce'),
  '조작 안내가 튜토리얼·훈련 건너뛰기 전에 기다리지 않거나 닫는 키가 첫 전투 입력으로 샌다');
assert(styleSource.includes("--skill-sheet: url('img/ui/skill_icons_12.png?v=20260826-skillicon1')")
    && /\.q-slot\.skill::before \{[^}]*inset:\s*-4px;[^}]*background-size:\s*400% 300%;[^}]*opacity:\s*\.78/.test(styleSource)
    && /\.q-skill-name \{[^}]*position:\s*absolute;[^}]*bottom:\s*3px;[^}]*background:\s*rgba\(247,240,222,\.94\)/.test(styleSource)
    && styleSource.includes('#quick-grid[data-skill-type="inf"] { --skill-y: 0%; }')
    && styleSource.includes('#quick-grid[data-skill-type="arc"] { --skill-y: 50%; }')
    && styleSource.includes('#quick-grid[data-skill-type="spear"] { --skill-y: 100%; }')
    && quickSource.includes('grid.dataset.skillType = skillType;')
    && quickSource.includes('`type:${skillType}|guide:${guidePulse}|skills:${skillSig}|`'),
  '병종 3행×스킬 4열 시트 또는 글씨와 분리된 반투명 그림 레이어가 빠졌다');
assert(indexSource.includes('<div class="quest-tour-head"><b>퀘스트</b></div>')
    && !indexSource.includes('<span>아무 순서로</span>')
    && !styleSource.includes('.quest-tour-head span'),
  '퀘스트 머리에서 옛 순서 안내 문구나 전용 스타일이 남아 있다');
assert(wasdSource.includes("? 'W·A·S·D 이동 · Shift 스태미너 질주 · 좌클릭 공격"));
assert(tutorialSource.includes("text: (typeof wasdMode === 'function' && wasdMode())"));
assert(tutorialSource.includes('W A S D 로 움직이고 Shift 로 달립니다. 좌클릭하면 앞쪽의 적이 한꺼번에 맞습니다.'));
assert(!loopSource.includes('⌨ W·A·S·D로 이동하고'), '옛 입성 로그가 남아 있다 — 손절부인 배너와 중복');
assert(loopSource.includes("if (typeof tickAdvisor === 'function') tickAdvisor(gdt);"));
assert(loopSource.includes("if (typeof resetAdvisorRuntimeState === 'function') resetAdvisorRuntimeState();"));
assert(indexSource.includes('id="advisor-banner"'));
assert(indexSource.includes('js/advisor.js?v=20260826-siege1'));
assert(indexSource.includes('손절부인 우상향(右上向)'));
assert(advisorSource.includes('W·A·S·D로 움직이고, Shift로 질주하고, 좌클릭으로 앞쪽을 벱니다. 지도를 클릭해도 행군합니다. 무릇 판세란 우상향이어야 하는 법.')
    && advisorSource.includes('공력은 스킬 넷이 함께 쓰는 자원입니다. 적을 처치하면 차오르고, 급할 땐 T의 공력 물약을 드십시오. 바닥에서 파는 자, 고점에서 웁니다.')
    && advisorSource.includes('Shift 질주는 초록 스태미너를 씁니다. 바닥나면 걸으면서 차오르길 기다려야 합니다. 급등 뒤엔 조정이 오는 법 — 배분이 승부입니다.'),
  '손절부인 확정 원고 세 건이 바뀌었다');
assert(advisorSource.includes("key: 'injured'")
    && advisorSource.includes('부상병은 죽은 것이 아니라 물려 있는 것입니다.')
    && advisorSource.includes("advisorTune('ADVISOR_INJURED_TIP', 12)")
    && advisorSource.includes("typeof tonicUnlocked === 'function' && tonicUnlocked()")
    && advisorSource.includes("key: 'research'")
    && advisorSource.includes('우상향은 종목이 아니라 복리에서 옵니다.')
    && advisorSource.includes("advisorTune('ADVISOR_RESEARCH_TIP_GOLD', 40)")
    && advisorSource.includes('Number(player.gold)'),
  '부상병 치료소·개발 조언의 조건이 빠졌다');
const introTipAt = advisorSource.indexOf("key: 'intro'");
const meritTipAt = advisorSource.indexOf("key: 'merit'");
const mpTipAt = advisorSource.indexOf("key: 'mp'");
assert(introTipAt >= 0 && meritTipAt > introTipAt && mpTipAt > meritTipAt
    && advisorSource.includes("advisorTune('ADVISOR_MERIT_TIP_SEC', 25)")
    && advisorSource.includes("typeof nextRank === 'function' ? nextRank() : null")
    && advisorSource.includes("typeof wins === 'number' && wins < nr.need")
    && advisorSource.includes('적 부대를 물리치면 1, 소굴 몹은 0.25입니다')
    && advisorSource.includes('특임대가 되어야 기마훈련소가 열립니다.'),
  '첫 조작 안내 다음의 전과 벌이·기마훈련소 조언이 빠졌다');
const researchTipAt = advisorSource.indexOf("key: 'research'");
const cavalryTipAt = advisorSource.indexOf("key: 'cavalry'");
const endgameTipAt = advisorSource.indexOf("key: 'endgame'");
assert(researchTipAt >= 0 && cavalryTipAt > researchTipAt && endgameTipAt > cavalryTipAt
    && advisorSource.includes('전직하면 이동 ×1.67에 공격 +30%, 그리고 본성 공성이 열립니다.')
    && advisorSource.includes('우상향의 끝은 언제나 남의 집 대문이었습니다.')
    && advisorSource.includes('return !!player.elite && !player.mounted;')
    && advisorSource.includes('return !!player.mounted;'),
  '기병 전직·던전·공성 조언의 문안, 조건 또는 우선순위가 깨졌다');
assert(advisorSource.includes('sessionStorage.getItem(`advisorSeen_${key}_v1`)')
    && advisorSource.includes('sessionStorage.setItem(`advisorSeen_${key}_v1`, \'1\')')
    && advisorSource.includes("tutorialModeActive()) return")
    && advisorSource.includes('textEl.textContent = tip.text')
    && advisorSource.includes("el.addEventListener('click', hideAdvisorBanner)"),
  '손절부인 배너의 세션 1회·튜토리얼 차단·CSP 안전 닫기 계약이 깨졌다');
assert(advisorSource.includes('function resetAdvisorRuntimeState()')
    && advisorSource.includes('clearTimeout(advisorState.hideTimer)')
    && !indexSource.includes('onclick='),
  '손절부인 배너 타이머 리셋이 없거나 인라인 이벤트가 추가됐다');
assert(advisorSource.includes("k.startsWith('advisorSeen_')")
    && advisorSource.includes('advisorState.seen'),
  '새 판이면 안내 기록을 비워 우상향이 다시 나와야 한다');
{
  let storageBlocked = false;
  const storage = {
    advisorSeen_intro_v1: '1',
    getItem(key) { if (storageBlocked) throw new Error('blocked'); return this[key] || null; },
    setItem(key, value) { if (storageBlocked) throw new Error('blocked'); this[key] = String(value); },
    removeItem(key) { if (storageBlocked) throw new Error('blocked'); delete this[key]; },
  };
  const advisorSandbox = {
    TUNE: {}, sessionStorage: storage,
    document: { getElementById: () => null },
    setTimeout: () => 1, clearTimeout: () => {},
  };
  vm.runInNewContext(`${advisorSource}\nthis.__advisorProbe = {
    seen: advisorSeen, mark: advisorMarkSeen, reset: resetAdvisorRuntimeState,
  };`, advisorSandbox);
  assert.strictEqual(advisorSandbox.__advisorProbe.seen('intro'), true,
    '저장된 우상향 안내 기록을 읽지 못한다');
  advisorSandbox.__advisorProbe.reset();
  assert.strictEqual(storage.advisorSeen_intro_v1, undefined,
    '새 판 초기화가 이전 우상향 안내 기록을 지우지 않는다');
  assert.strictEqual(advisorSandbox.__advisorProbe.seen('intro'), false,
    '새 판 초기화 뒤 첫 우상향 안내가 다시 열리지 않는다');
  storageBlocked = true;
  assert.strictEqual(advisorSandbox.__advisorProbe.seen('mp'), false,
    '세션 저장소가 막히면 우상향 안내를 이미 본 것으로 잘못 처리한다');
  advisorSandbox.__advisorProbe.mark('mp');
  assert.strictEqual(advisorSandbox.__advisorProbe.seen('mp'), true,
    '세션 저장소가 막혀도 한 판 안에서는 같은 우상향 안내를 반복하면 안 된다');
}
assert(advisorSource.includes('function advisorDungeonTip()')
    && advisorSource.includes("advisorSeen('dungeonPill')")
    && advisorSource.includes("advisorMarkSeen('dungeonPill')")
    && advisorSource.includes('최상층까지 밀면 황금상자가 열립니다.')
    && advisorSource.includes('공격·방어·이동·공격속도')
    && dungeonSource.includes("if (typeof advisorDungeonTip === 'function') advisorDungeonTip();"),
  '던전 입장 순간 세션 1회 황금상자·황금환약 안내가 빠졌다');
assert(styleSource.includes('width: min(60vw, 720px)')
    && styleSource.includes('left: 36%; right: 7%; top: 15%; bottom: 17%')
    && styleSource.includes('font-size: clamp(17px, 2.1vw, 28px)')
    && styleSource.includes('font-weight: 900')
    && styleSource.includes('font-size: clamp(13px, 1.5vw, 20px)')
    && styleSource.includes('z-index: 1200'),
  '손절부인 제목 강조·본문 크기·화선지 배치·비차단 층위 계약이 깨졌다');
assert(tuneSource.includes('ADVISOR_SHOW_SEC: 8')
    && tuneSource.includes('ADVISOR_GAP_SEC: 12')
    && tuneSource.includes('ADVISOR_INTRO_DELAY_SEC: 2')
    && tuneSource.includes('ADVISOR_MERIT_TIP_SEC: 25')
    && tuneSource.includes("['ADVISOR_MERIT_TIP_SEC', '전과 안내 시점'")
    && tuneSource.includes('ADVISOR_MP_TIP_PCT: 30')
    && tuneSource.includes('ADVISOR_INJURED_TIP: 12')
    && tuneSource.includes('ADVISOR_RESEARCH_TIP_GOLD: 40'),
  '손절부인 배너의 표시 시간·간격·안내 문턱 기본값이 바뀌었다');
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'tutorial', 'woo_sang_hyang.webp')),
  '손절부인 배너 그림이 없다');
assert(wasdSource.includes('player.vel = {'));
assert(!wasdSource.includes('player.pos = next'));
assert(squadSource.includes('tickVel(gdt)'));
assert(squadSource.includes("['dead', 'retreat', 'ferry'].includes(this.state)"));
assert(!squadSource.includes("['dead', 'retreat', 'ferry', 'battle'].includes(this.state)"));
assert(!squadSource.includes("if (this.vel && this.state !== 'retreat'"));
assert(wasdSource.includes('player.tickVel(dt * timescale * dungeonMul)'));
assert(!wasdSource.includes("if (player.state === 'battle')"));
assert(!wasdSource.includes('!fleeFromBattle()'));
assert(wasdSource.includes("tune('WASD_ATK_SQUAD_MUL', 0.5) * fall"));
assert(wasdSource.includes("tune('WASD_SWING_FALLOFF_2', 0.6)"));
assert(wasdSource.includes("tune('WASD_SWING_FALLOFF_3', 0.35)"));
assert(wasdSource.includes('let squadHitIdx = 0'));
assert(combatSource.includes("s.faction === 'player' && typeof wasdMode === 'function' && wasdMode()"));
assert(combatSource.includes('Math.max(breakAt, b.a.engageRange, b.b.engageRange)'));
assert(wasdSource.includes("addEventListener('blur', () => {"));
assert(wasdSource.includes('if (typeof player !== \'undefined\' && player) player.vel = null;'));
assert(!wasdSource.includes('window.commandMove ='));
assert(!wasdSource.includes('window.huntMob ='));
assert(squadSource.includes('this.path = null; this.vel = null;'));
assert(squadSource.includes("* (TUNE.WASD_SPEED_MUL ?? 1)"));
assert(!wasdSource.includes('KeyQ') && !wasdSource.includes('KeyE'), 'Q/E 빠른칸과 카메라 회전 키가 충돌합니다');
assert(tutorialSource.includes("const TUTORIAL_DONE_KEY = 'tutorialDone_v3'"));
assert(!tutorialSource.includes("tutorialSafeGet('gangnamSave_v1')"));
assert(tutorialSource.includes('sessionStorage.setItem(key, value)'));
assert(tutorialSource.includes("tutorialSessionGet(TUTORIAL_DONE_KEY) === '1'"));
assert(!tutorialSource.includes('tutorialSafeSet(TUTORIAL_DONE_KEY'));
assert(tutorialSource.includes('tutorialPickType = tutorialSelectedStartType'));
assert(tutorialSource.includes("document.getElementById('tutorial-begin-btn').disabled = false"));
assert(appSource.includes('https://tiles.openfreemap.org/styles/liberty'));
assert(!indexSource.includes('id="tutorial-nation-step"'));
assert(indexSource.includes('실제 소속은 훈련 뒤 고를 국가로 결정됩니다.'));
assert(!indexSource.includes('id="addr-input"'));
assert.strictEqual((indexSource.match(/class="main-kingdom-btn"/g) || []).length, 4);
/* 2026-08-24 — 시작 화면에는 국가 선택에 필요한 문구만 남기고, 국가별 성격은 표에서 채운다. */
assert(!indexSource.includes('본게임에서 이끌 국가를 선택하세요'), '시작 화면 안내문이 안 지워졌다');
assert(!indexSource.includes('상성: 보병'), '상성 설명이 시작 화면에 남아 있다 — 카드 화면이 이미 가르친다');
assert(!indexSource.includes('튜토리얼에서 고른 병종으로 시작합니다'), '병종 안내문이 안 지워졌다');
assert(indexSource.includes('class="start-lead"'), '시작 화면 머리말 한 줄이 없다');
assert(indexSource.includes('이겨도 현실 서열은 안 바뀝니다만'), '밈 한 줄이 사라졌다');
assert.strictEqual((indexSource.match(/class="mk-line"/g) || []).length, 4, '국가 버튼 밈 줄이 4개가 아니다');
for (const t of ['한강은 우리 앞마당', '원조에게 도전하지 마라', '하늘에 제일 가깝다', '학원버스는 멈추지 않는다'])
  assert(dataSource.includes(`tagline: '${t}'`), `KINGDOMS.tagline 이 비었다 — ${t}`);
assert(appSource.includes('.mk-line') && appSource.includes('k.tagline'),
  '버튼 밈 줄을 KINGDOMS 에서 채우지 않는다 — index.html 에 문구를 박았을 수 있다');
assert(indexSource.includes('id="revive-btn"'));
assert(indexSource.includes('부활하면 보유 금을 모두 잃습니다.'));
assert(!indexSource.includes('id="restart-btn"'));
assert(appSource.includes("document.getElementById('revive-btn').addEventListener('click', () => revivePlayer())"));
assert(!appSource.includes('location.reload()'));
assert(!appSource.includes('autoResume'));
assert(loopSource.includes('function nearestRevivalCastle(from)'));
assert(loopSource.includes('function revivePlayer()'));
assert(loopSource.includes("guFaction(gu) === playerKingdom"));
assert(loopSource.includes('player.gold = 0'));
assert(loopSource.includes('player.troops = player.maxTroops'));
assert(loopSource.includes("player.state = 'idle'"));
assert(loopSource.includes('running = true'));

const g = loadGameJoined(ITEM_FILES.concat(['js/tutorial.js']), `({
  config: tutorialBattleConfig(TUTORIAL_KINGDOM),
  attackArc: TUTORIAL_ATTACK_ARC,
  defendArc: TUTORIAL_DEFEND_ARC,
  siegeMessages: TUTORIAL_SIEGE_MESSAGES.map(message => ({ ...message })),
  siegeReady: (index, engaged, troops, maxTroops, pending = false, elapsed = 0) => tutorialSiegeMessageReady(index, {
    enemyHero: { tutorialObjectiveEngaged: engaged, troops, maxTroops },
    pendingRetreatReason: pending ? 'enemy-hero' : null,
    elapsed,
  }),
  quick: tutorialQuickKeys(),
  weapons: Object.fromEntries(['inf','arc','spear'].map(t => [t, tutorialWeaponIds(t)])),
  shouldRetreat: tutorialShouldRetreat,
  retreatReady: tutorialRetreatReady,
  skipBottom: tutorialSkipBottomPx,
  aiObjectiveProbe: () => {
    const hero = {}, duelAlly = {}, otherAlly = {};
    tutorialState = { active: true, enemyHero: hero, guideEnemyAlly: duelAlly };
    const designated = tutorialAiPairAllowed(hero, duelAlly);
    const locked = tutorialAiPairAllowed(hero, otherAlly);
    hero.tutorialObjectiveEngaged = true;
    const unlocked = tutorialAiPairAllowed(hero, otherAlly);
    tutorialState = null;
    return { designated, locked, unlocked };
  },
  pressStep: tutorialPressStep,
  offsetPoint, haversine,
  items: UNIQUE_ITEMS.map(d => ({ id: d.id, tier: d.tier, cat: d.cat, png: d.png })),
  potions: Object.fromEntries(POTION_DEFS.map(p => [p.id, p])),
  potionAxes: { mul: POTION_MUL_AXES.slice(), add: POTION_ADD_AXES.slice() },
  potionMulMax: TUNE.POTION_MUL_MAX,
  heroType: TYPES.hero,
  heroNames: HERO_NAME,
  heroNamePairs: HERO_NAMES,
  heroFullName: (k, i) => heroFullName(k, i),
  heroTitle: (k, i) => heroTitle(k, i),
  garrisonNames: GARRISON_NAMES,
  garrisonName: (k, gu, i) => garrisonName(k, gu, i),
  npcTrainingNames: Object.fromEntries(Object.entries(NPC_LOOKS)
    .filter(([key]) => key.startsWith('aux-') || key.startsWith('town-'))
    .map(([key, look]) => [key, look.name])),
  mobNames: Object.fromEntries(['rat', 'frog', 'snake', 'fox', 'gangsi', 'skeleton', 'dokkaebi_earth', 'dokkaebi_fat']
    .map(key => [key, MOB_TYPES[key].name])),
  foxBossName: MOB_TYPES.fox.boss,
  buildingNames: {
    depot: depotName('압구정동'), clinic: clinicName('청담동'), trade: tradeName('압구정로데오역'),
    research: { depot: BUILDING_RESEARCH.depot.name, train: BUILDING_RESEARCH.train.name,
      clinic: BUILDING_RESEARCH.clinic.name },
  },
  constants: { hero: TUTORIAL_HERO_TROOPS, force: TUTORIAL_FORCE_RETREAT_SEC, max: TUTORIAL_MAX_SEC,
    retreat: TUTORIAL_RETREAT_SEC, capture: TUTORIAL_CAPTURE_SEC, sideUnits: TUTORIAL_SIDE_UNITS,
    heroFront: TUTORIAL_HERO_DUEL_FRONT_M, heroHalfGap: TUTORIAL_HERO_DUEL_HALF_GAP_M,
    startZoom: TUTORIAL_START_ZOOM, startLookAhead: TUTORIAL_START_LOOK_AHEAD_M },
  troops: { ranks: RANKS.map(r => r.troops), garrison: TUNE.GARRISON_TROOPS,
    minor: TUNE.GARRISON_TROOPS_MINOR, roam: TUNE.ROAM_ENEMY_TROOPS, mainHero: TUNE.HERO_TROOPS },
  ferry: { speed: TUNE.FERRY_SPEED_MUL, dwell: TUNE.FERRY_DWELL },
  balance: { melee: TUNE.ENGAGE_RANGE, archer: TUNE.ARCHER_RANGE, critChance: TUNE.CRIT_CHANCE,
    critMul: TUNE.CRIT_MUL, targetLeash: TUNE.PLAYER_TARGET_LEASH, battleBreak: TUNE.BATTLE_BREAK_RANGE }
})`);

const stackG = loadGameJoined(ITEM_FILES.concat(['js/hud.js']), `({
  probe: () => {
    const equipped = UNIQUE_ITEMS.find(d => itemEquipSlot(d) === 'trinket');
    const others = UNIQUE_ITEMS.filter(d => d.id !== equipped.id).slice(0, TUNE.BAG_SLOTS - 1);
    player = { weaponItem: null, shieldItem: null, trinketItem1: equipped, trinketItem2: null, type: 'inf' };
    bag = Object.fromEntries(others.map(d => [d.id, 1]));
    const before = inventoryItems().length;
    const added = bagAdd(equipped.id);
    const afterRows = inventoryItems();
    const same = afterRows.filter(it => it.itemId === equipped.id);
    return { before, added, after: afterRows.length, sameRows: same.length, count: same[0] && same[0].count };
  },
  weaponProbe: () => {
    const bow = ITEM_BY_ID.bamboo_bow;
    const shield = ITEM_BY_ID.ironwood_shield;
    const trinket = ITEM_BY_ID.old_map;
    const trinket2 = ITEM_BY_ID.metal_stamp;
    player = {
      type: 'arc', weaponTier: 1, weaponTierEquipped: true,
      weaponItem: null, shieldItem: null, trinketItem1: null, trinketItem2: null,
      equipItem(def, slot) { Squad.prototype.equipItem.call(this, def, slot); },
      unequipItem(slot) { return Squad.prototype.unequipItem.call(this, slot); },
    };
    bag = { [bow.id]: 1 };
    log = () => {}; updateHUD = () => {}; renderInventory = () => {};
    equipFromBag(bow.id);
    const equipped = { weapon: player.weaponItem && player.weaponItem.id,
      trinket1: player.trinketItem1, trinket2: player.trinketItem2,
      baseOn: player.weaponTierEquipped, rows: inventoryItems().length };
    player.equipItem(trinket);
    bag[trinket2.id] = 1;
    equipFromBag(trinket2.id);
    bag[shield.id] = 1;
    equipFromBag(shield.id);
    const separate = { weapon: player.weaponItem && player.weaponItem.id,
      shield: player.shieldItem && player.shieldItem.id,
      trinket1: player.trinketItem1 && player.trinketItem1.id,
      trinket2: player.trinketItem2 && player.trinketItem2.id };
    unequipToBag('shield');
    const shieldRemoved = { shield: player.shieldItem, shieldInBag: bag[shield.id] };
    unequipToBag('weapon');
    const removed = { weapon: player.weaponItem, bowInBag: bag[bow.id], baseOn: player.weaponTierEquipped };
    equipTierWeaponFromBag();
    const baseBack = { baseOn: player.weaponTierEquipped, bowInBag: bag[bow.id] };
    player.type = 'arc';
    equipFromBag(bow.id);
    player.type = 'inf';
    const stashed = stashIncompatibleWeaponForType('inf');
    const typeGuard = { stashed: stashed && stashed.id, weapon: player.weaponItem,
      bowInBag: bag[bow.id], baseOn: player.weaponTierEquipped };
    return { equipped, separate, shieldRemoved, removed, baseBack, typeGuard };
  },
  potionProbe: () => {
    const registered = registerPotions();
    const c = TIMED_ITEMS.recruit_book_c;
    return { registered, pct: c && c.inst && c.inst.recruitPct, effect: c && potionEffectText(c) };
  },
  goldPillProbe: () => {
    registerPotions();
    const c = TIMED_ITEMS.gold_hwanyak;
    const beforePlayer = player, beforeBag = potionBag;
    const beforeLog = log, beforeFloat = floatText, beforeHud = updateHUD, beforeInventory = renderInventory;
    const beforeRandom = Math.random;
    try {
      const logs = [];
      player = { state: 'idle', pos: [127, 37.5], renderGauge() {} };
      potionBag = { gold_hwanyak: 2 };
      log = msg => logs.push(String(msg));
      floatText = () => ({}); updateHUD = () => {}; renderInventory = () => {};
      useTimedItem('gold_hwanyak');
      const first = { mul: player.goldPillMul, count: potionBag.gold_hwanyak };
      useTimedItem('gold_hwanyak');
      const second = { mul: player.goldPillMul, count: potionBag.gold_hwanyak };

      potionBag = {};
      for (const d of POTION_DEFS.filter(d => itemTier(d) === 6 && !d.recruitPct && !d.mp && !d.permaAll)) {
        potionBag[d.id] = d.hold;
      }
      Math.random = () => 0;
      const ordinaryGranted = grantBuffItem(null, 6, '일반 전리품', 1, 0);
      return {
        registered: !!c && c.inst.permaAll,
        effect: potionEffectText(c), first, second, logs,
        ordinaryGranted, ordinaryGold: potionBag.gold_hwanyak || 0,
      };
    } finally {
      player = beforePlayer; potionBag = beforeBag;
      log = beforeLog; floatText = beforeFloat; updateHUD = beforeHud; renderInventory = beforeInventory;
      Math.random = beforeRandom;
    }
  },
  healPotionMax: () => {
    registerPotions();
    return TIMED_ITEMS.herbal_decoction && TIMED_ITEMS.herbal_decoction.max;
  },
  mpPotionGrantProbe: () => {
    registerPotions();
    const before = potionBag;
    try {
      potionBag = {};
      const tierIds = [1, 3, 6].map(tier => {
        potionBag = {};
        grantMpPotion(null, tier, '검사', 1, 0);
        return Object.keys(potionBag).find(id => potionBag[id] > 0 && id.startsWith('mp_potion_'));
      });
      potionBag = {};
      const blockedByRoll = grantMpPotion(null, 1, '검사', 0.12, 0.12);
      const added = Array.from({ length: 10 }, () => grantMpPotion(null, 1, '검사', 1, 0));
      const blockedByHold = grantMpPotion(null, 1, '검사', 1, 0);
      return { tierIds, blockedByRoll, added: added.filter(Boolean).length,
        blockedByHold, count: potionCount(TIMED_ITEMS.mp_potion_s) };
    } finally { potionBag = before; }
  },
  potionStrengthProbe: () => {
    registerPotions();
    POTION_ON = {};
    const weak = TIMED_ITEMS.ginseng_soup, strong = TIMED_ITEMS.black_ginseng;
    const now = Date.now();
    strong.set(now + 10000);
    weak.set(now + 20000);
    const afterWeak = { ...POTION_ON.move };
    weak.set(0);
    return { afterWeak, afterWeakEnd: { ...POTION_ON.move } };
  },
  mpProbe: () => {
    registerPotions();
    player = { state: 'idle', pos: [127, 37.5], renderGauge() {} };
    log = () => {}; floatText = () => ({}); updateHUD = () => {}; renderInventory = () => {};
    potionBag = { mp_potion_s: 2 };
    playerMp = 90;
    useTimedItem('mp_potion_s');
    const afterUse = { mp: playerMp, count: potionBag.mp_potion_s };
    useTimedItem('mp_potion_s');
    const atFull = { mp: playerMp, count: potionBag.mp_potion_s };
    playerMp = 95;
    const oldReward = TUNE.MP_ON_KILL;
    TUNE.MP_ON_KILL = 0;
    const zero = { gained: rewardPlayerKillMp(), mp: playerMp };
    TUNE.MP_ON_KILL = oldReward;
    const capped = { gained: rewardPlayerKillMp(), mp: playerMp };
    const result = {
      ids: ['mp_potion_s', 'mp_potion_m', 'mp_potion_l'].map(id => !!TIMED_ITEMS[id]),
      effect: potionEffectText(TIMED_ITEMS.mp_potion_l), afterUse, atFull, zero, capped,
    };
    potionBag = {}; POTION_ON = {}; playerMp = TUNE.MP_START;
    return result;
  },
  recruitProbe: (troops, injured, permaLost) => {
    registerPotions();
    player = { maxTroops: 100, troops, injured, permaLost, pos: [127, 37.5], renderGauge() {} };
    log = () => {}; floatText = () => ({});
    const used = applyInstantPotion(TIMED_ITEMS.recruit_book_c);
    return { used, troops: player.troops, injured: player.injured, permaLost: player.permaLost };
  },
})`);

const researchG = loadGameJoined(ITEM_FILES.concat(['js/sites.js']), `({
  probe: kingdom => {
    player = { kingdom, tacticsBonus: 0, formationBonus: 0 };
    const costs = key => {
      const r = academySpec(key), out = [];
      for (let lv = 0; lv < r.max; lv++) {
        player[r.bonusKey] = lv * r.inc;
        out.push(academyCost(key));
      }
      return { out, time: r.time, inc: r.inc, max: r.max };
    };
    return { tactics: costs('tactics'), formation: costs('formation') };
  },
  build: {
    time: TUNE.RESEARCH_TIME,
    atk: [TUNE.TRAIN_ATK_1, TUNE.TRAIN_ATK_2, TUNE.TRAIN_ATK_3],
    def: [TUNE.TRAIN_DEF_1, TUNE.TRAIN_DEF_2, TUNE.TRAIN_DEF_3],
    crit: [TUNE.TRAIN_CRIT_1, TUNE.TRAIN_CRIT_2, TUNE.TRAIN_CRIT_3],
    depotDef: [TUNE.DEPOT_DEF_1, TUNE.DEPOT_DEF_2, TUNE.DEPOT_DEF_3],
    depotMul: [TUNE.DEPOT_MUL_1, TUNE.DEPOT_MUL_2, TUNE.DEPOT_MUL_3],
    clinic: [TUNE.CLINIC_AD_1, TUNE.CLINIC_AD_2, TUNE.CLINIC_AD_3],
    tonic: [TUNE.TONIC_COST_1, TUNE.TONIC_COST_2, TUNE.TONIC_COST_3],
  },
})`);
const academyBase = researchG.probe('wei');
const academyJin = researchG.probe('jin');
assert.deepStrictEqual(Array.from(academyBase.tactics.out), [15, 25, 40]);
assert.deepStrictEqual(Array.from(academyJin.tactics.out), [12, 20, 32]);
assert.deepStrictEqual(Array.from(academyJin.formation.out), [12, 20, 32]);
assert.deepStrictEqual([academyBase.tactics.time, academyBase.tactics.inc, academyBase.tactics.max], [45, 0.05, 3]);
assert.deepStrictEqual([academyJin.tactics.time, academyJin.tactics.inc, academyJin.tactics.max], [35, 0.052, 3]);
assert.deepStrictEqual([academyJin.formation.time, academyJin.formation.inc, academyJin.formation.max], [35, 0.05, 3]);
assert.strictEqual(researchG.build.time, 45);
assert.deepStrictEqual(Array.from(researchG.build.atk), [0.06, 0.10, 0.15]);
assert.deepStrictEqual(Array.from(researchG.build.def), [0.06, 0.10, 0.15]);
assert.deepStrictEqual(Array.from(researchG.build.crit), [0.04, 0.07, 0.10]);
assert.deepStrictEqual(Array.from(researchG.build.depotDef), [0.06, 0.10, 0.15]);
assert.deepStrictEqual(Array.from(researchG.build.depotMul), [1.2, 1.35, 1.5]);
assert.deepStrictEqual(Array.from(researchG.build.clinic), [0.06, 0.10, 0.15]);
assert.deepStrictEqual(Array.from(researchG.build.tonic), [3, 2, 1]);

const academyLayout = loadGameJoined(TERRITORY_FILES, `(() => {
  spreadFactionSites();
  const p = ACADEMY_POS.wu.pos.slice();
  const occupied = Object.entries(GU_OFFICE)
    .filter(([gu]) => guFaction(gu) === 'wu').map(([, pos]) => pos);
  if (STATIONS.wu) occupied.push(STATIONS.wu.pos);
  for (const [gu, site] of Object.entries(TRADE_STATIONS)) if (guFaction(gu) === 'wu') occupied.push(site.pos);
  for (const [gu, pos] of Object.entries(DEPOT_POS)) if (guFaction(gu) === 'wu') occupied.push(pos);
  for (const [gu, site] of Object.entries(TRAIN_POS)) if (guFaction(gu) === 'wu') occupied.push(site.pos);
  for (const [gu, site] of Object.entries(CLINIC_POS)) if (guFaction(gu) === 'wu') occupied.push(site.pos);
  occupied.push(STABLE_POS.wu.pos);
  for (const site of Object.values(WORLD_POST)) if (site.k === 'wu') occupied.push(site.pos);
  const inner = Array.from({ length: 8 }, (_, i) => offsetPoint(p, 900, i * 45)).every(q => {
    const gu = guAt(q);
    return gu && guFaction(gu) === 'wu' && !nearHanRiver(q);
  });
  return { p, gu: guAt(p), label: ACADEMY_POS.wu.label,
    minGap: Math.min(...occupied.map(q => haversine(p, q))), minSep: SITE_MIN_SEP, inner };
})()`);
assert.deepStrictEqual(Array.from(academyLayout.p), [127.0412, 37.5194]);
assert.strictEqual(academyLayout.gu, '청담동');
assert.strictEqual(academyLayout.label, '압구정');
assert(academyLayout.minGap >= academyLayout.minSep);
assert(academyLayout.inner, '압구정 학당 주변 900m 안에 진영 외곽·물 경계가 있다');

const reviveG = loadGameJoined(TERRITORY_FILES.concat(['js/hud.js', 'js/loop.js']), `({
  probe: () => {
    let jumped = null;
    map = { getSource: () => null, jumpTo: ({ center }) => { jumped = center.slice(); } };
    playerKingdom = 'shu';
    const castle = nearestRevivalCastle(GU_OFFICE['압구정동']);
    const sameSquad = player = new Squad('player', 'inf', GU_OFFICE['압구정동'], '검사 부대', 100);
    player.setKingdom(playerKingdom);
    player.gold = 137;
    player.troops = 30;
    player.injured = 56;
    player.permaLost = 14;
    player.state = 'dead';
    loopTimer = -1; // 실제 판은 gameOver 중에도 기존 setInterval이 살아 있다
    pendingRevival = { squad: player, castle, epoch: gameEpoch };
    updateHUD = () => {};
    updatePromoteBtn = () => {};
    log = () => {};
    const revived = revivePlayer();
    return {
      revived, sameObject: player === sameSquad, friendly: guFaction(castle.gu) === playerKingdom,
      gold: player.gold, troops: player.troops, maxTroops: player.maxTroops,
      injured: player.injured, permaLost: player.permaLost, state: player.state,
      pos: player.pos.slice(), castlePos: castle.pos.slice(), jumped, running,
    };
  },
})`);
const revived = reviveG.probe();
assert(revived.revived && revived.sameObject && revived.friendly);
assert.strictEqual(revived.gold, 0);
assert.strictEqual(revived.troops, revived.maxTroops);
assert.strictEqual(revived.injured, 0);
assert.strictEqual(revived.permaLost, 0);
assert.strictEqual(revived.state, 'idle');
assert.deepStrictEqual(Array.from(revived.pos), Array.from(revived.castlePos));
assert.deepStrictEqual(Array.from(revived.jumped), Array.from(revived.castlePos));
assert.strictEqual(revived.running, true);

const questG = loadGameJoined(ITEM_FILES.concat(['js/quests.js']), `({
  probe: () => {
    player = { gold: 0, rankIdx: 0, state: 'idle', mounted: false,
      pos: CAPITAL_POS[KINGDOMS.wei.capital].slice() };
    playerKingdom = 'wei';
    resetQuestTour();
    startQuestTour();
    const outOfOrder = questTourEvent('weapon');
    resetQuestTour();
    player.gold = 0;
    startQuestTour();
    const beforeRank = questTourCanSiege();
    player.rankIdx = RANKS.length - 1;
    const afterRank = questTourCanSiege();
    player.mounted = true;
    const afterMounted = questTourCanSiege();
    const stepAtUnlock = questTourState.step;
    player.state = 'battle';
    const duringBattle = questTourCanSiege();
    player.state = 'idle';
    const ordered = ['capture', 'academy', 'sage', 'weapon', 'contract'].map(questTourEvent);
    const nonNeutral = Object.keys(KINGDOMS).filter(k => k !== 'neutral');
    const rivalSymmetric = nonNeutral.every(k => RIVAL_KINGDOM[RIVAL_KINGDOM[k]] === k);
    const rivalKeys = Object.keys(RIVAL_KINGDOM).sort();
    const target = questTourSiegeTarget();
    const rivalTarget = target && target.capital;
    globalThis.guOwner = { [KINGDOMS.shu.capital]: 'jin' };
    const thirdPartyTarget = questTourSiegeTarget();
    globalThis.guOwner = {};
    const emptyOwnerTarget = questTourSiegeTarget();
    globalThis.guOwner = { [KINGDOMS.shu.capital]: playerKingdom,
      [KINGDOMS.wu.capital]: 'jin' };
    const thirdPartyNearest = questTourNearestEnemyCapital(CAPITAL_POS[KINGDOMS.wu.capital]);
    globalThis.guOwner = { [KINGDOMS.shu.capital]: playerKingdom };
    const fallbackTarget = questTourSiegeTarget();
    globalThis.guOwner = { [KINGDOMS.shu.capital]: 'shu' };
    const goldBeforeSiege = player.gold;
    const stepBeforeSiege = questTourState.step;
    let moved = null;
    let jumped = null;
    player.marker = { setLngLat: () => {} };
    player.shadowMarker = { setLngLat: () => {} };
    map = { project: p => ({ x: p[0], y: p[1] }),
      getSource: () => null,
      jumpTo: ({ center }) => { jumped = center.slice(); } };
    const originalCommandMove = commandMove;
    commandMove = (dest, icon) => { moved = { dest, icon }; };
    const siegeBegan = questTourBeginSiege();
    const warpDistance = haversine(player.pos, target.pos);
    const alliesAtSpawn = questTourState.allies.slice();
    commandMove = originalCommandMove;
    const siegeActive = siegeTravelActive();
    const beginPhase = questTourState.siegePhase;
    const goldAfterBegin = player.gold;
    const stepAfterBegin = questTourState.step;
    const completedAfterBegin = questTourState.completed.slice();
    globalThis.cityDefenders = {};
    const siegeHero = { state: 'idle', troops: 225, siegeHold: null };
    globalThis.heroes = { [target.kingdom]: siegeHero };
    map = { project: p => ({ x: p[0], y: p[1] }) };
    const originalCommandAttack = commandAttack;
    commandAttack = () => {};
    player.pos = target.pos.slice();
    tickQuestTour();
    const assaultPhase = questTourState.siegePhase;
    const defender = questTourState.siegeDefender;
    defender.state = 'dead'; defender.troops = 0;
    tickQuestTour();
    const blockedByHero = questTourState.siegePhase === 'siege';
    const heroHeldAtCapital = siegeHero.siegeHold && siegeHero.siegeHold.join(',') === target.pos.join(',');
    siegeHero.state = 'dead'; siegeHero.troops = 0;
    tickQuestTour();
    const capturePhase = questTourState.siegePhase;
    const heroReleased = siegeHero.siegeHold === null;
    const alliesAfterCapture = questTourState.allies.length;
    let captured = null;
    globalThis.captureGu = (name, kingdom) => { captured = { name, kingdom }; };
    gameTime = questTourState.siegeCaptureAt;
    tickQuestTour();
    commandAttack = originalCommandAttack;
    return { outOfOrder, ordered, beforeRank, afterRank, afterMounted, stepAtUnlock, duringBattle,
      stepBeforeSiege, step: questTourState.step, siegePhase: questTourState.siegePhase,
      completed: questTourState.completed.slice(), goldBeforeSiege, gold: player.gold, target,
      rivalSymmetric, rivalKeys, rivalTarget, thirdPartyTarget, emptyOwnerTarget,
      thirdPartyNearest, fallbackTarget, jumped, warpDistance,
      alliesAtSpawn: alliesAtSpawn.map(s => ({ kingdom: s.kingdom, type: s.type, siegeAlly: s.siegeAlly })),
      alliesAfterCapture, blockedByHero, heroHeldAtCapital, heroReleased,
      siegeBegan, siegeActive, beginPhase, goldAfterBegin, stepAfterBegin, completedAfterBegin,
      assaultPhase, capturePhase, defenderCity: defender.cityDefender,
      captured, moved };
  },
})`);

const siegeHeroRespawnG = loadGameJoined(TERRITORY_FILES.concat(['js/quests.js']), `({
  probe: () => {
    playerKingdom = 'wei';
    player = { state: 'idle', pos: CAPITAL_POS[KINGDOMS.wei.capital].slice() };
    resetQuestTour();
    const target = { kingdom: 'shu', capital: KINGDOMS.shu.capital,
      pos: CAPITAL_POS[KINGDOMS.shu.capital].slice() };
    questTourState.siegeTarget = target;
    const offPhases = {};
    for (const phase of ['march', 'capture', 'none']) {
      questTourState.siegePhase = phase;
      offPhases[phase] = questTourSiegeHoldFor(target.kingdom);
    }
    questTourState.siegePhase = 'siege';
    const hold = questTourSiegeHoldFor(target.kingdom);
    const otherKingdom = questTourSiegeHoldFor('jin');
    delete heroes[target.kingdom];
    heroRoute[target.kingdom] = { dongs: [], path: null, sig: 'siege-test', skipped: 0 };
    enemies = [];
    spawnHero(target.kingdom);
    const revived = heroes[target.kingdom];
    return { targetPos: target.pos.slice(), hold, otherKingdom, offPhases,
      revivedPos: revived.pos.slice(), revivedHold: revived.siegeHold && revived.siegeHold.slice() };
  },
})`);

const contractG = loadGameJoined(LAIR_FILES.concat(['js/quests.js']), `({
  probe: () => {
    player = { gold: 0, rankIdx: 0, state: 'idle', pos: [127, 37.5] };
    playerKingdom = 'wei'; gameTime = 10;
    map = { project: p => ({ x: p[0], y: p[1] }) };
    const make = (ring, meters, extra = {}) => ({ dead: false, isLair: false,
      type: { spawnRing: ring }, pos: offsetPoint(player.pos, meters, 90),
      el: document.createElement('div'), ...extra });
    mobs = [make(1, 100), make(2, 200), make(2, 300), make(3, 400),
      make(1, 500, { continuousRaidId: 7 })];
    resetQuestTour(); startQuestTour();
    tickQuestTour();
    ['capture', 'weapon', 'academy'].forEach(questTourEvent);
    const marked = [...questTourState.contractMembers];
    const raidCanStealMarked = marked.some(continuousRaidCandidate);
    marked.forEach(questTourMobDefeated);
    return { marked: marked.length, allTagged: marked.every(m => m.questContractId === 0),
      raidCanStealMarked, step: questTourState.step, cleared: questTourState.contractMembers.size };
  },
})`);

const siegeResetG = loadGameJoined(ITEM_FILES.concat(['js/quests.js']), `({
  probe: () => {
    const originalReset = TUNE.SIEGE_RESET_ON_DEATH;
    const run = resetOnDeath => {
      TUNE.SIEGE_RESET_ON_DEATH = resetOnDeath;
      enemies = [];
      playerKingdom = 'wei';
      player = { gold: 0, rankIdx: RANKS.length - 1, state: 'idle', mounted: true,
        pos: CAPITAL_POS[KINGDOMS.wei.capital].slice(),
        marker: { setLngLat: () => {} }, shadowMarker: { setLngLat: () => {} } };
      map = { project: p => ({ x: p[0], y: p[1] }), getSource: () => null,
        jumpTo: () => {} };
      globalThis.cityDefenders = {};
      globalThis.guOwner = { [KINGDOMS.shu.capital]: 'shu' };
      const hero = { state: 'idle', troops: 40, maxTroops: 225, injured: 30, permaLost: 20,
        siegeHold: null, recalcMax() { this.maxTroops = 225; }, renderGauge() {} };
      globalThis.heroes = { shu: hero };
      resetQuestTour(); startQuestTour();
      const originalCommandMove = commandMove;
      commandMove = () => {};
      const began = questTourBeginSiege();
      commandMove = originalCommandMove;
      const target = questTourState.siegeTarget;
      /* 2026-08-24 — 실제 commandAttack은 비동기 이동을 시작하지만 이 프로브의 가짜 플레이어에는
       * moveTo가 없다. 공성 단계 전환만 검증하므로 공격 명령은 동기 스텁으로 막는다. */
      const originalCommandAttack = commandAttack;
      commandAttack = () => {};
      player.pos = target.pos.slice();
      tickQuestTour();
      const defender = questTourState.siegeDefender;
      hero.troops = 1; hero.injured = 30; hero.permaLost = 20;
      const lockRival = questTourCapitalLocked(KINGDOMS.shu.capital);
      const lockOther = questTourCapitalLocked(KINGDOMS.jin.capital);
      const reset = questTourSiegeReset('테스트');
      commandAttack = originalCommandAttack;
      return { began, reset, readyAgain: questTourCanSiege(),
        defenderGone: !enemies.includes(defender) && !cityDefenders[target.capital],
        alliesGone: questTourState.allies.length === 0,
        heroRestored: hero.siegeHold === null && hero.troops === 225
          && hero.injured === 0 && hero.permaLost === 0,
        siegeStarted: questTourState.siegeStarted, siegePhase: questTourState.siegePhase,
        targetCleared: questTourState.siegeTarget === null,
        travelActive: siegeTravelActive(), lockRival, lockOther };
    };
    const enabled = run(1);
    const disabled = run(0);
    TUNE.SIEGE_RESET_ON_DEATH = originalReset;
    questTourState.completed[5] = true;
    const lockAfterComplete = questTourCapitalLocked(KINGDOMS.shu.capital);
    return { enabled, disabled, lockAfterComplete };
  },
})`);

assert.deepStrictEqual(JSON.parse(JSON.stringify(g.config)), { target: '잠실동', enemy: 'shu' });
assert.strictEqual(g.attackArc.length, 13);
assert.strictEqual(g.defendArc.length, 14);
assert(Math.max(...g.attackArc) - Math.min(...g.attackArc) >= 200);
assert.deepStrictEqual(Array.from(g.quick), [
  'ginseng', 'jerky', 'recruit_book_c', 'mp_potion_s', 'herbal_decoction',
]);
assert.deepStrictEqual(Array.from(g.weapons.inf), ['worn_dagger', 'sharp_sword', 'king_sword']);
assert.deepStrictEqual(Array.from(g.weapons.arc), ['bamboo_bow', 'horn_bow', 'gold_bow']);
assert.deepStrictEqual(Array.from(g.weapons.spear), ['iron_spear', 'general_spear', 'hwando']);
assert.deepStrictEqual(JSON.parse(JSON.stringify(stackG.potionProbe())),
  { registered: 22, pct: 0.25, effect: '빈 병력의 25% 현지 모병' });
{
  const pill = JSON.parse(JSON.stringify(stackG.goldPillProbe()));
  assert.strictEqual(pill.registered, 0.1);
  assert.strictEqual(pill.effect, '공격·방어·이동·공격속도 +10% (영구)');
  assert(Math.abs(pill.first.mul - 1.1) < 1e-12 && pill.first.count === 1,
    '황금환약 첫 복용이 1.1배가 아니거나 한 개를 소모하지 않았다');
  assert(Math.abs(pill.second.mul - 1.21) < 1e-12 && pill.second.count === 0,
    '황금환약 두 번째 복용이 곱셈 누적 1.21배가 아니거나 소모되지 않았다');
  assert.deepStrictEqual(pill.logs, [
    '💊 황금환약 복용 — 공격·방어·이동·공격속도가 영구히 +10% (누적 +10%)',
    '💊 황금환약 복용 — 공격·방어·이동·공격속도가 영구히 +10% (누적 +21%)',
  ]);
  assert.strictEqual(pill.ordinaryGranted, false, '황금환약이 일반 6등급 버프 보상으로 새어 나간다');
  assert.strictEqual(pill.ordinaryGold, 0, '황금환약은 던전 최심부 상자 전용이어야 한다');
}
const strength = stackG.potionStrengthProbe();
assert.strictEqual(strength.afterWeak.v, 0.55);
assert.strictEqual(strength.afterWeak.id, 'black_ginseng');
assert.strictEqual(strength.afterWeakEnd.id, 'black_ginseng');
assert.deepStrictEqual(JSON.parse(JSON.stringify(stackG.mpProbe())), {
  ids: [true, true, true], effect: '공력 70 회복',
  afterUse: { mp: 100, count: 1 }, atFull: { mp: 100, count: 1 },
  zero: { gained: 0, mp: 95 }, capped: { gained: 3, mp: 98 },
});
const potionDefs = Object.values(g.potions);
assert.strictEqual(g.potions.herbal_drink.axis, 'critc');
assert.strictEqual(g.potions.premium_herbal_drink.axis, 'dodge');
assert.strictEqual(g.potions.premium_herbal_pill.axis, 'dodge');
const instantPotionKeys = ['healRate', 'healInj', 'revive', 'maxUp', 'recruitPct', 'mp', 'permaAll'];
assert.strictEqual(potionDefs.filter(d => !d.axis && !instantPotionKeys.some(k => d[k])).length, 0,
  '축도 즉시효과도 없어 registerPotions가 버리는 버프템이 있다');
for (const d of potionDefs) {
  if (!d.axis) continue;
  assert(g.potionAxes.mul.includes(d.axis) || g.potionAxes.add.includes(d.axis), `${d.name}의 효과 축이 없다`);
  assert(Number(d.v) > 0 && Number(d.v) <= g.potionMulMax, `${d.name}의 효과 값이 범위를 벗어났다`);
  if (g.potionAxes.mul.includes(d.axis)) assert(Number(d.v) <= 0.55, `${d.name}이 지속형 기준 상한을 넘었다`);
}
for (const axis of new Set(potionDefs.filter(d => d.axis).map(d => d.axis))) {
  const ladder = potionDefs.filter(d => d.axis === axis).sort((a, b) => a.tier - b.tier);
  for (let i = 1; i < ladder.length; i++) {
    assert(Number(ladder[i].v) > Number(ladder[i - 1].v), `${axis}축 등급 사다리가 역전됐다`);
  }
}
assert.deepStrictEqual(JSON.parse(JSON.stringify(stackG.recruitProbe(60, 7, 33))),
  { used: true, troops: 70, injured: 0, permaLost: 30 });
assert.deepStrictEqual(JSON.parse(JSON.stringify(stackG.recruitProbe(100, 0, 0))),
  { used: false, troops: 100, injured: 0, permaLost: 0 });
assert.strictEqual(g.constants.hero, 150);
assert.strictEqual(g.constants.force, 80);
assert.strictEqual(g.constants.max, 90);
assert.strictEqual(g.constants.retreat, 5);
assert.strictEqual(g.constants.capture, 5);
assert.strictEqual(g.constants.sideUnits, 8);
assert.strictEqual(g.constants.startZoom, 17.2);
assert.strictEqual(g.constants.startLookAhead, 60);
assert.strictEqual(g.retreatReady(4.999), false);
assert.strictEqual(g.retreatReady(5), true);
/* 정보창 윗변이 700, 화면 900 이면 건너뛰기는 바닥에서 900-700+8 = 208px 위에 선다.
 * 정보창 높이를 못 읽으면(0·NaN) null 을 돌려 CSS 바닥값에 맡긴다 — 0px 을 넣으면
 * 좁은 화면에서 빠른칸에 깔린다. */
assert.strictEqual(g.skipBottom(700, 900), 208);
assert.strictEqual(g.skipBottom(0, 900), null);
assert.strictEqual(g.skipBottom(NaN, 900), null);
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.aiObjectiveProbe())),
  { designated: true, locked: false, unlocked: true });
const heroTarget = [127, 37.5];
const heroHomeBearing = 270;
const playerStart = g.offsetPoint(heroTarget, 420, heroHomeBearing);
const heroCenter = g.offsetPoint(heroTarget, g.constants.heroFront, heroHomeBearing);
const allyHeroStart = g.offsetPoint(heroCenter, g.constants.heroHalfGap, heroHomeBearing - 90);
const enemyHeroStart = g.offsetPoint(heroCenter, g.constants.heroHalfGap, heroHomeBearing + 90);
assert(g.haversine(playerStart, enemyHeroStart) <= g.balance.targetLeash,
  '첫 화면의 적 영웅이 플레이어 공격 지정 거리 밖에 있다');
assert(g.haversine(allyHeroStart, enemyHeroStart) <= g.balance.battleBreak,
  '시작 영웅 결투가 첫 틱에 거리 초과로 끊긴다');
assert.deepStrictEqual(Array.from(g.troops.ranks), [100, 150, 200]);
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.troops)), {
  ranks: [100, 150, 200], garrison: 100, minor: 30, roam: 100, mainHero: 225,
});
assert.strictEqual(g.heroType.name, '장군');
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.heroNames)), {
  wei: '호가장군 초품아(楚品兒)', shu: '분양장군 완판(完販)',
  wu: '추매장군 포모(怖慕)', jin: '학군장군 선행(先行)',
});
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.heroNamePairs)), {
  wei: [{ title: '호가장군', name: '초품아', hanja: '楚品兒' }, { title: '금리장군', name: '한은', hanja: '韓垠' }],
  shu: [{ title: '분양장군', name: '완판', hanja: '完販' }, { title: '신축장군', name: '청약', hanja: '淸約' }],
  wu: [{ title: '추매장군', name: '포모', hanja: '怖慕' }, { title: '청약장군', name: '국평', hanja: '國坪' }],
  jin: [{ title: '학군장군', name: '선행', hanja: '先行' }, { title: '수학장군', name: '정시', hanja: '鄭時' }],
});
/* 2026-08-24 — 여덟 장군 모두 이름 한자를 갖는지 확인한다. */
Object.entries(g.heroNamePairs).forEach(([k, list]) => list.forEach((h, i) =>
  assert(h.hanja && /^[一-鿿]+$/.test(h.hanja),
    `${k}[${i}] 장군의 이름 한자가 없다 — 그 장군만 괄호 없이 나온다`)));
for (const kingdom of ['wei', 'shu', 'wu', 'jin']) {
  assert.notStrictEqual(g.heroTitle(kingdom, 0), g.heroTitle(kingdom, 1));
  assert.strictEqual(g.heroNames[kingdom], g.heroFullName(kingdom, 0));
}
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.garrisonNames)), {
  wei: ['호가대', '구축대', '급매대'],
  shu: ['분양대', '완판대', '실거주대'],
  wu: ['추매대', '청약대', '야수대'],
  jin: ['선행대', '내신대', '입결대'],
});
for (const kingdom of ['wei', 'shu', 'wu', 'jin']) {
  assert.strictEqual(g.garrisonNames[kingdom].length, 3, `${kingdom} 수비대 이름이 3개가 아니다`);
  assert(!/수비대/.test(g.garrisonNames[kingdom].join('')),
    `${kingdom} 수비대 이름에 옛 '수비대'가 남아 있다`);
}
assert.strictEqual(g.garrisonName('wei', '반포동', 0), '반포 호가대');
assert.strictEqual(g.garrisonName('jin', '대치동', 4), '대치 내신대');
assert.strictEqual(g.garrisonName('unknown', '서초동', 1), '서초 수비대 2');
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.npcTrainingNames)), {
  'aux-canon': '불장투석기', 'aux-drum': '군악대', 'aux-scholar': '책사', 'aux-supply': '배달의보급병',
  'town-farmer': '서학농부', 'town-farmwife': '장투아낙', 'town-porter': '임장꾼', 'town-maiden': '공모주 모',
  'town-merchant': '나락행상', 'town-smith': '물타기대장장이', 'town-fisher': '저점어부', 'town-butcher': '큰손백정',
});
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.mobNames)), {
  rat: '복쥐', frog: '갭구리', snake: '물린뱀', fox: '작전여우',
  gangsi: '물림강시', skeleton: '청산해골', dokkaebi_earth: '땅투기깨비', dokkaebi_fat: '상한깨비',
});
assert.strictEqual(g.foxBossName, '우두머리 작전여우');
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.buildingNames)), {
  depot: '압구정성 풀매수창고', clinic: '청담성 본전치료소', trade: '압구정중개무역상',
  research: { depot: '풀매수창고', train: '훈련도감', clinic: '본전치료소' },
});
assert(territorySource.includes('garrisonName(owner, gu, i)'),
  '수비대 스폰이 아직 옛 번호 이름을 쓴다');
assert(territorySource.includes('${st.name} 상급지 역참')
    && sitesSource.includes('${a.label || guShort(a.gu)} 일타학당')
    && sitesSource.includes('성·중개무역상(지하철역)·월가상단(🐫)·국제무역상'),
  '역참·일타학당·중개무역상 화면 이름 중 빠진 곳이 있다');
assert(indexSource.includes('<span>중개무역상</span>')
    && indexSource.includes('<span>일타학당 · 영구 연구</span>')
    && hudSource.includes('🏥 본전치료소 +')
    && powerSource.includes("name: () => '본전치료소'")
    && powerSource.includes("name: () => '풀매수'")
    && powerSource.includes("name: () => '일타학당'"),
  '상점·연구창·버프 표시에 옛 건물 이름이 남았다');
assert.strictEqual(g.heroNamePairs.shu[1].hanja, '淸約', '잠실 청약 이름의 한자는 淸約이어야 한다');
assert.strictEqual(g.heroNamePairs.wu[1].hanja, '國坪', '압구정 국평 이름의 한자는 國坪이어야 한다');
assert(npcSource.includes("shu: ['호재도사 실거주(實居住)', '불장거사 마용성(馬龍城)']"));
assert(npcSource.includes("jin: ['기말도사 진도(進度)', '등급거사 입결(入結)']"));
/* 2026-08-24 — 도사·거사 여덟도 이름 한자를 갖는지 확인한다. */
assert((npcSource.match(/'[가-힣]+(도사|거사) [가-힣]+\([一-鿿]+\)'/g) || []).length === 8,
  '도사·거사 여덟 중 한자가 빠진 사람이 있다');
assert(npcSource.includes('if (fixed) return fixed;'), '새 진영·슬롯용 도사 이름 폴백을 보존해야 한다');
assert(raidSource.includes("const CONTINUOUS_RAID_SPEAKER = '추매장군 포모(怖慕)'"));
assert(!raidSource.includes("'포모장군'"));
/* 2026-08-24 — 본게임 이름표·계약 표식·도사판·나룻배·공격범위 회귀를 막는다. */
assert(squadSource.includes('tag.textContent = this.name'),
  '대장군 이름표에서 포모·국평 같은 고유 이름이 사라진다');
assert(!/\[\$\{nation\}-\$\{title/.test(squadSource),
  '옛 [진영-직함] 대장군 이름표 규칙이 남아 있다');
assert(squadSource.includes('tag.textContent = `[${nation}-${this.typeName}]`;'),
  '플레이어의 [진영-병종] 이름표까지 바뀌었다');
assert(questSource.includes('let bestD = Infinity')
    && !/p\[0\] \+ m\.pos\[0\] \/ live\.length/.test(questSource),
  '남은 적 부대 표식이 아직 흩어진 몹의 평균 좌표를 가리킨다');
assert(/\.sage-marker \.name-tag \{[^}]*font-size:\s*calc\(var\(--fs-sm\) \* var\(--nametag-scale\)\)/.test(styleSource),
  '도사 이름표가 배율을 안 탄다');
/* 2026-08-24 — 훈련장 도사는 밈 이름을 쓰되 본게임보다 이름판을 한 단계 줄인다. */
assert(/\.tutorial-mode \.sage-marker \.name-tag \{[^}]*font-size:\s*calc\(var\(--fs-xs\) \* var\(--nametag-scale\)\)/.test(styleSource),
  '훈련 중 도사 이름표가 배율을 안 탄다');
assert(/tutorialCreateSage\([^\n]*sageName\(options\.kingdom, 0\)\)/.test(tutorialSource)
    && /tutorialCreateSage\([^\n]*sageName\(options\.kingdom, 1\)\)/.test(tutorialSource),
  '훈련장 도사가 밈 이름표(SAGE_NAMES)를 안 타고 옛 역할 이름을 그대로 쓴다');
/* §2 — 네임태그 읽기 하한 */
assert(/--nametag-min:\s*11px;/.test(styleSource), '네임태그 읽기 하한이 없다');
assert(/\.unit \.name-tag \{[^}]*font-size:\s*max\(var\(--nametag-min\), calc\(var\(--fs-2xs\) \* var\(--nametag-scale\)\)\)/.test(styleSource)
    && /\.tutorial-mode \.unit \.name-tag \{[^}]*font-size:\s*max\(var\(--nametag-min\), calc\(var\(--fs-2xs\) \* var\(--nametag-scale\)\)\)/.test(styleSource)
    && /\.ambient-npc-marker \.name-tag \{[^}]*font-size:\s*max\(var\(--nametag-min\), calc\(var\(--fs-2xs\) \* var\(--nametag-scale\)\)\)/.test(styleSource),
  '가장 작은 이름표 세 줄이 하한을 안 탄다 — 1280에서 9.6px가 된다');
assert(/\.unit\.p-player \.name-tag \{[^}]*font-size:\s*calc\(var\(--fs-xs\) \* var\(--nametag-scale\)\)/.test(styleSource),
  '하한이 필요 없는 줄까지 max()로 감쌌다');
assert(/--map-meme-label-scale:\s*\.85;/.test(styleSource)
    && /--map-meme-label-max-scale:\s*1\.35;/.test(styleSource)
    && /\.station-marker \.station-label, \.academy-marker \.train-label \{[^}]*font-size:\s*calc\(var\(--fs-2xs\) \* var\(--map-meme-label-scale\)\)[^}]*scale\(min\(var\(--bs, 1\), var\(--map-meme-label-max-scale\)\)\)/.test(styleSource),
  '긴 건물 밈 이름이 좁은 화면용 축소 배율을 안 탄다');
assert(/\.mob-label \{[^}]*font-size:\s*9\.5px/.test(styleSource),
  '길어진 몹 이름표가 9.5px 제한을 벗어났다');
assert(/--nametag-scale:\s*\.8;/.test(styleSource), '네임태그 배율 단일 출처가 없다');
assert(/\.unit \.troops-label \{[^}]*font-size:\s*var\(--fs-2xs\)/.test(styleSource),
  '병력 숫자는 이번 범위가 아닌데 같이 줄었다');
assert(dataSource.includes("name: '한강 뱃길', short: '한강'"),
  '나룻배 이름이 배선되지 않았다');
assert.strictEqual(g.ferry.speed, 5, '나룻배 속도가 5배가 아니다');
assert.strictEqual(g.ferry.dwell, 20, '나룻배 정박 시간 20초가 바뀌었다');
assert(!wasdSource.includes("'line-color': '#ffe19a'")
    && wasdSource.includes("'line-color': '#ff2d20'")
    && wasdSource.includes("'line-opacity': 0.42"),
  '주인공 공격범위 원의 붉은 점선·낮춘 투명도 규칙이 깨졌다');
assert.deepStrictEqual(JSON.parse(JSON.stringify(g.balance)), {
  melee: 50, archer: 150, critChance: 0.2, critMul: 2, targetLeash: 300, battleBreak: 75,
});
assert.deepStrictEqual(JSON.parse(JSON.stringify(stackG.probe())), {
  before: 16, added: true, after: 16, sameRows: 1, count: 2,
}, '장착 1개와 같은 ID 가방 1개가 한 칸의 수량 2로 합쳐지지 않았다');
assert.deepStrictEqual(JSON.parse(JSON.stringify(stackG.weaponProbe())), {
  equipped: { weapon: 'bamboo_bow', trinket1: null, trinket2: null, baseOn: false, rows: 2 },
  separate: { weapon: 'bamboo_bow', shield: 'ironwood_shield', trinket1: 'old_map', trinket2: 'metal_stamp' },
  shieldRemoved: { shield: null, shieldInBag: 1 },
  removed: { weapon: null, bowInBag: 1, baseOn: false },
  baseBack: { baseOn: true, bowInBag: 1 },
  typeGuard: { stashed: 'bamboo_bow', weapon: null, bowInBag: 1, baseOn: true },
}, '활·검·창의 무기 칸 장착·해제 또는 장신구 분리가 끊겼다');
const questProbe = questG.probe();
assert.strictEqual(questProbe.outOfOrder, true, '순서를 건너뛴 완료가 인정되지 않았다');
assert(questProbe.ordered.every(Boolean) && questProbe.stepBeforeSiege === 5,
  '뒤섞은 다섯 목표가 모두 완료 개수에 반영되지 않았다');
assert.strictEqual(questProbe.goldBeforeSiege, 57, '앞 5단계 임시 TUNE 보상 합계가 실제 금에 반영되지 않았다');
assert.strictEqual(questProbe.beforeRank, false, '특임대 전인데 공성 이동이 열렸다');
assert.strictEqual(questProbe.afterRank, false, '특임대여도 기병 전직 전에는 공성 이동이 열리면 안 된다');
assert.strictEqual(questProbe.afterMounted, true, '특임대·기병 조건을 갖춘 뒤 공성 이동이 열리지 않았다');
assert.strictEqual(questProbe.stepAtUnlock, 0, '공성 개방이 체크리스트 완료 개수에 다시 묶였다');
assert.strictEqual(questProbe.duringBattle, false, '교전 중 공성 이동이 무료 도주기로 열렸다');
assert(questProbe.target && questProbe.target.kingdom !== 'wei', '가장 가까운 적 주요거점을 고르지 못했다');
assert(questProbe.rivalSymmetric, '라이벌 진영 표가 대칭이 아니다');
assert.deepStrictEqual(Array.from(questProbe.rivalKeys), ['jin', 'shu', 'wei', 'wu']);
assert.strictEqual(questProbe.rivalTarget, '잠실동', '반포의 공성 목표가 잠실 본성으로 고정되지 않았다');
assert(questProbe.thirdPartyTarget && questProbe.thirdPartyTarget.kingdom === 'jin'
    && questProbe.thirdPartyTarget.capital === '잠실동' && questProbe.thirdPartyTarget.owner === 'jin',
  '제3국이 차지한 라이벌 본성의 수비 진영을 실제 소유국으로 읽지 않았다');
assert(questProbe.emptyOwnerTarget && questProbe.emptyOwnerTarget.kingdom === 'shu',
  '본성 소유권 표가 비어 있을 때 원래 진영 폴백이 사라졌다');
assert(questProbe.thirdPartyNearest && questProbe.thirdPartyNearest.kingdom === 'jin'
    && questProbe.thirdPartyNearest.capital === '압구정동',
  '대체 공성 목표도 제3국의 실제 소유 진영을 수비 진영으로 쓰지 않았다');
assert(questProbe.fallbackTarget && questProbe.fallbackTarget.capital !== '잠실동',
  '라이벌 본성이 우리 땅일 때 다른 적 본성으로 물러나지 않았다');
assert(questProbe.siegeBegan && questProbe.siegeActive && questProbe.beginPhase === 'march'
    && questProbe.assaultPhase === 'siege' && questProbe.capturePhase === 'capture',
  '공성 이동이 진군→교전→점령 대기 단계로 이어지지 않았다');
assert(questProbe.blockedByHero && questProbe.heroHeldAtCapital && questProbe.heroReleased,
  '대장군 필수 처치·성 고정·함락 후 해제가 이어지지 않았다');
const siegeHeroRespawnProbe = siegeHeroRespawnG.probe();
assert.deepStrictEqual(Array.from(siegeHeroRespawnProbe.hold), Array.from(siegeHeroRespawnProbe.targetPos),
  '공성 중 부활 대장군을 묶을 좌표가 목표 본성 좌표가 아니다');
assert.deepStrictEqual(JSON.parse(JSON.stringify(siegeHeroRespawnProbe.offPhases)),
  { march: null, capture: null, none: null }, '공성 교전 밖의 단계에서 대장군 고정 좌표를 반환했다');
assert.strictEqual(siegeHeroRespawnProbe.otherKingdom, null, '공성 목표가 아닌 진영 대장군까지 성에 묶었다');
assert.deepStrictEqual(Array.from(siegeHeroRespawnProbe.revivedPos), Array.from(siegeHeroRespawnProbe.hold),
  '부활한 적 대장군이 공성 중인 성에서 다시 서지 않았다');
assert.deepStrictEqual(Array.from(siegeHeroRespawnProbe.revivedHold), Array.from(siegeHeroRespawnProbe.hold),
  '부활한 적 대장군에게 공성 고정 좌표가 다시 붙지 않았다');
assert(questProbe.goldAfterBegin === 57 && questProbe.stepAfterBegin === 5
    && !questProbe.completedAfterBegin[5], '공성 진군을 누른 순간 6단계 완료·보상을 미리 주면 안 된다');
assert(questProbe.moved && questProbe.moved.icon === '🏯'
    && questProbe.moved.dest.join(',') === questProbe.target.pos.join(','),
  '공성 이동이 선택한 적 주요거점을 기존 이동 명령에 넘기지 않았다');
assert(questProbe.jumped && Math.abs(questProbe.warpDistance - 420) < 1,
  '공성 순간이동 도착점이 성에서 420m 떨어지지 않았다');
assert.strictEqual(questProbe.alliesAtSpawn.length, 6, '공성 순간이동과 함께 원군 6부대가 소환되지 않았다');
assert(questProbe.alliesAtSpawn.every(s => s.kingdom === 'wei' && s.siegeAlly),
  '공성 원군이 플레이어 진영 아군으로 생성되지 않았다');
assert.deepStrictEqual(Array.from(questProbe.alliesAtSpawn, s => s.type),
  ['inf', 'arc', 'spear', 'inf', 'arc', 'spear']);
assert.strictEqual(questProbe.alliesAfterCapture, 0, '함락과 함께 공성 원군이 퇴장하지 않았다');
assert(questProbe.defenderCity === questProbe.target.capital
    && questProbe.captured && questProbe.captured.name === questProbe.target.capital
    && questProbe.captured.kingdom === 'wei', '성 수비군 표식 또는 5초 뒤 주요거점 소유권 이전이 끊겼다');
assert(questProbe.step === 6 && questProbe.completed.every(Boolean) && questProbe.siegePhase === 'ending',
  '주요거점 함락 뒤에만 6단계 완료와 엔딩이 열려야 한다');
assert.strictEqual(questProbe.gold, 257, '주요거점 함락 뒤 200냥 보상이 실제 금에 반영되지 않았다');
const contractProbe = contractG.probe();
assert.strictEqual(contractProbe.marked, 3, '링1·2 계약 물량을 TUNE 수만큼 표시하지 않았다');
assert.strictEqual(contractProbe.raidCanStealMarked, false, '계약 물량이 연속 습격 대상으로 중복 배정됐다');
assert(contractProbe.allTagged && contractProbe.step === 4 && contractProbe.cleared === 0,
  '표시 물량 전원 소탕 뒤 계약 표식·명단을 정리하고 다음 단계로 넘어가지 않았다');
const siegeResetProbe = siegeResetG.probe();
assert(siegeResetProbe.enabled.began && siegeResetProbe.enabled.reset && siegeResetProbe.enabled.readyAgain
    && !siegeResetProbe.enabled.siegeStarted && siegeResetProbe.enabled.siegePhase === 'none',
  '공성 실패 초기화 뒤 공성 버튼이 재도전 가능 상태로 돌아오지 않았다');
assert(siegeResetProbe.enabled.defenderGone && siegeResetProbe.enabled.alliesGone
    && siegeResetProbe.enabled.heroRestored && siegeResetProbe.enabled.targetCleared,
  '공성 실패 초기화가 수비군·원군 제거와 대장군 복구를 끝내지 못했다');
assert(siegeResetProbe.disabled.reset && !siegeResetProbe.disabled.readyAgain
    && siegeResetProbe.disabled.siegeStarted && siegeResetProbe.disabled.siegePhase === 'none'
    && siegeResetProbe.disabled.targetCleared && !siegeResetProbe.disabled.travelActive,
  '공성 초기화 노브가 꺼졌을 때 재도전만 막고 진행 단계와 목표를 정리하지 못했다');
assert(siegeResetProbe.disabled.defenderGone && siegeResetProbe.disabled.alliesGone
    && siegeResetProbe.disabled.heroRestored,
  '공성 초기화 노브가 꺼졌을 때 수비군·원군 제거와 대장군 복구를 건너뛰었다');
assert(siegeResetProbe.enabled.lockRival && !siegeResetProbe.enabled.lockOther && !siegeResetProbe.lockAfterComplete,
  '라이벌 본성 하나만 공성 전까지 일반 점령을 막아야 한다');
const pressA = { pos: [127, 37.5], engageRange: 30 };
const pressB = { pos: g.offsetPoint(pressA.pos, 30, 90), engageRange: 30 };
const safePressStep = g.pressStep(pressA, pressB, 10);
assert(Math.abs(safePressStep - 5.4) < 1e-6, '교전 거리를 남기고 성 쪽 압착 거리를 제한하지 않았다');
assert(g.haversine(g.offsetPoint(pressA.pos, safePressStep, 90), pressB.pos) >= 30 * 0.82 - 1e-6,
  '성 쪽으로 밀린 부대가 상대의 교전 거리를 침범했다');
pressB.pos = g.offsetPoint(pressA.pos, 20, 90);
assert.strictEqual(g.pressStep(pressA, pressB, 10), 0, '이미 교전 거리 안인 부대를 상대 너머로 밀었다');
assert.strictEqual(g.shouldRetreat(79, 1), false);
assert.strictEqual(g.shouldRetreat(79, 0), true);
assert.strictEqual(g.shouldRetreat(80, 15), true);
assert.strictEqual(g.siegeMessages.length, 3);
assert.deepStrictEqual(Array.from(g.siegeMessages, message => message.speaker),
  ['추매장군 포모(怖慕)', '청약장군 국평(國坪)', '국장도사 고숙피(高宿疲)']);
assert.deepStrictEqual(Array.from(g.siegeMessages, message => message.text),
  ['공포에 물러나지 마라!', '나의 대규모 공급을 받으시오!', '내 수급을 받으시오!']);
assert.deepStrictEqual(Array.from(g.siegeMessages, message => message.trigger),
  ['start', 'engaged', 'half-hp']);
/* 2026-08-25 — 공성 대사 셋이 화자마다 다른 그림과 배치를 쓴다. */
const siegeArts = Array.from(g.siegeMessages, message => message.art);
assert.strictEqual(new Set(siegeArts).size, 3, '공성 대사 셋이 아직 같은 그림을 쓴다');
siegeArts.forEach(art => assert(fs.existsSync(path.join(__dirname, '..', art)),
  `공성 대사 그림이 없다: ${art}`));
assert(tutorialSource.includes('art.src = message.art'), '그림이 화자를 따라 안 바뀐다');
assert(tutorialSource.includes("panel.classList.add('art-' + (message.artKey || 'po'))"),
  '그림별 글상자 배치가 화자를 따라 안 바뀐다');
assert(/\.art-guk \{[^}]*aspect-ratio:\s*1683 \/ 935/.test(styleSource),
  '국평 그림 비율이 패널에 안 맞아 빈 띠가 생긴다');
assert(/\.art-go \{[^}]*aspect-ratio:\s*1050 \/ 600/.test(styleSource),
  '고숙피 그림 비율이 패널에 안 맞아 빈 띠가 생긴다');
assert.strictEqual(g.siegeMessages[0].speaker, g.heroFullName('wu', 0));
assert.strictEqual(g.siegeMessages[1].speaker, g.heroFullName('wu', 1));
assert.strictEqual(g.siegeReady(0, false, 150, 150, false, 4.999), false);
assert.strictEqual(g.siegeReady(0, false, 150, 150, false, 5), true);
assert.strictEqual(g.siegeReady(0, false, 0, 150, true, 4.999), false,
  '적 영웅이 일찍 쓰러져도 첫 공성 대사가 5초 전에 열리면 안 된다');
assert.strictEqual(g.siegeReady(1, false, 150, 150), false);
assert.strictEqual(g.siegeReady(1, true, 150, 150), true);
assert.strictEqual(g.siegeReady(2, true, 76, 150), false);
assert.strictEqual(g.siegeReady(2, true, 75, 150), true);
assert.strictEqual(g.siegeReady(2, false, 0, 150, true), true,
  '적 영웅 조기 처치 시 남은 공성 메시지가 강제로 이어지지 않는다');
assert(indexSource.includes('id="tutorial-siege-message"'));
assert(indexSource.includes('img/ui/tutorial/tutorial_siege_message_sample.png'));
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'tutorial', 'tutorial_siege_message_sample.png')));
assert(tutorialSource.includes('function tutorialSiegeMessageActive()'));
assert(tutorialSource.includes('tutorialState.siegeMessageIndex = index + 1'));
assert(tutorialSource.includes('function tutorialFinishQueuedRetreat()'));
assert(tutorialSource.includes("tutorialQueueRetreat('enemy-hero')"));
assert(loopSource.includes('const tutorialSiegePaused = tutorial'));
assert(loopSource.includes('if (!tutorialSiegePaused) tickTutorial(gdt, dt);'));
assert(loopSource.includes('function gameplayInputBlocked()'));
assert(wasdSource.includes('if (gameplayBlocked()) {'));
assert(wasdSource.includes('keys.clear();\n      attackHeld = false;'));
assert(hudSource.includes("typeof gameplayInputBlocked === 'function' && gameplayInputBlocked()"));
assert(styleSource.includes('.tutorial-siege-message-panel {'));
/* §1 — 대사창이 종이를 채운다 */
assert(/\.tutorial-siege-message-copy \{[^}]*justify-content:\s*space-between/.test(styleSource),
  '대사창 셋이 아직 가운데 뭉쳐 위아래가 빈다');
assert(/\.tutorial-siege-message-copy p \{[^}]*font:\s*900 clamp\(18px, 3\.24vw, 36px\)/.test(styleSource),
  '대사 본문이 기존의 120%로 안 커졌다');
assert(/\.tutorial-siege-message-copy strong \{[^}]*font:\s*900 clamp\(16px, 2\.9vw, 32px\)/.test(styleSource),
  '화자 이름이 본문 급으로 안 올라갔다');
/* §2 — 대사 문구 */
assert(tutorialSource.includes("text: '나의 대규모 공급을 받으시오!'"),
  '두 번째 공성 대사가 아직 무엇을 넣는지 알 수 없다');
assert(!tutorialSource.includes('지금 안 넣으면 평생 못 넣는다'), '옛 대사가 남았다');
assert(/SAGE_LINES = \{[\s\S]{0,400}재건축은 기다리는 자의 것이나/.test(npcSource),
  '도사 대사표가 아직 비어 있다');
/* §3 — 설명 카드 */
assert(/#tutorial-summary-card \{[^}]*font-size:\s*var\(--fs-lg\)/.test(styleSource),
  '설명 카드 본문이 아직 브라우저 기본 16px이다');
assert(/\.tutorial-sub-btn \{[^}]*font-size:\s*var\(--fs-sm\)/.test(styleSource),
  '[설명 건너뛰기]가 아직 [다음]보다 한참 작다');
assert(tutorialSource.includes('성을 점령하면 그 동네가 내 땅이 됩니다'), '설명 문장이 안 바뀌었다');
assert((tutorialSource.match(/id: 'tutorial-(territory|assist|items|save)'/g) || []).length === 4,
  '나레이션이 물린 카드 id가 바뀌었다');
/* §4 — 기병 정보 올림 */
assert(/\.unit\.mounted \{[^}]*--mounted-info-lift:\s*calc\(var\(--cav-grow, 0px\) \* \.\d+\)/.test(styleSource),
  '기병 정보 올림 변수가 없다');
assert(/\.unit\.p-player\.mounted \.name-tag,\s*\.unit\.p-player\.mounted \.gauge \{[^}]*var\(--player-info-drop, 20px\) - var\(--mounted-info-lift\)/.test(styleSource),
  '주인공 기병에서 내림과 올림이 서로를 지운다');
assert(tutorialSource.includes("tutorialState.elapsed >= TUTORIAL_MAX_SEC"));
assert(tutorialSource.includes("'tutorial-final-retreat'"));
assert(tutorialSource.includes('s.startRetreat = function () { tutorialStartUnitRetreat(this); }'));
assert(!tutorialSource.includes('tutorialOpponent'));
assert(tutorialSource.includes('tutorialSiegeSector'));
assert(tutorialSource.includes('startBattle(allyHero, enemyHero);'));
assert(tutorialSource.includes('TUTORIAL_HERO_DUEL_FRONT_M, homeBearing'));
assert(tutorialSource.includes('tutorialState.guideEnemyAlly = allyHero'));
assert(tutorialSource.includes("text: '붉은 표시의 적 영웅을 공격하세요.'"));
assert(tutorialSource.includes('tutorialState.guideEnemy = enemyHero'));
assert(tutorialSource.includes("tutorialEmitEvent('tutorial-enemy-hero-defeated')"));
assert(tutorialSource.includes('enemyHero.tutorialNoAutoRetreat = true'));
assert(tutorialSource.includes("tutorialState.enemyHero.state === 'retreat'"));
const heroFinishBlock = /function tutorialFinishAtEnemyHero\(\) \{([\s\S]*?)\n\}/.exec(tutorialSource);
assert(heroFinishBlock && heroFinishBlock[1].includes("tutorialQueueRetreat('enemy-hero')")
  && !heroFinishBlock[1].includes('tutorialBeginCapture();'),
  '적 영웅 사망은 남은 메시지 확인 뒤 적군 후퇴 단계로 이어져야 한다');
assert(tutorialSource.includes("tutorialState.phase === 'retreat'")
  && tutorialSource.includes('tutorialRetreatReady(tutorialState.phaseElapsed)'));
assert(!tutorialSource.includes('TUTORIAL_RETREAT_SEC || !foes.length')
  && !tutorialSource.includes("if (tutorialState.phase === 'retreat') tutorialBeginCapture();"),
  '생존 적 유무나 전체 시간 제한이 5초 퇴각 단계를 건너뛴다');
assert(tutorialSource.includes("enemyHero.el.classList.add('tutorial-objective')"));
assert(styleSource.includes('.tutorial-mode .unit.tutorial-objective .gauge {')
  && styleSource.includes('width: 104px; height: 14px;'));
/* 2026-08-25 — 안내문이 「붉은 표시」라 말하므로 표식이 실제로 있어야 한다. */
assert(/\.tutorial-mode \.unit\.tutorial-objective \.name-tag::before \{/.test(styleSource)
    && /url\('img\/ui\/marker\.png'\)/.test(styleSource.slice(styleSource.indexOf('.tutorial-mode .unit.tutorial-objective .name-tag::before')))
    && /hue-rotate\(-40deg\)/.test(styleSource),
  '적 영웅 머리 위 붉은 표식이 없다 — 안내문의 「붉은 표시」가 거짓말이 된다');
assert(/\.tutorial-mode \.unit\.tutorial-objective \.name-tag \{ position: relative; \}/.test(styleSource),
  '이름표에 position:relative 가 없어 bottom:100% 가 unit-inner 높이로 풀린다');
assert(!/\.tutorial-mode \.unit\.tutorial-objective[^\n]*\.unit-inner::(before|after)/.test(styleSource),
  '목표 표식이 .unit-inner 의 의사요소를 뺏었다 — 호버 ⚔·공격표적 고리가 죽는다');
assert(!/player-position-marker[\s\S]{0,200}tutorial-objective/.test(squadSource)
    && (squadSource.match(/player-position-marker/g) || []).length === 1,
  'squad.js 에 표식을 더 넣었다 — 부모판 0-diff 가 깨진다');
assert(tutorialSource.includes("if (typeof updateCapitalLabels === 'function') updateCapitalLabels();"));
assert(tutorialSource.includes('s.tutorialCaptureTo = tutorialCaptureFormationPos(index, allied.length)'));
assert(tutorialSource.includes('zoom: TUTORIAL_START_ZOOM'));
assert(!tutorialSource.includes('zoom: 15.55'));
assert(styleSource.includes('.tutorial-mode .mob-marker'));
assert(styleSource.includes('.tutorial-mode .ambient-npc-marker'));
assert(styleSource.includes('.tutorial-mode .mob-lair-marker'));
assert(tutorialSource.includes("tutorialState.phase === 'capture') {\n    tutorialTickRetreatingUnits(gdt);"),
  '점령 연출 중에도 적 퇴각 행군이 계속되어야 한다');
assert(squadSource.includes("!this.path && !this.tutorialRetreatTo"));
assert(combatSource.includes('if (e && e.tutorialUnit) return;'));
assert(!raidSource.includes("kingdom === 'wu' && typeof STABLE_POS"));
assert(combatSource.includes("typeof tutorialAiPairAllowed === 'function' && !tutorialAiPairAllowed(a, b)"));
/* 2026-08-24(2차) — 하단 더미의 순서를 뒤집었다: **정보창이 맨 아래, 건너뛰기가 그 위.**
 * 그래서 키를 읽는 쪽도 뒤집힌다 — 이제 건너뛰기가 정보창 높이를 읽는다. */
assert(styleSource.includes('position: fixed; top: auto; bottom: var(--tutorial-stack-bottom, 14px);'),
  '정보창이 하단 더미 바닥에 안 섰다');
assert(tutorialSource.includes("document.getElementById('tutorial-guide')")
  && tutorialSource.includes('guide.getBoundingClientRect().top')
  && tutorialSource.includes('tutorialPositionSkip();'));
assert(tutorialSource.includes("window.addEventListener('resize', tutorialPositionSkip")
    && tutorialSource.includes('new ResizeObserver(tutorialPositionSkip)')
    && tutorialSource.includes("window.removeEventListener('resize', tutorialPositionSkip)")
    && /function tutorialResetRuntimeState\(\)\s*\{[\s\S]{0,220}?tutorialStopSkipLayoutWatch\(\)/.test(tutorialSource),
  '화면·정보창 크기가 바뀐 뒤 건너뛰기 위치를 다시 재거나 정리하지 않는다');
assert(!tutorialSource.includes('tutorialGuideTopPx') && !tutorialSource.includes('--tutorial-guide-bottom'),
  '옛 정보창 기준 계산이 안 지워졌다');
assert(tutorialSource.includes('function tutorialMoveActor(actor, dest, meters, keepFacing = false, showWalk = true)'));
assert(tutorialSource.includes('if (!keepFacing) applyMarchFlip(actor, screenXOf(actor.pos) - screenXOf(prev));'));
assert(tutorialSource.includes('function tutorialPressStep(s, foe, maxStep)'));
assert(tutorialSource.includes('Math.min(s.engageRange, foe.engageRange) * 0.82'));
// 2026-08-14: 전선 압축(걷기 속도 8%)은 걷기 사이클을 켜지 않는다 — 제자리 문워크(발 부들부들) 방지
assert(tutorialSource.includes('tutorialMoveActor(s, tutorialState.target, safeStep, true, false)'));
assert(tutorialSource.includes('guOwner[tutorialState.targetName] = tutorialState.kingdom;'));
assert(squadSource.includes('Math.floor(Math.random() * 3) * 5'));
assert(styleSource.includes('brightness(var(--unit-tone, 1))'));
assert(styleSource.includes('--char-bob: 0px;'));
assert(styleSource.includes('0%, 100% { transform: scaleX(-1) translateY(0); }'));
assert(styleSource.includes('50% { transform: scaleX(-1) translateY(calc(-1 * var(--char-bob, 2px))); }'));
assert(styleSource.includes('--arc-atk-h: var(--sheet-h); --arc-atk-frame: var(--sk1-frame);'));
assert(styleSource.includes('width: var(--arc-atk-frame, var(--sheet-frame));'));
assert(styleSource.includes('width: var(--spr-atk-frame, var(--sheet-frame));'));
assert(styleSource.includes('calc((var(--sheet-frame) + 1.1px - var(--arc-atk-frame, var(--sheet-frame))) / 2)'));
assert(styleSource.includes('calc((var(--sheet-frame) + 1.1px - var(--spr-atk-frame, var(--sheet-frame))) / 2)'));
assert(styleSource.includes('.unit.p-player { --hero-k: 1.1; --player-info-drop: 20px; }'));
assert(!styleSource.includes('.unit.p-player { z-index: 70;'));
assert(utilSource.includes('const z = i + 1;'));
assert(!utilSource.includes("el.classList.contains('p-player') ? n + 100"));
assert(styleSource.includes('.unit.hero-unit { --hero-k: 1.536; }'));
assert(styleSource.includes('.unit.p-enemy:not(.hero-unit) .name-tag { display: none; }'));
assert(styleSource.includes('.far-zoom .unit.p-player .name-tag { display: block; }'));
assert(squadSource.includes('`[${nation}-${this.typeName}]`'));
assert(!squadSource.includes("const title = parts[0] === nation ? parts[1] : parts[0];"));
assert(squadSource.includes('tag.textContent = this.name || `${nation} 장군`;'));
assert(styleSource.includes('--char-scale: 1.45;'));
assert(styleSource.includes('--mob-h: 72px;'));
assert(styleSource.includes('scaleX(-1) scale(1.09)'));
assert(styleSource.includes('--arc-atk-h: 52px; --arc-atk-frame: 135.2px;'));
assert(styleSource.includes('--spr-atk-h: 52px; --spr-atk-frame: 67.6px;'));
assert(styleSource.includes('background-position: 0 bottom;'));
assert(styleSource.includes('var(--arc-atk-frame, var(--sheet-frame)) * -4'));
assert(styleSource.includes('var(--spr-atk-frame, var(--sheet-frame)) * -4'));
for (const nation of ['ban', 'jam', 'ap', 'dae']) {
  assert(styleSource.includes(`img/sheet/army/${nation}/footman/${nation}_footman_sk1_sheet_A.png`));
  assert(styleSource.includes(`img/sheet/army/${nation}/spearman/${nation}_spearman_sk1_sheet_A.png`));
  assert(styleSource.includes(`img/sheet/army/${nation}/archer/${nation}_archer_sk1_sheet_A.png`));
  assert(styleSource.includes(`img/sheet/army/${nation}/footman/${nation}_footman_sk2_sheet_A.png`));
  assert(styleSource.includes(`img/sheet/army/${nation}/spearman/${nation}_spearman_sk2_sheet_A.png`));
  assert(styleSource.includes(`img/sheet/army/${nation}/archer/${nation}_archer_sk2_sheet_A.png`));
  const atkPng = fs.readFileSync(path.join(__dirname, '..', 'img', 'sheet', 'army', nation, 'archer', `${nation}_archer_atk_sheet_A.png`));
  const sk1Png = fs.readFileSync(path.join(__dirname, '..', 'img', 'sheet', 'army', nation, 'archer', `${nation}_archer_sk1_sheet_A.png`));
  const expectedAtk = nation === 'jam' ? [2720, 270] : [2080, 200];
  assert.deepStrictEqual([atkPng.readUInt32BE(16), atkPng.readUInt32BE(20)], expectedAtk);
  assert.deepStrictEqual([sk1Png.readUInt32BE(16), sk1Png.readUInt32BE(20)], [2720, 270]);
}
for (const className of ['spearman', 'archer']) {
  for (const skill of ['sk3', 'sk4']) {
    assert(styleSource.includes(
      `img/sheet/army/jam/${className}/jam_${className}_${skill}_sheet_A.png`),
    `잠실 ${className} ${skill} 정상 시트가 CSS에 배선되지 않았다`);
  }
}
/* 병사 스킬 시트 — style.css 의 url() 배선과 설치돼 있는 선택 sk3·sk4를 검사한다(2026-08-24 개정).
 * 옛 검사는 보병 sk1·sk2 만 절대 픽셀로 봤다. 배선 전 sk3·4 가 와도 못 잡았고,
 * 높이가 350 인 정상 시트(jam_spearman_sk1)를 틀렸다고 할 위험도 있었다.
 * 계약의 본질은 **칸의 가로세로비**다 — background-size: auto var(--sheet-h) 가 높이로 맞춘다.
 * ⚠ steps() 는 키프레임에 박혀 있다. 칸 수를 바꿀 때 이 표·키프레임·
 *   char_make_tool/skills.json 의 frames 를 셋 다 고칠 것.
 * ⚠ 첫 파일에서 죽지 않고 모자란 것을 한 번에 모아 보고한다 — 다시 뽑을 목록이 곧 이 줄들이다. */
{
  const SLOT = {
    'inf-sk1': [6, 850 / 270], 'inf-sk2': [6, 850 / 270],
    'inf-sk3': [6, 850 / 270], 'inf-sk4': [6, 850 / 270],
    'spr-sk1': [6, 680 / 270], 'spr-sk2': [8, 340 / 270],
    'spr-sk3': [8, 340 / 270], 'spr-sk4': [8, 340 / 270],
    'arc-sk1': [4, 680 / 270], 'arc-sk2': [4, 680 / 270],
    'arc-sk3': [8, 340 / 270], 'arc-sk4': [8, 340 / 270],
  };
  const bad = [];
  const checked = new Set();
  const checkSheet = (slot, rel, required) => {
    checked.add(rel);
    const abs = path.join(__dirname, '..', rel);
    if (!fs.existsSync(abs)) {
      if (required) bad.push(`${rel} — 파일이 없다`);
      return false;
    }
    const png = fs.readFileSync(abs);
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    const [steps, want] = SLOT[slot];
    const got = (w / steps) / h;
    if (Math.abs(got - want) > 0.02) {
      bad.push(`${rel} — ${w}×${h} · ${slot} 은 ${steps}칸 비율 ${want.toFixed(3)} 인데 ${got.toFixed(3)}`
        + ` (높이 ${h} 기준 계약 폭 ${Math.round(want * h * steps)})`);
    }
    return true;
  };
  const re = /--((?:inf|spr|arc)-sk[1-4])-sheet:\s*url\('([^']+)'\)/g;
  let m, seen = 0;
  while ((m = re.exec(styleSource))) {
    const slot = m[1], rel = m[2];
    if (checkSheet(slot, rel, true)) seen++;
  }
  /* 아직 CSS에 걸지 않은 시트도 파일이 생긴 순간 계약을 검증한다. 없으면 폴백이 정상이라 실패하지 않는다. */
  const optionalClasses = { footman: 'inf', spearman: 'spr', archer: 'arc' };
  for (const nation of ['ban', 'jam', 'ap', 'dae']) {
    for (const [className, prefix] of Object.entries(optionalClasses)) {
      for (const skill of ['sk3', 'sk4']) {
        const rel = `img/sheet/army/${nation}/${className}/${nation}_${className}_${skill}_sheet_A.png`;
        if (checked.has(rel)) continue;
        /* 2026-08-24 저녁 — 규격을 통과했는데 배선이 없으면 화면에는 sk2가 나온다.
         * 파일만 검사하면 아무도 눈치채지 못한다(대치·잠실에서 두 번 놓쳤다).
         * 규격 밖이거나 파일이 없는 자리는 폴백이 정답이므로 여기서 걸리지 않는다. */
        const before = bad.length;
        if (checkSheet(`${prefix}-${skill}`, rel, false) && bad.length === before) {
          bad.push(`${rel} — 규격을 통과했는데 style.css에 배선되지 않았다 (화면에는 sk2가 나온다)`);
        }
      }
    }
  }
  if (seen < 26) bad.push(`검사한 시트가 ${seen}개뿐이다 — 진영 블록의 url() 배선이 빠졌다`);
  /* 2026-08-25 — 손으로 교체하는 기병 스킬 시트의 파일 유무·6칸 비율·CSS 배선을 함께 검사한다. */
  SLOT['cav-sk1'] = [6, 1360 / 351];
  SLOT['cav-sk2'] = [6, 1360 / 351];
  SLOT['cav-sk3'] = [6, 1360 / 351];
  SLOT['cav-sk4'] = [6, 1360 / 351];
  const cavRe = /--(?:inf|spr|arc)-cav-(sk[1-4])-sheet:\s*url\('([^']+)'\)/g;
  let cm, cavSeen = 0;
  while ((cm = cavRe.exec(styleSource))) {
    if (checkSheet(`cav-${cm[1]}`, cm[2], true)) cavSeen++;
  }
  /* 2026-08-25 — 규격을 통과한 미배선 파일은 화면에서 sk1 폴백으로 숨으므로 따로 실패시킨다. */
  for (const nation of ['ban', 'jam', 'ap', 'dae']) {
    for (const className of Object.keys(optionalClasses)) {
      for (const skill of ['sk2', 'sk3', 'sk4']) {
        const rel = `img/sheet/army/${nation}/${className}/${nation}_${className}_cav_${skill}_sheet_A.png`;
        if (checked.has(rel)) continue;
        const before = bad.length;
        if (checkSheet(`cav-${skill}`, rel, false) && bad.length === before) {
          bad.push(`${rel} — 규격을 통과했는데 style.css에 배선되지 않았다 (화면에는 sk1이 나온다)`);
        }
      }
    }
  }
  if (cavSeen < 48) bad.push(`검사한 기병 시트가 ${cavSeen}개뿐이다 — 진영 블록의 url() 배선이 빠졌다`);
  if (bad.length) pendingSheetFailure = `병사 스킬 시트 규격이 안 맞는다. 다시 뽑을 것:\n  ${bad.join('\n  ')}`;
}
assert(!/img\/sheet\/army\/(ban|jam|ap|dae)\/(ban|jam|ap|dae)_/.test(styleSource),
  '병사 시트가 옛 평면 경로를 본다 — 2026-08-24 부터 병종 하위폴더(footman/spearman/archer)다');
assert(!/img\/sheet\/army\/(?:ko|bak|shin|dae)_/.test(styleSource));
assert(squadSource.includes("mounted && type !== 'hero' ? ' c-cav' : ''"));
assert(styleSource.includes('--inf-cav-sheet: url('));
assert(styleSource.includes('--arc-cav-sheet: url('));
assert.strictEqual((styleSource.match(/--inf-cav-sheet:/g) || []).length, 4);
assert.strictEqual((styleSource.match(/--arc-cav-sheet:/g) || []).length, 4);
assert.strictEqual((styleSource.match(/--spr-cav-sheet:/g) || []).length, 4);
assert.strictEqual((styleSource.match(/--inf-cav-atk-sheet: url\(/g) || []).length, 4);
assert.strictEqual((styleSource.match(/--arc-cav-atk-sheet: url\(/g) || []).length, 4);
// 창병 기병 공격도 전용 시트다 — 2026-08-19. 예전엔 var(--spr-atk-sheet) 로 폴백돼 있어서
// 말을 탄 채 **도보 창병 그림으로 찔렀다**. url( 을 요구해야 그 폴백으로 되돌아가는 것을 막는다.
assert.strictEqual((styleSource.match(/--spr-cav-atk-sheet: url\(/g) || []).length, 4);
assert(/\.char-png\.c-cav\.c-spear[\s\S]{0,200}--cav-atk-sheet/.test(styleSource));
assert(/strike[\s\S]{0,160}\.c-cav\.c-spear/.test(styleSource));
assert(styleSource.includes('@keyframes pngWalkCav'));
assert(styleSource.includes('@keyframes sheetAtkCav'));
/* 기병 공격 칸(1360)은 걷기 칸(442)보다 넓다 — 시트와 CSS 가 한 몸이라 따로 바뀌면 말이
 * 매 칸 앞으로 밀려 화면 밖으로 뛰어나간다(지침7 함정 ③). 셋을 함께 묶어 둔다. */
assert(styleSource.includes('--cav-atk-frame: 360.4px'));      // 1360 × 0.265
assert(styleSource.includes('--cav-atk-shift: 121.64px'));     // (1360-442)/2 × 0.265
assert(/sheetAtkCav[\s\S]{0,900}background-position-x: calc\(var\(--cav-atk-frame\) \* -4\)/.test(styleSource));
{
  const bad = [];
  for (const nation of ['ban', 'jam', 'ap', 'dae']) for (const cls of ['footman', 'archer', 'spearman']) {
    const f = `${nation}_${cls}_cav_atk_sheet_A.png`;
    const png = fs.readFileSync(path.join(__dirname, '..', 'img', 'sheet', 'army', nation, cls, f));
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    if (w !== 5440 || h !== 351) bad.push(`${f} — 실측 ${w}×${h} · 계약 4칸 × 1360 = 5440×351`);
  }
  assert.strictEqual(bad.length, 0, '기병 공격 시트 규격이 안 맞는다. 다시 뽑을 것:' + `\n  ` + bad.join(`\n  `));
}
// 지침10 ① — 기병 공격 칸 규격이 CSS 변수와 맞아야 한다.
// 시트를 다시 뽑아 칸 폭이 바뀌면 발사점이 다시 어긋난다.
{
  const png = fs.readFileSync(path.join(__dirname, '..', 'img', 'sheet', 'army', 'ban', 'archer',
    'ban_archer_cav_atk_sheet_A.png'));
  assert.strictEqual(png.readUInt32BE(16), 5440,
    '반포 마궁수 공격 시트는 4칸 × 1360 = 5440px 계약이어야 한다');
}
// 지침10 ② — 발사점은 상자 폭 비율이 아니라 .char-wrap 중심에서 잡아야 한다.
assert(utilSource.includes(".querySelector('.char-wrap')") && utilSource.includes('ARROW_BOW_FORWARD'));
// 지침10 ③ — 표적 경로는 옛 중심 식 그대로여야 한다.
assert(utilSource.includes('rect.left + rect.width * 0.5'));
// 지침10 ④ — 기병 스킬도 같은 넓은 칸을 쓰므로 동작 이름으로 분기하지 않는다.
assert(!/combatProjectileAnchor[\s\S]{0,900}'strike'/.test(utilSource));
assert(styleSource.includes('.char-wrap.skill1 .char-png.c-inf'));
assert(styleSource.includes('.char-wrap.skill1 .char-png.c-spear'));
assert(styleSource.includes('.char-wrap.skill1 .char-png.c-arc'));
assert(styleSource.includes('@keyframes sheetSkill1Inf'));
assert(styleSource.includes('@keyframes sheetSkill1Spear'));
assert(styleSource.includes('@keyframes sheetSkill1Arc'));
assert(styleSource.includes('background-image: var(--arc-sk1-sheet)'));
/* 2026-08-18: 스킬3·4 도 병종별로 갈랐다. 옛 단언은 `includes('@keyframes sheetSkill3')` 이라
 * `sheetSkill3Inf` 가 부분문자열로 걸려 **가른 뒤에도 그냥 통과했다** — 셋을 따로 못 박는다.
 * ⚠ 공용 이름(`sheetSkill3 {`)이 되살아나면 보병만 6칸으로 못 바꾸는 옛 구조로 되돌아간 것이다. */
for (const cls of ['Inf', 'Spear', 'Arc']) {
  assert(styleSource.includes(`@keyframes sheetSkill3${cls}`), `sheetSkill3${cls} 없음`);
  assert(styleSource.includes(`@keyframes sheetSkill4${cls}`), `sheetSkill4${cls} 없음`);
}
assert(!/@keyframes sheetSkill3\s*\{/.test(styleSource), '병종 공용 sheetSkill3 이 되살아났다');
assert(!/@keyframes sheetSkill4\s*\{/.test(styleSource), '병종 공용 sheetSkill4 가 되살아났다');
assert(/@keyframes sheetSkill1Arc\s*\{\s*from\s*\{\s*animation-timing-function:\s*steps\(4\)/.test(styleSource));
assert.strictEqual((styleSource.match(/@keyframes sheetSkill2Inf/g) || []).length, 1);
assert.strictEqual((styleSource.match(/@keyframes sheetSkill2Spear/g) || []).length, 1);
assert.strictEqual((styleSource.match(/@keyframes sheetSkill2Arc/g) || []).length, 1);
/* 보병 스킬1~4 는 **넷 다 sk1 규격**이다(2026-08-18 사용자 결정 — 리치가 짧아 한 칸에 들어간다):
 * 넓은 칸 680×270 · 6칸 · 시트 4080×270. 창병·궁병 sk2 는 기본 칸 8칸 그대로다.
 * steps() 안에는 CSS 변수를 못 써서 칸 수가 세 군데(steps·`* -N`·skills.json)에 흩어진다 —
 * 그래서 여기서 **steps 와 종료 위치를 함께** 본다. 하나만 고치면 마지막 칸이 잘린다. */
/* 보병 스킬 넷 다 850 칸(--sk-inf-frame)이다 — sk1 은 2026-08-19 오전, sk2~4 는 같은 날 오후.
 * ⚠ 시트를 850 으로 바꾸면서 CSS 를 안 바꾸면 칸 경계(850·1700…)와 자르는 위치(680·1360…)가
 *   어긋나 캐릭터가 매 칸 170px 씩 앞으로 가다가 창 밖으로 나간다(실제로 그렇게 보고됐다).
 *   그래서 steps·종료위치·칸폭변수 셋을 여기서 **함께** 본다. */
for (const [kf, fv] of [['sheetSkill1Inf', '--sk-inf-frame'], ['sheetSkill2Inf', '--sk-inf-frame'],
                        ['sheetSkill3Inf', '--sk-inf-frame'], ['sheetSkill4Inf', '--sk-inf-frame']]) {
  const body = new RegExp(`@keyframes ${kf}\\s*\\{[\\s\\S]*?\\n\\}`).exec(styleSource);
  assert(body, `${kf} 를 못 찾았다`);
  assert(/animation-timing-function:\s*steps\(6\)/.test(body[0]), `${kf} 가 6칸이 아니다`);
  assert(body[0].includes(`width: var(${fv})`), `${kf} 의 칸 폭 변수가 ${fv} 가 아니다`);
  assert(body[0].includes(`background-position-x: calc(var(${fv}) * -6)`),
    `${kf} 의 종료 위치가 칸 폭 변수(${fv}) · 6칸과 안 맞는다`);
}
/* 보병 되밀기는 스킬 1~4 가 **같은 값**이어야 한다 — 시트가 넷 다 앵커 0.20 이기 때문이다.
 * 나라별로 갈라졌다면 시트 규격이 어긋난 것이지 CSS 로 메울 일이 아니다. */
for (const n of [1, 2, 3, 4]) {
  assert(styleSource.includes(`.unit .char-wrap.skill${n} .char-png.c-inf { --sk-shift: calc(var(--sk-inf-frame) * .30); }`),
    `보병 sk${n} 되밀기(.30)가 없다`);
}
assert(!/\.unit\.f-\w+ \s*\.char-wrap\.skill1 \.char-png\.c-inf \{ --sk-shift/.test(styleSource),
  '나라별 --sk-shift 땜질이 되살아났다 — 시트를 같은 규격으로 뽑으면 한 줄이면 된다');
/* --sk-shift — 그림에서 캐릭터를 칸 옆으로 옮겼을 때 제자리로 되미는 장치(2026-08-18).
 * ⚠ **순서가 전부다.** scaleX(-1) 뒤에 translateX 를 두어야 뒤집힌 좌표계에서 밀려
 *   좌우 어느 쪽을 봐도 값 하나로 맞는다. `translateX(...) scaleX(-1)` 로 '정리'하면
 *   서쪽을 볼 때 캐릭터가 반대로 튄다 — 눈으로는 한참 뒤에야 잡히는 종류의 회귀다. */
assert(styleSource.includes('.unit .char-png { --flip: 1; }')
    && styleSource.includes('.unit.flip .char-png { --flip: -1; }'), '--flip 정의가 없다');
/* --art-k — 시트를 다시 뽑지 않고 수치로 그림 크기를 되돌리는 손잡이(2026-08-24 실측).
 * ⚠ 반전과 **같은 줄**에 있어야 한다. transform 은 마지막 선언 하나만 남으므로 따로 두면
 *   서쪽을 볼 때 반전이 통째로 사라진다. 그래서 여기서 한 줄인지를 못 박는다. */
assert(styleSource.includes(
  '.unit .char-png { transform: scaleX(var(--flip, 1)) scale(var(--art-k, 1)); transform-origin: 50% 100%; }'),
  '--art-k 가 반전과 한 줄에 없다 — 따로 쓰면 앞의 transform 이 지워진다');
assert(!/\.unit\.flip \.char-png \{ transform: scaleX\(-1\); \}/.test(styleSource),
  '옛 반전 전용 규칙이 되살아났다 — --art-k 가 그 줄에 덮여 무효가 된다');
/* 발끝이 원점이어야 키워도 발이 안 뜬다(background-position 이 --sheet-foot 만큼 내려 붙여
 * 아트의 발끝 줄이 상자 아래변에 온다). 50% 50% 로 '정리'하면 병사가 공중에 뜬다. */
assert(/--art-k[^]*?transform-origin: 50% 100%/.test(styleSource), '--art-k 원점이 발끝이 아니다');
/* 2026-08-25 — 부모 배율 중복으로 대치 창병의 공격 그림이 다시 커지는 회귀를 막는다. */
assert(styleSource.includes('.unit.f-jin .char-wrap.strike .char-png.c-spear:not(.c-cav) { --art-k: 1.47; }'),
  '대치 창병 평타의 부모 배율 보정이 어긋났다');
assert(styleSource.includes('.unit.f-jin .char-wrap.skill1 .char-png.c-spear:not(.c-cav) { --art-k: 1.18; }'),
  '대치 창병 스킬1의 부모 배율 보정이 어긋났다');
assert(styleSource.includes('.unit.f-jin .char-wrap.skill2 .char-png.c-spear:not(.c-cav) { --art-k: 1.06; }'),
  '대치 창병 스킬2의 부모 배율 보정이 어긋났다');
/* ⚠ 되밀기는 반드시 **@keyframes 안**에 있어야 한다. 클래스 선택자(.char-wrap.skillN)에 두면
 *   squad.js 의 `--char-sk{n} + 30ms` 초과분 동안 transform 만 안 풀려, 걷기 그림이 67px 앞으로
 *   튄 채 두 프레임 번쩍인다(2026-08-19 실제로 겪었다). 그 배치가 되살아나면 여기서 막는다. */
assert(!/\.char-wrap\.skill\d[^{]*\{\s*transform:[^}]*--sk-shift/.test(styleSource),
  '되밀기가 keyframes 밖(클래스 선택자)에 있다 — 30ms 초과분에 잔상이 남는다');
for (const kf of ['sheetSkill1Inf', 'sheetSkill2Inf', 'sheetSkill3Inf', 'sheetSkill4Inf']) {
  const body = new RegExp(`@keyframes ${kf}\\s*\\{[\\s\\S]*?\\n\\}`).exec(styleSource);
  assert(body, `${kf} 없음`);
  /* 아트 크기 보정 scale(--art-k)은 반드시 **scaleX 와 translateX 사이**다(2026-08-24 실측).
   * 오른쪽부터 적용되므로 '되밀기 → 확대' 순서가 되고, 그래야 칸 왼쪽에 치우친 캐릭터를
   * 제자리로 되민 **뒤에** 키운다. scale 을 translateX 뒤에 두면 치우침이 배수만큼 커진 채
   * 고정량만 되밀어, 기병 스킬 순간 말이 26~70px 뒤로 튄다(리뷰에서 실측). */
  const hits = body[0].match(/transform: scaleX\(var\(--flip, 1\)\) scale\(var\(--art-k, 1\)\) translateX\(var\(--sk-shift, 0px\)\);/g) || [];
  assert.strictEqual(hits.length, 2, `${kf} 의 되밀기가 from·to 양쪽에 있어야 한다`);
  /* scaleX 를 **앞**에 두어야 뒤집힌 좌표계에서 밀려 값 하나로 좌우가 맞는다.
   * 순서를 '정리'해 translateX 를 앞에 두면 서쪽을 볼 때 반대로 튄다 — 눈으로는 늦게 잡힌다. */
  assert(!/transform:\s*translateX\([^;]*\)\s*scaleX\(/.test(body[0]),
    `${kf} 에서 translateX 가 scaleX 앞에 있다`);
}
/* 기병 틀도 같은 순서 계약이다 — 말은 1360 칸 왼쪽에 치우쳐 있어(--cav-atk-shift 의 존재 이유)
 * 여기가 틀리면 어긋남이 26~70px 로 보병보다 훨씬 크다. */
for (const kf of ['sheetAtkCav', 'sheetSkill1Cav', 'sheetSkill2Cav', 'sheetSkill3Cav', 'sheetSkill4Cav']) {
  const body = new RegExp(`@keyframes ${kf}\\s*\\{[\\s\\S]*?\\n\\}`).exec(styleSource);
  assert(body, `${kf} 없음`);
  const hits = body[0].match(/transform: scaleX\(var\(--flip, 1\)\) scale\(var\(--art-k, 1\)\) translateX\(var\(--cav-atk-shift, 0px\)\);/g) || [];
  assert.strictEqual(hits.length, 2, `${kf} 의 '되밀기 앞 확대' 순서가 from·to 양쪽에 있어야 한다`);
}
/* 2026-08-25 — 전용 시트가 없는 진영도 기병 스킬 동안 sk1을 유지해야 한다. */
for (const n of [2, 3, 4]) {
  for (const vp of ['inf', 'arc', 'spr']) {
    assert(styleSource.includes(
      `--cav-sk${n}-sheet: var(--${vp}-cav-sk${n}-sheet, var(--${vp}-cav-sk1-sheet, var(--cav-sheet)))`),
      `기병 스킬${n} ${vp} 의 sk1 폴백이 없다`);
  }
}
/* 2026-08-25 — 기병 스킬2~4 재생 틀 이름은 이후 진영별 시트 배선 계약이다. */
for (const n of [2, 3, 4]) {
  assert(styleSource.includes(`@keyframes sheetSkill${n}Cav`), `sheetSkill${n}Cav 없음`);
}
/* 창병 sk2는 기본 칸 8칸을 유지한다 — 다른 병종의 넓은 칸 변경에 휩쓸리면 안 된다. */
{
  const body = /@keyframes sheetSkill2Spear\s*\{[\s\S]*?\n\}/.exec(styleSource);
  assert(body && /animation-timing-function:\s*steps\(8\)/.test(body[0]),
    'sheetSkill2Spear 는 기본 칸 8칸이어야 한다');
  assert(!/--sk1-frame/.test(body[0]), 'sheetSkill2Spear 가 넓은 칸으로 바뀌었다');
}
/* 2026-08-26 — 궁병 sk2 불화살만 4칸×680으로 옮겨 앞뒤 공간을 넓혔다.
 * 시트는 4칸이지만 steps 는 3이다 — steps(4)+`* -4` 로 되돌리면 재생이 끝난 뒤
 * fill-mode 가 시트 밖을 붙잡아 궁병이 170ms 통째로 사라진다(실측). */
{
  const body = /@keyframes sheetSkill2Arc\s*\{[\s\S]*?\n\}/.exec(styleSource);
  assert(body && /animation-timing-function:\s*steps\(3\)/.test(body[0]),
    '궁병 sk2는 4칸 시트를 steps(3) 으로 넘겨야 한다(마지막 칸 정지)');
  assert(body && /calc\(var\(--sk1-frame\) \* -3\)/.test(body[0]),
    '궁병 sk2가 좁은 기본 칸으로 되돌아갔거나 이동 칸 수가 틀렸다');
  assert(body && !/\* -4\)/.test(body[0]),
    '궁병 sk2 마지막 값이 시트 밖(5번째 자리)을 가리킨다 — 재생 끝에 캐릭터가 사라진다');
  /* 2026-08-26 — 궁병만 칸이 4개라 --char-sk2 하나로는 한 칸 70ms 가 안 나온다.
   * 이 배선이 풀려 --char-sk2 로 되돌아가면 궁병 스킬2만 다시 2배로 느려진다. */
  assert(/--char-sk2-arc:\s*\.?\d/.test(styleSource), '--char-sk2-arc 상수가 없다');
  assert(styleSource.includes('animation: sheetSkill2Arc var(--char-sk2-arc, var(--char-sk2, .56s))'),
    '궁병 sk2 가 전용 재생시간 상수를 안 읽는다');
}
/* sk3·sk4가 sk2 폴백으로 돌아가면 8칸 재생틀이 4칸 시트를 읽어 반쪽만 나온다. */
for (const n of ['ban', 'jam', 'ap', 'dae']) {
  for (const sk of ['sk3', 'sk4']) {
    assert(styleSource.includes(
      `--arc-${sk}-sheet: url('img/sheet/army/${n}/archer/${n}_archer_${sk}_sheet_A.png')`),
      `${n} 궁병 ${sk}가 sk2 폴백으로 돌아갔다`);
  }
}
assert(squadSource.includes('this.playCombatMotion(`skill${n}`, targetPos, this.skillMotionMs(n), targetSquad)'));
assert(combatSource.includes('player.skill2(primary ? primary.foe.pos : null'));
assert(squadSource.includes('skill1(targetPos, targetSquad = null) { return this.castSkill(1, targetPos, targetSquad); }'));
assert(squadSource.includes('getPropertyValue(`--char-sk${skillNo}`)'));
assert(!squadSource.includes('skill1HitCount'));
assert(!indexSource.includes('id="skill1-btn"'));
assert(indexSource.includes('id="action-dock"'));
assert(indexSource.includes('id="quick-grid"'));
const actionDockBase = styleSource.slice(
  styleSource.indexOf('#action-dock {'),
  styleSource.indexOf('}', styleSource.indexOf('#action-dock {')) + 1,
);
assert(/left:\s*calc\(var\(--hud-right\) \+ var\(--ui-gap\)\)/.test(actionDockBase),
  '조작창이 아직 화면 정중앙이라 전투를 가린다');
assert(/transform:\s*none/.test(actionDockBase)
  && !/transform:\s*translateX\(-50%\)/.test(actionDockBase),
  '조작창 기본 가운데 정렬이 안 풀렸다');
assert(combatSource.includes('function usePlayerSkill1()'));
assert(combatSource.includes('function playerSkill1Battle()'));
assert(combatSource.includes('function usePlayerSkill2()'));
assert(combatSource.includes('function playerSkill2Targets()'));
assert(combatSource.includes('function usePlayerSkill3()'));
assert(combatSource.includes('function usePlayerSkill4()'));
assert(combatSource.includes('player.skill1(hit ? hit.foe.pos : null'));
assert(!combatSource.includes('스킬 1은 적과 직접 교전 중일 때 사용할 수 있습니다'));
assert(!combatSource.includes('스킬 2 반경 ${playerSkill2Radius()}m 안에 적이 없습니다'));
assert(combatSource.includes("targets.push({ kind: 'mob', foe: mob, battle: null })"));
assert(combatSource.includes(".map(foe => ({ kind: 'squad', foe,"));
assert(mobSource.includes('function damageMob(mob, n, crit = false, shownDamage = null)'));
assert(squadSource.includes("this.type !== 'inf' && this.type !== 'spear' && this.type !== 'arc'"));
assert(combatSource.includes("if (!aHadBattle) a.el.classList.toggle('flip', squadFacesLeft(a, b, true));"));
assert(combatSource.includes("if (!bHadBattle) b.el.classList.toggle('flip', squadFacesLeft(b, a, true));"));
assert(squadSource.includes('squadFacesLeft(this, targetSquad, true)'));
assert(combatSource.includes('if (force) {'));
assert(squadSource.includes('if (this.combatMotionTimer) return false;'));
assert(combatSource.includes('function pairedBattleFoes(source = battles)'));
// 2026-08-14: 지난 틱 짝이 살아 있으면 거리 순위보다 먼저 이어 짝 셔플을 막는다.
assert(combatSource.includes('if (e.a._focusFoe === e.b && e.b._focusFoe === e.a) { assign(e.a, e.b, e); assign(e.b, e.a, e); }'));
// 2026-08-14: 지원 짝 유지는 자기 사거리에 닿을 때만 — 무조건 유지하면 멀어진 옛 상대를
// 혼전을 뚫고 영영 쫓아다니며 한 대도 못 때린다(타격은 focus 게이트).
assert(combatSource.includes('if (!focus.has(e.a) && e.a._focusFoe === e.b && canReach(e.a, e.b)) assign(e.a, e.b, e);'));
// 2026-08-14: 접근 이동은 짝 하나만 따른다 — 전투마다 closeIn 하면 다중 교전 부대가
// 여러 방향 걸음을 겹쳐 밟아 배회한다(짝 아닌 상대는 어차피 타격 불가).
assert(combatSource.includes('closeIn(s, hit.foe, gdt);'));
assert(!combatSource.includes('closeIn(b.a, b.b, gdt);'));
// 2026-08-14: 상한 초과 덩어리(공성)는 분산하지 않는다 — 격자가 화면 ±230px 로 퍼져
// 그림이 실제 전투 위치에서 떨어진다. 상한은 TUNE.CROWD_SPREAD_MAX.
assert(combatSource.includes('TUNE.CROWD_SPREAD_MAX ?? 12'));
assert(combatSource.includes('if (group.length > spreadMax) { for (const s of group) oversize.add(s); continue; }'));
assert(!combatSource.includes('battle-marker'));
assert(!combatSource.includes('battle-inner'));
assert(!combatSource.includes('battle.marker'));
assert(!tutorialSource.includes('b.marker'));
assert(!loopSource.includes('b.marker'));
assert(!styleSource.includes('.battle-marker'));
assert(!styleSource.includes('@keyframes clash'));
assert(combatSource.includes('function syncBattleFocusVisuals(focus = pairedBattleFoes())'));
assert(combatSource.includes('TUNE.FACE_FLIP_DEADZONE_PX ?? 8'));
assert(combatSource.includes('if (Math.abs(dx) < deadzone) { s._faceWant = null; return cur; }'));
// 2026-08-14: 픽셀 데드존 위에 시간 잠금을 두어 HOLD_MS 동안 재반전을 막는다.
assert(combatSource.includes('TUNE.FACE_FLIP_HOLD_MS ?? 350'));
assert(combatSource.includes('TUNE.FACE_FLIP_CONFIRM_MS ?? 250'));
assert(combatSource.includes('s._flipLockAt = now;'));
// 행군·순찰·튜토리얼 이동은 모두 공용 반전 판정을 탄다.
assert(combatSource.includes('function applyMarchFlip(s, dxs)'));
assert(combatSource.includes('TUNE.FACE_FLIP_MOVE_PX ?? 0.6'));
assert(squadSource.includes('applyMarchFlip(this, dxs)'));
assert(territorySource.includes('applyMarchFlip(e, dxs)'));
assert(territorySource.includes('applyMarchFlip(h, screenXOf(h.pos) - screenXOf(prev))'));
assert(npcSource.includes('applyMarchFlip(s, screenXOf(s.pos) - screenXOf(prev))'));
assert(tutorialSource.includes('applyMarchFlip(actor, screenXOf(actor.pos) - screenXOf(prev))'));
for (const src of [squadSource, territorySource, npcSource, tutorialSource]) {
  assert(!src.includes(".classList.add('flip')"), '±0.02 직접 토글이 남아 있다');
}
// 혼전 슬롯 클램프는 고정 z15 배정 좌표에 한 번만 적용한다.
assert(combatSource.includes('TUNE.CROWD_CLAMP_X_PX ?? 180'));
assert(combatSource.includes('TUNE.CROWD_CLAMP_Y_PX ?? 260'));
assert(!combatSource.includes('Math.max(-112'));
assert(combatSource.includes("s.el.classList.toggle('flip', squadFacesLeft(s, foe))"));
assert(!combatSource.includes("s.el.classList.add('flip')"));
assert(!combatSource.includes("s.el.classList.remove('flip')"));
assert(combatSource.includes('const rowStaggerX = (row % 2) * (CROWD_LANE_X / 2)'));
assert(combatSource.includes('TUNE.CROWD_EASE_MS ?? 300'));
assert(combatSource.includes("root.classList.add('crowd-ease')"));
assert(combatSource.includes("root.classList.remove('crowd-ease')"));
assert(styleSource.includes('.unit.crowd-ease > .unit-inner'));
assert(styleSource.includes('.crowd-ease > .ground-disc'));
assert(styleSource.includes('transition: transform var(--crowd-ease-ms, 300ms) ease-out'));
assert(!styleSource.includes('.unit-inner { transition: transform'));
assert(!styleSource.includes('.ground-disc { transition: transform'));
assert(combatSource.includes("s.el.classList.add('battle-paired')"));
assert(combatSource.includes("s.el.classList.toggle('battle-muted', muted)"));
assert(combatSource.includes("typeof player !== 'undefined' && player && active.has(player)"));
assert(combatSource.includes('playerInBattle && s !== player && !active.has(s)'));
assert(combatSource.includes("typeof TUNE === 'object' ? (TUNE.BATTLE_IDLE_BRIGHTNESS ?? 0.62) : 0.62"));
assert(squadSource.includes("this.faction === 'player' ? '<img class=\"player-position-marker\""));
assert(squadSource.includes('src="img/ui/marker.png"'));
assert(styleSource.includes('.player-position-marker {'));
assert(styleSource.includes('@keyframes playerPositionMarkerFloat'));
assert(styleSource.includes('--player-info-drop: 20px'));
assert(styleSource.includes('top: var(--player-info-drop, 20px)'));
assert(squadSource.includes('<div class="gauge"><div class="gauge-fill"></div><div class="troops-label"></div></div>'));
assert(styleSource.includes('transform: translate(-50%, -50%)'));
assert(styleSource.includes('width: 52px; height: 8px; margin-bottom: 13px'));
assert(squadSource.includes('<div class="battle-pair-ring" aria-hidden="true"></div>'));
assert(combatSource.includes('function syncPlayerTargetIndicator(focus = null)'));
assert(combatSource.includes('const hit = (focus || pairedBattleFoes()).get(player)'));
assert(combatSource.includes("enemy.el.classList.add('player-target')"));
assert(combatSource.includes("el.classList.remove('player-target')"));
assert(combatSource.includes("typeof TUNE === 'object' ? (TUNE.TARGET_RING_SIZE_PX ?? 68) : 68"));
assert(!combatSource.includes('targetRingMarker'));
assert(combatSource.includes("typeof clampMoveBeforeHan !== 'function'"));
assert(combatSource.includes('haversine(clampMoveBeforeHan(cap, GU_OFFICE[n]), GU_OFFICE[n]) <= 1'));
assert(combatSource.includes('spreadBattleCrowds(faceFoes)'));
assert(combatSource.includes('if (!crowdShown.has(s))'));
// 슬롯 상태는 지리 좌표뿐이며 화면 픽셀은 표시 순간에만 계산한다.
assert(combatSource.includes('s._crowdSlotPos = crowdGroupLngLat(slotPoint)'));
assert(combatSource.includes('const visualPos = crowdSlotVisualPos(s)'));
assert(combatSource.includes('s._crowdSlotPos = visualPos.slice()'));
assert(combatSource.includes('const shown = map.project(visualPos)'));
assert(combatSource.includes('const shadow = crowdShadowOffset(x, y)'));
assert(!combatSource.includes('_crowdX'));
assert(!combatSource.includes('_crowdY'));
assert(!combatSource.includes('_crowdShadowX'));
assert(!combatSource.includes('_crowdSlotCenter'));
assert(!combatSource.includes('_crowdSlotLane'));
assert(combatSource.includes('if (!force && now - lastCrowdAt < 120) {'));
assert(combatSource.includes('refreshBattleCrowdOffsets();\n    return;'));
assert(combatSource.includes('const groupPoint = new Map(units.map(s => [s, crowdGroupPoint(s.pos)]))'));
assert.strictEqual((appSource.match(/refreshBattleCrowdOffsets\(\)/g) || []).length, 1);
assert(appSource.includes("map.on('move', () => {"));
assert(loopSource.includes("if (!tutorialSiegePaused) tickTutorial(gdt, dt);\n    // tickBattles 뒤에 튜토리얼 전선 압축이 좌표를 다시 움직이므로 같은 틱에 슬롯 투영을 재동기화한다.\n    if (!tutorialSiegePaused && typeof refreshBattleCrowdOffsets === 'function') refreshBattleCrowdOffsets();"));
assert(combatSource.includes("if (!oversize.has(s) && s.state === 'battle' && focus.has(s)) nextShown.add(s)"));
assert(squadSource.includes('get attackTotal()'));
assert(squadSource.includes('function rollCombatShownDamage(attackPower, criticalMultiplier = 1, roll = Math.random)'));
assert(squadSource.includes('showCombatDamage(this.pos, attackPower, crit, criticalMultiplier, scale)'));
assert(mobSource.includes('showCombatDamage(mob.pos, attackPower, crit, criticalMultiplier, scale)'));
assert(mobSource.includes('Number.isFinite(player.attackTotal) ? player.attackTotal : n'));
assert(utilSource.includes("combat && critical ? ' critical' : ''"));
assert(styleSource.includes("content: 'CRITICAL'"));
assert(/\.float-text\.combat\.critical::before\s*\{[\s\S]*?font-size: 40px/.test(styleSource));
assert(/\.float-text\s*\{[^}]*font-size:\s*var\(--fs-sm\)/.test(styleSource));
assert(utilSource.includes('async function fetchRoute(from, to)'));
assert(utilSource.includes('async function fetchRouteRaw(from, to)'));
assert(utilSource.includes('const ROUTE_CACHE_MAX = 500'));
assert(utilSource.includes('Number(p[0]).toFixed(4)'));
assert(utilSource.includes("typeof clampMoveBeforeHan === 'function'"));
assert(utilSource.includes("typeof squadVisualGeo === 'function'"));
assert(squadSource.includes('const seq = this.moveSeq = (this.moveSeq || 0) + 1'));
assert(squadSource.includes("if (typeof fetchRoute !== 'function') return target"));
assert(squadSource.includes("if (this.faction === 'player') drawPlayerRoute(null)"));
assert(squadSource.includes('if (route.fallback || routeEntersHanRiver(route.coords)) return target'));
assert(!squadSource.includes('drawPlayerRoute([routeFrom, target.slice()])'));
assert(squadSource.includes('if (acc > walked) rest.push(route.coords[i].slice())'));
assert(squadSource.includes('return target'));
assert(squadSource.includes("this.el.querySelector('.hit-react')"));
assert(squadSource.includes("typeof TUNE === 'object' ? (TUNE.HIT_FLOAT_LIMIT_PER_SEC ?? 4) : 4"));
assert(squadSource.includes("typeof TUNE === 'object' ? (TUNE.HIT_KNOCKBACK_PX ?? 3) : 3"));
assert.strictEqual((squadSource.match(/typeof TUNE === 'object' \? \(TUNE\.HIT_FLASH_MS \?\? 80\) : 80/g) || []).length, 2);
assert(squadSource.includes('this.playHitReaction(attacker)'));
assert(styleSource.includes('@keyframes unitHitReact'));
assert(tutorialSource.includes("typeof resetCombatFeedbackState === 'function'"));
assert(tutorialSource.includes("typeof resetGameAudioTransient === 'function'"));
assert(tutorialSource.includes("typeof resetKillStreak === 'function'"));
assert(tutorialSource.includes("typeof resetContinuousRaid === 'function'"));
assert(tutorialSource.includes("typeof resetDokkaebiRaidPatrol === 'function'"));
assert(tutorialSource.includes("typeof resetHitFx === 'function'"));
assert(tutorialSource.includes('const TUTORIAL_HERO_DUEL_FRONT_M = 205;'));
assert(tutorialSource.includes('const heroDuelCenter = offsetPoint(target, TUTORIAL_HERO_DUEL_FRONT_M, homeBearing);'));
assert(tutorialSource.includes('offsetPoint(heroDuelCenter, TUTORIAL_HERO_DUEL_HALF_GAP_M, homeBearing - 90)'));
assert(tutorialSource.includes('offsetPoint(heroDuelCenter, TUTORIAL_HERO_DUEL_HALF_GAP_M, homeBearing + 90)'));
assert(loopSource.includes("typeof resetKillStreak === 'function'"));
assert(loopSource.includes("typeof tickContinuousRaid === 'function'"));
assert(loopSource.includes("typeof resetContinuousRaid === 'function'"));
assert(raidSource.includes("CONTINUOUS_RAID_WARNING = '지금 안 치면 늦는다!"));
assert(raidSource.includes("typeof siegeTravelActive === 'function'"));
assert(raidSource.includes("mob.continuousRaidId = id"));
assert(raidSource.includes('!mob.questContractId'));
assert(raidSource.includes('if (candidates.length < minimum)'));
assert(raidSource.includes("DOKKAEBI_RAID_KINGDOMS = Object.freeze(['wei', 'wu', 'shu', 'jin'])"));
assert(combatSource.includes("if (typeof wasdMode === 'function' && wasdMode()) coords = null;"));
assert(raidSource.includes("sheetVariant: 'big', sheetHasAtk: true, useTypeLook: false"));
assert(raidSource.includes('dokkaebiRaidEngageTeam(mob)'));
assert(raidSource.includes('function dokkaebiRaidCombatTarget(mob)'));
assert(raidSource.includes("dokkaebiRaidTune('DOKKAEBI_RAID_ESCORT_SCALE', 0.7)"));
assert(raidSource.includes("dokkaebiRaidTune('DOKKAEBI_RAID_SIZE_MUL', 1.3)"));
assert(raidSource.includes("setProperty('--dokkaebi-raid-scale'"));
assert(mobSource.includes("kind === 'monster' && typeof tickDokkaebiRaidPatrol === 'function'"));
assert(mobSource.includes('function playerCanAttackMob(mob, notify = false, sq = player)'));
assert(mobSource.includes("mobTune('DOKKAEBI_RAID_TOP_ITEM_RATE', 0.1)"));
assert(territorySource.includes('mob.dokkaebiRaidTeamId || factionAt(mob.pos) !== k'));
assert(styleSource.includes('.mob-marker.dokkaebi-raid .mob-inner'));
assert(styleSource.includes('var(--char-scale, 1) * 1.7'));
assert(styleSource.includes('var(--dokkaebi-role-scale, 1)'));
assert(styleSource.includes('var(--dokkaebi-raid-scale, 1.3)'));
assert(!styleSource.includes('.mob-marker.dokkaebi-raid { transform:'));
assert(wasdSource.includes("if (player.state === 'retreat')"));
assert(wasdSource.includes('if (player.combatMotionTimer) return false;'));
assert(wasdSource.includes("player.el.classList.add('walking');\n    walking = true;"));
assert(squadSource.includes("if (this.state === 'retreat' && !this.path && !this.tutorialRetreatTo)"));
assert(mobSource.includes("mobTune('MOB_FIXED_SPAWN_RETRY_MS', 1000)"));
assert(mobSource.includes('if (alive + pending < target && fixedMobSpawnReady(key))'));
assert(diagSource.includes("u.querySelector('.unit-inner') || u"));
assert(questSource.includes("const QUEST_TOUR_EVENTS = ['capture', 'weapon', 'academy', 'contract', 'sage', 'siege']"));
assert(questSource.includes("player.rankIdx >= RANKS.length - 1"));
assert(questSource.includes('player.mounted'));
assert(!questSource.includes('index !== questTourState.step'));
assert(!/questTourBeginSiege[\s\S]{0,400}questTourEvent\('siege'\)/.test(questSource));
assert(questSource.includes('cityDefender'));
assert(!questSource.includes('gameOver('));
assert(questSource.includes("commandMove(target.pos.slice(), '🏯')"));
assert(questSource.includes('function siegeTravelActive()'));
assert(questSource.includes('function siegeBgmActive()'));
assert(territorySource.includes('if (h.siegeHold)'));
assert(territorySource.includes('&& questTourCapitalLocked(name)'));
assert(territorySource.includes('if (atkK && atkW > defW && !capLocked)'));
assert(loopSource.includes("questTourSiegeReset('부대 재정비')"));
assert(questSource.includes("el.className = 'quest-contract-marker'"));
assert(questSource.includes("el.innerHTML = '<div class=\"quest-contract-inner\""));
assert(territorySource.includes("typeof questTourEvent === 'function') questTourEvent('capture')"));
assert(sitesSource.includes("questTourEvent('weapon')"));
assert(sitesSource.includes("questTourEvent('academy')"));
assert(npcSource.includes("questTourEvent('sage')"));
assert(mobSource.includes('questTourMobDefeated(mob)'));
assert(loopSource.includes("typeof tickQuestTour === 'function'"));
assert(loopSource.includes("typeof startQuestTour === 'function'"));
assert(loopSource.includes("typeof resetQuestTour === 'function'"));
assert(tutorialSource.includes("typeof resetQuestTour === 'function'"));
assert(indexSource.includes('id="quest-tour"'));
assert(indexSource.includes('<b>퀘스트</b>'));
assert(indexSource.includes('id="menu-btn" class="view-btn" title="메뉴">메뉴</button>'));
const menuButtonBase = styleSource.slice(
  styleSource.indexOf('#menu-btn {'),
  styleSource.indexOf('}', styleSource.indexOf('#menu-btn {')) + 1,
);
assert(/--menu-btn-w:\s*148px/.test(menuButtonBase)
    && /aspect-ratio:\s*500 \/ 152/.test(menuButtonBase)
    && /background:\s*url\('img\/ui\/button\/basic_button\.webp'\)/.test(menuButtonBase)
    && /padding:\s*calc\(var\(--menu-btn-w\) \* \.014\)/.test(menuButtonBase),
  '[메뉴]가 공통 액자 비율·속지 여백을 쓰지 않는다');
assert(styleSource.includes('#menu-btn { --menu-btn-w: 112px; font-size: var(--fs-sm); }'),
  '좁은 화면 메뉴 액자 폭이 함께 줄지 않는다');
assert(!indexSource.includes('id="buff-slots"'));
assert(indexSource.includes('id="doll-wrap"'));
assert(indexSource.includes('id="quest-siege-btn"'));
assert(indexSource.includes('id="siege-ending"'));
assert(indexSource.includes('id="siege-ending-close"'));
assert(styleSource.includes('.quest-contract-inner'));
assert(styleSource.includes('animation: questContractPulse var(--quest-contract-pulse, 900ms)'));
assert(!styleSource.includes('.quest-contract-marker { animation:'));
// 2026-08-24 — 조작창이 왼쪽으로 갔으므로 건너뛰기는 전투 시야 밖 하단 중앙에 선다.
assert(!styleSource.includes('--dock-half'), '조작창 중심 기준 계산이 아직 남았다');
const battleSkipBase = styleSource.slice(
  styleSource.indexOf('.tutorial-battle-skip {'),
  styleSource.indexOf('}', styleSource.indexOf('.tutorial-battle-skip {')) + 1,
);
assert(/left:\s*50%/.test(battleSkipBase)
  && /bottom:\s*var\(--tutorial-skip-bottom, var\(--tutorial-stack-bottom, 14px\)\)/.test(battleSkipBase),
  '[건너뛰기]가 하단 중앙 · 정보창 위에 안 섰다');
assert(!/var\(--q-size\)/.test(battleSkipBase),
  '[건너뛰기]가 아직 58px 정사각이라 글자가 접힌다');
/* 2026-08-25 — 폭 상한을 178→232로 올렸다(정보창 540px의 33%→42%). */
assert(/--skip-w:\s*clamp\(168px, 21vw, 232px\)/.test(battleSkipBase)
  && /width:\s*var\(--skip-w\)/.test(battleSkipBase),
  '[건너뛰기] 폭이 변수로 안 빠졌거나 옛 상한(178px)이다');
/* 2026-08-25 — 글자를 액자 속지 한가운데(52.3%)로 내린다. 아래여백으로 올리던 옛 식은
 * 34.9%에 세워 글자가 위 테두리에 붙었다(실측 9.4px 어긋남). */
assert(/padding:\s*calc\(var\(--skip-w\) \* \.014\) calc\(var\(--skip-w\) \* \.12\) 0/.test(battleSkipBase),
  '[건너뛰기] 글자가 액자 속지 한가운데가 아니다');
assert(!/calc\(var\(--skip-w\) \* \.092\)/.test(battleSkipBase),
  '글자를 위로 올리던 옛 아래여백이 남아 있다 — 방향이 반대였다');
assert(!/padding:\s*0 12% 9\.2%/.test(battleSkipBase), '옛 % 여백이 남아 있다');
/* 2026-08-24(2차) — 알약 대신 이미 있던 액자 버튼을 쓴다. 이 게임 UI 어디에도 알약은 없다.
 * aspect-ratio 는 원본 500×152 그대로여야 액자 모서리 무늬가 안 눌린다. */
assert(/background:\s*url\('img\/ui\/button\/basic_button\.webp'\)/.test(battleSkipBase)
  && /aspect-ratio:\s*500 \/ 152/.test(battleSkipBase),
  '[건너뛰기]가 아직 알약 버튼이다 — basic_button.webp 액자를 쓸 것');
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'button', 'basic_button.webp')),
  '[건너뛰기] 액자 그림이 없다');
assert(indexSource.includes('class="tutorial-battle-skip hidden">건너뛰기<'),
  '[건너뛰기] 글자가 아직 두 단어다');
// 2026-08-23 — 시작·엔딩의 정적 제목과 런타임 제목이 새 게임 이름으로 일치해야 한다.
assert(!indexSource.includes('강남 4국 대장전'), 'index.html에 옛 이름이 남았다');
assert(!questSource.includes('강남 4국 대장전'), 'quests.js에 옛 이름이 남았다');
assert(indexSource.includes('본성 함락 — 강남 4국지'), '엔딩 기본 제목이 안 바뀌었다');
assert(questSource.includes('함락 — 강남 4국지'), '엔딩 실제 제목이 안 바뀌었다');
// 2026-08-23 — 새 게임은 R에 탕약, T에 공력 물약을 두고 등록 뒤에 기본 빠른칸을 만든다.
assert(quickSource.includes("const QUICK_DEFAULT_KEYS = ['ginseng', 'jerky', 'herbal_decoction', 'mp_potion_s']"),
  '본게임 기본 단축키에 고급 탕약·공력 물약이 없다');
for (const id of ['herbal_decoction', 'mp_potion_s']) {
  assert(quickSource.includes(`'${id}'`) && loopSource.includes(`'${id}'`),
    `${id} 가 빠른칸 기본 배치와 시작 지급 중 한쪽에만 있다 — 빈 칸이나 유령 재고가 된다`);
}
assert(loopSource.indexOf('registerPotions()') < loopSource.indexOf('quickDefaults()'),
  'registerPotions가 quickDefaults보다 뒤면 T 칸이 조용히 빈다');
// 2026-08-23 — 계약 문구는 맥박치는 원을 건드리지 않고 원 위 라벨에 표시한다.
assert(styleSource.includes('bottom: calc(100% + 3px)'), '계약 마커 글자가 아직 원 안이다');
assert(styleSource.includes('animation: questContractPulse var(--quest-contract-pulse, 900ms)'),
  '계약 마커 맥박이 사라졌다');
assert(hudSource.includes("typeof updateKillStreakHUD === 'function'"));
assert(streakSource.includes('function recordPlayerKill(pos, now = gameTime)'));
assert(streakSource.includes('function bestKillStreak()'));
assert(streakSource.includes('KILL_STREAK_FLOAT_LIMIT_PER_SEC'));
assert(mobSource.includes("typeof recordPlayerKill === 'function'"));
assert(mobSource.includes("typeof killStreakDropRate === 'function'"));
assert(combatSource.includes('function playerJoinedEnemyBattle(e)'));
assert(audioSource.includes("kind === 'streak'"));
assert(indexSource.includes('id="hud-kill-streak"'));
assert(squadSource.includes("this.faction === 'player' || (attacker && attacker.faction === 'player')"));
assert(squadSource.includes("typeof playPlayerHitFeedback === 'function'"));
assert(audioSource.includes("const GAME_AUDIO_MUTE_KEY = 'gangnamAudioMuted_v1'"));
assert(audioSource.includes("localStorage.setItem(GAME_AUDIO_MUTE_KEY"));
assert(audioSource.includes("window.addEventListener('pointerdown', unlockGameAudioFromGesture, true)"));
assert(audioSource.includes("window.addEventListener('click', unlockGameAudioFromGesture, true)"));
assert(audioSource.includes("window.addEventListener('touchend', unlockGameAudioFromGesture, true)"));
assert(audioSource.includes("window.addEventListener('keydown', unlockGameAudioFromGesture, true)"));
assert(audioSource.includes("if (!gameAudioContext || gameAudioContext.state === 'closed') gameAudioContext = new AudioCtor();"));
assert(audioSource.includes("audioTune('SFX_MAX_PER_SEC', 6)"));
assert(hitFxSource.includes('function hitFxProfile(grade)'));
assert(hitFxSource.includes('HIT_FX_SHAKE_DECAY_PX_PER_SEC'));
assert(hitFxSource.includes('HIT_FX_FLASH_DECAY_PER_SEC'));
assert(hitFxSource.includes('Math.max(hitFxState.shakePx, fx.shakePx)'));
assert(hitFxSource.includes('Math.max(hitFxState.flashAlpha, fx.flashAlpha)'));
assert(hitFxSource.includes('requestAnimationFrame(hitFxFrame)'));
assert(tuneSource.includes('MOB_HIT_RECOIL_PX: 4')
    && hitFxSource.includes("hitFxTune('MOB_HIT_RECOIL_PX', 4)")
    && hitFxSource.includes("el.style.setProperty('--hit-recoil'")
    && styleSource.includes('translate: var(--hit-recoil, 0px) 0;')
    && styleSource.includes('translate: 0 0;'),
  '몹 피격 반동의 방향 계산·translate 채널·조절값 배선이 빠졌다');
assert(styleSource.includes('#hit-fx-flash.hurt { background: rgba(255, 74, 60, 1); }')
    && hitFxSource.includes("flash.classList.toggle('hurt', playerHurt)")
    && hitFxSource.includes("flash.classList.remove('hurt')"),
  '플레이어 피격 붉은 섬광의 적용 또는 resetHitFx 정리가 빠졌다');
assert(tuneSource.includes('HIT_FX_ZOOM_PUNCH: 0.015')
    && tuneSource.includes('HIT_FX_ZOOM_DECAY_PER_SEC: 0.06')
    && hitFxSource.includes("hitFxTune('HIT_FX_ZOOM_PUNCH', 0.015)")
    && hitFxSource.includes("hitFxTune('HIT_FX_ZOOM_DECAY_PER_SEC', 0.06)")
    && hitFxSource.includes("const fxLayer = document.getElementById('fx-layer')")
    && hitFxSource.includes('battlefield.style.transform = t')
    && hitFxSource.includes('fxLayer.style.transform = t')
    && hitFxSource.includes('hitFxState.zoomPunch = 0'),
  '4단 줌 펀치의 최대값·감쇠·지도/효과층 동기·리셋 배선이 빠졌다');
assert(audioSource.includes("squad.el.classList.add('hit-stop')"));
assert(styleSource.includes('.unit.hit-stop .char-png { animation-play-state: paused !important; }'));
assert(styleSource.includes('.mob-marker.hit-stop .mob-png'));
assert(indexSource.includes('id="hit-fx-flash"'));
assert(styleSource.includes('font-size: calc(48px * var(--hit-float-scale, 1))'));
assert(squadSource.includes('hitFxGradeForSquad(attacker, this, n, crit)'));
assert(mobSource.includes('hitFxGradeForMob(mob, n, crit)'));
assert(!combatSource.includes('triggerSkillImpact'));
assert(hitFxSource.includes('function triggerSkillScreenShake(mul = 1)'));
assert(combatSource.includes('function playerSkillCastFeedback(skillNo)'));
assert(combatSource.includes('playerSkillCastFeedback(4)'));
assert(mobSource.includes('travel > 0.05'));
assert(tuneSource.includes('SKILL2_CAST_SHAKE_MUL: 2'));
assert(tuneSource.includes('SKILL4_CAST_SHAKE_MUL: 1'));
const skillFeedbackBlock = /function playerSkillCastFeedback\(skillNo\) \{[\s\S]*?\n\}/.exec(combatSource)?.[0] || '';
assert(skillFeedbackBlock.indexOf("typeof playerSkillCastFx === 'function'") >= 0
    && skillFeedbackBlock.indexOf("typeof playerSkillCastFx === 'function'")
      < skillFeedbackBlock.indexOf('const mul = Number('),
  '스킬 부가 연출 훅이 흔들림 0 검사보다 먼저 실행되지 않는다');
const skillLungeStart = styleSource.indexOf('@keyframes skillLunge');
const skillLungeEnd = styleSource.indexOf('.unit.skill4-on .char-wrap', skillLungeStart);
const skillLungeBlock = skillLungeStart >= 0 && skillLungeEnd > skillLungeStart
  ? styleSource.slice(skillLungeStart, skillLungeEnd) : '';
assert(skillLungeBlock.includes('30%') && skillLungeBlock.includes('100%')
    && styleSource.includes('.unit .char-wrap.skill1, .unit .char-wrap.skill2,')
    && !skillLungeBlock.includes('--char-atk-k'),
  '스킬 1~4 런지 팝이 없거나 평타 전용 크기 보정을 곱했다');
assert(hitFxSource.includes("defender.el.classList.contains('mob-marker')")
    && hitFxSource.includes("el.classList.add('mob-hit')")
    && styleSource.includes('.mob-marker.mob-hit .mob-inner')
    && styleSource.includes('@keyframes mobHitFlash'),
  '몹 피격 플래시가 비공유 훅과 mob-inner 스타일에 함께 배선되지 않았다');
assert(hitFxSource.includes('function playerSkillCastFx(skillNo)')
    && hitFxSource.includes('function spawnSkillRing(skillNo)')
    && hitFxSource.includes('function spawnSkill2Ring()')
    && hitFxSource.includes('const SKILL_RING_STYLE = Object.freeze({')
    && hitFxSource.includes("1: { cls: 'ring-s1'")
    && hitFxSource.includes("3: { cls: 'ring-s3'")
    && hitFxSource.includes('const hitFxSkillRings = new Map()')
    && hitFxSource.includes('hitFxSkillRings.clear()')
    && styleSource.includes('.skill2-ring {')
    && styleSource.includes('.skill2-ring.ring-s1 {')
    && styleSource.includes('.skill2-ring.ring-s3 {')
    && styleSource.includes('@keyframes skill2Ring'),
  '스킬1·2·3 발동 링의 시전 훅·지도 투영·색상 스타일이 함께 배선되지 않았다');
assert(hitFxSource.includes('function allowHitSpark()')
    && hitFxSource.includes("hitFxTune('HIT_SPARK_LIMIT_PER_SEC', 12)")
    && hitFxSource.includes('function spawnHitSpark(pos, grade)')
    && hitFxSource.includes('function spawnDeathPop(defender)')
    && hitFxSource.includes('grade >= HIT_FX_GRADE.DEFEAT')
    && styleSource.includes('.hit-spark {')
    && styleSource.includes('.death-pop.boss')
    && styleSource.includes('@keyframes deathPopBoss'),
  '타격점 스파크 상한 또는 일반·우두머리 처치 팝이 실행·스타일에 함께 배선되지 않았다');
assert(hitFxSource.includes('function flashSkillCaster()')
    && hitFxSource.includes('const hitFxCasterFlashes = new Map()')
    && hitFxSource.includes("wrap.classList.remove('skill-cast-flash')")
    && hitFxSource.includes('hitFxCasterFlashes.clear()')
    && styleSource.includes('.unit .char-wrap.skill-cast-flash')
    && styleSource.includes('@keyframes skillCastFlash'),
  '스킬 시전자 몸 섬광 또는 리셋 수명주기가 빠졌다');
assert(quickSource.includes("player.el.classList.toggle('skill4-on', playerSkill4RemainMs() > 0)")
    && styleSource.includes('.unit.skill4-on .char-wrap'),
  '스킬4 지속 오라가 실제 남은 시간과 플레이어 마커에 연결되지 않았다');
assert(tuneSource.includes('SKILL3_HIT_GAP_MS: 140')
    && combatSource.includes('TUNE.SKILL3_HIT_GAP_MS ?? 140')
    && combatSource.includes('function playerSkill3ScheduleHit(callback, gapMs)')
    && combatSource.includes('playerSkill3ScheduleHit(() => applyHit(i + 1), gapMs)')
    && combatSource.includes('for (const timer of playerSkill3HitTimers) clearTimeout(timer)'),
  '스킬3 연속 타격의 실시간 간격이 조절표와 실행 경로에 함께 연결되지 않았다');
assert(styleSource.includes('.unit.player-target .unit-inner::after'));
assert(styleSource.includes('.unit.player-target .gauge'));
assert(styleSource.includes('.far-zoom .unit.player-target .gauge'));
assert(styleSource.includes('.unit.battle-paired .battle-pair-ring'));
assert(styleSource.includes('brightness(var(--battle-idle-brightness, 1)) saturate(var(--battle-idle-saturation, 1))'));
assert(!styleSource.includes('.unit.battle-muted { opacity:'));
assert(indexSource.includes('id="sound-toggle"'));
assert(indexSource.includes('js/audio.js?v=20260826-hitfeel1'));
assert(indexSource.includes('js/hit_fx.js?v=20260826-hitfeel1'));
assert(indexSource.includes('style.css?v=20260826-goldbox3x'));
assert(styleSource.includes('--arrow-len: 60px;')
    && styleSource.includes('height: calc(var(--arrow-len) * 84 / 300);')
    && styleSource.includes('transform-origin: 0 50%;')
    && styleSource.includes("background: url('img/ui/hwasal.webp') center/contain no-repeat;")
    && styleSource.includes('.arrow-fx::after { content: none; }'),
  '궁병·궁기병 화살 그림의 크기·회전 중심·옛 화살촉 차단 계약이 깨졌다');
assert(utilSource.includes('const ARROW_LEN_PX = 60;')
    && utilSource.includes('distance - ARROW_LEN_PX * ARROW_TIP_RATIO'),
  '화살촉 도달 계산이 화살 길이를 따라가지 않는다 — 길이만 키우면 촉이 목표를 지나친다');
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'hwasal.webp')),
  '화살 그림 img/ui/hwasal.webp가 없다');
/* 2026-08-25 — 도사·장군 대화창 글씨 키우기. 옛 값으로 돌아가면 본문이 16px 로 작아진다.
 * 칸을 안 넓히고 폰트만 올리면 글자가 종이를 넘으므로 둘을 함께 못 박는다. */
const sageArtBlock = styleSource.slice(styleSource.indexOf('#npc-talk.game-ui-frame.sage-art {'));
assert(/#npc-talk\.game-ui-frame\.sage-art \{[^}]*width: min\(1030px/.test(sageArtBlock),
  '도사·장군 대화창이 아직 880px 이다 — 글자 칸이 창의 30% 밖에 안 된다');
assert(/#npc-talk-content \{[^}]*inset: 37% 8% 35% 57%/.test(sageArtBlock),
  '글자 칸이 옛 inset(43% 10% 31% 60%)이다 — 그림 12장 실측 종이 영역을 덜 쓴다');
assert(/#npc-talk-body \{ font-size: clamp\(19px, 2\.1vw, 24px\)/.test(sageArtBlock),
  '본문이 옛 clamp(12px,1.45vw,16px) 이다');
assert(!/clamp\(12px, 1\.45vw, 16px\)/.test(sageArtBlock), '옛 16px 본문 상한이 남아 있다');
/* 도사와 장군은 한 블록을 함께 쓴다 — 진영별 분기가 생기면 12장 공통 계약이 깨진다. */
assert(!/\.sage-art\.f-(wei|shu|wu|jin)|sage-art\[data-kingdom/.test(styleSource),
  '도사·장군 대화창에 진영별 분기가 생겼다 — 한 블록으로 유지할 것');
assert(indexSource.includes('js/util.js?v=20260826-fix2'));
assert(indexSource.includes('js/squad.js?v=20260826-goldpill1'));
assert(indexSource.includes('js/mob.js?v=20260826-goldpill1'));
assert(audioSource.includes('fetch(path)'));
assert(audioSource.includes('decodeAudioData(data, done, fail)'));
assert(audioSource.includes('primeGameAudioContext();'));
assert(audioSource.includes('pending.then(finishGameAudioUnlock'));
assert(audioSource.includes("ready.filter(path => path !== last)"));
assert(audioSource.includes("audioTune('SFX_FILE_VOLUME', 0.55)"));
assert(audioSource.includes('Promise.all(variants.map(loadGameAudioFile))'));
assert(audioSource.includes('const gameAudioWarnedPaths = new Set()'));
assert(audioSource.includes("console.warn(`오디오 파일 로드 실패: ${path}`, error)"));
assert(audioSource.includes("path.startsWith('audio/bgm/')"));
assert(audioSource.includes('gameAudioBuffers.delete(path)'));
assert(audioSource.includes('else gameAudioBuffers.set(path, null)'));
assert(audioSource.includes("const BGM_SIEGE = 'audio/bgm/bgm_battle_clash.mp3'"));
assert(audioSource.includes('const DUNGEON_BGM_FILES = Object.freeze(['));
assert(audioSource.includes("typeof dungeonActive === 'function' && dungeonActive()"));
assert(audioSource.includes('function syncGameBgmPool()'));
assert(audioSource.includes("tutorialState.phase === 'battle') return BGM_SIEGE"));
assert(audioSource.includes("typeof siegeBgmActive === 'function' && siegeBgmActive()"));
assert(audioSource.includes('const forced = forcedBgmPath();'));
assert(audioSource.includes('if (forced) return forced;'));
assert(audioSource.includes("return synthGameSound('hit')"));
assert(audioSource.includes("audioTune('SFX_BOW_HIT_DELAY_MS', 320)"));
assert(hitFxSource.includes('playCombatImpactSound(attacker, defender)'));
assert(squadSource.includes("playCombatAttackSound(this, targetSquad, 'shot')"));
assert(mobSource.includes('player.loseTroop(Math.max(1, Math.round(raw / player.defMul)), false, mob)'));
const etcAudioByKey = {
  crowdFar: 'crowd_bed_far.mp3', uiOpen: 'ui_open.mp3',
  uiClose: 'ui_close.mp3', uiDeny: 'ui_deny.mp3', buyCoin: 'buy_coin.mp3',
  researchDone: 'research_done.mp3', promote: 'promote.mp3', itemGet: 'item_get.mp3',
  castleFall: 'castle_fall.mp3', victory: 'victory.mp3', defeat: 'defeat.mp3',
  questStep: 'quest_step.mp3', advisor: 'advisor.mp3', alarmRaid: 'alarm_raid.mp3',
  npcTalk: 'npc_talk.mp3', dungeonEnter: 'dungeon_enter.mp3',
};
const etcClickFiles = ['ui_click_a.mp3', 'ui_click_b.mp3', 'ui_click_c.mp3'];
for (const [key, file] of Object.entries(etcAudioByKey)) {
  assert(audioSource.includes(`${key}: ['audio/etc/${file}']`), `사건음 배선 누락: ${key}`);
}
assert(audioSource.includes("uiClick: ['audio/etc/ui_click_a.mp3', 'audio/etc/ui_click_b.mp3', 'audio/etc/ui_click_c.mp3']"),
  'UI 클릭음 3변형 배선이 빠졌다');
assert(!audioSource.includes("crowdFar: ['audio/amb/crowd_bed_far.mp3']"),
  '공성 원거리 군중음이 -39.2dB 원본을 계속 쓴다');
const etcDir = path.join(__dirname, '..', 'audio', 'etc');
assert.deepStrictEqual(fs.readdirSync(etcDir).filter(name => name.endsWith('.mp3')).sort(),
  [...Object.values(etcAudioByKey), ...etcClickFiles].sort(), 'audio/etc의 배포 음원 19종이 표와 다르다');
const wiredAudioPaths = [...audioSource.matchAll(/'(audio\/(?:sfx|amb|etc)\/[^']+\.mp3)'/g)].map(match => match[1]);
assert.strictEqual(new Set(wiredAudioPaths).size, 49);
// 공개 저장소에서 뺀 음원(생성 기록 없음)은 audio/EXCLUDED.txt 에 적혀 있다. 그 목록에 있는 것만 없어도 된다.
const excludedAudioFile = path.join(__dirname, '..', 'audio', 'EXCLUDED.txt');
const excludedAudio = new Set(fs.existsSync(excludedAudioFile)
  ? fs.readFileSync(excludedAudioFile, 'utf8').split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith('#'))
  : []);
for (const audioPath of excludedAudio) assert(!fs.existsSync(path.join(__dirname, '..', audioPath)), `EXCLUDED.txt 에 있지만 파일이 있다: ${audioPath}`);
for (const audioPath of wiredAudioPaths) assert(fs.existsSync(path.join(__dirname, '..', audioPath)) || excludedAudio.has(audioPath), audioPath);
assert(audioSource.includes("document.addEventListener('click', onUiSfxClick, true)")
    && audioSource.includes("const UI_SFX_SELECTOR = 'button, .ptab, .kc, .tc, .type-choice, .shop-buy, [data-tab], [data-k]'")
    && audioSource.includes('el.dataset.noSfx !== undefined')
    && audioSource.includes("audioTune('SFX_UI_MIN_GAP_MS', 60)")
    && /resetGameAudioTransient\(\)[\s\S]{0,100}uiSfxLastAt = 0/.test(audioSource),
  'UI 클릭 위임의 캡처 배선·제외 표식·연타 제한·리셋 계약이 빠졌다');
assert(audioSource.includes('const ETC_PITCH_JITTER = new Set(')
    && audioSource.includes("audioTune('SFX_UI_PITCH_JITTER', 0.06)")
    && (audioSource.match(/playGameAudioBuffer\(chooseGameAudioVariant\(key\), volume, rate\)/g) || []).length === 2,
  'UI 피치 흔들기가 빠졌거나 재생 두 곳 중 한쪽만 물렸다');
assert(tuneSource.includes('SFX_UI_PITCH_JITTER: 0.06'));
assert(tuneSource.includes('SFX_HIT_PITCH_JITTER: 0.08')
    && audioSource.includes("audioTune('SFX_HIT_PITCH_JITTER', 0.08)")
    && audioSource.includes(': 1 + (Math.random() * 2 - 1) * jitter'),
  '일반 타격음 무작위 피치 또는 보스 고정 피치 분기가 빠졌다');
assert(tuneSource.includes('SFX_CROWD_BED_VOLUME: 0.14')
    && tuneSource.includes('SFX_SIEGE_IDLE_STOP_MS: 12000')
    && audioSource.includes("audioTune('SFX_CROWD_BED_VOLUME', 0.14)")
    && audioSource.includes("audioTune('SFX_SIEGE_IDLE_STOP_MS', 12000)")
    && tuneSource.includes('SFX_UI_VOLUME: 0.30')
    && tuneSource.includes('SFX_FLOW_VOLUME: 0.45')
    && tuneSource.includes('SFX_CINE_VOLUME: 0.65')
    && tuneSource.includes('SFX_ALERT_VOLUME: 0.55')
    && tuneSource.includes('SFX_UI_MIN_GAP_MS: 60'),
  '공성 군중음 또는 UI·진행·연출·알림음 게인이 지침값과 다르다');
const etcCallCount = (source, key) => source.split(`playEtcSound('${key}')`).length - 1;
/* 2026-08-26 — 부대 격파는 30% 퇴각선에서 확정돼 사냥 중 계속 울린다(사용자 지시로 소거).
 * 배선(js/audio.js)과 victory.mp3 는 남겨 둔다 — 되살릴 때 호출 한 줄이면 되게. */
assert(etcCallCount(combatSource, 'castleFall') === 1 && etcCallCount(combatSource, 'victory') === 0
    && etcCallCount(territorySource, 'castleFall') === 1 && etcCallCount(territorySource, 'itemGet') === 1
    && etcCallCount(loopSource, 'defeat') === 1
    && etcCallCount(questSource, 'questStep') === 1 && etcCallCount(questSource, 'castleFall') === 1,
  '함락·패배·퀘스트·필드 아이템 진행음 배선이 빠졌다(격파음은 0이 정상)');
assert(etcCallCount(sitesSource, 'buyCoin') === 5 && etcCallCount(sitesSource, 'uiDeny') === 1
    && etcCallCount(sitesSource, 'uiOpen') === 4 && etcCallCount(sitesSource, 'researchDone') === 2
    && etcCallCount(appSource, 'promote') === 0 && etcCallCount(dataSource, 'itemGet') === 2,
  '거래·연구·지급·패널음 배선 수가 계약과 다르다(승급음은 0이 정상)');
assert(etcCallCount(advisorSource, 'advisor') === 1 && etcCallCount(toheoSource, 'alarmRaid') === 1
    && etcCallCount(raidSource, 'alarmRaid') === 1 && etcCallCount(npcSource, 'npcTalk') === 1
    && etcCallCount(dungeonSource, 'uiOpen') === 1 && etcCallCount(dungeonSource, 'dungeonEnter') === 1
    && !toheoSource.includes("playGameSound('hit')"),
  '조언·침입·습격·NPC·던전 알림음 또는 옛 타격음 제거가 빠졌다');
assert(territorySource.includes("if (!isCapitalGu(name) && typeof playGameSound === 'function') playGameSound('capture')"),
  '본성 함락음 위에 일반 점령음이 겹친다');
assert(fs.existsSync(path.join(__dirname, '..', 'audio/sfx/boar_charge.mp3')) || excludedAudio.has('audio/sfx/boar_charge.mp3'));
assert(squadSource.includes('playPlayerHitFeedback(attacker, this, hitGrade)'));
assert(combatSource.includes('function playerSkill1Cost() { return TUNE.MP_MAX * (TUNE.SKILL1_MP_COST ?? 0.1); }'));
assert(combatSource.includes('return duelHitDamage(attacker, defender, TUNE.SKILL1_DMG_MUL ?? 2.5);'));
assert(combatSource.includes('function playerSkill1Cooldown() { return TUNE.SKILL1_COOLDOWN || 5; }'));
assert(combatSource.includes('!sq.combatMotionTimer'));
assert.strictEqual((squadSource.match(/if \(this\.combatMotionTimer\) return false;/g) || []).length, 2);
assert(combatSource.includes("sq.type === 'inf' || sq.type === 'spear' || sq.type === 'arc'"));
assert(combatSource.includes('player.skill1ReadyAt = gameTime + playerSkill1Cooldown()'));
assert(combatSource.includes('player.critRoll(playerSkill1Damage(player, hit.foe))'));
assert(combatSource.includes('const pickable = m => m && !m.dead && !m.isLair'));
assert(combatSource.includes("const aimed = typeof mobTarget !== 'undefined' && pickable(mobTarget) ? mobTarget : null"));
assert(combatSource.includes("hits.push({ kind: 'mob', foe: near, battle: null })"));
assert(combatSource.includes('player.critRoll(playerSkill1MobDamage(player))'));
assert(combatSource.includes('damageMob(hit.foe, c.dmg, c.crit, shownDamage)'));
assert(combatSource.includes('function playerSkill2Targets()'));
assert(combatSource.includes('TUNE.SKILL2_RADIUS || 60'));
assert(combatSource.includes('player.skill2ReadyAt = gameTime + playerSkill2Cooldown()'));
assert(combatSource.includes('playerSkill4Until = Date.now() + playerSkill4DurationMs()'));
assert(combatSource.includes('playerSkill3SplitDamage(duelHitDamage(attacker, defender, TUNE.SKILL3_DMG_MUL ?? 2.5))'));
assert(squadSource.includes("typeof playerSkill4Multiplier === 'function'"));
assert(hudSource.includes('Digit3: 3, Numpad3: 3, Digit4: 4, Numpad4: 4'));
assert(hudSource.includes('KeyQ: 0, KeyE: 1, KeyR: 2, KeyT: 3'));
assert(!tutorialSource.includes('function tutorialHotkey'));
assert(tutorialSource.includes('Q E R T 로 씁니다. 숫자 1 2 3 4 는 스킬입니다.'));
assert(tutorialSource.includes("title: 'T · 공력 물약'"));
assert(tutorialSource.includes('소모품은 아래 빠른칸으로 끌어 놓고'));
const tutorialGuidesBlock = /const TUTORIAL_GUIDES = \[([\s\S]*?)\n\];/.exec(tutorialSource);
assert(tutorialGuidesBlock);
assert.strictEqual((tutorialGuidesBlock[1].match(/\{ id:/g) || []).length, 6);
assert(!tutorialGuidesBlock[1].includes("id: 'jerky'") && !tutorialGuidesBlock[1].includes("id: 'decoction'"));
assert(!questSource.includes('물건 잡기') && !questSource.includes('호재'));
assert(!/\[['"](?:critc|critm|dodge)['"][^\n]*['"]%p['"]/.test(dataSource));
for (const source of [dataSource, hudSource, squadSource, territorySource]) {
  assert(!/`[^`\r\n]*%p[^`\r\n]*`/.test(source));
}
assert(tutorialSource.includes('function tutorialResetRuntimeState()'));
assert(tutorialSource.includes('function tutorialBattleParticipant(s)'));
assert(combatSource.includes('!combatParticipantAllowed(a) || !combatParticipantAllowed(b)'));
assert(tutorialSource.includes('if (!cfg || !KINGDOMS[cfg.enemy]'));
assert(combatSource.includes('haversine(s._crowdSlotAnchor, s.pos) >= 40'));
assert.strictEqual((combatSource.match(/enableCrowdEase\(s\);/g) || []).length, 2,
  '혼전 전이는 슬롯 배정·해제에서만 켜야 한다');
assert(!tutorialSource.includes('/^Digit[1-5]$/'));
assert(!indexSource.includes('빠른칸 1~5는 숫자키'));
assert(indexSource.includes('빠른칸 Q/E/R/T · 스킬 1/2/3/4'));
assert(quickSource.includes("const QUICK_ITEM_KEYS = ['Q', 'E', 'R', 'T']"));
assert(quickSource.includes('const QUICK_ITEM_START = QUICK_SKILL_SLOTS'));
assert(quickSource.includes('const QUICK_SLOTS = QUICK_SKILL_SLOTS + QUICK_ITEM_KEYS.length'));
assert(quickSource.includes("cell.classList.add('filled', `skill-${i + 1}`)"));
assert(combatSource.includes('function frontlineRushOn(pos)'));
assert(combatSource.includes('전선 급행 아이템이 정해질 때 별도 조건을 연결한다'));
assert(!combatSource.includes('ginsengUntil > Date.now() && nearFrontline(pos)'));
assert(!combatSource.includes('(toFront ? 3 : 1) * player.moveMul'));
assert(!indexSource.includes('data-s="10"'));
assert(!indexSource.includes('data-s="20"'));
for (const src of [indexSource, wasdSource, hudSource, dataSource, tuneSource]) assert(!src.includes('×10'));
assert(squadSource.includes('const SQUAD_GONE_FADE_REAL_MS = 200;'));
assert(squadSource.includes('const SQUAD_GONE_REMOVE_REAL_MS = 250;'));
assert.strictEqual((squadSource.match(/`opacity \$\{SQUAD_GONE_FADE_REAL_MS\}ms`/g) || []).length, 2);
assert.strictEqual((squadSource.match(/SQUAD_GONE_REMOVE_REAL_MS\);/g) || []).length, 2);
assert(loopSource.includes("enemies = enemies.filter(e => e.state !== 'dead')"));
assert(!styleSource.includes('#map.skill-impact'));
assert(indexSource.includes('style.css?v=20260826-goldbox3x'));
assert(styleSource.includes('.tutorial-mode .unit.tutorial-pulse {'));
assert(styleSource.includes('.tutorial-mode .unit.tutorial-pulse .unit-inner::after'));
assert(indexSource.includes('js/icons.js?v=20260812-icons2'));
assert(indexSource.includes('tune_defaults.js?v=20260826-siege1'));
assert(indexSource.includes('item_defs.js?v=20260826-goldpill1'));
assert(npcSource.includes('재초환(再超還)') && defsSource.includes('再超還擊'),
  '재초환 한자 표기가 도사와 무기에서 갈렸다');
assert(indexSource.includes('js/data.js?v=20260826-goldbox1'));
assert(indexSource.includes('js/preheat.js?v=20260826-preheat3')
    && indexSource.includes('js/loop.js?v=20260826-siege1')
    && indexSource.indexOf('js/preheat.js') < indexSource.indexOf('js/loop.js'));
assert(loopSource.includes("typeof preheatCombatSheets === 'function'")
    && loopSource.includes('preheatCombatSheets(playerKingdom, myType)'));
assert(preheatSource.includes('const preheatKeep = []')
    && preheatSource.includes('_atk_sheet_A.png')
    && preheatSource.includes("const prefix = variant ? `${variant}_` : '';")
    && preheatSource.includes('${prefix}${sheet.fam}_atk_sheet_A.png')
    && preheatSource.includes('boss_${prefix}${sheet.fam}_atk_sheet_A.png')
    && preheatSource.includes("urls.push('img/sheet/mob/dokkaebi/big_dokkaebi_atk_sheet_A.png')")
    && preheatSource.includes('setTimeout(next, 30)')
    && preheatSource.includes("const SKIP = ['img/png/vill.png', 'img/png/vill_barr.png', 'img/png/upmyun.png'];")
    && preheatSource.includes('.filter(url => !SKIP.includes(url))')
    && (preheatSource.match(/\bnext\(\);/g) || []).length === 2);
assert(indexSource.includes('js/util.js?v=20260826-fix2'));
assert(indexSource.includes('js/streak.js?v=20260814-g3-streak1'));
assert(indexSource.includes('js/squad.js?v=20260826-goldpill1'));
assert(indexSource.includes('js/combat.js?v=20260826-meritshop1'));
assert(indexSource.includes('js/water.js?v=20260813-straight2'));
assert(indexSource.includes('js/territory.js?v=20260826-sfx1'));
assert(indexSource.includes('js/sites_lairs.js?v=20260820-reviewfix1'));
assert(indexSource.includes('js/mob.js?v=20260826-goldpill1'));
assert(indexSource.includes('js/hud.js?v=20260826-siege1'));
assert(indexSource.includes('js/tutorial.js?v=20260826-guide2'));
assert(indexSource.includes('js/audio.js?v=20260826-hitfeel1'));
assert(indexSource.includes('js/hit_fx.js?v=20260826-hitfeel1'));
assert(indexSource.includes('js/raid.js?v=20260826-raid2'));
assert(raidSource.includes("const who = outskirt ? '도깨비 장수 순찰대' : '돈깨비 순찰대';")
    && raidSource.includes('log(`🏆 ${who} 격퇴! 잠시 뒤 ${nextPatrol}로 돌아옵니다`'));
assert(indexSource.includes('id="cavalry-test-row"'));
assert(indexSource.includes('id="cavalry-test-btn"'));
assert(dataSource.includes('const TEST_CAVALRY_BUTTON = false;'),
  '정식 출시 전 임시 기병 테스트 버튼은 닫혀 있어야 한다');
assert(appSource.includes('function activateCavalrySkillTest()'));
assert(indexSource.includes('id="vod-cheat-row" class="menu-row hidden"')
    && indexSource.includes('id="vod-cheat-btn"')
    && indexSource.includes('js/vodcheat.js?v=20260826-siege1'),
  '촬영 치트 줄은 기본 숨김이고 전용 스크립트가 배선돼야 한다');
assert(vodSource.includes("get('vod') === '1'")
    && vodSource.includes('if (!vodCheatEnabled()) return false;')
    && appSource.includes("if (typeof wireVodCheat === 'function') wireVodCheat();")
    && vodSource.includes("if (typeof document !== 'undefined') wireVodCheat();"),
  '촬영 치트는 URL 표식 없이는 아무것도 하지 않아야 한다');
assert(!indexSource.includes('?vod=1') && !styleSource.includes('vod-cheat-btn')
    && !/\b(?:bagAdd|addPotion|grantBuffItem)\b/.test(vodSource),
  '촬영 치트 표식을 화면에 노출하거나 요청 밖의 아이템을 지급하면 안 된다');
{
  const siegeClasses = new Set(['hidden']);
  const siegeEl = {
    textContent: '', offsetWidth: 0,
    classList: {
      add: (...names) => names.forEach(name => siegeClasses.add(name)),
      remove: (...names) => names.forEach(name => siegeClasses.delete(name)),
    },
  };
  let hideCallback = null;
  let hideDelay = 0;
  let clearedTimer = 0;
  const siegeSandbox = {
    TUNE: { SIEGE_ALERT_SEC: 6 },
    document: { getElementById: id => id === 'siege-alert' ? siegeEl : null },
    setTimeout(fn, ms) { hideCallback = fn; hideDelay = ms; return 7; },
    clearTimeout(id) { clearedTimer = id; },
  };
  vm.runInNewContext(`${siegeAlertSource}\nthis.__siegeProbe = {
    push: siegeAlertPush, reset: resetSiegeAlert, state: SIEGE_ALERT,
  };`, siegeSandbox);
  siegeSandbox.__siegeProbe.push('<b>대치군 공성</b>');
  assert.strictEqual(siegeEl.textContent, '<b>대치군 공성</b>',
    '성 공격 알림이 문자열을 HTML로 해석한다');
  assert(!siegeClasses.has('hidden') && siegeClasses.has('flash') && hideDelay === 6000,
    '성 공격 알림이 표시되거나 6초 타이머를 잡지 못한다');
  hideCallback();
  assert(siegeClasses.has('hidden') && siegeSandbox.__siegeProbe.state.timer === 0,
    '성 공격 알림이 타이머 뒤 숨지 않는다');
  siegeSandbox.__siegeProbe.push('다시 공격');
  siegeSandbox.__siegeProbe.reset();
  assert(clearedTimer === 7 && siegeClasses.has('hidden')
      && !siegeClasses.has('flash') && siegeEl.textContent === '',
    '새 판 초기화가 이전 성 공격 알림과 타이머를 남긴다');
}
{
  const rowClasses = new Set(['hidden']);
  let clickHandler = null;
  let skillsReset = 0;
  const academyPending = { tactics: { done: 10 }, future: { done: 20 } };
  const buildingPending = { 'depot.supply': {}, 'clinic.tonic': {} };
  const academy = {
    tactics: { bonusKey: 'tacticsBonus', inc: 0.1, max: 3 },
    future: { bonusKey: 'futureBonus', soon: true },
  };
  const buildings = {
    depot: { tracks: { supply: { key: 'depotSupplyLv' } } },
    clinic: { tracks: { tonic: { key: 'clinicTonicLv' } } },
  };
  const vodPlayer = {
    type: 'inf', state: 'idle', pos: [127, 37.5], gold: 10,
    rankIdx: 0, staminaMax: 120, stamina: 1, injured: 3, permaLost: 2, healTimer: 5,
    recalcMax() {
      this.supplyWhenRecalculated = this.depotSupplyLv;
      this.maxTroops = this.baseMax + this.depotSupplyLv;
    },
    renderChar() {}, renderGauge() {},
  };
  const vodLocation = { search: '' };
  const winsEl = { textContent: '' };
  const vodSandbox = {
    URLSearchParams, location: vodLocation, player: vodPlayer,
    RANKS: [{ troops: 100, need: 0 }, { troops: 500, need: 10 }],
    TYPES: { inf: { eliteName: '정예보병' } },
    ACADEMY_RESEARCH: academy,
    academySpec: key => academy[key], academyPending,
    BUILDING_RESEARCH: buildings, buildingPending,
    bMax: (kind, track) => kind === 'clinic' && track === 'tonic' ? 1 : 3,
    bKey: (kind, track) => `${kind}.${track}`,
    TUNE: { MP_MAX: 70 }, playerMp: 0, mpMax: () => 80, wins: 0,
    resetPlayerSkills: () => { skillsReset++; },
    meritText: () => '10', updateHUD() {}, updatePromoteBtn() {}, floatText() {}, log() {},
    document: {
      getElementById(id) {
        if (id === 'vod-cheat-row') return { classList: { remove: name => rowClasses.delete(name) } };
        if (id === 'vod-cheat-btn') return { addEventListener: (_type, fn) => { clickHandler = fn; } };
        return id === 'hud-wins' ? winsEl : null;
      },
    },
  };
  vm.runInNewContext(`${vodSource}\nthis.__vodProbe = {
    enabled: vodCheatEnabled, wire: wireVodCheat, max: vodMaxOut,
  };`, vodSandbox);
  vodSandbox.__vodProbe.wire();
  assert(rowClasses.has('hidden') && clickHandler === null
      && vodSandbox.__vodProbe.max() === false && vodPlayer.rankIdx === 0,
    '표식 없는 촬영 치트가 버튼을 드러내거나 플레이어를 바꾼다');
  vodLocation.search = '?wasd=1&vod=1';
  vodSandbox.__vodProbe.wire();
  assert(!rowClasses.has('hidden') && typeof clickHandler === 'function',
    '촬영 URL 표식이 있어도 숨은 버튼이 열리지 않는다');
  assert.strictEqual(clickHandler(), true, '촬영 치트 실행에 실패했다');
  assert(vodPlayer.rankIdx === 1 && vodPlayer.elite && vodPlayer.mounted
      && Math.abs(vodPlayer.tacticsBonus - 0.3) < 1e-9 && vodPlayer.futureBonus === undefined
      && vodPlayer.depotSupplyLv === 3 && vodPlayer.clinicTonicLv === 1
      && vodPlayer.supplyWhenRecalculated === 3 && vodPlayer.troops === vodPlayer.maxTroops
      && vodPlayer.gold === 999 && vodPlayer.stamina === 120
      && vodSandbox.playerMp === 80 && vodSandbox.wins === 10 && skillsReset === 1,
    '촬영 치트가 만렙·활성 연구·연구 반영 뒤 병력 최대를 함께 만들지 못한다');
  assert(!Object.prototype.hasOwnProperty.call(academyPending, 'tactics')
      && Object.prototype.hasOwnProperty.call(academyPending, 'future')
      && Object.keys(buildingPending).length === 0,
    '촬영 치트가 완료한 연구의 진행 중 기록을 남기거나 예약 연구까지 활성화한다');
}
assert(indexSource.includes('js/quests.js?v=20260826-sfx1'));
assert(indexSource.includes('js/dungeon.js?v=20260826-goldbox1'));
assert(indexSource.includes('js/farming.js?v=20260823-buffdrop'));
assert(indexSource.includes('js/sites.js?v=20260826-goldpill1'));
assert(sitesSource.includes('<div class="international-merchant-sprite"></div><span class="caravan-label">월가상단(月街)</span>')
    && sitesSource.includes("title: '월가상단(月街)'")
    && sitesSource.includes(": '월가상단(月街)';"));
assert(!sitesSource.includes('<span class="caravan-label">떠돌이 상단</span>'));
assert(styleSource.includes("url('img/sheet/npc/town/npc_camel_big_walking_sheet_A.png')"));
assert(styleSource.includes('animation: internationalMerchantWalk .9s steps(8) infinite'));
assert(styleSource.includes('.caravan-marker .international-merchant-sprite,\n.caravan-marker .caravan-label { pointer-events: auto; cursor: pointer; }'));
{
  const camelSheet = fs.readFileSync(path.join(__dirname, '..', 'img', 'sheet', 'npc', 'town',
    'npc_camel_big_walking_sheet_A.png'));
  assert.strictEqual(camelSheet.readUInt32BE(16), 3536);
  assert.strictEqual(camelSheet.readUInt32BE(20), 351);
}
assert(indexSource.includes('js/npcs.js?v=20260826-sfx1'));
assert(indexSource.includes('js/save.js?v=20260826-goldpill1'));
assert(indexSource.includes('js/app.js?v=20260826-siege1'));
assert(!indexSource.includes('id="cavalry-advance-btn"'));
assert(hudSource.includes('function updateCavalryAdvanceBtn()'));
assert(hudSource.includes("document.querySelectorAll('.stable-advance-btn')"));
assert(indexSource.includes('class="stable-advance-btn hidden"'));
const unitPageSource = indexSource.slice(indexSource.indexOf('data-page="unit"'), indexSource.indexOf('data-page="power"'));
const powerPageSource = indexSource.slice(indexSource.indexOf('data-page="power"'), indexSource.indexOf('data-page="war"'));
assert(unitPageSource.includes('id="promote-btn"') && !powerPageSource.includes('id="promote-btn"')
    && !indexSource.includes('class="hud-row btn-row"'),
  '승급 버튼이 장착창으로 옮겨지지 않았거나 전투력 탭에 빈 줄이 남았다');
assert(unitPageSource.indexOf('id="promote-btn"') < unitPageSource.indexOf('id="merit-left"')
    && unitPageSource.indexOf('id="merit-left"') < unitPageSource.indexOf('id="inv-head"')
    && combatSource.includes('updateMeritLeft();')
    && combatSource.includes("el.innerHTML = label + '까지 전과 <b>' + meritText(remain) + '</b>'")
    && combatSource.includes("' — 적 부대 <b>' + Math.ceil(remain) + '</b>'")
    && combatSource.includes("' 또는 몹 <b>' + Math.ceil(remain / 0.25) + '</b>'")
    && styleSource.includes('.merit-left.ready'),
  '장착창 가방 위의 전과 잔여·적 부대·몹 환산 표시가 빠졌다');
{
  const meritEl = {
    className: 'merit-left hidden', textContent: '', innerHTML: '',
    classList: {
      remove(name) {
        meritEl.className = meritEl.className.split(/\s+/).filter(v => v && v !== name).join(' ');
      },
    },
  };
  const meritContext = {
    RANKS: [
      { name: '정규대', troops: 100, need: 0 },
      { name: '증강대', troops: 150, need: 5 },
      { name: '특임대', troops: 200, need: 10, elite: true },
    ],
    TYPES: { inf: { eliteName: '특임보병' } },
    player: { rankIdx: 0, type: 'inf', mounted: false },
    wins: 0,
    document: { getElementById: id => id === 'merit-left' ? meritEl : null },
  };
  vm.createContext(meritContext);
  const meritFns = combatSource.slice(combatSource.indexOf('function nextRank()'),
    combatSource.indexOf('function playerJoinedEnemyBattle'));
  vm.runInContext(meritFns, meritContext);
  vm.runInContext('updateMeritLeft()', meritContext);
  assert.strictEqual(meritEl.innerHTML,
    '증강대 승급까지 전과 <b>5</b> — 적 부대 <b>5</b> 또는 몹 <b>20</b>');
  meritContext.wins = 1;
  vm.runInContext('updateMeritLeft()', meritContext);
  assert.strictEqual(meritEl.innerHTML,
    '증강대 승급까지 전과 <b>4</b> — 적 부대 <b>4</b> 또는 몹 <b>16</b>');
  meritContext.player.rankIdx = 1;
  meritContext.wins = 10;
  vm.runInContext('updateMeritLeft()', meritContext);
  assert.strictEqual(meritEl.textContent, '⭐ 특임대 전직 가능! 전직 버튼을 누르세요');
  assert.strictEqual(meritEl.className, 'merit-left ready');
}
assert(hudSource.includes("player.cavalryAdvance()"));
assert(npcSource.includes('gift.textContent = String(giftText'),
  '노잣돈 줄이 innerHTML 로 바뀌었다 — textContent 계약을 지킬 것');
assert(squadSource.includes('cavalryAdvance()'));
assert(squadSource.includes('stableAt()'));
assert(!squadSource.includes('stableDwell') && !squadSource.includes('tickStable('));
assert(!dataSource.includes('STABLE_DWELL'));
assert(!loopSource.includes('player.tickStable('));
assert(territorySource.includes('[기병으로 전직] 버튼'));
const retiredCavalryLabel = '\uAE30\uB9C8\uB300\uC804\uC9C4';
assert(![indexSource, hudSource, territorySource, appSource, squadSource].some(src => src.includes(retiredCavalryLabel)));
assert(squadSource.includes("${this.faction === 'player' ? '<div class=\"troop-bubble hidden\" aria-live=\"polite\"></div>' : ''}"));
assert.strictEqual((squadSource.match(/<div class="troop-bubble/g) || []).length, 1,
  '병사 말풍선 DOM은 주인공 분기에만 한 번 있어야 한다');
assert(dataSource.includes('const TROOP_CHATTER_LINES = [')
    && dataSource.includes("'장군, 이번 성만 먹으면 정말 본전 오는 것 맞습니까?'"),
  '병사 잡담이 확정 원고가 아니다');
assert(squadSource.includes("new CustomEvent('gangnam:troop-chatter'")
  && squadSource.includes("!['idle', 'moving'].includes(this.state)"));
assert(tuneSource.includes('MOB_HP_DOKKAEBI: 140'));
assert(tuneSource.includes('MONSTER_DMG: 8'));
assert(npcSource.includes("TUNE.AMBIENT_NPC_MIN_GAP ?? 140"));
assert(npcSource.includes('const TOWN_NPC_DONG_COUNT = 37'));
assert(!npcSource.includes('TOWN_OUTER_DONGS'));
assert(appSource.includes('function applyPublicMapLabelsOnly()'));
assert(appSource.includes("sourceLayer === 'poi'"));
assert(appSource.includes("sourceLayer === 'housenumber'"));
assert(appSource.includes("map.setLayoutProperty(layer.id, 'visibility', 'none')"));
// 지침11 ① — 성 줌 곡선은 TUNE 값을 읽어야 한다(하드코딩 금지).
assert(appSource.includes('TUNE.CASTLE_ZOOM_EXP'));
// 지침11 ② — 기준 줌 15.3의 성 크기는 지수와 무관하게 B0로 고정돼야 한다.
assert(appSource.includes('Math.pow(2, (z - Z0) * castleExp)'));
// 지침11 ③ — 옛 지수 1.0 하드코딩이 남아 있으면 안 된다.
assert(!appSource.includes('B0 * Math.pow(2, z - Z0)'));
// 지침11 ④ — 무릎과 안전 상한은 그대로 유지한다.
assert(appSource.includes('Math.min(6.0, Math.sqrt(castleZoomInBs * Math.min(2.56, castleZoomInBs)))'));
// 지침11 ⑤ — 다른 건물·캐릭터 곡선은 이번 변경과 무관하다.
assert(appSource.includes('B0 * Math.pow(2, (z - Z0) * 0.35)'));
assert(appSource.includes('const Z0 = 15.3;'));
assert(indexSource.includes('js/doll.js?v=20260822-armor1'));
assert(indexSource.includes('js/power.js?v=20260824-meme3'));
assert(indexSource.includes('js/quick.js?v=20260826-skillicon1'));
assert(indexSource.includes('js/uimenu.js?v=20260823-narrow'));
assert(indexSource.includes('img/ui/wide_frames/frame-themes.css?v=20260824-fontstage1'));
assert(indexSource.includes('js/wide_frame_theme.js?v=20260823-reviewfix1'));
assert(tuneSource.includes('CAPTURE_RATE: 0.30'));
assert(tuneSource.includes('CAPTURE_DECAY_RATE: 0.12')
    && tuneSource.includes('CAPTURE_PUSHBACK_RATE: 0.20'));
assert(dataSource.includes('const DECAY_RATE = TUNE.CAPTURE_DECAY_RATE;')
    && dataSource.includes('const PUSHBACK_RATE = TUNE.CAPTURE_PUSHBACK_RATE;'));
assert(territorySource.includes('const surplus = Math.max(0, defW - atkW);')
    && territorySource.includes('(DECAY_RATE + surplus * PUSHBACK_RATE) * gdt'));
assert(territorySource.includes('`점령 중 ${Math.min(100, Math.floor(st.progress))}%`'));
assert(styleSource.includes('.gu-capture-status.contested { display: flex; }'));
// 동물·괴물은 병력 단위를 쓰지 않는다.
assert(mobSource.includes('function mobCountLabel(mob)'));
assert(mobSource.includes("mob.kind === 'bandit' ? `${n}명` : `HP ${n}`"));
assert(!/addTip\(el, \(\) => `\$\{name\} · \$\{Math\.max\(0, Math\.ceil\(mob\.hp\)\)\}명`\)/.test(mobSource));
assert(!mobSource.includes('클릭 → 공격 (${TUNE.MOB_HUNT_RADIUS}m'));
assert(appSource.includes('const castleZoomInBs = B0 * Math.pow(2, (z - Z0) * castleExp)'));
assert(appSource.includes('Math.min(2.56, castleZoomInBs)'));
assert(appSource.includes("setProperty('--castle-bs', castleBs.toFixed(3))"));
assert(styleSource.includes('scale(var(--castle-bs, var(--bs, 1)))'));
assert(styleSource.includes('scale(calc(var(--castle-bs, var(--bs, 1)) * .7))'));
assert(indexSource.includes('data-tab="unit">인벤토리</button>'));
assert(territorySource.includes('const capitalHeroes = {}'));
assert(territorySource.includes('spawnHero(k);          // 지역 순찰 영웅'));
assert(territorySource.includes('spawnCapitalHero(k);   // 주요거점 주변 순찰 퀘스트 영웅'));
assert(territorySource.includes('function tickCapitalHero(k, h, gdt)'));
assert(territorySource.includes('h.questHero = true;\n  h.hero = true;'));
assert(territorySource.includes('h.heroAtk = TUNE.HERO_ATK_MUL'));
assert(territorySource.includes('h.heroDef = TUNE.HERO_DEF_MUL'));
assert(territorySource.includes('enemies.push(h);   // 이게 없으면 tryStartBattles가 영영 못 본다'));
assert(territorySource.includes('const capitalHeroRespawn = {}'));
assert(territorySource.includes("h.state === 'battle' || h.state === 'retreat'"));
assert(!territorySource.includes("gauge.classList.add('hidden')"));
assert(!territorySource.includes("troops.classList.add('hidden')"));
assert(npcSource.includes('majorHubSpawnPoint(k, 120, 280)'));
assert(loopSource.includes("TUNE.START_WU_SPAWN_MIN_M ?? 520"));
assert(loopSource.includes("TUNE.START_WU_SPAWN_MAX_M ?? 700"));
assert(loopSource.includes('majorHubSpawnPoint(join.kingdom, spawnMinM, spawnMaxM)'));
assert(indexSource.includes('js/combat.js?v=20260826-meritshop1'));
assert(utilSource.includes('a.layer - b.layer || a.y - b.y'));
assert(territorySource.includes("el.dataset.depthLayer = '0'"));
assert(hudSource.includes('count: 1 + bagCopies'));
assert(hudSource.includes('(player.weaponItem && player.weaponItem.id === id)'));
assert(hudSource.includes('(player.trinketItem1 && player.trinketItem1.id === id)'));
assert(hudSource.includes('(player.trinketItem2 && player.trinketItem2.id === id)'));
assert(dataSource.includes("shield: 'shield', helm: 'helm', armor: 'armor'"));
assert(dataSource.includes("const cat = itemCat(d);")
  && dataSource.includes("return cat === 'material' ? null : (ITEM_CAT_SLOT[cat] || 'trinket');"));
assert(hudSource.includes("['shield', player.shieldItem]"));
assert(hudSource.includes("['helm', player.helmItem]"));
assert(hudSource.includes("['armor', player.armorItem]"));
assert(hudSource.includes("['trinket1', player.trinketItem1]"));
assert(hudSource.includes("['trinket2', player.trinketItem2]"));
assert(hudSource.includes("helm: '투구 장착 중', armor: '갑옷 장착 중'"));
assert(dollSource.includes("{ key: 'helm',     name: '투구',      live: true }"));
assert(dollSource.includes("{ key: 'armor',    name: '갑옷',      live: true }"));
assert(dollSource.includes("use: typeof unequipToBag === 'function' ? (() => unequipToBag('weapon')) : null"));
assert(appSource.includes('helmItem: player.helmItem, armorItem: player.armorItem'));
assert(appSource.includes("[s.helmItem, 'helm'], [s.armorItem, 'armor']"));
assert(dataSource.includes('!sharesEquippedSlot && bagFull()'));
assert(dataSource.includes('function stashIncompatibleWeaponForType('));
assert(sitesSource.includes('stashIncompatibleWeaponForType(t)'));
assert(sitesSource.includes('player.weaponItem && player.weaponItem.id === d.id'));
assert.strictEqual((tuneSource.match(/PLAYER_BASE_MOVE_MUL: 2\.925/g) || []).length, 1);
assert.strictEqual((tuneSource.match(/GINSENG_MOVE_MUL: 4\.55/g) || []).length, 1);
assert(tuneSource.includes('STAMINA_MAX_SEC: 5'));
assert(tuneSource.includes('MOB_ATK_MUL: 1.575'));
assert(tuneSource.includes('DUNGEON_MOB_SPEED_MUL: 2.2'));
assert(audioSource.includes("leopard: ['audio/sfx/beast_big_claw.mp3']"));
assert(audioSource.includes("if (attacker.key === 'leopard') return 'leopard';"));
assert(!audioSource.includes("if (attacker.key === 'boar') return 'boar';"));
assert(tuneSource.includes('ENEMY_SKILL_COOLDOWN_MUL: 2'));
assert(tuneSource.includes('ENEMY_SKILL_DAMAGE_MUL: 0.7'));
assert(indexSource.includes('id="hud-stamina-fill"'));
assert(indexSource.includes('<div class="bar stamina hidden">'));
assert(wasdSource.includes("document.getElementById('hud-stamina-fill')"));
assert(wasdSource.includes("staminaBar.classList.toggle('hidden', !active)"));
assert(loopSource.includes("charWrap.classList.remove('strike', 'skill1', 'skill2', 'skill3', 'skill4')"));
assert(wasdSource.includes("e.target.closest('.maplibregl-marker')"));
assert(wasdSource.includes("if (performance.now() >= holdUntil) applyCamera(dt);\n      return;"));
assert(indexSource.includes('id="pause-btn"'));
assert(styleSource.includes('.bar.stamina .bar-fill'));
assert(squadSource.includes('tickStamina(realDt, wantsSprint)'));
assert(wasdSource.includes("player.tickStamina(realDt, keys.has('Shift'))"));
assert(loopSource.includes('if (!running || gamePaused) return;'));
assert(loopSource.includes('function shiftPausedRealtimeDeadlines(ms)'));
assert(appSource.includes("setGamePaused(!gamePaused)"));
assert(combatSource.includes('function tickEnemySkills('));
assert(combatSource.includes('playerMul * Math.max(0, enemyMul)'));
assert(tuneSource.includes('PLAYER_TARGET_LEASH: 300'));
assert(tuneSource.includes('PLAYER_RETREAT_DISTANCE: 180'));
assert(tuneSource.includes('ENEMY_RETREAT_GONE_SEC: 5'));
assert(tuneSource.includes('REVIVE_PANEL_DELAY_MS: 350'));
assert(tuneSource.includes('MAP_TIP_CLICK_HIDE_MS: 1200'));
assert(combatSource.includes('function safeEnemyDest(from, dest) {\n  return dest.slice();'));
assert(!combatSource.includes('factionAt(e.pos) === playerKingdom || !guAt(e.pos)'));
assert(combatSource.includes("f !== k && f !== 'neutral' && canReach"));
assert(territorySource.includes('적군도 플레이어 영토를 침공하고'));
assert(!territorySource.includes("s.faction === 'enemy' && k !== playerKingdom"));
assert(combatSource.includes('function playerTargetBeyondLeash('));
assert(mobSource.includes("typeof playerTargetLeash === 'function' ? playerTargetLeash() : 300"));
assert.strictEqual((mobSource.match(/commandMove\(mob\.pos\.slice\(\), null, 'attack'\)/g) || []).length, 2);
assert(!mobSource.includes('commandMove(mob.pos.slice(), mob.type.icon)'));
assert(combatSource.includes("img.src = 'img/ui/icons/target_a.png'"));
assert(styleSource.includes('.dest-flag .attack-target-img { display: block; width: 44px; height: 44px;'));
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'icons', 'target_a.png')));
assert(squadSource.includes('TUNE.PLAYER_RETREAT_DISTANCE ?? 180'));
assert(squadSource.includes('TUNE.ENEMY_RETREAT_GONE_SEC ?? 5'));
assert(wasdSource.includes("const unit = show && typeof player !== 'undefined' && player\n      && Array.isArray(player.pos) ? player : null;"));
assert(loopSource.includes('TUNE.REVIVE_PANEL_DELAY_MS ?? 350'));
assert(utilSource.includes('function scheduleMapTipHide()'));
assert(utilSource.includes("el.addEventListener('click', scheduleMapTipHide)"));
assert(dataSource.includes('const ITEM_TIERS_ON = [1, 3, 6]'));
assert(dataSource.includes("const ITEM_TIER_LABEL = { 1: '하급', 3: '중급', 6: '상급' }"));
assert(dataSource.includes('ITEM_TIERS_ON.includes(itemTier(d))'));
assert.strictEqual(g.items.length, 25);
assert.deepStrictEqual(Array.from(new Set(Array.from(g.items, d => d.tier))).sort((a, b) => a - b), [1, 3, 6]);
const armorPaths = [
  'img/item/helm/C_worn_helm.png', 'img/item/helm/B_guard_helm.png', 'img/item/helm/A_general_helm.png',
  'img/item/armor/C_worn_armor.png', 'img/item/armor/B_guard_armor.png', 'img/item/armor/A_general_armor.png',
];
for (const p of armorPaths) assert(fs.existsSync(path.join(__dirname, '..', p)), `갑옷·투구 그림 없음: ${p}`);
for (const p of new Set(defsSource.match(/img\/item\/[^\"]*\.png/g) || [])) {
  if (p === 'img/item/material/raw_meat.png') continue; // 2026-08-22 — 그림 입고 전 🥩 onerror 폴백 계약
  assert(fs.existsSync(path.join(__dirname, '..', p)), `아이템 그림 없음: ${p}`);
}
for (const m of defsSource.matchAll(/tier:\s*(\d+)/g)) assert([1, 3, 6].includes(Number(m[1])));
assert(defsSource.includes('사람이 손으로 관리한다'));
assert(hudSource.includes('recruitPct: d.recruitPct') && hudSource.includes('mp: d.mp || 0'));
assert(hudSource.includes('inst.recruitPct || inst.mp'));
assert(hudSource.includes('const strong = cur && cur.until > Date.now() && (cur.v || 0) > (d.v || 0)'));
assert(hudSource.includes("if (POTION_ON[axis] && POTION_ON[axis].id === d.id) delete POTION_ON[axis]"));
assert(hudSource.includes('if (!axis && !hasInst) continue;'));
assert(dataSource.includes('addMp(i.mp)'));
assert(dataSource.includes('if (i.revive)'));
assert.strictEqual(potionDefs.filter(d => d.revive).length, 0, 'revive 효과는 사용자 결정 전 다른 아이템으로 옮기면 안 된다');
const castlePotionTiers = "{ castle: [1, 3], trade: [1, 3], caravan: [3, 6], world: [6] }[shop.kind]";
const shopPotionSource = sitesSource.slice(sitesSource.indexOf('function renderShop()'), sitesSource.indexOf('function buyUniqueItem(id)'));
const buyPotionSource = sitesSource.slice(sitesSource.indexOf('function buyPotionItem(id)'));
assert(shopPotionSource.includes(castlePotionTiers) && buyPotionSource.includes(castlePotionTiers),
  '성 상점 소모품을 진열하거나 구매하는 등급표에서 castle 배선이 빠졌다');
assert(sitesSource.includes('function buyPotionItem(id)'));
{
  const fn = sitesSource.slice(sitesSource.indexOf('function buyPotionItem(id)'));
  assert(fn.indexOf('addPotion(id, 1)') < fn.indexOf('player.gold -= price'));
}
assert(hudSource.includes("wireItemImageFallback(im, it.icon, 'inv-icon')"));
assert(quickSource.includes("wireItemImageFallback(im, c.icon, 'q-icon')"));
assert(styleSource.includes(".item-image-fallback::before { content: var(--item-fallback-icon, '🧪'); }"));
// 2026-08-23 — 인삼·육포는 PNG를 쓰되 로드 실패 시 이모지로 돌아간다.
assert(hudSource.includes("png: 'img/item/buff/ginseng/high_quality_ginseng.png'"),
  '인삼이 아직 이모지다');
assert(hudSource.includes("png: 'img/item/buff/etc/premium_animal_meat.png'"),
  '육포가 아직 이모지다');
assert(hudSource.includes("icon: '🌿'") && hudSource.includes("icon: '🥓'"),
  '그림 실패 시 돌아갈 이모지가 사라졌다');
for (const rel of ['img/item/buff/ginseng/high_quality_ginseng.png',
                   'img/item/buff/etc/premium_animal_meat.png']) {
  assert(fs.existsSync(path.join(__dirname, '..', rel)), `${rel} 이 없다 — 아이템이 투명해진다`);
}
assert.strictEqual((mobSource.match(/rewardPlayerKillMp\(\)/g) || []).length, 1);
assert.strictEqual((combatSource.match(/rewardPlayerKillMp\(\)/g) || []).length, 2);
assert(tuneSource.includes('MP_START: 50') && tuneSource.includes('MP_REGEN: 1')
  && tuneSource.includes('MP_ON_KILL: 3') && tuneSource.includes('START_MP_POTION: 10')
  && tuneSource.includes('START_HEAL_POTION: 10'));
assert(loopSource.includes("['mp_potion_s', 'START_MP_POTION', 10]"));
assert(potionDefs.find(d => d.id === 'mp_potion_s').hold === 10);
assert(dataSource.includes('permaLost = Math.max(0, player.permaLost'));
assert(mobSource.includes('mobRecruitBookDrop(mob, tier)') && mobSource.includes('mobBuffItemDrop(mob, tier)'));
assert(mobSource.includes("mobTune('BUFF_ITEM_DROP', 0.15)"));
assert(mobSource.includes('!d.recruitPct'));
/* 2026-08-26 — 드롭 실패 보호는 문자열이 아니라 실제 후보 재시도·게임초 쿨다운으로 검증한다. */
const mobDropProbe = loadGameJoined(ITEM_FILES.concat(['js/mob.js']), `(() => {
  const oldAddPotion = addPotion;
  const oldRand = rand;
  const oldFloatText = floatText;
  const oldLog = log;
  const oldGameTime = gameTime;
  const mob = { pos: [127, 37.5], type: { name: '검사용 몹' } };
  const attempts = [];
  const logs = [];
  try {
    rand = pool => pool[0];
    floatText = () => null;
    log = msg => logs.push(msg);
    addPotion = id => { attempts.push(id); return attempts.length === 1 ? 0 : 1; };
    const buffGranted = mobBuffItemDrop(mob, 1, 0);
    const buffAttempts = attempts.slice();

    attempts.length = 0;
    logs.length = 0;
    addPotion = id => { attempts.push(id); return 0; };
    delete mobRecruitBookDrop.saidAt;
    gameTime = 100;
    const recruitResults = [mobRecruitBookDrop(mob, 1, 0)];
    const logCounts = [logs.length];
    gameTime = 129;
    recruitResults.push(mobRecruitBookDrop(mob, 1, 0));
    logCounts.push(logs.length);
    gameTime = 130;
    recruitResults.push(mobRecruitBookDrop(mob, 1, 0));
    logCounts.push(logs.length);
    clearMobs();
    gameTime = 131;
    recruitResults.push(mobRecruitBookDrop(mob, 1, 0));
    logCounts.push(logs.length);
    return { buffGranted, buffAttempts, recruitResults, logCounts,
      fullLogs: logs.filter(msg => msg.includes('가득 참')).length };
  } finally {
    addPotion = oldAddPotion;
    rand = oldRand;
    floatText = oldFloatText;
    log = oldLog;
    gameTime = oldGameTime;
  }
})()`);
const mobDropResult = JSON.parse(JSON.stringify(mobDropProbe));
assert.strictEqual(mobDropResult.buffGranted, true,
  '첫 버프 후보가 가득 차면 다음 빈 후보를 지급해야 한다');
assert.strictEqual(mobDropResult.buffAttempts.length, 2,
  '가득 찬 버프 후보 하나만 보고 드롭 당첨을 버렸다');
assert.notStrictEqual(mobDropResult.buffAttempts[0], mobDropResult.buffAttempts[1],
  '가득 찬 같은 버프 후보만 반복해 재시도한다');
assert.deepStrictEqual(mobDropResult.recruitResults, [false, false, false, false]);
assert.deepStrictEqual(mobDropResult.logCounts, [1, 1, 2, 3],
  '모병책 가득 참 안내의 30게임초 쿨다운 또는 clearMobs 초기화가 깨졌다');
assert.strictEqual(mobDropResult.fullLogs, 3,
  '모병책 가득 참 안내가 누락됐거나 쿨다운 중 중복 출력됐다');
assert(!tutorialSource.includes('herbal_medicine'));
assert(tuneSource.includes('MOB_ITEM_DROP: 0.32') && tuneSource.includes('MOB_RING1_ITEM_DROP: 0.55'));
assert(tuneSource.includes('MOB_LAIR_ITEM_DROP: 0.55'));
assert(tuneSource.includes('RECRUIT_BOOK_DROP: 0.25') && tuneSource.includes('BUFF_ITEM_DROP: 0.15'));
// 2026-08-23 — 몹 밖의 전투·탐험·채집에서도 버프템 지급 경로를 유지한다.
assert(dataSource.includes('function grantBuffItem('), '공용 버프템 지급 헬퍼가 없다');
assert(dataSource.includes('function squadDropTier('), '부대 전리품 등급 굴림이 없다');
// 2026-08-23 — 공력은 스킬 넷이 쓰는 핵심 자원이라 전용 드롭 경로를 유지한다.
assert(dataSource.includes('function grantMpPotion('), '공력 물약 전용 지급 헬퍼가 없다');
assert(mobSource.includes("typeof grantMpPotion === 'function'"), '몹 처치에서 공력 물약이 안 나온다');
assert(combatSource.includes('MP_POTION_SQUAD_DROP'), '부대 격파에서 공력 물약이 안 나온다');
assert(combatSource.includes('MP_POTION_CITY'), '성 함락 확정 공력 물약이 없다');
assert(!combatSource.includes('function grantMpPotion('), 'combat.js는 공유 파일이다 — 본문을 넣지 말 것');
assert(!mobSource.includes('function grantMpPotion('), 'mob.js는 공유 파일이다 — 본문을 넣지 말 것');
assert(dataSource.includes('!d.recruitPct && !d.mp'),
  'grantBuffItem이 공력을 다시 품으면 전용 굴림과 이중 지급이 된다');
assert(mobSource.includes('!d.recruitPct && !d.mp'),
  'mobBuffItemDrop이 공력을 다시 품으면 몹에서 이중 지급이 된다');
assert(dataSource.includes('!d.recruitPct && !d.mp && !d.permaAll')
    && mobSource.includes('!d.recruitPct && !d.mp && !d.permaAll'),
  '황금환약이 일반 부대·성·채집·몹 버프 추첨으로 새어 나간다');
assert(sitesSource.includes('POTION_DEFS.filter(d => !d.permaAll && potionTiers.includes(itemTier(d))')
    && sitesSource.includes('if (d.permaAll || !potionTiers || !potionTiers.includes(itemTier(d))) return;'),
  '황금환약이 6등급 상점 진열 또는 직접 구매 경로로 새어 나간다');
assert(tuneSource.includes('MP_POTION_DROP: 0.22'));
assert(npcSource.includes('function relocateKingdomNpcs('), '본성 함락 시 NPC 재배치 함수가 없다');
assert(territorySource.includes('relocateKingdomNpcs('), 'captureGu가 NPC 재배치를 안 부른다');
assert(npcSource.includes('function kingdomNpcHomeIs('), 'NPC의 현재 피난처를 판정하는 함수가 없다');
assert(territorySource.includes('kingdomNpcHomeIs(prev, name)'),
  '첫 피난처를 다시 잃었을 때 NPC가 두 번째 피난을 하지 않는다');
const npcHomeProbe = loadGameJoined(LAIR_FILES, `(() => {
  npcHomeDong.wei = '첫피난처';
  const first = kingdomNpcHomeIs('wei', '첫피난처') && !kingdomNpcHomeIs('wei', '다른동');
  npcHomeDong.wei = '두번째피난처';
  return { first, second: kingdomNpcHomeIs('wei', '두번째피난처') };
})()`);
assert(npcHomeProbe.first && npcHomeProbe.second,
  'NPC 현재 거처 판정이 첫 피난 뒤 갱신되지 않는다');
assert(territorySource.includes('holdLogged'), '수비대가 버티는 이유를 알려 주는 로그가 없다');
assert(tuneSource.includes('CAPTURE_PLAYER_W: 3'));
const mpPotionGrant = stackG.mpPotionGrantProbe();
assert.strictEqual(Array.from(mpPotionGrant.tierIds).join(','), 'mp_potion_s,mp_potion_m,mp_potion_l');
assert.strictEqual(mpPotionGrant.blockedByRoll, false);
assert.strictEqual(mpPotionGrant.added, 10);
assert.strictEqual(mpPotionGrant.blockedByHold, false);
assert.strictEqual(mpPotionGrant.count, 10);
assert(combatSource.includes("typeof grantBuffItem === 'function'"),
  '적 부대 격파에서 버프템이 안 나온다');
assert(combatSource.includes('CITY_BUFF_ITEMS'), '성 함락 전리품이 없다');
assert(dungeonSource.includes('DUNGEON_TOP_BUFF_ITEMS'), '던전 최상층 전리품이 없다');
assert(farmingSource.includes('FARMING_BUFF_ITEM_DROP'), '채집 부산물이 없다');
assert(!combatSource.includes('function grantBuffItem('),
  'combat.js는 공유 파일이다 — 헬퍼 본문을 넣지 말 것');
assert(!/원정대 격파[\s\S]{0,200}grantBuffItem/.test(dungeonSource),
  '원정대에 버프템을 또 넣었다 — 부대 경로에서 이미 준다');
{
  const topDropSource = dungeonSource.slice(dungeonSource.indexOf('function dungeonGrantTopItem('),
    dungeonSource.indexOf('function dungeonCheckClear('));
  assert(topDropSource.indexOf('const equipmentAdded = bagAdd') < topDropSource.indexOf('grantBuffItem(player.pos'),
    '최상층 버프 보상이 장비 지급 경로와 분리되지 않았다');
  assert(!/if \(!equipmentAdded\)[\s\S]{0,200}\breturn;/.test(topDropSource),
    '가방이 가득 차면 최상층 버프 보상까지 사라진다');
}
assert(styleSource.includes('grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 6px;'));
assert(styleSource.includes('overflow-y: auto; overflow-x: hidden;'));
assert(styleSource.includes('#shop-head { flex: 0 0 auto; }'));
assert(styleSource.includes('.shop-tier { white-space: nowrap; }'));
assert(styleSource.includes('.shop-sep { grid-column: 1 / -1;'));
assert(styleSource.includes('.unit.p-enemy:not(.ally-unit), .mob-marker'));
assert(styleSource.includes(', crosshair;'));
assert(mobSource.includes('tier = bossItemTierFromRoll() >= 4 ? 6 : 3'));
assert(tutorialSource.includes('return [1, 3, 6].map(tier =>'));
for (const src of [hudSource, mobSource, sitesSource, tutorialSource]) {
  assert(!/\$\{(?:itemTier\([^}]+\)|tier)\}티어/.test(src), '사용자 화면에 숫자 티어 표기가 남았습니다');
}
assert(dataSource.includes('function academyCost(key)'));
assert(sitesSource.includes('const cost = academyCost(key)'));
assert(!sitesSource.includes('r.cost'));
assert(sitesSource.includes('function castleShopStock()'));
assert(sitesSource.includes("shop.kind === 'castle'"));
assert(territorySource.includes("requestCastleShop(name)"));
assert(territorySource.includes('class="castle-door-hit"'));
assert(territorySource.includes("doorEl.addEventListener('click'"));
assert(!territorySource.includes("confirm('성내 상점을 이용하시겠습니까?')"));
/* 2026-08-25 — 건물 그림 확장자가 갈리면 특정 진영만 빈칸이 되는 회귀를 막는다. */
assert(territorySource.includes("url('img/bld/${dir}/${file}.webp')"), '건물 그림이 아직 PNG 경로다');
assert(!/url\('img\/bld\/(ban|jam|ap|dae)\/armory\.png'\)/.test(styleSource), '무기고만 PNG로 남았다');
/* 2026-08-25 — 옛 크기에서는 마구간이 성보다 컸으므로 건물 위계 수치를 고정한다. */
assert(/\.gu-office \.fort-sprite \{[^}]*width: 240px; height: 240px/.test(styleSource), '성이 안 커졌다');
assert(/\.stable-marker \.stable-sprite \{[^}]*width: 105px; height: 105px/.test(styleSource), '마구간이 아직 성보다 크다');
assert(/\.dep-sprite \{[^}]*width: 105px; height: 105px/.test(styleSource), '병참이 아직 성만 하다');
assert(sitesSource.includes('function requestCastleShop(gu)'));
assert(sitesSource.includes('function castleShopOwnedByPlayer(gu)'));
assert(sitesSource.includes('guFaction(gu) === playerKingdom'));
assert(indexSource.includes('id="castle-shop-confirm"'));
assert(indexSource.includes('id="castle-shop-enter"'));
assert(styleSource.includes('.gu-office {') && styleSource.includes('pointer-events: none;'));
assert(styleSource.includes('.castle-door-hit {'));
assert(mobSource.includes("floatText(mob.pos, '🔒 만렙 전 공격 불가')"));
assert(mobSource.includes("notice.classList.add('attack-lock-warning')"));
assert(styleSource.includes('.float-text.attack-lock-warning {'));
assert(mobSource.includes('player.strike(mob.pos, mob)'));
assert(utilSource.includes('function combatProjectileAnchor(pos, actor = null, source = false)'));
assert(utilSource.includes("actor.el.querySelector('.char-png, .mob-png, .mob-emoji, .char')"));
assert(utilSource.includes("y: projected.y - (source ? 42 : 48)"));
assert(utilSource.includes("+ (source ? 10 : 0)"));
assert(utilSource.includes('const travel = Math.max(0, distance - ARROW_LEN_PX * ARROW_TIP_RATIO)'));
assert(utilSource.includes('function hideMapTipFor(el)'));
assert(mobSource.includes("hideMapTipFor(mob.el)"));
assert.strictEqual((squadSource.match(/if \(!this\.combatMotionTimer\) applyMarchFlip\(this,/g) || []).length, 2);
assert(wasdSource.includes("const damageHits = player.type === 'arc' ? [primary] : hits"));
assert(styleSource.includes('transform: scale(1.5) scale(var(--bs, 1));'));
assert(territorySource.includes("heroFullName(k, 0)"));
assert(territorySource.includes("heroFullName(k, 1)"));
assert(!territorySource.includes("tag.textContent = `[${KINGDOMS[k].label.split(' ')[0]}-영웅]`"));
assert(styleSource.includes('@keyframes sheetAtkInfDae'));
assert(styleSource.includes('--inf-atk-anim: sheetAtkInfDae'));
assert(territorySource.includes("`${guShort(k.capital)}성 (본성 함락)`"));
assert(appSource.includes('stashIncompatibleWeaponForType(c.type)'));
assert(tutorialSource.includes('TUTORIAL_QUICK_KEYS.slice(0, QUICK_ITEM_KEYS.length)'));
assert(tutorialSource.includes('tutorialObjectiveEngaged'));
assert.strictEqual((tutorialSource.match(/tutorialObjectiveEngaged/g) || []).length >= 3, true);
assert(!tutorialGuidesBlock[1].includes("itemKey: 'herbal_decoction'"));
assert(hudSource.includes('const pulseKey = it.itemId || it.qkey'));
assert(styleSource.includes('height: min(620px, calc(100vh - 390px))'));
assert(styleSource.includes('.inv-png { width: 92%; height: 92%;'));
assert(styleSource.includes('.q-png { width: 88%; height: 88%;'));
assert(styleSource.includes('.doll-png { width: 90%; height: 90%;'));
assert(!indexSource.includes('id="panel-toggle"'));
assert(!indexSource.includes('id="panel-body" class="collapsed"'));
assert(!hudSource.includes('function togglePanel('));
assert(!hudSource.includes('function collapsePanel('));
assert(hudSource.includes("b.addEventListener('click', () => openPanel(b.dataset.tab))"));
assert(!styleSource.includes('#panel-body.collapsed'));
assert(!styleSource.includes('.frontline-ring'));
assert(!combatSource.includes("el.className = 'frontline-ring'"));
assert(combatSource.includes('frontlines.push({ pos: pos.slice(), expire: gameTime + FRONTLINE_LINGER })'));
assert(combatSource.includes('if (frontlines.length > 64)'));
assert(!tutorialSource.includes("querySelectorAll('.start-type-btn')"));
assert(styleSource.includes('.float-text.combat'));
assert(styleSource.includes('font-size: calc(48px * var(--hit-float-scale, 1))'));
assert.strictEqual(g.potions.recruit_book_c.recruitPct, 0.25);
assert.strictEqual(g.potions.recruit_book_b.recruitPct, 0.50);
assert.strictEqual(g.potions.recruit_book_a.recruitPct, 1.00);
assert.strictEqual(g.potions.gold_hwanyak.permaAll, 0.10);
assert.strictEqual(g.potions.gold_hwanyak.hold, 2);
assert.strictEqual(g.potions.gold_hwanyak.png, 'img/goldbox/goldhwanyak.webp');
assert(!Object.prototype.hasOwnProperty.call(g.potions.gold_hwanyak, 'buy'),
  '황금환약에 구매가를 넣으면 상점 판매품이 된다');
assert(hudSource.includes('permaAll: d.permaAll || 0')
    && hudSource.includes('inst.recruitPct || inst.mp || inst.permaAll'),
  '황금환약 즉시효과가 TIMED_ITEMS 등록에서 빠진다');
assert(dataSource.includes('player.goldPillMul = (Number(player.goldPillMul) || 1) * (1 + i.permaAll)')
    && saveSource.includes('goldPillMul: Math.max(1, saveFinite(raw.goldPillMul, 1, 1))')
    && appSource.includes('goldPillMul: player.goldPillMul || 1')
    && appSource.includes('player.goldPillMul = Math.max(1, Number(s.goldPillMul) || 1)'),
  '황금환약 곱셈 누적 또는 저장·복원 하한 1 배선이 빠졌다');
for (const name of ['black.webp', 'white.webp', 'goldhwanyak.webp']) {
  const file = path.join(__dirname, '..', 'img', 'goldbox', name);
  assert(fs.existsSync(file) && fs.statSync(file).size > 0 && fs.statSync(file).size < 1048576,
    `황금상자 자산이 없거나 1MiB를 넘는다: ${name}`);
}
assert.strictEqual(g.potions.herbal_decoction.healRate, 3);
assert.strictEqual(g.potions.herbal_decoction.dur, 10);
/* 2026-08-23 — hold가 시작 지급 수보다 작으면 addTimedItem이 조용히 자른다. */
assert.strictEqual(stackG.healPotionMax(), 10,
  '고급 탕약 소지 상한이 시작 지급 10개보다 작으면 조용히 잘린다');
assert.strictEqual(g.potions.mp_potion_s.mp, 20);
assert.strictEqual(g.potions.mp_potion_m.mp, 40);
assert.strictEqual(g.potions.mp_potion_l.mp, 70);

const iconIds = Array.from(iconSource.matchAll(/'([a-z]+)'/g), m => m[1])
  .filter((id, i, all) => all.indexOf(id) === i && fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'icons', `${id}.png`)));
assert.strictEqual(iconIds.length, 36);
assert.strictEqual(new Set(iconIds).size, 36);
assert(styleSource.includes('.game-icon'));

let audioResumeCalls = 0;
let audioPrimeStarts = 0;
class SuspendedAudioContextStub {
  constructor() { this.state = 'suspended'; this.destination = {}; }
  createBuffer() { return {}; }
  createBufferSource() {
    return { connect() {}, start() { audioPrimeStarts++; } };
  }
  resume() {
    audioResumeCalls++;
    if (audioResumeCalls > 1) this.state = 'running';
    return audioResumeCalls === 1 ? new Promise(() => {}) : Promise.resolve();
  }
}
const audioSandbox = {
  window: { AudioContext: SuspendedAudioContextStub, addEventListener() {} },
  document: { getElementById() { return null; }, addEventListener() {} },
  localStorage: { getItem() { return null; }, setItem() {} },
  fetch() { return Promise.reject(new Error('not needed by unlock test')); },
  performance: { now() { return 0; } },
  setTimeout, clearTimeout, Promise, Map, Set, Math, Number,
  TUNE: {},
};
vm.runInNewContext(`${audioSource}\nthis.__unlockAudio = unlockGameAudioFromGesture;\n`
  + `this.__introBgmPath = introBgmPath; this.__forcedBgmPath = forcedBgmPath;`
  + `this.__uiSfxKeyFor = uiSfxKeyFor;`, audioSandbox);
audioSandbox.__unlockAudio();
audioSandbox.__unlockAudio();
assert.strictEqual(audioResumeCalls, 2, 'a pending browser resume must not block the next click');
assert(audioPrimeStarts >= 2, 'each suspended unlock attempt must start a silent source');
assert.strictEqual(audioSandbox.__uiSfxKeyFor({ id: 'shop-close', className: '', dataset: {} }), 'uiClose');
assert.strictEqual(audioSandbox.__uiSfxKeyFor({ id: '', className: 'ptab', dataset: { tab: 'bag' } }), 'uiOpen');
assert.strictEqual(audioSandbox.__uiSfxKeyFor({ id: 'promote-btn', className: '', dataset: {} }), 'uiClick');

const audioScreenVisible = { intro: false, pick: false };
audioSandbox.document.getElementById = id => {
  const key = id === 'intro-overlay' ? 'intro' : id === 'pick-overlay' ? 'pick' : null;
  if (!key) return null;
  return { classList: { contains: name => name === 'hidden' && !audioScreenVisible[key] } };
};
audioScreenVisible.intro = true;
assert.strictEqual(audioSandbox.__introBgmPath(), 'audio/bgm/bgm_intro_fanfare.mp3',
  '메인 인트로가 팡파르를 고르지 않는다');
audioScreenVisible.pick = true;
assert.strictEqual(audioSandbox.__forcedBgmPath(), 'audio/bgm/bgm_intro_fanfare.mp3',
  '팡파르를 아직 안 튼 오프닝인데 카드 화면이 행진곡부터 고른다');
audioScreenVisible.intro = false;
audioScreenVisible.pick = false;
assert.strictEqual(audioSandbox.__introBgmPath(), null, '인트로를 닫아도 전용곡이 강제로 남는다');
const gameBgmFilesBlock = /const GAME_BGM_FILES = Object\.freeze\(\[([\s\S]*?)\]\);/.exec(audioSource);
assert(gameBgmFilesBlock && !gameBgmFilesBlock[1].includes('bgm_intro_'),
  '인트로 전용곡이 본게임 순환 목록에 섞였다');
for (const rel of ['audio/bgm/bgm_intro_fanfare.mp3', 'audio/bgm/bgm_intro_march.mp3']) {
  assert(fs.existsSync(path.join(__dirname, '..', rel)), `인트로 BGM 파일이 없다: ${rel}`);
}
assert(audioSource.includes('BGM_INTRO_FANFARE_SEC'),
  '팡파르 보장 시간이 TUNE 으로 안 빠졌다');
assert(/resetGameBgm[\s\S]{0,120}introFanfareAt = 0/.test(audioSource),
  '새 게임을 다시 시작해도 팡파르가 안 울린다');
assert(/introFanfareHoldMs[\s\S]{0,200}Infinity/.test(audioSource),
  '팡파르 보장 시간에 「끝까지」가 없다 — 0 을 넣으면 즉시 행진곡으로 넘어간다');
assert(/Number\.isFinite\(hold\)[\s\S]{0,120}setTimeout/.test(audioSource),
  'setTimeout 에 Infinity 가 들어간다 — 브라우저가 0ms 로 읽어 팡파르가 바로 끊긴다');
{
  /* 2026-08-24 — 첫 클릭 직후 화면이 바뀌면 팡파르 fetch보다 pickShow가 먼저 끝난다. */
  const pendingIntroLoads = [];
  let fakeNow = 0;
  const pendingScreen = { intro: true, pick: false, hud: false };
  class RunningAudioContextStub {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
  }
  const pendingAudioSandbox = {
    window: { AudioContext: RunningAudioContextStub, addEventListener() {} },
    document: {
      addEventListener() {},
      getElementById(id) {
        const key = id === 'intro-overlay' ? 'intro' : id === 'pick-overlay' ? 'pick'
          : id === 'hud' ? 'hud' : null;
        if (!key) return null;
        return { classList: { contains: name => name === 'hidden' && !pendingScreen[key] } };
      },
    },
    localStorage: { getItem() { return null; }, setItem() {} },
    fetch(rel) {
      pendingIntroLoads.push(rel);
      return new Promise(() => {});
    },
    performance: { now: () => fakeNow },
    setTimeout, clearTimeout, Promise, Map, Set, Math, Number,
    TUNE: {},
  };
  vm.runInNewContext(`${audioSource}\n`
    + 'this.__startPendingIntro = () => { gameAudioContext = new window.AudioContext(); return startGameBgmIfReady(); };\n'
    + 'this.__syncPendingIntro = syncGameBgmPool;\n'
    + 'this.__markFanfare = t => { introFanfareAt = t; };', pendingAudioSandbox);
  assert.strictEqual(pendingAudioSandbox.__startPendingIntro(), true,
    '메인 인트로의 팡파르 로드를 시작하지 못한다');
  assert(pendingIntroLoads.includes('audio/bgm/bgm_intro_fanfare.mp3'));
  pendingAudioSandbox.__markFanfare(1);
  pendingScreen.intro = false;
  pendingAudioSandbox.__syncPendingIntro();
  pendingScreen.pick = true;
  pendingAudioSandbox.__syncPendingIntro();
  /* 2026-08-24 — 행진곡 전환은 보류다. 오프닝은 팡파르 한 곡으로 덮는다. */
  assert(!pendingIntroLoads.includes('audio/bgm/bgm_intro_march.mp3'),
    '오프닝 도중에 행진곡으로 넘어갔다 — 팡파르가 카드 화면에서 끊긴다');
  fakeNow = 20000;
  pendingAudioSandbox.__syncPendingIntro();
  assert(!pendingIntroLoads.includes('audio/bgm/bgm_intro_march.mp3'),
    '오프닝 도중에 행진곡으로 넘어갔다 — 팡파르가 카드 화면에서 끊긴다');
}

/* ---------- 2026-08-24 메인 페이지 · 인트로 ---------- */
assert(indexSource.includes('id="intro-overlay"'), '메인 페이지 오버레이가 없다');
assert(indexSource.includes('id="intro-gate"'), '첫 제스처를 받는 인트로 관문이 없다');
assert(introSource.includes('function introRun'), '인트로 본 연출이 관문 뒤 실행 함수로 분리되지 않았다');
assert(/overlay\.classList\.remove\('hidden'\);\s*if \(typeof syncGameBgmPool === 'function'\) syncGameBgmPool\(\);/.test(introSource),
  '인트로가 보인 직후 팡파르 화면 곡을 다시 동기화하지 않는다');
assert(/#intro-gate\s*\{[^}]*position:\s*fixed[^}]*z-index:\s*1900/.test(styleSource),
  '인트로 관문이 화면 전체를 덮거나 카드·튜토리얼보다 위에 있지 않다');
assert(indexSource.includes('img/ui/intro/main_logo.webp'), '인트로 로고 경로가 없다');
assert(indexSource.includes('js/intro.js?v='), 'js/intro.js 가 index.html 에 안 실렸다');
assert(indexSource.indexOf('js/intro.js') < indexSource.indexOf('js/app.js'),
  'intro.js 는 app.js 앞에 와야 한다 — app.js 가 로드 즉시 initApp() 을 부른다');
assert(styleSource.includes("url('img/ui/intro/main_bg.webp')"), '인트로 배경 CSS 가 없다');
assert(styleSource.includes('@keyframes intro-bg-zoom'), '배경 줌인 연출이 없다');
assert(styleSource.includes('@keyframes intro-logo-slam'), '로고 등장(쾅) 연출이 없다');
assert(styleSource.includes('@keyframes intro-logo-float'), '로고 둥둥 연출이 없다');
assert(styleSource.includes('prefers-reduced-motion'), '인트로에 움직임 줄이기 대비가 없다');
assert(indexSource.includes('id="intro-epigraph"') && /#intro-epigraph\s*\{/.test(styleSource),
  '인트로 격언 자리가 없다');
assert(/#intro-epigraph\s*\{[^}]*width:\s*min\(860px, calc\(100vw - 48px\)\)[^}]*font-size:\s*clamp\(18px, 2\.4vw, 30px\)/.test(styleSource),
  '인트로 격언의 넓이와 글자 크기가 함께 커지지 않았다');
assert((introSource.match(/'[^']+',/g) || []).length >= 15
    && introSource.includes("'천하를 얻어도 잔금은 남는다'"),
  '인트로 격언 15줄이 줄었다');
assert(appSource.includes('window.loadSavedGame = loadGame'),
  '메인 페이지가 부를 불러오기 창구가 없다');
assert(appSource.includes('initIntro'), 'initApp 이 인트로를 안 부른다');
assert(tuneSource.includes('INTRO_IDLE_START_SEC'), '인트로 자동 진행 시간이 TUNE 에 없다');
{
  const introSrc = readSrc(path.join(__dirname, '..', 'js', 'intro.js'));
  assert(!introSrc.includes('startGame('),
    '인트로가 직접 게임을 시작하면 안 된다 — 숨기기만 하고 밑의 화면에 맡긴다');
  assert(introSrc.includes("window.removeEventListener('keydown', introOnKeydown)"),
    '인트로를 닫아도 전역 키 리스너가 남는다');
  assert(!introSrc.includes("window.addEventListener('keydown', e =>"),
    '익명 전역 키 리스너는 닫을 때 제거할 수 없다');
  const listeners = new Map();
  const add = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
  };
  const remove = (type, fn) => listeners.get(type)?.delete(fn);
  const classes = initial => {
    const set = new Set(initial);
    return { add: x => set.add(x), remove: x => set.delete(x), contains: x => set.has(x) };
  };
  const nodes = {
    'intro-overlay': { classList: classes(['hidden']), style: { setProperty() {} } },
    'intro-bg': { style: {} }, 'intro-logo-wrap': { style: {} },
    'intro-auto': { classList: classes([]) }, 'intro-auto-bar': { classList: classes([]) },
    'intro-new-btn': {}, 'intro-continue-btn': { classList: classes(['hidden']) },
    'intro-save-info': {}, 'save-info': { textContent: '' },
    'intro-gate': { classList: classes(['hidden']), addEventListener() {} },
  };
  let introBgmSyncCalls = 0;
  const introSandbox = {
    TUNE: { INTRO_IDLE_START_SEC: 12 },
    running: false, player: null,
    gameAudioContext: { state: 'running' },
    window: null,
    document: { getElementById: id => nodes[id] || null },
    syncGameBgmPool: () => { introBgmSyncCalls++; },
    setTimeout, clearTimeout,
    requestAnimationFrame: () => 1, cancelAnimationFrame() {},
  };
  introSandbox.window = {
    innerWidth: 1280, innerHeight: 720,
    addEventListener: add, removeEventListener: remove,
    matchMedia: () => ({ matches: false }),
    hasSavedGame: () => false,
  };
  vm.runInNewContext(`${introSrc}\nthis.__introInit = initIntro; this.__introClose = introClose;`, introSandbox);
  introSandbox.__introInit();
  assert.strictEqual(introBgmSyncCalls, 1,
    '인트로를 연 직후 팡파르 화면 곡을 동기화하지 않는다');
  assert.strictEqual(listeners.get('keydown')?.size, 2,
    '인트로 중 keydown은 닫기와 방치취소 리스너 각 1개여야 한다');
  introSandbox.__introClose();
  assert.strictEqual(listeners.get('keydown')?.size || 0, 0,
    '인트로 닫기 뒤 keydown 리스너가 남는다');
  assert.strictEqual(introBgmSyncCalls, 2,
    '인트로를 닫을 때 화면 전용곡을 본게임·카드 곡으로 동기화하지 않는다');
}
assert(appSource.includes('appMapReadyPromise = initMap()')
  && appSource.includes('await waitForAppMapReady()')
  && tutorialSource.includes('await waitForAppMapReady()'),
  '인트로에서 빠르게 출정하면 지도 레이어 초기화 전에 startGame이 실행된다');
assert(indexSource.includes('js/intro.js?v=20260825-mobmeme1'));
assert(!tutorialSource.includes('intro-overlay'),
  '1차 범위: js/tutorial.js 는 인트로를 모른다');

/* ---------- 2026-08-24 인트로 2차 — 연출·자동진행 ---------- */
assert(styleSource.includes('@keyframes intro-shake'), '로고 착지 때 화면이 안 흔들린다');
assert(styleSource.includes('@keyframes intro-ring'), '충격파 고리가 없다');
assert(styleSource.includes('@keyframes intro-sheen'), '로고 금빛 반짝임이 없다');
assert(styleSource.includes('@keyframes intro-mote'), '떠다니는 티끌이 없다');
assert(styleSource.includes('@keyframes intro-auto-drain'), '자동 진행 진행막대가 없다');
/* 2026-08-26 — CSS 전용 앰비언트의 층·흔들림·바람·결말 입자가 빠지는 회귀를 막는다. */
assert(styleSource.includes('@keyframes intro-mote-sway'),
  '티끌이 좌우로 안 흔들린다 — 직선 낙하는 눈이 배경 노이즈로 흘려 버린다');
assert(indexSource.includes('id="intro-motes-near"'),
  '근경 티끌 층이 없다 — 한 층뿐이면 깊이가 안 생긴다');
assert((indexSource.match(/<i style="--x:/g) || []).length >= 18,
  '티끌 수가 다시 줄었다 — 9개로는 화면에 평균 2~3개만 보인다');
assert(styleSource.includes('@keyframes pick-wind-blow') && indexSource.includes('id="pick-wind"'),
  '카드 화면 바람이 없다 — 카드가 펼쳐진 뒤 완전한 정지화면이 된다');
assert(styleSource.includes('#pick-overlay.skipped #pick-wind i'),
  '건너뛰기의 `*` 규칙이 바람을 .001s 무한 반복으로 만든다 — 스트로브가 된다');
assert(indexSource.includes('id="siege-embers"') && indexSource.includes('id="gameover-ash"'),
  '결말 화면 입자가 배선되지 않았다');
assert(styleSource.includes('#intro-bg::before'),
  '배경 시차와 줌이 같은 요소에 겹쳐 있다 — transform 이 서로를 덮는다');
assert(styleSource.includes('min(41vw, 73vh)'),
  '로고 폭이 세로를 안 본다 — 납작한 창에서 제목이 잘린다');
assert(styleSource.includes('--intro-slam-at'),
  '흔들림·섬광·충격파가 한 변수로 안 묶여 있다');
assert(!styleSource.includes('#intro-menu {\n  position: absolute; left: 50%; top: 72%'),
  '메뉴가 아직 top 고정이다 — 납작한 창에서 로고와 겹친다');
assert(styleSource.includes("url('img/ui/button/newgame.webp')"),
  '[새 게임] 전용 그림 버튼이 연결되지 않았다');
assert(!/#intro-new-btn\s*\{[^}]*min-width:\s*240px/.test(styleSource),
  '[새 게임]에 옛 글자 버튼 규칙이 남아 있다');
assert(!/#intro-new-btn\s*\{[^}]*font-size:\s*0/.test(styleSource),
  '글자 없는 버튼 그림 위에서 DOM의 새 게임 글자까지 숨었다');
assert(/--intro-lift:\s*[\d.]+vh/.test(styleSource),
  '로고·캘리 올림값이 고정 px라 큰 화면에서 배경 병사와 다시 겹친다');
assert(/#intro-menu\s*\{[^}]*bottom:\s*22%/.test(styleSource),
  '[새 게임] 버튼이 아직 화면 바닥에 붙어 있다');
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'button', 'newgame.webp')),
  '[새 게임] 그림 파일이 없다');
{
  const introSrc = readSrc(path.join(__dirname, '..', 'js', 'intro.js'));
  assert(introSrc.includes('function introCancelIdle'),
    '자동 진행을 사람이 멈출 수 없다');
  assert(introSrc.includes("'pointermove', 'pointerdown', 'keydown', 'wheel'"),
    '자동 진행 취소가 듣는 입력 목록이 없다');
  assert(introSrc.includes('removeEventListener'),
    '인트로가 닫힌 뒤에도 리스너가 게임 내내 남는다');
  assert(introSrc.includes('requestAnimationFrame'),
    '시차를 pointermove 마다 바로 그리면 첫 1초에 프레임이 튄다');
  assert(introSrc.includes('--intro-auto-sec'),
    '진행막대가 TUNE 값을 못 받는다');
  assert(!introSrc.includes('startGame('),
    '인트로가 직접 게임을 시작하면 안 된다 — 숨기기만 하고 밑의 화면에 맡긴다');
}
assert(indexSource.includes('id="intro-logo-wrap"'), '로고 시차 껍데기가 없다');
assert(indexSource.includes('id="intro-auto"'), '자동 진행 진행막대 마크업이 없다');

/* ---------- 2026-08-24 인트로 3차 — 캘리·쾅 강화 ---------- */
assert(!indexSource.includes('id="intro-tagline"'),
  '부제는 캘리가 대신한다 — 지웠어야 한다');
assert(indexSource.includes('img/ui/intro/cali.png'), '붓글씨가 안 실렸다');
assert(indexSource.includes('id="intro-cali-tip"'), '붓끝 빛이 없다');
assert(indexSource.indexOf('id="intro-cali"') > indexSource.indexOf('id="intro-logo-wrap"'),
  '캘리는 로고 껍데기 안에 있어야 마우스 시차를 같이 받는다');
assert(styleSource.includes('@keyframes intro-cali-write'), '캘리가 쓰이는 연출이 없다');
assert(styleSource.includes('--intro-slam-burst'),
  '쾅이 아직 한 시각에 몰려 있다 — 닿는 순간과 터지는 순간을 나눠야 한다');
assert(styleSource.includes('@keyframes intro-ink'), '먹선이 없다');
assert(styleSource.includes('@keyframes intro-dust'), '먼지가 없다');
assert(!/intro-flash \.2s[^;]*both/.test(styleSource)
  && !/intro-ring \.62s[^;]*both/.test(styleSource)
  && !/intro-ink \.52s[^;]*both/.test(styleSource)
  && !/intro-dust \.8s[^;]*both/.test(styleSource)
  && !/intro-shake \.46s[^;]*both/.test(styleSource),
  '폭발 연출이 both fill 이다 — 지연 동안 첫 키프레임이 미리 보여 쾅이 샌다');
assert(styleSource.includes('--intro-lift'), '로고·캘리를 올린 양이 변수로 안 빠졌다');
assert(styleSource.includes('--intro-logo-c'),
  '로고 중심이 아직 네 곳에 흩어져 있다 — 15px 을 올려도 섬광·고리가 안 따라온다');
assert(!/#intro-logo\s*\{[^}]*top:\s*var\(--intro-logo-y\)/.test(styleSource),
  '로고가 아직 옛 중심을 쓴다');
assert(/scale\(2\.1\)/.test(styleSource), '낙하 배율이 아직 약하다');
{
  const introSrc = readSrc(path.join(__dirname, '..', 'js', 'intro.js'));
  assert(introSrc.includes('INTRO_MENU_IN_SEC = 2.95'),
    '버튼 등장 시각이 CSS 와 어긋난다 — 진행막대가 화면 전환과 안 맞는다');
}
assert(styleSource.includes('--intro-cali-off'),
  '캘리 위치가 아직 계산식에 박혀 있다 — 눈으로 맞출 수 없다');
assert(!/--intro-cali-c:[^;]*\*\s*\.38\b/.test(styleSource),
  '캘리가 아직 옛 .38 을 쓴다 — 로고 밑 뾰족한 꼬리만큼 떠 보인다');

/* ---------- 2026-08-24 카드 국가·병종 선택 ---------- */
assert(indexSource.includes('id="pick-overlay"'), '카드 화면이 없다');
assert(indexSource.includes('js/pick.js?v='), 'js/pick.js 가 index.html 에 안 실렸다');
assert(indexSource.indexOf('js/pick.js') < indexSource.indexOf('js/app.js'),
  'pick.js 는 app.js 앞에 와야 한다');
['wei', 'wu', 'shu', 'jin'].forEach(k =>
  assert(indexSource.includes('class="kc k-') && indexSource.includes(`data-k="${k}"`),
    `카드에 엔진 키 ${k} 가 없다 — KINGDOMS·TUTORIAL_BATTLES 가 이 키를 쓴다`));
assert(indexSource.includes('class="tutorial-choice type-choice" data-type="inf"'),
  '기존 병종 버튼을 지웠다 — 카드 [출정] 이 누를 대상이 없어진다');
assert(indexSource.includes('id="tutorial-begin-btn"'), '기존 공성 시작 버튼이 없다');
assert(indexSource.includes('id="tutorial-skip-btn"'), '훈련 건너뛰기 버튼이 없다');
['wu', 'shu', 'wei', 'jin'].forEach(k =>
  assert(tutorialSource.includes(`${k}:`) &&
    new RegExp(`${k}:\\s*\\{\\s*target:`).test(tutorialSource),
    `TUTORIAL_BATTLES 에 ${k} 가 없다 — 그 카드를 고르면 게임이 시작되지 않는다`));
{
  const pickSrc = readSrc(path.join(__dirname, '..', 'js', 'pick.js'));
  assert(!pickSrc.includes('startGame('), '카드 화면이 직접 게임을 시작하면 안 된다');
  assert(pickSrc.includes('tutorialPickKingdom = pickK'),
    '고른 국가가 튜토리얼에 전달되지 않는다 — 무조건 압구정으로 출정한다');
  assert(pickSrc.includes('.type-choice[data-type='), '기존 병종 버튼 배선이 없다');
  assert(pickSrc.includes('main-kingdom-btn'),
    '훈련 뒤 국가 선택 화면을 건너뛰는 배선이 없다');
  assert(pickSrc.includes('void ov.offsetWidth'),
    '국가를 바꿀 때 리플로 강제가 없다 — 두 번째 카드가 안 펼쳐진다');
  assert(pickSrc.includes("tut.classList.contains('hidden')"),
    '튜토리얼이 안 뜬 경로에서도 카드가 끼어든다');
  assert(pickSrc.includes("window.removeEventListener('keydown', pickOnKeydown)"),
    '카드 화면을 닫은 뒤에도 전역 키 리스너가 남는다');
  /* 2026-08-24 — 무대 문구는 빈 표를 폴백으로 두고 버튼 상태를 화면에 설명한다. */
  assert(pickSrc.includes('const PICK_STAGE_LINES') && pickSrc.includes('const PICK_TYPE_LINES'),
    '국가 대사·병종 설명을 나중에 등록할 빈 표가 없다');
  assert(pickSrc.includes('PICK_STAGE_LINES[k] ||'),
    '국가 대사가 빈 표일 때 기존 문구로 물러나지 않는다');
  assert(pickSrc.includes('PICK_TYPE_LINES[c.dataset.type]')
      && /if \(line && el\) el\.textContent = line/.test(pickSrc),
    '병종 문구 표가 행동 한 줄만 바꾸지 않는다');
  assert(!pickSrc.includes("split('·')"),
    '상성이 .tc-vs 로 빠졌는데 옛 가운뎃점 곡예가 남아 있다');
  assert(pickSrc.includes("'병종을 고르시오'"),
    '병종 선택 전 출정 버튼의 안내 문구가 없다');
  /* 2026-08-24 — 국가 재선택 손잡이. */
  assert(/function pickBack\(\)[\s\S]{0,400}pickK = null/.test(pickSrc),
    'pickBack 이 고른 나라를 안 지운다 — 같은 나라를 다시 고르면 연출이 안 돈다');
  assert(pickSrc.includes("getElementById('pick-back')"),
    '뒤로 버튼이 배선되지 않았다');
  assert(/e\.key === 'Escape'[\s\S]{0,80}pickBack\(\)/.test(pickSrc),
    'ESC 로 국가 선택을 되돌릴 수 없다');
  const introSrc = readSrc(path.join(__dirname, '..', 'js', 'intro.js'));
  assert(introSrc.includes('pickShow'), '인트로가 카드 화면을 안 부른다');
  assert(introSrc.includes('cards/'), '카드를 미리 받아 두지 않는다');
  const continueSpan = introSrc.slice(introSrc.indexOf('async function introContinue'),
    introSrc.indexOf('\nfunction introClose'));
  assert(!continueSpan.includes('pickShow'),
    '[이어하기]에서도 카드 화면이 뜬다 — 저장된 게임 위를 덮으면 안 된다');
  assert(introSrc.includes('setTimeout(introNewGame'),
    '인트로 방치 자동 진행이 카드 화면을 거치지 않는다');
  const pickHideSpan = pickSrc.slice(pickSrc.indexOf('function pickHide'),
    pickSrc.indexOf('\nfunction pickLaunch'));
  const pickShowSpan = pickSrc.slice(pickSrc.indexOf('function pickShow'));
  assert(pickHideSpan.includes("typeof syncGameBgmPool === 'function'")
      && pickShowSpan.includes("typeof syncGameBgmPool === 'function'"),
    '카드 화면 열기·닫기 중 한쪽이 BGM 화면 전환을 동기화하지 않는다');
}
/* 2026-08-24 — 카드 화면 여백·글씨·병종 소개와 국가 재선택 손잡이. */
assert(indexSource.includes('id="pick-back"'), '국가를 고르면 되돌아갈 버튼이 없다');
assert((indexSource.match(/class="tc-vs">[^<]*강함 · [^<]*약함<\/span>/g) || []).length === 3,
  '병종 상성 세 줄이 「강함 · 약함」 꼴로 안 들어갔다');
assert(!indexSource.includes('쪼아낸다'), '「쪼아낸다」가 남아 있다 — 한국말이 아니다');
/* 2026-08-24 — HUD·지도 라벨은 토큰을 쓰고, 좁은 창 전용 축소값은 검사에서 뺀다. */
function stripMediaBlocks(css) {
  let out = '', i = 0;
  while (i < css.length) {
    const at = css.indexOf('@media', i);
    if (at < 0) { out += css.slice(i); break; }
    out += css.slice(i, at);
    let j = css.indexOf('{', at), depth = 0;
    if (j < 0) break;
    for (; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') { depth--; if (!depth) { j++; break; } }
    }
    i = j;
  }
  return out;
}
assert(/--fs-2xs:\s*clamp\(/.test(styleSource), '지도 라벨용 글씨 토큰이 없다');
{
  const flat = stripMediaBlocks(styleSource);
  assert(flat.includes('#pick-stage'), '미디어쿼리 제거가 본문까지 지웠다');
  const left = flat.match(/font-size:\s*(9|10|11|12|13|14|15|16|17)px/g) || [];
  assert(left.length === 0,
    `HUD·지도 라벨에 생 px 글씨가 ${left.length}줄 남았다 — 큰 화면에서 안 자란다: ${left.slice(0, 5)}`);
}

/* 2026-08-24 — 카드 무대의 국가색·낙관과 선택 카드의 최종 자리를 고정한다. */
assert(styleSource.includes('--stage-c:'), '무대 나라색 변수가 없다');
assert((styleSource.match(/#pick-stage\[data-k="\w+"\]::before\s+\{ content: '[盤狎蠶峙]'; \}/g) || []).length === 4,
  '국가 낙관 네 글자가 모두 배선되지 않았다');
assert(/#pick-stage::after\s*\{[^}]*content: '강남에서\\A한판붙자'/.test(styleSource),
  '붓글씨 자리의 임시 문구가 없다');
assert(!styleSource.includes("url('img/ui/intro/cali_stage.png')")
    || /\/\*[\s\S]*cali_stage\.png[\s\S]*\*\//.test(styleSource),
  '붓글씨 그림이 없는데 대체 규칙이 켜졌다 — 404 가 난다');
assert(styleSource.includes('--stand-dx:'), '고른 카드가 설 자리 변수가 없다');
assert(!/@keyframes pick-flipout[\s\S]{0,400}?rotateY\(90deg\)/.test(styleSource),
  '고른 카드가 아직 90도로 돌아 사라진다');
assert(/@keyframes pick-flipout[\s\S]{0,400}?var\(--stand-dx\)/.test(styleSource),
  '고른 카드가 무대 왼쪽의 계산된 자리로 가지 않는다');
assert(styleSource.includes('#pick-overlay.chosen #pick-fan { z-index: auto; }'),
  '선택 카드의 부모가 낮은 쌓임 맥락에 갇혀 무대 뒤로 숨는다');
assert(styleSource.includes('#pick-overlay.chosen #pick-stage { padding-left:'),
  '무대 본문이 왼쪽에 선 카드를 위한 자리를 비우지 않는다');
assert(styleSource.includes('@keyframes pick-deal'), '부채꼴 연출이 없다');
assert(styleSource.includes('@keyframes pick-unfold'), '무대로 펼쳐지는 연출이 없다');
assert(styleSource.includes("url('img/ui/intro/pick_bg.webp')"), '카드 화면 배경이 없다');
assert(styleSource.includes('cards/ban_f.webp'), '카드 앞면이 안 걸렸다');
assert(styleSource.includes('var(--pick-tuck-y)'),
  '고르지 않은 카드가 고정 퍼센트로 화면 밖에 밀린다');
assert(/\.kc\s*\{[\s\S]{0,220}top:\s*calc\(var\(--pick-anchor\) - var\(--pick-w\) \* \.7\)/.test(styleSource),
  '카드가 반 장 위로 올라가지 않았다');
assert(/--pick-tuck-y:[^;]*var\(--pick-w\) \* \.3/.test(styleSource),
  '카드를 올린 만큼 접히는 자리를 보정하지 않았다');
assert(/--pick-w:\s*clamp\(156px, 16\.4vw, 255px\)/.test(styleSource),
  '카드가 30% 안 커졌다 — 화면 위아래가 빈다');
assert(/--pick-anchor:\s*62%/.test(styleSource),
  '카드와 안내가 공유할 기본 세로 기준점이 없다');
assert(/#pick-hint\s*\{[^}]*top:\s*max\(1\.55em, calc\(var\(--pick-anchor\) - var\(--pick-w\) \* 1\.4[^}]*translate\(-50%, -100%\)/.test(styleSource),
  '국가 선택 안내가 카드 위끝에 안 붙었다');
assert(/#pick-hint\s*\{[^}]*white-space:\s*nowrap/.test(styleSource),
  '큰 국가 선택 안내가 두 줄로 접혀 화면 밖으로 나가거나 카드와 겹친다');
assert(/@keyframes pick-hint-in[\s\S]{0,220}to \{[^}]*translate\(-50%, -100%\)/.test(styleSource),
  '키프레임이 안내문을 제자리로 되돌린다 — 카드 위로 내려앉는다');
assert(/#pick-overlay\.chosen #pick-hint\s*\{[^}]*visibility:\s*hidden/.test(styleSource),
  '국가를 고른 뒤 애니메이션 채움 때문에 선택 안내가 무대 위에 남는다');
/* §1 — 무대 제목이 버튼 줄 폭에 맞는다 */
assert(/#pick-stage-head strong \{[^}]*font-size:\s*clamp\(28px, 6\.6vw, 78px\)/.test(styleSource),
  '무대 제목이 버튼 줄에 비해 작다 — 1280에서 vw, 1920에서 상한이 걸려야 한다');
assert(/#pick-stage-head strong \{[^}]*white-space:\s*nowrap/.test(styleSource),
  '무대 제목이 두 줄로 접히면 폭 계약이 깨진다');
assert(/#pick-stage-head\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/.test(styleSource),
  '무대 머리가 재선택 버튼과 제목을 세로 흐름으로 쌓지 않는다');
assert(/#pick-back\s*\{[^}]*align-self:\s*flex-start/.test(styleSource)
    && !/#pick-back\s*\{[^}]*position:\s*absolute/.test(styleSource),
  '재선택 버튼이 자체 줄의 왼쪽에 있지 않거나 다시 절대 배치됐다');
assert(/@media \(max-height: 700px\)[\s\S]{0,420}--pick-anchor:\s*60%/.test(styleSource),
  '짧은 창에서 카드·안내 공통 기준점을 올리지 않는다');
assert(!/@media \(max-height: 700px\)[\s\S]{0,420}\.kc\s*\{/.test(styleSource),
  '짧은 창에서 카드만 따로 움직여 안내와 간격이 다시 어긋난다');
assert(/\.tc-vs\s*\{[^}]*font-size:\s*var\(--fs-sm\)/.test(styleSource)
    && /\.tc-line\s*\{[^}]*font-size:\s*var\(--fs-md\)/.test(styleSource),
  '병종 버튼의 행동·상성 두 줄이 서로 다른 크기로 안 갈렸다');
assert(!/@media \(max-width: 980px\)[\s\S]{0,180}\.tc-line\s*\{\s*display:\s*none/.test(styleSource),
  '900px 카드 화면에서 행동 문구가 숨는다 — 행동·상성 두 줄 개편이 무너진다');
/* 2026-08-25 — 국가 이름표 크기와 부채 간격을 한 계약으로 지킨다. */
const kcTag = styleSource.slice(styleSource.indexOf('.kc-tag {'), styleSource.indexOf('.kc.chosen'));
assert(/background: url\('img\/ui\/button\/nation_button\.webp'\)/.test(kcTag),
  '국가 이름표가 아직 CSS 명패다');
assert(/width: calc\(var\(--pick-w\) \* \.90\)/.test(kcTag) && /aspect-ratio: 500 \/ 152/.test(kcTag),
  '이름표 폭이 카드 폭의 .90이 아니다');
assert(/padding: calc\(var\(--pick-w\) \* \.90 \* \.012\) 0 0/.test(kcTag),
  '위여백이 없어 글자가 속지 중심보다 위로 뜬다');
assert(/font-size: calc\(var\(--pick-w\) \* \.1131\)/.test(kcTag),
  '확대한 이름표 글자가 카드 폭 비례 크기를 잃었다');
assert(styleSource.includes("--x: calc(var(--pick-w) * -1.368)")
    && styleSource.includes("--x: calc(var(--pick-w) * -.456)")
    && styleSource.includes("--x: calc(var(--pick-w) * .456)")
    && styleSource.includes("--x: calc(var(--pick-w) * 1.368)"),
  '확대한 이름표에 맞춘 국가 카드 부채 간격이 아니다');
assert(/color: #2e2317/.test(kcTag), '크림 속지 위에는 어두운 글자가 필요하다');
assert(!/background: linear-gradient\(180deg, rgba\(24,18,12/.test(kcTag), '옛 CSS 명패 배경이 남아 있다');
assert(styleSource.includes('#pick-overlay.chosen .kc-tag { font-size: calc(var(--pick-w) * .1131); }'),
  '선택 뒤 이름표 글자가 카드 폭 비례 크기를 잃었다');
assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'button', 'nation_button.webp')),
  '명패 그림 파일이 없다');
assert(styleSource.includes('0 0 0 2px rgba(255,214,120,.85)'),
  '카드 외곽의 금빛 테가 없다');
assert(/#pick-overlay\s*\{[^}]*z-index:\s*1800/.test(styleSource),
  '카드 화면이 튜토리얼·인트로 위에 없다');
[
  'pick_bg.webp',
  'cards/ban.webp', 'cards/ap.webp', 'cards/jam.webp', 'cards/dae.webp',
  'cards/ban_f.webp', 'cards/ap_f.webp', 'cards/jam_f.webp', 'cards/dae_f.webp',
].forEach(rel => assert(fs.existsSync(path.join(__dirname, '..', 'img', 'ui', 'intro', rel)),
  `카드 화면 자산이 없다: img/ui/intro/${rel}`));
assert(audioSource.includes('bgm_intro_fanfare.mp3') && audioSource.includes('bgm_intro_march.mp3'),
  '인트로 BGM 두 곡이 배선되지 않았다');
assert(/function\s+introBgmPath/.test(audioSource)
    && /function\s+forcedBgmPath\(\)\s*\{\s*const intro = introBgmPath\(\)/.test(audioSource),
  '강제 BGM 선택기가 인트로·카드 화면을 먼저 보지 않는다');
assert(/function\s+startGameBgmIfReady\(\)[\s\S]{0,180}if \(introBgmPath\(\)\)/.test(audioSource),
  'HUD가 숨은 인트로에서 첫 사용자 입력으로 BGM을 시작하지 못한다');
assert(indexSource.includes('style.css?v=20260826-goldbox3x')
    && indexSource.includes('js/audio.js?v=20260826-hitfeel1')
    && indexSource.includes('js/intro.js?v=20260825-mobmeme1')
    && indexSource.includes('js/pick.js?v=20260824-pickback1'),
  '인트로 UI·BGM 네 파일의 캐시 표식이 함께 갱신되지 않았다');

assert.strictEqual(pendingSheetFailure, null, pendingSheetFailure || '병사 스킬 시트 규격 정상');

console.log('tutorial_flow: core + 36 generated icon assertions passed');
