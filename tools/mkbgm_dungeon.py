# -*- coding: utf-8 -*-
"""강남 4국 대장전 — 던전(소굴) 전용 BGM 2종 생성. ElevenLabs Music API.

2026-08-21 신규. 효과음(mksfx_skill_v2.py)은 절차적 합성이지만 BGM 은 외부 서비스를 쓴다.

기존 6곡과 규격을 맞춘다 — **60초 · mp3 · 44.1kHz 스테레오 · 128kbps**
(실측: bgm_battle_clash.mp3 = 60.03초 / 128005bps / 44100Hz / 2ch).
규격이 어긋나면 audio.js 의 decodeAudioData 는 통과해도 곡 사이 음량·질감이 튄다.

곡의 방향(다시 손댈 때 이 대비를 깨지 말 것):
  - 지상 6곡 = 코에이 삼국지풍 전투 + 봄/가을. 밝고 선율적이다.
  - 던전 2곡 = 그 반대편. **선율을 거의 주지 않고 공간과 정적으로 버틴다.**
    deep  … 홀로 남겨진 느낌. 가야금 아르페지오 + 대금. 빈 마디가 많다.
    ritual… 도깨비 소굴의 의식. 장구·징 타악과 아쟁 드론. 선율 없이 압박만.
  두 곡 다 **무한 반복**이 전제라 큰 클라이맥스를 금지한다 — 루프 이음매에서 티가 난다.

키는 코드에 넣지 않는다. 아래 둘 중 하나로 준다(파일 쪽은 .gitignore 로 막아뒀다):
  1) 환경변수  ELEVENLABS_API_KEY
  2) 파일      gangnam_4_war/tools/.eleven_key   (키 한 줄만)

사용법:
  python tools/mkbgm_dungeon.py            # 2곡 모두 생성
  python tools/mkbgm_dungeon.py deep       # 한 곡만
  python tools/mkbgm_dungeon.py --dry-run  # 키 없이 프롬프트만 확인
  python tools/mkbgm_dungeon.py --sec 90   # 길이 변경(용량: 128kbps = 초당 16KB)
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
OUT_DIR = os.path.join(ROOT, "audio", "bgm", "dungeon")
KEY_FILE = os.path.join(ROOT, "tools", ".eleven_key")

TRACKS = {
    "deep": {
        "file": "bgm_dungeon_deep.mp3",
        "desc": "소굴 심층 — 고요·애수·신비",
        "prompt": (
            "Dark ambient dungeon theme for a fantasy strategy game. "
            "Instrumental only, no lyrics, no singing. "
            "Sparse and haunting: a lone gayageum (Korean plucked zither) playing a slow "
            "melancholy minor-key arpeggio drenched in long reverb, answered now and then by a "
            "mournful daegeum bamboo flute holding a single bending note. "
            "Underneath, a deep sustained drone, faint dripping water and distant air movement. "
            "Very slow, around 60 BPM, huge cavernous reverb, long silences between phrases. "
            "Lonely, mysterious, quietly ominous - standing alone in an abandoned underground "
            "shrine. Keep the same mood from start to finish, no build-up, no climax, no drums. "
            "Designed to loop seamlessly."
        ),
    },
    "ritual": {
        "file": "bgm_dungeon_ritual.mp3",
        "desc": "소굴 의식 — 어둡고 부족적인 압박",
        "prompt": (
            "Dark ritual dungeon theme for a fantasy strategy game. "
            "Instrumental, no lyrics - wordless low male throat-hum texture only, far back in the mix. "
            "Ominous tribal percussion: low janggu and buk drums in a steady hypnotic pattern, "
            "sparse deep jing gong crashes echoing into the distance, small metallic ritual bells. "
            "A dissonant bowed ajaeng drone scrapes underneath the whole time. "
            "Minor and modal, brooding, around 85 BPM, heavy low end, cavernous reverb. "
            "Menacing and ceremonial - the lair of goblin-like creatures buried under a city. "
            "No bright melody, no resolution, sustained dread throughout. "
            "Designed to loop seamlessly."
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


def compose(name, track, sec, key):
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
    """규격이 기존 6곡과 같은지 확인. ffprobe 가 없으면 조용히 건너뛴다."""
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
            print(f"\n[{name}] {t['desc']}  →  audio/bgm/dungeon/{t['file']}\n{t['prompt']}")
        print(f"\n(--dry-run: 호출하지 않았다. 길이 {sec}초 · 예상 {sec*16}KB/곡)")
        return

    key, src = read_key()
    print(f"키 출처: {src}")
    for name in wanted:
        t = TRACKS[name]
        print(f"\n[{name}] {t['desc']}")
        compose(name, t, sec, key)
    print(f"\n완료 → {OUT_DIR}")


if __name__ == "__main__":
    main()
