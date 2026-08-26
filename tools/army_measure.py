#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""병사 시트 몸높이 실측 — **발끝부터 머리까지**를 잰다 (창끝·이펙트는 빼고).

왜 만드나 (2026-08-24 사용자 지시)
---------------------------------
i2v 로 뽑은 시트는 칸 안에 '내용 전체'를 맞춰 넣는다. 그래서 창을 머리 위로 세운
스킬 칸에서는 **창끝까지가 높이**로 잡혀 사람이 그만큼 작게 그려진다. 화면 배율은
`--sheet-h`(칸 높이) 하나로 고정이라 CSS 로는 못 잡는다 — 그림 자체가 작다.

지금까지 근거로 쓰던 "내용 높이 185~189/270"(style.css 73~80줄)은 **알파 바운딩박스**라
창끝을 포함한다. 그래서 이 도구는 두 값을 따로 낸다:

    bbox  = 알파 전체 높이 (옛 값 · 창끝·이펙트 포함)
    body  = 발끝~머리 (열림 연산으로 창대·화살·이펙트를 걷어낸 뒤의 몸통 덩어리)

무엇을 어떻게 재나
------------------
1. 알파 > 24 로 마스크(align.py 와 같은 문턱).
2. 칸을 FRAMES 표대로 자른다. ⚠ 칸 수는 style.css 의 steps(N) 이 정본이다.
3. **열림(opening)** — 반지름 r 로 침식했다가 다시 팽창시키면 2r 보다 가는 것(창대·
   화살·검광 꼬리)은 사라지고 몸통·머리·말은 남는다. r 은 그 칸 인물 크기에 비례해
   2단계로 정한다(작게 그려진 스킬 칸에서 r 이 너무 크면 머리까지 깎인다).
4. 남은 덩어리 중 **가장 큰 것**을 몸으로 본다(_pick 주석 참조 — '바닥에 선 것' 기준은
   기병 말 다리가 끊기면 오판해서 버렸다). 이펙트 덩어리는 창대가 끊긴 순간 몸과
   분리되어 면적에서 밀리므로 여기서 걸러지고, 몸에 붙은 채 남으면 ok=False 로 표시된다.
5. 화면 크기 = body × (표시높이 / 시트높이). 표시높이는 style.css 상수다.

  실행:
    python tools/army_measure.py                    # 네 나라 전부
    python tools/army_measure.py ap                 # 압구정만
    python tools/army_measure.py ap --overlay DIR   # 잰 자리에 선을 그어 눈으로 확인
    python tools/army_measure.py ap --json OUT.json
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

sys.stdout.reconfigure(encoding='utf-8')       # 이 PC 콘솔은 cp949 라 한글이 깨진다

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALPHA_TH = 24                                  # align.py 와 같은 값

KINGDOMS = ('ban', 'jam', 'ap', 'dae')
CLASSES = ('footman', 'archer', 'spearman')
KO = {'ban': '반포', 'jam': '잠실', 'ap': '압구정', 'dae': '대치',
      'footman': '보병', 'archer': '궁병', 'spearman': '창병'}

# ── 칸 수 — style.css 의 steps(N) 이 정본이다 ────────────────────────────────
FRAMES = {
    'walking': 8, 'cav_walking': 8,
    'atk': 4, 'cav_atk': 4, 'cav_sk1': 6,
    ('sk1', 'footman'): 6, ('sk1', 'spearman'): 6, ('sk1', 'archer'): 4,
    ('sk2', 'footman'): 6, ('sk2', 'spearman'): 8, ('sk2', 'archer'): 8,
    ('sk3', 'footman'): 6, ('sk3', 'spearman'): 8, ('sk3', 'archer'): 8,
    ('sk4', 'footman'): 6, ('sk4', 'spearman'): 8, ('sk4', 'archer'): 8,
}

# ── 화면 표시 높이(px) — style.css 상수. 시트 높이로 나눈 것이 표시 배율이다 ──
SHEET_H = 71.55        # --sheet-h  (보병·창병·궁병 걷기/스킬)
CAV_H = 93.02          # --cav-h    (기병 전부)
DISPLAY_H = {          # 나라·병종별 예외 (--arc-atk-h · --spr-atk-h)
    ('jam', 'archer', 'atk'): 64.0,
    ('ap', 'archer', 'atk'): 52.0,
    ('dae', 'archer', 'atk'): 52.0,
    ('dae', 'spearman', 'atk'): 52.0,
    # 반포 궁병 공격은 --arc-atk-h: var(--sheet-h) 라 기본값을 쓴다.
}


def frames_of(motion, cls):
    return FRAMES.get((motion, cls)) or FRAMES[motion]


def display_h(kd, cls, motion):
    if motion.startswith('cav_'):
        return CAV_H
    return DISPLAY_H.get((kd, cls, motion), SHEET_H)


def _disk(r):
    y, x = np.ogrid[-r:r + 1, -r:r + 1]
    return (x * x + y * y) <= r * r


def _pick(mask):
    """열림 뒤 남은 덩어리 중 **가장 큰 것**을 몸으로 본다.

    ⚠ 옛 판은 '바닥에 닿은 것' 만 후보로 뒀는데, 기병은 반지름이 커지면 말 다리가
    먼저 끊겨 발굽 조각이 바닥 기준이 되고 몸통이 통째로 후보에서 빠졌다
    (2026-08-24 실측: 압구정 보병 기병걷기 6·7칸이 22px 로 잡혔다). 면적이 더 안전하다."""
    lab, n = ndimage.label(mask)
    if n == 0:
        return None
    areas = ndimage.sum(mask, lab, range(1, n + 1))
    return lab == (int(np.argmax(areas)) + 1)


def body_blob(cell):
    """칸 하나에서 **몸통 덩어리**만 남긴다 (창대·화살·검광 제거).

    2단계로 반지름을 정한다 — 1차는 알파 전체 높이로 대충, 2차는 1차 결과(=사람 크기)로.
    스킬 칸의 사람은 걷기 칸보다 작게 그려져 있어서 한 값으로는 둘 다 못 잡는다.
    ⚠ 실측 근거(2026-08-24 · 압구정 창병 평타 4칸): 창대가 r=4 까지 붙어 있다가 r=5 에서
      끊긴다. 그래서 하한을 3 이 아니라 **비율 0.04** 로 두고 상한만 8 로 묶는다."""
    if not cell.any():
        return None
    ys, _ = np.nonzero(cell)
    h_ref = int(ys.max() - ys.min() + 1)
    blob = None
    for _ in range(2):
        r = int(min(8, max(3, round(h_ref * 0.04))))
        got = _pick(ndimage.binary_opening(cell, structure=_disk(r)))
        if got is None:
            return blob
        blob = got
        bys, _ = np.nonzero(blob)
        h_ref = int(bys.max() - bys.min() + 1)
    return blob


def head_w(blob, head, body):
    """머리 폭 — 머리 꼭대기에서 몸높이의 20% 안에서, **정수리 열을 품은** 가로 구간의 최대.

    왜 재나: 발끝~머리는 웅크리면 그냥 줄어든다. 그래서 그 값만으로는 '작게 그려진 것'과
    '무릎을 굽힌 것'을 못 가른다. 머리 크기는 자세로 안 변하므로 **자세와 무관한 크기 자**다.
    ⚠ 보조 지표다 — 어깨에 멘 화살통·투구 깃털이 머리와 한 덩어리로 이어지면 부풀어 보인다."""
    top = np.flatnonzero(blob[head])
    if not len(top):
        return 0
    cx = int(np.median(top))
    best = 0
    for y in range(head, min(head + max(4, int(body * 0.20)), blob.shape[0])):
        row = blob[y]
        if not row[cx]:
            continue
        a = cx
        while a > 0 and row[a - 1]:
            a -= 1
        b = cx
        while b + 1 < len(row) and row[b + 1]:
            b += 1
        best = max(best, b - a + 1)
    return int(best)


def measure_sheet(path, cls, motion, cav=False):
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    n = frames_of(motion, cls)
    # ⚠ 칸 폭이 정수가 아닌 시트가 실제로 있다 — 잠실 창병 sk1 은 5289x350 이라 6칸이
    #   881.5px 다(규격은 4080x270 = 680). 딱 나누어떨어지길 기다리면 그 시트만 영영 못 잰다.
    #   경계를 반올림해 자르고, 규격 밖이라는 사실은 odd 로 표시해 위로 올린다.
    cwf = w / n
    cw = int(round(cwf))
    a = np.asarray(im)[:, :, 3] > ALPHA_TH
    rows = []
    for i in range(n):
        x0, x1 = int(round(i * cwf)), int(round((i + 1) * cwf))
        cell = a[:, x0:x1]
        if not cell.any():
            rows.append(None)
            continue
        ys, xs = np.nonzero(cell)
        bbox = dict(top=int(ys.min()), bot=int(ys.max()),
                    left=int(xs.min()), right=int(xs.max()))
        blob = body_blob(cell)
        if blob is None:
            rows.append(dict(bbox=bbox, body=None))
            continue
        bys, bxs = np.nonzero(blob)
        head, foot = int(bys.min()), int(bys.max())
        body = foot - head + 1
        bw = int(bxs.max() - bxs.min() + 1)
        # ── 믿을 수 있는 칸인가 ──────────────────────────────────────────────
        # 이펙트가 사람보다 크고 사람에 **붙어 있으면** 열림으로 못 뗀다(보병 sk2 불꽃).
        # 그때 나타나는 표시 둘: 알파가 칸 천장에 닿는다 · 덩어리가 사람보다 넓적하다.
        ok = bbox['top'] > 0 and (bw / max(1, body)) <= (1.8 if cav else 1.10)
        rows.append(dict(
            bbox=bbox, bbox_h=int(bbox['bot'] - bbox['top'] + 1),
            head=head, foot=foot, body=body, w=bw, ok=bool(ok),
            bx=[int(bxs.min()), int(bxs.max())],
            head_w=head_w(blob, head, body),
        ))
    return dict(path=os.path.relpath(path, ROOT).replace(os.sep, '/'),
                w=w, h=h, cells=n, cell_w=cw, frames=rows,
                odd=bool(w % n) or h not in (200, 270, 351))


def overlay(path, res, out_png):
    """머리(초록)·발끝(파랑)·알파 꼭대기(빨강)를 그어 눈으로 검산한다."""
    im = Image.open(path).convert('RGBA')
    bg = Image.new('RGBA', im.size, (24, 24, 32, 255))
    bg.alpha_composite(im)
    d = ImageDraw.Draw(bg)
    cwf = res['w'] / res['cells']
    for i, f in enumerate(res['frames']):
        x0, x1 = int(round(i * cwf)), int(round((i + 1) * cwf)) - 1
        d.rectangle([x0, 0, x1, res['h'] - 1], outline=(70, 70, 90, 255))
        if not f or not f.get('body'):
            continue
        d.line([x0, f['head'], x1, f['head']], fill=(90, 230, 90, 255), width=2)
        d.line([x0, f['foot'], x1, f['foot']], fill=(90, 170, 255, 255), width=2)
        d.line([x0, f['bbox']['top'], x1, f['bbox']['top']], fill=(235, 80, 80, 255))
        d.text((x0 + 5, 5), '%d%s' % (f['body'], '' if f.get('ok') else ' ?'),
               fill=(255, 255, 255, 255) if f.get('ok') else (255, 160, 60, 255))
    bg.convert('RGB').save(out_png)


def motion_of(fn, kd, cls):
    """ap_spearman_cav_sk1_sheet_A.png -> cav_sk1"""
    stem = fn[:-len('.png')][len('%s_%s_' % (kd, cls)):]
    for suf in ('_sheet_A', '_sheet_B'):
        if stem.endswith(suf):
            return stem[:-len(suf)]
    return stem


_ORDER = ['walking_sheet_A', 'walking_sheet_B', 'atk_sheet_A', 'atk_sheet_B',
          'sk1', 'sk2', 'sk3', 'sk4', 'cav_walking', 'cav_atk', 'cav_sk1']


def order_key(fn):
    for i, k in enumerate(_ORDER):
        if k in fn:
            return (i, fn)
    return (99, fn)


BAR = '=' * 104
COLS = ('    %-13s %-10s %2s %6s %6s %6s %7s %8s %8s  %s'
        % ('동작', '시트', '칸', '몸px', '머리폭', '발끝y', '화면px', '몸 기준比', '머리 기준比', '칸별 몸높이(?=이펙트에 가려 못 믿음)'))


def _med(vals):
    return float(np.median(vals)) if vals else None


def main():
    args = sys.argv[1:]
    kds = [a for a in args if a in KINGDOMS] or list(KINGDOMS)
    ov = args[args.index('--overlay') + 1] if '--overlay' in args else None
    js = args[args.index('--json') + 1] if '--json' in args else None
    if ov:
        os.makedirs(ov, exist_ok=True)

    all_res = []
    for kd in kds:
        print('\n' + BAR)
        print('  %s (%s)   화면px = 발끝~머리 × (표시높이 ÷ 시트높이)   기준 = 그 병종의 걷기 시트'
              % (KO[kd], kd))
        print(BAR)
        for cls in CLASSES:
            d = os.path.join(ROOT, 'img', 'sheet', 'army', kd, cls)
            if not os.path.isdir(d):
                continue
            print('\n  [%s]' % KO[cls])
            print(COLS)
            base = {'foot': None, 'cav': None}       # 걷기 기준 (화면px, 머리폭)
            for fn in sorted(os.listdir(d), key=order_key):
                if not fn.endswith('.png'):
                    continue
                motion = motion_of(fn, kd, cls)
                cav = motion.startswith('cav_')
                try:
                    res = measure_sheet(os.path.join(d, fn), cls, motion, cav)
                except (KeyError, ValueError) as e:
                    print('    %-13s 건너뜀 (%s)' % (motion, e))
                    continue
                res.update(kingdom=kd, cls=cls, motion=motion, file=fn)
                good = [f for f in res['frames'] if f and f.get('body')]
                if not good:
                    continue
                trust = [f for f in good if f['ok']] or good
                med = _med([f['body'] for f in trust])
                hw = _med([f['head_w'] for f in trust])
                foot = _med([f['foot'] for f in trust])
                dh = display_h(kd, cls, motion)
                scale = dh / res['h']
                res.update(body_med=med, head_med=hw, foot_med=foot,
                           scale=scale, screen=med * scale, display_h=dh,
                           trusted=len(trust), of=len(good))
                grp = 'cav' if cav else 'foot'
                if motion in ('walking', 'cav_walking') and base[grp] is None:
                    base[grp] = (res['screen'], hw * scale)
                r_body = r_head = ''
                if base[grp]:
                    res['vs_walk'] = res['screen'] / base[grp][0]
                    res['vs_walk_head'] = (hw * scale) / base[grp][1]
                    r_body = '%+.0f%%' % ((res['vs_walk'] - 1) * 100)
                    r_head = '%+.0f%%' % ((res['vs_walk_head'] - 1) * 100)
                print('    %-13s %4dx%-5d %2d %6.0f %6.0f %6.0f %7.1f %8s %8s  %s' % (
                    motion, res['w'], res['h'], res['cells'], med, hw, foot,
                    res['screen'], r_body, r_head,
                    ' '.join(('%3d' % f['body'] if f['ok'] else '%3d?' % f['body'])
                             if f and f.get('body') else '  -' for f in res['frames'])))
                all_res.append(res)
                if ov:
                    overlay(os.path.join(d, fn), res,
                            os.path.join(ov, '%s_%s_%s.png' % (kd, cls, motion)))
    # ── 요약 — 걷기 기준에서 많이 벗어난 순서 ─────────────────────────────────
    off = [r for r in all_res if r.get('vs_walk') and abs(r['vs_walk'] - 1) >= 0.05]
    off.sort(key=lambda r: r['vs_walk'])
    if off:
        print('\n' + BAR)
        print('  요약 — 걷기 기준에서 5% 이상 벗어난 시트 (작은 순). 음수 = 사람이 더 작게 그려졌다.')
        print(BAR)
        print('    %-6s %-6s %-13s %8s %8s %9s %s'
              % ('나라', '병종', '동작', '몸 기준比', '머리 기준比', '화면px', '고치려면 필요한 배수'))
        for r in off:
            print('    %-6s %-6s %-13s %8s %8s %9.1f   ×%.3f  (%d/%d칸 신뢰)'
                  % (KO[r['kingdom']], KO[r['cls']], r['motion'],
                     '%+.0f%%' % ((r['vs_walk'] - 1) * 100),
                     '%+.0f%%' % ((r['vs_walk_head'] - 1) * 100) if r.get('vs_walk_head') else '',
                     r['screen'], 1 / r['vs_walk'], r['trusted'], r['of']))

    if js:
        with open(js, 'w', encoding='utf-8') as fp:
            json.dump(all_res, fp, ensure_ascii=False, indent=1)
        print('\n→ %s' % js)


if __name__ == '__main__':
    main()
