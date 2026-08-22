/* 도로 라우팅의 네트워크 폴백·4자리 캐시·500건 상한을 실제 비동기로 검증한다. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
/* 작업 폴더 줄바꿈은 PC 마다 다르다(.gitattributes — 저장소만 LF 보장).
 * `\n` 리터럴 단언이 CRLF 체크아웃에서 깨지지 않게 읽을 때 접는다. */
const readSrc = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const vm = require('vm');

const utilSource = readSrc(path.join(__dirname, '..', 'js', 'util.js'));

function loadRouting(fetchImpl, clampMoveBeforeHan = (_from, to) => to.slice()) {
  const context = { fetch: fetchImpl, clampMoveBeforeHan, AbortSignal, setTimeout, clearTimeout, console };
  context.window = context; context.globalThis = context;
  return vm.runInNewContext(`${utilSource}\n;({ fetchRoute, fetchRouteRaw, routeCacheKey, routeFallback, routeCache })`, context);
}

(async () => {
  let requests = 0;
  const success = loadRouting(async () => {
    requests++;
    return { json: async () => ({ routes: [{ geometry: { coordinates: [[127.01, 37.5], [127.02, 37.51]] }, distance: 1234 }] }) };
  });
  const from = [127.12341, 37.50121], to = [127.23451, 37.51231];
  const first = await success.fetchRoute(from, to);
  first.coords[0][0] = 0; // 반환값을 고쳐도 캐시 정본이 오염되지 않아야 한다.
  const cached = await success.fetchRoute([127.12344, 37.50124], [127.23454, 37.51234]);
  assert.strictEqual(requests, 1, '소수 4자리 동일 경로가 네트워크를 다시 요청했다');
  assert.notStrictEqual(cached.coords[0][0], 0, '호출자가 경로 캐시 정본을 변형했다');

  let failures = 0;
  const safeDest = [126.99, 37.55];
  const offline = loadRouting(async () => { failures++; throw new Error('offline'); }, () => safeDest.slice());
  const fallback = await offline.fetchRoute([127, 37.5], [127, 37.55]);
  assert.strictEqual(failures, 2, '보행·차량 서버 폴백 순서가 달라졌다');
  assert.deepStrictEqual(Array.from(fallback.coords[1]), safeDest, '오프라인 직선 폴백이 한강 clamp를 거치지 않았다');
  assert.strictEqual(fallback.fallback, true, '직선 폴백 표식이 유실됐다');
  await offline.fetchRoute([127, 37.5], [127, 37.55]);
  assert.strictEqual(failures, 4, '일시 폴백이 캐시되어 동일 경로를 다시 요청하지 않았다');
  assert.strictEqual(offline.routeCache.size, 0, '직선 폴백이 경로 캐시에 남았다');

  let bulkRequests = 0;
  const capped = loadRouting(async () => {
    bulkRequests++;
    return { json: async () => ({ routes: [{ geometry: { coordinates: [[127, 37.5], [127.001, 37.501]] }, distance: 100 }] }) };
  });
  const oldestKey = capped.routeCacheKey([126, 37], [126.01, 37.01]);
  for (let i = 0; i <= 500; i++) {
    await capped.fetchRoute([126 + i * 0.001, 37], [126.01 + i * 0.001, 37.01]);
  }
  assert.strictEqual(bulkRequests, 501);
  assert.strictEqual(capped.routeCache.size, 500, '경로 캐시가 500건 상한을 넘었다');
  assert(!capped.routeCache.has(oldestKey), '가장 오래된 경로가 캐시 상한에서 제거되지 않았다');

  console.log('route_routing: cache hit · clamp fallback · 500-entry eviction passed');
})().catch(err => { console.error(err); process.exitCode = 1; });
