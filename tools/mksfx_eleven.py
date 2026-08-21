# -*- coding: utf-8 -*-
"""강남 4국 대장전 — 스킬 효과음 v2 · 공성 군중 앰비언스. ElevenLabs Sound Generation API.

2026-08-21 신규. 왜 절차적 합성(mksfx_skill_v2.py)을 안 쓰나:
  그쪽은 노이즈·사인 합성이라 "쇠" 소리를 배음으로 흉내 낸다. 실측 결과 아직 가볍고
  금속성이 부족하다는 판정을 받았다(2026-08-21 사용자). 실제 녹음 질감이 필요하다.

목표 소리 — **워크래프트2 계열**: 마르고(dry) 짧게 끊기며, 잔향 꼬리가 거의 없고,
날카로운 금속 타격이 앞에 선다. 넓은 홀 리버브를 넣으면 그 시대 소리가 아니게 된다.

⚠ 파일 이름은 `js/audio.js` 의 GAME_AUDIO_FILES 가 잡고 있다 — **이름을 바꾸면 소리가 죽는다.**
   길이도 기존 것에 맞췄다. 스킬 모션 길이는 style.css 의 `--char-sk{n}` 이 정하고
   squad.js skillMotionMs 가 읽으므로, 효과음이 모션보다 길면 잘린 것처럼 들린다.

⚠ 스킬4(자체강화)는 **이번에 안 건드린다**(사용자 지시: 기존 것 사용).

공성 군중은 `loop: true` 로 뽑는다 — 이음매가 없는 30초다. 기존 9초는 게임의
crossfade 스케줄러(audio.js scheduleSiegeCrowdBed)가 계속 이어 붙이는데,
9초짜리는 같은 소리가 되풀이되는 것이 들렸다.

키는 tools/.eleven_key 또는 환경변수 ELEVENLABS_API_KEY. (mkbgm_dungeon.py 와 같은 규약)

사용법:
  python tools/mksfx_eleven.py            # 전부
  python tools/mksfx_eleven.py skill      # 스킬 9종만
  python tools/mksfx_eleven.py crowd      # 군중 2종만
  python tools/mksfx_eleven.py --dry-run  # 호출 없이 프롬프트만
"""
import json
import os
import shutil
import subprocess
import sys
import urllib.error
import urllib.request

for _s in (sys.stdout, sys.stderr):
    if hasattr(_s, "reconfigure"):
        _s.reconfigure(encoding="utf-8", errors="replace")

API = "https://api.elevenlabs.io/v1/sound-generation"
OUT_FORMAT = "mp3_44100_128"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY_FILE = os.path.join(ROOT, "tools", ".eleven_key")

# 공통 꼬리 — 2026-08-21 2차 개정.
#
# ⚠ 1차에서 "dry, almost no reverb, retro 1990s" 를 넣었더니 **얇고 '팅' 하고 끝나는**
#   소리가 나왔다(사용자 판정). 워크래프트2 를 참고한다는 것은 *날카로운 금속 질감*을
#   가리킨 것이지 소리를 마르게 하라는 뜻이 아니었다. 그래서 건조 지시를 걷어내고,
#   **층을 쌓으라고** 지시한다 — 실제 게임 스킬 효과음은 언제나 3층 이상이다:
#     ① 준비/휘두름(whoosh) ② 타격(금속 + 저역 임팩트) ③ 꼬리(잔향·울림)
#
# ⚠ 프롬프트는 **450자 상한**이다(초과하면 HTTP 400 text_too_long). RICH 까지 합쳐서 센다.
RICH = (" Layered cinematic game skill SFX: windup, huge impact with sharp metal over deep "
        "bass, bright ringing tail. Dense throughout, no silent gaps. No music, no voices.")

SKILL = [
    # ---------- 보병 ----------
    ("inf/skill1_cleave", 2.2,
     "A hero's massive greatsword cleave: deep whoosh as the huge blade carves the air, "
     "then a crashing impact - bright steel clang splitting armour, thunderous low boom, "
     "long shimmering metal ring-out." + RICH),
    ("inf/skill2_sweep", 2.6,
     "A spinning blade-storm area attack: whirling steel roar building, then a shockwave "
     "burst of many blades striking at once, a wall of metallic clangs over a deep "
     "explosive boom, wide shimmering resonance." + RICH),
    ("inf/skill3_flurry", 2.0,
     "A rapid sword combo: seven fast heavy strikes in tight succession, each a sharp steel "
     "clang with a solid low thud, accelerating into one much bigger finishing blow with a "
     "crunching impact and long ring." + RICH),
    # ---------- 창병 ----------
    ("spear/skill1_thrust", 2.2,
     "A great steel spear charge thrust: the long shaft ringing and scraping as it winds "
     "up, then a brutal piercing punch through armour plate, deep impact boom, high "
     "metallic ring trailing off." + RICH),
    ("spear/skill2_sweep", 2.6,
     "A wide polearm sweep: the huge steel head roaring through a full circle, then a "
     "spreading shockwave of metallic strikes on many targets, layered clangs and armour "
     "crunches over a deep booming blast." + RICH),
    ("spear/skill3_flurry", 2.0,
     "A rapid spear combo: seven lightning-fast steel thrusts punching armour in tight "
     "succession, sharp metallic stabs with low thuds, accelerating into a final heavy "
     "impaling blow with a long ringing tail." + RICH),
    # ---------- 궁병 ----------
    ("arc/skill1_aimshot", 2.2,
     "An archer's charged power shot: a great longbow creaking to full tension with rising "
     "strain, a held moment, then a violent snap release and a steel arrow tearing away "
     "with a screaming whistle and impact." + RICH),
    ("arc/skill2_multishot", 2.6,
     "An archer's huge arrow volley: many bowstrings snapping together in one enormous "
     "crack, then a dense storm of steel arrowheads screaming outward, followed by a rain "
     "of hard thudding impacts and rattles." + RICH),
    ("arc/skill3_rapid", 2.0,
     "Rapid-fire archery: seven blindingly fast bowstring snaps in tight succession, each "
     "with a steel arrowhead ripping the air and a hard impact, accelerating into a final "
     "heavier shot with a deep thud." + RICH),
]

CROWD = [
    ("crowd_bed_far", 30.0,
     "Distant siege crowd ambience: a large army far away, muffled shouting and low "
     "murmuring blurred together, a steady low rumble, no individual voice distinguishable, "
     "no speech, continuous and even with no sudden events."),
    ("crowd_bed_near", 30.0,
     "Close siege crowd ambience: a dense crowd of soldiers shouting war cries around a "
     "castle wall, clattering weapons and shields, aggressive and constant, wordless "
     "shouting with no distinguishable speech, continuous and even with no sudden events."),
]

TARGET = {
    "skill": (os.path.join(ROOT, "audio", "sfx", "skill"), SKILL, 0.7, False),
    "crowd": (os.path.join(ROOT, "audio", "amb"), CROWD, 0.4, True),
}


def read_key():
    key = (os.environ.get("ELEVENLABS_API_KEY") or "").strip()
    if key:
        return key
    if os.path.exists(KEY_FILE):
        with open(KEY_FILE, "r", encoding="utf-8") as f:
            key = f.read().strip()
        if key:
            return key
    sys.exit(f"키가 없다. {KEY_FILE} 에 sk_ 로 시작하는 키 한 줄을 넣을 것.")


def backup(path):
    """덮어쓰기 전 원본을 같은 폴더의 bak/ 로 복사한다.
    (bak/ 은 .gitignore 로 제외돼 있어 저장소는 안 불어난다. 지우지 않는 것이 이 리포 규약이다.)"""
    if not os.path.exists(path):
        return
    d = os.path.join(os.path.dirname(path), "bak")
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(path))
    if not os.path.exists(dst):          # 첫 원본만 남긴다 — 두 번 돌려도 v1 이 안 덮인다
        shutil.copy2(path, dst)


def mean_db(path):
    """평균 음량(dBFS). 못 재면 None."""
    try:
        out = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect",
                              "-f", "null", "-"], capture_output=True, text=True, timeout=60)
        for line in (out.stderr or "").splitlines():
            if "mean_volume:" in line:
                return float(line.split("mean_volume:")[1].strip().split()[0])
    except (FileNotFoundError, subprocess.TimeoutExpired, ValueError, IndexError):
        pass
    return None


def polish(src, dst):
    """앞뒤 무음을 잘라내고 게임의 기존 효과음 라우드니스에 맞춘다.

    ⚠ 이것이 1차의 '빈 부분' 을 없애는 핵심이다. sound-generation 은 duration_seconds 를
      채우려고 **뒤를 묵음으로 메운다**. 그대로 넣으면 소리가 끝난 뒤 정적이 남아
      '짧고 비어 있다' 는 인상을 준다.
    목표는 mksfx_skill_v2.py 가 쓰던 값과 같다 — −12.5 LUFS · 피크 −0.6dBFS."""
    af = ("silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0:detection=peak,"
          "areverse,"
          "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.06:detection=peak,"
          "areverse,"
          "loudnorm=I=-12.5:TP=-0.6:LRA=11")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-y", "-i", src, "-af", af,
                        "-ar", "44100", "-ac", "2", "-b:a", "128k", dst],
                       capture_output=True, text=True, timeout=180)
    return r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 2000


def request_audio(prompt, sec, influence, loop, key):
    body = {"text": prompt, "duration_seconds": sec, "prompt_influence": influence}
    if loop:
        body["loop"] = True
    req = urllib.request.Request(
        f"{API}?output_format={OUT_FORMAT}",
        data=json.dumps(body).encode("utf-8"),
        headers={"xi-api-key": key, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as res:
            return res.read(), None
    except urllib.error.HTTPError as e:
        return None, f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')[:200]}"
    except urllib.error.URLError as e:
        return None, f"연결 실패: {e.reason}"


# 이보다 조용하면 '실패한 생성' 으로 보고 다시 뽑는다.
# (1차에서 inf/skill3_flurry 가 평균 −56.9dB = 사실상 무음으로 나왔다)
QUIET_DB = -30.0
TRIES = 3


def generate(name, sec, prompt, out_dir, influence, loop, key):
    path = os.path.join(out_dir, name + ".mp3")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".raw.mp3"
    best = None                      # (평균dB, 바이트) — 다 실패해도 가장 나은 것을 남긴다

    for attempt in range(1, TRIES + 1):
        audio, err = request_audio(prompt, sec, influence, loop, key)
        if err:
            print(f"  ✗ {name} — {err}")
            return False
        if not audio or len(audio) < 2000:
            print(f"  · {name} 시도{attempt}: 응답이 너무 작다 — 다시")
            continue

        with open(tmp, "wb") as f:
            f.write(audio)
        db = mean_db(tmp)
        if db is None or db >= QUIET_DB:
            best = (db, audio)
            break
        print(f"  · {name} 시도{attempt}: 평균 {db:.1f}dB — 너무 조용하다, 다시")
        if best is None or (db is not None and db > best[0]):
            best = (db, audio)

    if best is None:
        print(f"  ✗ {name} — {TRIES}번 모두 실패")
        return False

    with open(tmp, "wb") as f:
        f.write(best[1])
    backup(path)
    if loop:
        # 루프는 앞뒤를 자르면 이음매가 깨진다 — 다듬지 않고 그대로 쓴다.
        os.replace(tmp, path)
    elif not polish(tmp, path):
        print(f"  ! {name} — 다듬기 실패, 원본 그대로 사용")
        os.replace(tmp, path)
    if os.path.exists(tmp):
        os.remove(tmp)

    db = mean_db(path)
    mark = "✓" if (db is None or db >= QUIET_DB) else "!"
    size = os.path.getsize(path) / 1024
    print(f"  {mark} {name:24s} {size:6.0f}KB  {probe(path)}  평균 {db:.1f}dB" if db is not None
          else f"  {mark} {name:24s} {size:6.0f}KB  {probe(path)}")
    return True


def probe(path):
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", path],
            capture_output=True, text=True, timeout=30).stdout.strip()
        return f"{float(out):.2f}초" if out else ""
    except (FileNotFoundError, subprocess.TimeoutExpired, ValueError):
        return ""


def main():
    argv = sys.argv[1:]
    dry = "--dry-run" in argv
    groups = [g for g in argv if g in TARGET] or list(TARGET)

    if dry:
        for g in groups:
            out_dir, rows, influence, loop = TARGET[g]
            print(f"\n### {g}  (prompt_influence {influence} · loop {loop}) → {out_dir}")
            for name, sec, prompt in rows:
                print(f"\n[{name}] {sec}초\n{prompt}")
        print("\n(--dry-run: 호출하지 않았다)")
        return

    key = read_key()
    ok = fail = 0
    for g in groups:
        out_dir, rows, influence, loop = TARGET[g]
        print(f"\n### {g} — {len(rows)}종")
        for name, sec, prompt in rows:
            if generate(name, sec, prompt, out_dir, influence, loop, key):
                ok += 1
            else:
                fail += 1
    print(f"\n완료 — 성공 {ok} · 실패 {fail}  (원본은 각 폴더의 bak/ 에 보관)")


if __name__ == "__main__":
    main()
