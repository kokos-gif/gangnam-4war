# -*- coding: utf-8 -*-
"""강남 4국 대장전 — UI·게임진행·알림 효과음 16종. ElevenLabs Sound Generation API.

2026-08-26 신규. 왜 필요한가: 감사 결과 **클릭 핸들러 89곳 중 소리 나는 것이 0개**였고,
성 함락·게임오버·엔딩 같은 감정 봉우리가 전부 무음이었다. 전투 반경 밖은 사실상 침묵이다.

산출은 전부 `audio/etc/` 한 폴더다(사용자 지정). 기존 `audio/sfx`·`audio/amb` 는 안 건드린다.

⚠ 톤 방침 — **UI 는 마르게, 연출은 두껍게.** 두 꼬리(DRY_UI · RICH_CINE)를 갈라 쓴다.
   2026-08-21 에 "dry, retro" 지시로 스킬음이 얇아진 사고가 있었는데(STRATEGY_ARCHIVE),
   그것은 **타격음** 이야기다. UI 클릭은 89곳에서 반복 재생되므로 잔향이 붙으면 귀가 피곤해진다.
   여기서 dry 를 쓰는 것은 그 사고의 반복이 아니라 정반대 용도다. **되돌리지 말 것.**

⚠ 시대 톤 — 나무·종이·가죽·놋쇠. 전자음(삐빅) 금지. BGM 이 관현악 행진곡이라 섞이지 않는다.
   예외는 `advisor`(손절부인) 하나 — 증시 알림 밈이라 밝은 종소리가 맞다.

⚠ 프롬프트는 **450자 상한**(초과 시 HTTP 400 text_too_long). 꼬리까지 합쳐 센다.

키는 tools/.eleven_key 또는 환경변수 ELEVENLABS_API_KEY. (mksfx_eleven.py 와 같은 규약)

사용법:
  python tools/mksfx_ui.py             # 전부(16종)
  python tools/mksfx_ui.py ui          # UI 4종만
  python tools/mksfx_ui.py flow        # 거래·성장 4종
  python tools/mksfx_ui.py cine        # 게임진행 4종
  python tools/mksfx_ui.py alert       # 알림·NPC 4종
  python tools/mksfx_ui.py --dry-run   # 호출 없이 프롬프트만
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
OUT_DIR = os.path.join(ROOT, "audio", "etc")
KEY_FILE = os.path.join(ROOT, "tools", ".eleven_key")

# UI 공통 꼬리 — 짧고 마르게. 반복 재생 피로를 막는 것이 목적이다.
DRY_UI = (" Single short clean UI sound effect, close-miked, dry with almost no reverb tail, "
          "crisp transient, no music, no voices.")
# 연출 꼬리 — 감정 봉우리용. 층을 쌓는다(스킬음과 같은 방침).
RICH_CINE = (" Layered cinematic game stinger: clear attack, full body, natural ring-out. "
             "Orchestral and organic, no synth, no voices, no speech.")

UI = [
    ("ui_click", 0.5,
     "A wooden button press in a medieval Korean palace UI: a single crisp knock of a small "
     "lacquered wood block, tight and light, with a faint leather creak underneath." + DRY_UI),
    ("ui_open", 0.8,
     "Opening a wooden panel in a medieval Korean palace: a paper scroll unrolling with a "
     "soft rustle while a small wooden lattice door slides open, light brass tick at the end."
     + DRY_UI),
    ("ui_close", 0.6,
     "Closing a wooden panel: a paper scroll rolling shut quickly and a small wooden lattice "
     "door sliding closed with a soft wooden clack, settling immediately." + DRY_UI),
    ("ui_deny", 0.6,
     "A refusal sound for a blocked action: two dull low wooden thuds struck close together, "
     "muted and flat with a slightly sour hollow tone, clearly negative, not electronic."
     + DRY_UI),
]

FLOW = [
    ("buy_coin", 1.0,
     "A purchase confirmed at a medieval market stall: a small handful of brass coins "
     "clinking and settling onto a wooden counter, bright metallic jingle, warm and short."
     + DRY_UI),
    ("research_done", 1.8,
     "A research completed chime: a single small bronze temple bell struck once, clear warm "
     "strike with a gentle shimmering decay, calm and satisfying, followed by nothing else."
     + RICH_CINE),
    ("promote", 2.4,
     "A soldier promoted to cavalry: a short rising brass horn flourish of three ascending "
     "notes, bright and proud, with a light armour rustle and a horse harness jingle beneath."
     + RICH_CINE),
    ("item_get", 0.9,
     "Picking up a treasure item: a small cloth pouch lifted with a soft rustle and a bright "
     "sparkling glint of tiny metal chimes, light and rewarding, very short." + DRY_UI),
]

CINE = [
    ("castle_fall", 3.6,
     "A great fortress falls: massive wooden gates crashing down with a deep booming impact, "
     "then a triumphant brass fanfare of war horns rising over a rolling war drum, victorious "
     "and huge, long confident ring-out." + RICH_CINE),
    ("victory", 2.2,
     "A battle won: a short triumphant brass fanfare, two rising notes and a held final note, "
     "with a single war drum hit underneath, bright and confident, quick." + RICH_CINE),
    ("defeat", 3.0,
     "A defeat sting: a low mournful brass horn falling in pitch over a slow deep drum, dark "
     "and heavy, fading into a hollow silence, sombre and final." + RICH_CINE),
    ("quest_step", 1.3,
     "A quest objective completed: two bright wooden temple blocks struck in a rising pair "
     "with a light brass chime on the second, clean and encouraging, brief." + DRY_UI),
]

ALERT = [
    ("advisor", 1.0,
     "A stock market notification chime: two bright clear bell tones rising quickly, glassy "
     "and attention-grabbing, like a trading floor alert, clean and modern-bright, short."
     + DRY_UI),
    ("alarm_raid", 2.6,
     "A raid alarm in a medieval fortress: a long low war horn blast sounding an alert, "
     "urgent and grim, with a distant iron bell clanging twice underneath, ominous."
     + RICH_CINE),
    ("npc_talk", 0.8,
     "Opening a conversation with an elder: a paper scroll unfurling with a dry rustle and a "
     "soft wooden brush tap on a desk, quiet and gentle, very short." + DRY_UI),
    ("dungeon_enter", 2.2,
     "Descending into an underground lair: a heavy stone slab grinding aside, then a deep "
     "cavernous rumble falling away into a dark echoing void, foreboding." + RICH_CINE),
]

# ---------- 2차(redo) — 1차 실측에서 걸린 6종 ----------
# 진단(2026-08-26 대역 실측): ui_click 저역 -46dB = 몸통 없음("띡"), open/close 같은 병(-41),
# deny 는 트리밍에 0.33초로 깎임, quest_step 평균 -29.6dB, npc_talk -31.9dB.
# 방침: ① 저역 몸통을 프롬프트에 명시 ② 길이를 1.5~2배로 잡아 트리밍 손실을 흡수
#       ③ ui_click 은 3변형 — chooseGameAudioVariant 가 회전시켜 반복 피로를 죽인다.
# ⚠ 합격 11종(castle_fall·defeat·victory·dungeon_enter·alarm_raid·promote·buy_coin·
#   item_get·advisor·crowd_bed_far)은 다시 뽑지 말 것 — 대역 균형이 좋게 나왔다.
CLICK_BODY = (" A satisfying dual-layer button sound: crisp wooden tap on top of a deep "
              "rounded thock with warm low-end body, like a heavy lacquered chest lid, "
              "full and chunky, not thin, not clicky.")
REDO = [
    ("ui_click_a", 0.9,
     "Pressing a thick wooden button in a medieval Korean palace." + CLICK_BODY + DRY_UI),
    ("ui_click_b", 0.9,
     "Tapping a heavy lacquered wooden game piece down onto a thick wooden board."
     + CLICK_BODY + DRY_UI),
    ("ui_click_c", 0.9,
     "Pressing a brass-fitted wooden latch, a soft metal tick over a deep wood knock."
     + CLICK_BODY + DRY_UI),
    ("ui_open", 1.2,
     "Opening a wooden panel in a medieval Korean palace: a heavy lattice door sliding "
     "open with a deep wooden rumble and warm low-end body, a paper scroll rustle on top, "
     "finishing with a solid soft thunk, full and substantial." + DRY_UI),
    ("ui_close", 1.0,
     "Closing a heavy wooden panel: a lattice door sliding shut with a deep wood rumble "
     "and a firm final thump with warm low-end weight, a short paper rustle on top, "
     "solid and conclusive." + DRY_UI),
    ("ui_deny", 1.2,
     "A refusal sound: two separate heavy dull wooden thuds with a clear gap between them, "
     "knock-knock, muted and flat with a sour hollow low tone, clearly negative, weighty, "
     "not electronic." + DRY_UI),
    ("quest_step", 1.6,
     "A quest objective completed: a warm bright bronze chime struck once over a small "
     "confident drum tap, rising and rewarding, with a round low-end body under the chime, "
     "clean and encouraging." + RICH_CINE),
    ("npc_talk", 1.0,
     "Opening a conversation with an elder scholar: a firm knock of a wooden scholar's desk "
     "block with warm round body, and a short paper scroll rustle over it, present and "
     "clear but gentle." + DRY_UI),
]

TARGET = {
    "ui": (UI, 0.6),
    "flow": (FLOW, 0.6),
    "cine": (CINE, 0.55),
    "alert": (ALERT, 0.55),
    "redo": (REDO, 0.6),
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
    """덮어쓰기 전 원본을 같은 폴더의 bak/ 로 복사한다(.gitignore 로 제외됨)."""
    if not os.path.exists(path):
        return
    d = os.path.join(os.path.dirname(path), "bak")
    os.makedirs(d, exist_ok=True)
    dst = os.path.join(d, os.path.basename(path))
    if not os.path.exists(dst):          # 첫 원본만 남긴다
        shutil.copy2(path, dst)


def mean_db(path):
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
    """앞뒤 무음을 잘라내고 기존 효과음 라우드니스(-12.5 LUFS · 피크 -0.6dBFS)에 맞춘다.

    ⚠ sound-generation 은 duration_seconds 를 채우려고 **뒤를 묵음으로 메운다.** 그대로 쓰면
      UI 음이 실제보다 늦게 끝나는 것처럼 들린다. mksfx_eleven.py 와 같은 체인이다."""
    af = ("silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0:detection=peak,"
          "areverse,"
          "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.06:detection=peak,"
          "areverse,"
          "loudnorm=I=-12.5:TP=-0.6:LRA=11")
    r = subprocess.run(["ffmpeg", "-hide_banner", "-y", "-i", src, "-af", af,
                        "-ar", "44100", "-ac", "2", "-b:a", "128k", dst],
                       capture_output=True, text=True, timeout=180)
    return r.returncode == 0 and os.path.exists(dst) and os.path.getsize(dst) > 2000


def probe(path):
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration",
             "-of", "csv=p=0", path],
            capture_output=True, text=True, timeout=30).stdout.strip()
        return f"{float(out):.2f}초" if out else ""
    except (FileNotFoundError, subprocess.TimeoutExpired, ValueError):
        return ""


def request_audio(prompt, sec, influence, key):
    body = {"text": prompt, "duration_seconds": sec, "prompt_influence": influence}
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


# 이보다 조용하면 '실패한 생성' 으로 보고 다시 뽑는다(1차 사고: 평균 -56.9dB = 사실상 무음).
QUIET_DB = -30.0
TRIES = 3


def generate(name, sec, prompt, influence, key):
    path = os.path.join(OUT_DIR, name + ".mp3")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".raw.mp3"
    best = None

    for attempt in range(1, TRIES + 1):
        audio, err = request_audio(prompt, sec, influence, key)
        if err:
            print(f"  ✗ {name} — {err}", flush=True)
            return False
        if not audio or len(audio) < 2000:
            print(f"  · {name} 시도{attempt}: 응답이 너무 작다 — 다시", flush=True)
            continue
        with open(tmp, "wb") as f:
            f.write(audio)
        db = mean_db(tmp)
        if db is None or db >= QUIET_DB:
            best = (db, audio)
            break
        print(f"  · {name} 시도{attempt}: 평균 {db:.1f}dB — 너무 조용하다, 다시", flush=True)
        if best is None or (db is not None and db > best[0]):
            best = (db, audio)

    if best is None:
        print(f"  ✗ {name} — {TRIES}번 모두 실패", flush=True)
        return False

    with open(tmp, "wb") as f:
        f.write(best[1])
    backup(path)
    if not polish(tmp, path):
        print(f"  ! {name} — 다듬기 실패, 원본 그대로 사용", flush=True)
        os.replace(tmp, path)
    if os.path.exists(tmp):
        os.remove(tmp)

    db = mean_db(path)
    size = os.path.getsize(path) / 1024
    mark = "✓" if (db is None or db >= QUIET_DB) else "!"
    tail = f"  평균 {db:.1f}dB" if db is not None else ""
    print(f"  {mark} {name:16s} {size:6.0f}KB  {probe(path)}{tail}", flush=True)
    return True


def main():
    argv = sys.argv[1:]
    dry = "--dry-run" in argv
    groups = [g for g in argv if g in TARGET] or list(TARGET)

    if dry:
        for g in groups:
            rows, influence = TARGET[g]
            print(f"\n### {g}  (prompt_influence {influence}) → {OUT_DIR}")
            for name, sec, prompt in rows:
                print(f"\n[{name}] {sec}초 · {len(prompt)}자\n{prompt}")
        print("\n(--dry-run: 호출하지 않았다)")
        return

    key = read_key()
    ok = fail = 0
    for g in groups:
        rows, influence = TARGET[g]
        print(f"\n### {g} — {len(rows)}종", flush=True)
        for name, sec, prompt in rows:
            if generate(name, sec, prompt, influence, key):
                ok += 1
            else:
                fail += 1
    print(f"\n완료 — 성공 {ok} · 실패 {fail}  → {OUT_DIR}", flush=True)


if __name__ == "__main__":
    main()
