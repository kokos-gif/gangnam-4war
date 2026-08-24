# -*- coding: utf-8 -*-
"""강남 4국 대장전 — 메인 화면(인트로) BGM 2종 생성. ElevenLabs Music API.

2026-08-24 신규. mkbgm_dungeon.py 와 같은 규약이다 — 키·출력 규격·probe 전부 그대로.

기존 8곡과 규격을 맞춘다 — **60초 · mp3 · 44.1kHz 스테레오 · 128kbps**.
규격이 어긋나면 audio.js 의 decodeAudioData 는 통과해도 곡 사이 음량·질감이 튄다.

곡의 방향 (다시 손댈 때 이 대비를 깨지 말 것):
  - 지상 6곡 = 전투·계절. 게임 안에서 돈다.
  - 던전 2곡 = 선율 없이 공간과 정적으로 버틴다.
  - **인트로 2곡 = 게임이 시작되기 전, 가장 화려한 자리다.**
    지상 6곡보다 편성이 크고 선율이 또렷해야 한다. 여기서 아끼면 첫인상이 죽는다.
    fanfare … 개막 팡파르. 큰 북 한 방으로 열고 금관이 받는다. 로고가 박히는 순간용.
    march   … 비장한 서사 행진. 해금·대금 선율이 주인공이고 관현악이 받친다.
  둘 다 **무한 반복**이 전제다. 끝에서 처음으로 돌아갈 때 튀지 않게 마무리를 여며 둔다.

⚠ 브라우저는 첫 사용자 입력 전에는 소리를 못 낸다. 이 곡들은 "페이지가 열리자마자"가
   아니라 **첫 클릭·키 입력 뒤부터** 울린다. 배선은 tocodex/intro/03 지침을 볼 것.

키는 코드에 넣지 않는다. 아래 둘 중 하나로 준다(파일 쪽은 .gitignore 로 막혀 있다):
  1) 환경변수  ELEVENLABS_API_KEY
  2) 파일      gangnam_4_war/tools/.eleven_key   (키 한 줄만)

사용법:
  python tools/mkbgm_intro.py             # 2곡 모두 생성
  python tools/mkbgm_intro.py fanfare     # 한 곡만
  python tools/mkbgm_intro.py --dry-run   # 키 없이 프롬프트만 확인
  python tools/mkbgm_intro.py --sec 90    # 길이 변경(용량: 128kbps = 초당 16KB)
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request

# 윈도우 콘솔은 cp949 라 화살표·체크표 같은 글자에서 죽는다. 죽이지 말고 뭉개게 둔다.
for _s in (sys.stdout, sys.stderr):
    if hasattr(_s, "reconfigure"):
        _s.reconfigure(encoding="utf-8", errors="replace")

API = "https://api.elevenlabs.io/v1/music"
OUT_FORMAT = "mp3_44100_128"
MODEL = "music_v1"
DEFAULT_SEC = 60

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "audio", "bgm")
KEY_FILE = os.path.join(ROOT, "tools", ".eleven_key")

TRACKS = {
    "fanfare": {
        "file": "bgm_intro_fanfare.mp3",
        "desc": "개막 팡파르 — 큰 북 한 방으로 열고 금관이 받는다",
        "prompt": (
            "Grand orchestral opening theme for a classic East Asian historical war strategy "
            "game title screen. Instrumental only, no lyrics, no singing, no vocals. "
            "Opens immediately with one enormous war drum hit and a low gong, answered by a "
            "bold heroic brass fanfare in unison. Then a sweeping full orchestra states a "
            "proud, memorable pentatonic minor-key main theme: soaring strings carrying the "
            "melody, French horns answering underneath, an erhu-like bowed fiddle doubling the "
            "tune an octave up with expressive slides, and a bamboo flute ornamenting the ends "
            "of phrases. Steady majestic pulse around 92 BPM driven by large taiko-style war "
            "drums and timpani, with crash cymbals and gong accents at phrase endings. "
            "Noble, cinematic, triumphant but with a touch of solemn melancholy - the banner of "
            "four rival kingdoms raised before a great war. Rich, wide, cinematic mix. "
            "Keep a clear singable melody throughout, no ambient drift, no fade out at the end. "
            "Designed to loop seamlessly back to the opening drum hit."
        ),
    },
    "march": {
        "file": "bgm_intro_march.mp3",
        "desc": "비장한 서사 행진 — 해금·대금 선율이 주인공",
        "prompt": (
            "Epic solemn processional theme for the title screen of an East Asian historical "
            "war strategy game. Instrumental only, no lyrics, no singing, no vocals. "
            "A slow noble march around 78 BPM. The melody belongs to a haegeum-style bowed "
            "two-string fiddle - plaintive, expressive, with long bends and vibrato - answered "
            "in call and response by a breathy daegeum bamboo flute. Under them, warm legato "
            "strings, deep pizzicato bass, low horns swelling on the long notes, and a steady "
            "measured heartbeat of janggu and large buk war drums with occasional deep jing gong "
            "crashes. Pentatonic minor mode, dignified and heavy-hearted, building slowly in "
            "weight but never breaking into a fast action climax. "
            "Heroic and mournful at once - veterans marching out knowing not all return. "
            "Cinematic orchestral mix with real room depth. Keep the melody clear and singable "
            "from beginning to end, no fade out. Designed to loop seamlessly."
        ),
    },
}


def read_key():
    key = (os.environ.get("ELEVENLABS_API_KEY") or "").strip()
    if key:
        return key, "환경변수 ELEVENLABS_API_KEY"
    if os.path.exists(KEY_FILE):
        with open(KEY_FILE, "r", encoding="utf-8") as f:
            key = f.read().strip()
        if key:
            return key, "파일 tools/.eleven_key"
    sys.exit(
        "키가 없다. 둘 중 하나로 넣을 것 (키 값은 화면·로그에 찍지 않는다):\n"
        "  1) setx ELEVENLABS_API_KEY <키>   ← 새 터미널부터 적용\n"
        f"  2) {KEY_FILE} 에 키 한 줄 저장   ← .gitignore 로 막혀 있음"
    )


def compose(track, sec, key):
    body = json.dumps(
        {"prompt": track["prompt"], "music_length_ms": sec * 1000, "model_id": MODEL}
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{API}?output_format={OUT_FORMAT}",
        data=body,
        headers={"xi-api-key": key, "Content-Type": "application/json"},
        method="POST",
    )
    print(f"  요청 중… ({sec}초 · {OUT_FORMAT})")
    try:
        with urllib.request.urlopen(req, timeout=600) as res:
            audio = res.read()
    except urllib.error.HTTPError as e:
        detail = e.read().decode("utf-8", "replace")[:400]
        sys.exit(f"  ✗ HTTP {e.code} — {detail}")
    except urllib.error.URLError as e:
        sys.exit(f"  ✗ 연결 실패 — {e.reason}")

    if len(audio) < 10000:
        sys.exit(f"  ✗ 응답이 너무 작다({len(audio)}B). 오디오가 아닐 수 있다.")

    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, track["file"])
    with open(path, "wb") as f:
        f.write(audio)
    print(f"  ✓ {track['file']}  {len(audio)/1024:.0f}KB")
    probe(path)
    return path


def probe(path):
    """규격이 기존 곡들과 같은지 확인. ffprobe 가 없으면 조용히 건너뛴다."""
    try:
        out = subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries",
             "format=duration,bit_rate:stream=sample_rate,channels",
             "-of", "default=nw=1", path],
            capture_output=True, text=True, timeout=30,
        ).stdout.strip().replace("\n", " · ")
        if out:
            print(f"    {out}")
    except (FileNotFoundError, subprocess.TimeoutExpired):
        pass


def main():
    argv = sys.argv[1:]
    dry = "--dry-run" in argv
    sec = DEFAULT_SEC
    if "--sec" in argv:
        sec = int(argv[argv.index("--sec") + 1])
    wanted = [a for a in argv if not a.startswith("--") and a in TRACKS] or list(TRACKS)

    if dry:
        for name in wanted:
            t = TRACKS[name]
            print(f"\n[{name}] {t['desc']}  →  audio/bgm/{t['file']}\n{t['prompt']}")
        print(f"\n(--dry-run: 호출하지 않았다. 길이 {sec}초 · 예상 {sec*16}KB/곡)")
        return

    key, src = read_key()
    print(f"키 출처: {src}")
    for name in wanted:
        t = TRACKS[name]
        print(f"\n[{name}] {t['desc']}")
        compose(t, sec, key)
    print(f"\n완료 → {OUT_DIR}")


if __name__ == "__main__":
    main()
