# -*- coding: utf-8 -*-
"""게임이 실제로 읽는 건물 그림만 작업용 폴더에 모은다.

원본은 옮기거나 수정하지 않고 복사만 한다. 잘라낸 시트 조각은 되넣지 않는다.

사용법
  python tools/collect_bld.py
  python tools/collect_bld.py --install
"""
import os
import shutil
import sys

from PIL import Image

# 2026-08-24 — Windows CP949 콘솔에서도 상태 기호와 곱하기 표시를 출력한다.
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'img', 'png', 'bld')

KINDS = ['castle', 'depot', 'trade', 'clinic', 'training', 'station', 'stable', 'academy', 'armory']
DIRS = ['ban', 'ap', 'jam', 'dae']

# 2026-08-24 — 모은 이름과 게임 원본을 1:1로 유지해 안전하게 되넣는다.
PAIRS = {}
for directory in DIRS:
    for kind in KINDS:
        PAIRS[f'{directory}_{kind}.png'] = f'img/bld/{directory}/{kind}.png'
PAIRS['etc_wood_fort.png'] = 'img/bld/etc_bld/wood_fort.png'
PAIRS['etc_bandit_fort.png'] = 'img/bld/etc_bld/bandit_fort.png'
PAIRS['png_local_market.png'] = 'img/png/local_market.png'
PAIRS['png_naru.png'] = 'img/png/naru.png'

# 2026-08-24 — 좌표는 실제 CSS 스프라이트 경계와 짐마차 3×3 시트의 첫 칸이다.
CUTS = [
    ('cut_boat_castle.png', 'img/png/Boat_Bcasl-900.png', (323, 40, 590, 273)),
    ('cut_boat_ferry.png', 'img/png/Boat_Bcasl-900.png', (31, 56, 284, 255)),
    ('cut_sheet_caravan.png', 'img/png/item_sta_runway.png', (0, 0, 300, 300)),
]


def collect():
    os.makedirs(OUT, exist_ok=True)
    copied = 0
    for name, rel in sorted(PAIRS.items()):
        src = os.path.join(ROOT, rel)
        if not os.path.exists(src):
            print(f'  ✗ 원본 없음: {rel}')
            continue
        shutil.copy2(src, os.path.join(OUT, name))
        copied += 1
    for name, rel, box in CUTS:
        src = os.path.join(ROOT, rel)
        if not os.path.exists(src):
            print(f'  ✗ 원본 없음: {rel}')
            continue
        with Image.open(src) as source:
            cropped = source.convert('RGBA').crop(box)
            cropped.save(os.path.join(OUT, name))
            copied += 1
            print(f'  ✂ {name}  {cropped.size[0]}×{cropped.size[1]}  ← {rel} {box}')
    print(f'\n✓ {copied}장 → img/png/bld/   (원본은 그대로다)')


def image_size(path):
    with Image.open(path) as image:
        return image.size


def install():
    installed = 0
    skipped = 0
    for name in sorted(os.listdir(OUT)):
        if not name.lower().endswith('.png'):
            continue
        if name.startswith('cut_'):
            print(f'  ⛔ {name} — 뭉친 시트에서 잘라낸 것은 되넣지 않는다')
            skipped += 1
            continue
        rel = PAIRS.get(name)
        if not rel:
            print(f'  ? {name} — 원본 짝을 모르는 파일. 건너뛴다')
            skipped += 1
            continue
        source = os.path.join(OUT, name)
        original = os.path.join(ROOT, rel)
        width, height = image_size(source)
        original_width, original_height = image_size(original)
        if (width, height) != (original_width, original_height):
            print(
                f'  ✗ {name} — {width}×{height} 인데 원본은 '
                f'{original_width}×{original_height} 다. 크기를 바꾸면 건물이 찌그러진다'
            )
            skipped += 1
            continue
        shutil.copy2(source, original)
        installed += 1
        print(f'  → {rel}')
    print(f'\n✓ 되넣기 {installed}장 · 건너뜀 {skipped}장')


if __name__ == '__main__':
    (install if '--install' in sys.argv[1:] else collect)()
