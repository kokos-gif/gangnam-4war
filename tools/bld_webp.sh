#!/usr/bin/env bash
# 진영 건물 그림을 webp 로 갈아 끼운다 — 지침 0825-02 §2 의 대본.
#
# 왜: 반포·잠실·압구정 건물 27장이 부모판 깃발(고·백·신)을 달고 있었다.
#     깃발 글자는 코드가 아니라 PNG 안에 그려져 있어서 그림을 갈아야만 고쳐진다.
#     대치 9장은 새 그림이 없지만 깃발이 이미 맞고, 확장자만 맞추면 코드가 한 줄로 끝난다.
#
# 쓰기:  bash tools/bld_webp.sh --check   # 아무것도 안 고치고 계획만 찍는다
#        bash tools/bld_webp.sh           # 실제로 변환하고 옛 png 를 git rm 한다
#
# ⚠ 사람이 돌리는 대본이다. 에이전트가 실행할 일이 아니다(0824-10 §3).

set -euo pipefail
cd "$(dirname "$0")/.."

SRC=img/png/bld/bld            # 새 그림 24장이 이름 없이 들어와 있는 자리
DST=img/bld                    # 게임이 실제로 읽는 자리
Q=88                           # 0824-10 §3 실측: q88 = 51KB (옛 300px png 122KB 보다 가볍다)

CHECK=0
[ "${1:-}" = "--check" ] && CHECK=1

# 0824-10 §1 대응표 — 새 파일 앞 8자 → 진영/종류. 눈으로 24칸 전부 대조한 표다.
MAP="
427d2ef8 ban armory
bac5cc88 ban castle
f850cb00 ban clinic
76458a52 ban depot
9e3f5a37 ban stable
1d59b15f ban station
ded827e3 ban trade
c228b2c1 ban training
a12d07b4 jam armory
a185c8c2 jam castle
d1acfeb4 jam clinic
089bf9a7 jam depot
cd6a61c6 jam stable
7c3a2ed7 jam station
d4780e9e jam trade
3e7bedee jam training
7d913689 ap  armory
8aee4d9b ap  castle
4e899c90 ap  clinic
7fc856ab ap  depot
b0b1b477 ap  stable
e65c1fa7 ap  station
6a13456a ap  trade
4e3fda50 ap  training
"

# 학당은 그 진영의 훈련장 그림을 돌려 쓴다 — 2026-08-25 사용자 결정(0825-02 §1 (나)).
# 세 진영 다 옛 그림에서도 학당 == 훈련장 같은 파일이었으므로 잃는 그림이 없다.
# ⛔ 대치는 진짜 학당 그림이 따로 있고 깃발도 맞다 — 여기 넣지 말 것.
ACADEMY="ban c228b2c1
jam 3e7bedee
ap  4e3fda50"

conv() { # conv <원본png> <대상webp>
  if [ "$CHECK" = 1 ]; then printf '  %-46s → %s\n' "$(basename "$1" | cut -c1-13)…" "$2"; return; fi
  # ⚠ -nostdin 과 </dev/null 을 둘 다 준다. 없으면 ffmpeg 가 아래 while 루프의
  #   here-string 을 먹어 다음 줄이 잘린다 — 실제로 겪었다(bac5cc88 → c5cc88 로 잘려
  #   「원본이 없다」로 죽었다). --check 는 ffmpeg 를 안 불러서 이걸 못 잡는다.
  ffmpeg -nostdin -y -loglevel error -i "$1" \
    -c:v libwebp -lossless 0 -quality "$Q" -compression_level 6 "$2" </dev/null
}

find_src() { # 앞 8자로 원본 한 장을 찾는다. 0장이거나 2장 이상이면 멈춘다.
  local hits; hits=$(ls "$SRC"/exec-"$1"-*.png 2>/dev/null || true)
  [ -z "$hits" ] && { echo "❌ 원본이 없다: exec-$1-*.png" >&2; exit 1; }
  [ "$(echo "$hits" | wc -l)" -ne 1 ] && { echo "❌ exec-$1 이 여러 장이다" >&2; exit 1; }
  echo "$hits"
}

echo "▶ 1/4  새 그림 24장 (600px · 깃발 반·잠·압)"
while read -r h k n; do
  [ -z "$h" ] && continue
  conv "$(find_src "$h")" "$DST/$k/$n.webp"
done <<< "$MAP"

echo "▶ 2/4  학당 3장 (= 그 진영의 새 훈련장 그림)"
while read -r k h; do
  [ -z "$k" ] && continue
  conv "$(find_src "$h")" "$DST/$k/academy.webp"
done <<< "$ACADEMY"

echo "▶ 3/4  대치 9장 (300px 그대로 · 깃발은 이미 「대」)"
for f in "$DST"/dae/*.png; do conv "$f" "${f%.png}.webp"; done

if [ "$CHECK" = 1 ]; then echo; echo "✅ --check 끝 — 아무것도 안 고쳤다."; exit 0; fi

echo "▶ 4/4  검산"
fail=0
for d in ban jam ap dae; do
  for n in academy armory castle clinic depot stable station trade training; do
    p="$DST/$d/$n.webp"
    [ -f "$p" ] || { echo "  ❌ 없다: $p"; fail=1; continue; }
    wh=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height \
         -of csv=p=0:s=x "$p")
    want=600x600; [ "$d" = dae ] && want=300x300
    [ "$wh" = "$want" ] || { echo "  ❌ 크기가 $wh 다(원하는 값 $want): $p"; fail=1; }
  done
done
[ "$fail" = 1 ] && { echo; echo "⛔ 검산 실패 — 옛 png 를 지우지 않았다. 위 줄을 보고 고칠 것."; exit 1; }
echo "  ✅ 36장 전부 존재 · 반포·잠실·압구정 600px · 대치 300px"

# 옛 png 를 지운다. 안 지우면 배포본(0825-01 §2 는 git ls-files 로 뜬다)에
# 죽은 4.4MB 가 그대로 실리고 파일 수 관문 506 이 542 로 어긋난다.
# ⛔ img/bld/etc_bld/ 는 이번 대상이 아니다 — 손대지 않는다.
git rm -q "$DST"/ban/*.png "$DST"/jam/*.png "$DST"/ap/*.png "$DST"/dae/*.png
git add "$DST"/ban/*.webp "$DST"/jam/*.webp "$DST"/ap/*.webp "$DST"/dae/*.webp

echo
echo "✅ 끝 — webp 36장 추가 · 옛 png 36장 삭제 (배포본 파일 수는 그대로 506)"
echo
echo "🔴 지금부터 지침 0825-02 §3·§5 가 들어갈 때까지는 예정된 빨간 구간이다:"
echo "   - npm test 가 빨갛다 (test/repo_hygiene.js:470 의 옛 png 검사)"
echo "   - 게임 화면의 진영 건물이 빈 칸이다 (코드가 아직 .png 를 부른다)"
echo "   → 바로 이어서 코덱스에 0825-02 를 넘길 것. 이 상태로 다른 작업을 하지 말 것."
