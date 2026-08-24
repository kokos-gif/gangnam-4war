#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""기병 공격 시트 재배치 — 한 칸 442 → 1360 (3종 × 4국 = 12장).

왜 넓히나 (2026-08-19 실측):
  1. 지금도 이미 잘리는 곳이 있다. ap_archer 칸2 내용이 958~1378 인데 칸2 경계는 884~1325 다.
     게임에서 3번 칸일 때 화살 광선이 잘리고 4번 칸 왼쪽에 붉은 줄이 남는다.
  2. 스킬 이펙트를 얹을 자리가 없다. 나머지 11장은 앞 여유가 87~151px 뿐이다.

왜 하필 1360 인가 — 보병 스킬칸 850 을 그대로 쓰면 안 된다:
     말은 폭이 260px 라 850 칸에서도 앞 여유가 500px 밖에 안 나온다.
     그런데 보병 스킬 중 가장 큰 ap_footman_sk2 는 앞 679px 를 **칸 끝까지 전부** 쓴다.
     즉 보병 이펙트를 그대로 얹어도 179px 모자란다.
     1360 이면 뒤 89 + 말 260 + 앞 1012 로, 보병 최대치의 1.5배 여유가 된다.

⚠ 앵커 0.20(지침7·8 의 보병 계약)을 기병에 그대로 쓰면 안 된다.
   기병 말굽 앵커 실측은 0.48~0.56, 즉 **칸 한가운데**다. 0.20(=170px)에 맞추면 말 꼬리가
   칸 왼쪽으로 튀어나간다. 그래서 **말 자리는 한 픽셀도 안 건드리고 넓힌 만큼 전부 앞에** 준다.

⚠ **칸을 잘라 옮기지 않고 덩어리(blob)를 옮긴다.** 칸 경계로 자르면 위 1번의 광선 꼬리가
   다음 칸 몫으로 잘려 나가 버그가 그대로 보존된다. 덩어리마다 '시작 x 가 속한 칸'을 주인으로
   삼아 통째로 옮겨야 광선이 제 칸으로 돌아온다.

⛔ 저장소에 바로 쓰지 않는다. C:/game/temp 에 만들고 칸을 세로로 쌓아 눈으로 본 뒤 복사한다.

  실행:  python tools/cav_atk_wide.py [출력폴더]      (칸 폭은 환경변수 CAV_CELL, 기본 1360)
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.stdout.reconfigure(encoding='utf-8')       # 이 PC 콘솔은 cp949 라 한글·기호가 깨진다

# 2026-08-24 — 병사 시트를 병종 하위폴더로 옮겨 재생성 도구도 같은 정본 경로를 읽는다.
SRC = 'img/sheet/army/{k}/{cls}/{k}_{cls}_cav_atk_sheet_A.png'
KINGDOMS = ('ban', 'jam', 'ap', 'dae')
CLASSES = ('footman', 'archer', 'spearman')
FRAMES = 4
OLD_CELL = 442
NEW_CELL = int(os.environ.get('CAV_CELL', 1360))
ALPHA_MIN = 8                                  # 이보다 옅으면 '없음'(안티에일리어싱 꼬리)

OUT = sys.argv[1] if len(sys.argv) > 1 else 'C:/game/temp/기병_%d' % NEW_CELL


def blobs(alpha):
    """가로로 이어진 내용 덩어리 [(x0, x1), ...]."""
    cols = alpha.max(axis=0) > ALPHA_MIN
    runs, s = [], None
    for x, on in enumerate(cols):
        if on and s is None:
            s = x
        elif not on and s is not None:
            runs.append((s, x - 1))
            s = None
    if s is not None:
        runs.append((s, len(cols) - 1))
    return runs


def relay(path):
    im = Image.open(path).convert('RGBA')
    W, H = im.size
    if W != OLD_CELL * FRAMES:
        return None, '폭 %d — %d×%d 가 아니다' % (W, OLD_CELL, FRAMES)
    a = np.array(im)[:, :, 3]

    owned = {i: [] for i in range(FRAMES)}
    for x0, x1 in blobs(a):
        own = min(x0 // OLD_CELL, FRAMES - 1)
        if x1 >= (own + 2) * OLD_CELL:
            return None, '덩어리 %d~%d 이 칸 %d 부터 두 칸 넘게 걸친다 — 손으로 갈라야 한다' % (x0, x1, own)
        owned[own].append((x0, x1))

    out = Image.new('RGBA', (NEW_CELL * FRAMES, H), (0, 0, 0, 0))
    info = []
    for i in range(FRAMES):
        for x0, x1 in owned[i]:
            within = x0 - i * OLD_CELL                      # 칸 안 위치는 그대로 보존
            nx = i * NEW_CELL + within
            if nx + (x1 - x0) >= (i + 1) * NEW_CELL:
                return None, '칸 %d 덩어리가 넓힌 칸(%d)에도 안 들어간다' % (i, NEW_CELL)
            out.paste(im.crop((x0, 0, x1 + 1, H)), (nx, 0))
            info.append((i, within, within + (x1 - x0)))
    return out, info


def stack_preview(img, path):
    """칸을 세로로 쌓고 경계·중앙선을 긋는다 — 사람이 눈으로 확인하는 용도."""
    W, H = img.size
    n = W // NEW_CELL
    pv = Image.new('RGBA', (NEW_CELL, H * n), (26, 26, 30, 255))
    for i in range(n):
        pv.alpha_composite(img.crop((i * NEW_CELL, 0, (i + 1) * NEW_CELL, H)), (0, i * H))
    d = ImageDraw.Draw(pv)
    for i in range(n):
        d.line([(0, i * H), (NEW_CELL, i * H)], fill=(255, 90, 200, 255), width=3)
        d.text((8, i * H + 8), str(i), fill=(255, 255, 255, 255))
    d.line([(NEW_CELL // 2, 0), (NEW_CELL // 2, H * n)], fill=(120, 200, 255, 110), width=1)
    pv.save(path)


def main():
    print('칸 %d -> %d · 시트 %d -> %d (가로)' % (OLD_CELL, NEW_CELL,
                                                  OLD_CELL * FRAMES, NEW_CELL * FRAMES))
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(os.path.join(OUT, '_미리보기'), exist_ok=True)
    ok = skip = 0
    for k in KINGDOMS:
        for cls in CLASSES:
            p = SRC.format(k=k, cls=cls)
            if not os.path.exists(p):
                print('  없음 %s' % p)
                continue
            img, info = relay(p)
            name = os.path.basename(p)
            if img is None:
                print('  보류 %-34s %s' % (name, info))
                skip += 1
                continue
            img.save(os.path.join(OUT, name))
            stack_preview(img, os.path.join(OUT, '_미리보기', name))
            fwd = min(NEW_CELL - 1 - e for _, _, e in info)
            print('  OK   %-34s 덩어리 %d개 · 앞 여유 최소 %dpx' % (name, len(info), fwd))
            ok += 1
    print('\n%d장 재배치 · %d장 보류 -> %s' % (ok, skip, OUT))


if __name__ == '__main__':
    main()
