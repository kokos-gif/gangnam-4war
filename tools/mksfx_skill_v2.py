# -*- coding: utf-8 -*-
"""강남 4국 대장전 — 병종별 스킬 효과음 12종 합성 (외부 서비스 없이 절차적 생성).

2026-08-19 전면 재작성 — 「뾰롱롱 오락실」 소리를 버리고 **실사 타격감**으로.
무엇을 바꿨나(다시 손댈 때 이 원칙을 깨지 말 것):

  1. **종소리 금지.** 옛 판은 metal()·chime() 의 사인 배음이 길게 울려 8비트 게임처럼 들렸다.
     쇠 느낌은 이제 **노이즈를 좁은 대역 여럿에 통과시켜**(metal_edge) 낸다. 사인 배음은
     40ms 안에 사라지는 아주 작은 양념으로만 남긴다.
  2. **타격은 3층이다** — 트랜지언트(딱, 10ms) + 바디(퍽, 살·가죽, 150ms) + 서브(쿵, 배에
     오는 저역, 120ms). 하나라도 빠지면 가벼워진다. 실제 게임 타격음이 다 이 구조다.
  3. **저역 피치 하강은 빠르게.** 킥드럼과 같은 수법으로 지수 감쇠 시정수 12~18ms.
     옛 판처럼 geomspace 로 천천히 내리면 '뿅' 하는 만화 소리가 된다.
  4. **컴프레서와 새추레이션이 무게의 실체다.** 피크만 맞추면 커도 안 묵직하다.
     comp() 로 눌러 붙이고 sat() 로 배음을 만든다.
  5. **자체강화(skill4)는 차임이 아니라 북·뿔피리·갑옷·함성이다.**

⚠ 라우드니스는 게임의 기존 효과음에 맞춘다(실측 troop_atk −11.1 · siege −15.4 LUFS).
   목표 −12.5 LUFS · 피크 −0.6dBFS. ffmpeg 로 재서 자동으로 맞춘다.
"""
import numpy as np, os, re, subprocess, sys, wave
from scipy.signal import fftconvolve, butter, sosfilt, lfilter

SR = 44100
TARGET_LUFS = -12.5
rng = np.random.default_rng(20260819)
OUT = sys.argv[1]


# ---------- 기본 블록 ----------
def n(sec):
    return int(sec * SR)


def noise(N):
    return rng.standard_normal(N)


def env(N, a, d, curve=2.0, hold=0.0):
    """어택-홀드-디케이 포락선. a·d 는 초."""
    na, nh = min(n(a), N), min(n(hold), N)
    nd = max(1, N - na - nh)
    parts = []
    if na:
        parts.append(np.linspace(0, 1, na) ** 0.6)
    if nh:
        parts.append(np.ones(nh))
    parts.append(np.linspace(1, 0, nd) ** curve)
    e = np.concatenate(parts)
    return e[:N] if len(e) >= N else np.pad(e, (0, N - len(e)))


def expdec(N, tau, curve=1.0):
    """지수 감쇠 — 타격음의 본체는 직선이 아니라 이 모양이다."""
    t = np.arange(N) / SR
    return np.exp(-t / tau) ** curve


# --- 고정 대역 필터: 상수 주파수는 biquad 로 (샘플 루프보다 수백 배 빠르다) ---
def _sos(kind, fc, order=2):
    ny = SR / 2
    if kind == 'band':
        lo, hi = fc
        return butter(order, [max(20, lo) / ny, min(ny * 0.98, hi) / ny], btype='band', output='sos')
    return butter(order, min(ny * 0.98, max(20, fc)) / ny, btype=kind, output='sos')


def bp(x, lo, hi, order=2):
    return sosfilt(_sos('band', (lo, hi), order), x)


def lp(x, fc, order=2):
    return sosfilt(_sos('low', fc, order), x)


def hp(x, fc, order=2):
    return sosfilt(_sos('high', fc, order), x)


# --- 쓸려 가는 대역(휘두르는 소리)만 시변 필터를 쓴다 ---
def svf_bp(x, fc, q=1.2):
    """시변 대역통과(Chamberlin SVF). fc 가 배열이면 대역이 그걸 따라 쓸려 간다."""
    # ⚠ q 는 Q 가 아니라 **감쇠(1/Q)** 다 — 클수록 대역이 넓어지고, f+q 가 2 를 넘으면
    #   발진해서 값이 1e38 까지 치솟는다(2026-08-18 실측: spear_skill3 가 그래서 무음이 됐다).
    fc = np.broadcast_to(np.asarray(fc, dtype=float), x.shape)
    f = 2.0 * np.sin(np.pi * np.clip(fc, 20, SR * 0.40) / SR)
    q = float(np.clip(q, 0.05, max(0.05, 1.85 - float(np.max(f)))))
    low = band = 0.0
    out = np.empty_like(x)
    for i in range(len(x)):
        high = x[i] - low - q * band
        band += f[i] * high
        low += f[i] * band
        out[i] = band
    return out


def tone(freq, N, phase=0.0):
    """freq 는 스칼라 또는 배열(글리산도)."""
    f = np.broadcast_to(np.asarray(freq, dtype=float), (N,))
    return np.sin(2 * np.pi * np.cumsum(f) / SR + phase)


def sat(x, drive=2.0):
    """새추레이션 — 배음이 생겨야 작은 스피커에서도 묵직하게 들린다."""
    return np.tanh(x * drive) / np.tanh(drive)


def comp(x, thr=0.30, ratio=4.0, atk=0.003, rel=0.10, makeup=None):
    """엔벨로프 팔로워 컴프레서. **무게감은 음량이 아니라 이 눌림에서 나온다.**
    누르면 타격 뒤꼬리가 앞으로 밀려 나와 '몸에 남는' 소리가 된다."""
    a_at = np.exp(-1.0 / (SR * max(1e-4, atk)))
    a_rl = np.exp(-1.0 / (SR * max(1e-4, rel)))
    r = np.abs(x)
    # 어택·릴리즈가 다른 팔로워 — 두 번의 일방향 스무딩으로 근사한다
    fast = lfilter([1 - a_at], [1, -a_at], r)
    slow = lfilter([1 - a_rl], [1, -a_rl], r)
    e = np.maximum(fast, slow) + 1e-9
    g = np.where(e > thr, (thr + (e - thr) / ratio) / e, 1.0)
    g = lfilter([1 - a_at], [1, -a_at], g)
    y = x * g
    if makeup is None:
        m = np.max(np.abs(y))
        makeup = (np.max(np.abs(x)) + 1e-9) / (m + 1e-9)
    return y * makeup


def reverb(x, t60=0.30, mix=0.18, pre=0.010, dark=3200):
    """짧은 방 울림 — 붙이면 '녹음된 소리'가 되고 없으면 삑삑거린다.
    ⚠ 밝으면 다시 오락실이 된다. 잔향은 반드시 어둡게(lowpass) 깐다."""
    L = n(t60)
    ir = noise(L) * np.exp(-np.arange(L) / (SR * t60 / 5.0))
    ir = lp(ir, dark)
    ir[0] = 0
    wet = fftconvolve(x, ir, mode='full')
    wet = np.concatenate([np.zeros(n(pre)), wet])
    out_len = len(x) + L
    wet = np.pad(wet[:out_len], (0, max(0, out_len - len(wet[:out_len]))))
    dry = np.pad(x, (0, out_len - len(x)))
    w = wet / (np.max(np.abs(wet)) + 1e-9)
    return dry + mix * w


def place(dst, src, at):
    i = n(at)
    m = min(len(dst) - i, len(src))
    if m > 0:
        dst[i:i + m] += src[:m]
    return dst


def mix(*xs):
    """길이가 다른 소재를 겹친다 — 긴 쪽에 맞춰 0 으로 채운다."""
    m = max(len(x) for x in xs)
    return sum(np.pad(x, (0, m - len(x))) for x in xs)


def pan(x, p):
    """p: -1 왼쪽 … +1 오른쪽 (등출력)."""
    a = (p + 1) * np.pi / 4
    return x * np.cos(a), x * np.sin(a)


# ---------- 타격의 3층 ----------
def transient(sec=0.014, lo=1800, hi=9000, tau=0.004):
    """1층 — 딱. 아주 짧아야 한다. 길면 '치익' 하는 노이즈가 된다."""
    N = n(sec)
    return bp(noise(N), lo, hi, 2) * expdec(N, tau)


def body(sec=0.20, lo=140, hi=750, tau=0.045, rough=0.0):
    """2층 — 퍽. 살·가죽·나무. 타격의 '살점'이 여기 있다."""
    N = n(sec)
    x = bp(noise(N), lo, hi, 2) * expdec(N, tau)
    if rough:
        # 진폭을 거칠게 흔들면 '찢어지는' 질감이 된다(둔기·관통에 쓴다)
        x *= 1.0 + rough * lp(noise(N), 180)
    return x


def sub(f0=150, f1=44, sec=0.16, tau=0.015, drive=2.6):
    """3층 — 쿵. 배에 오는 저역. **피치 하강이 빨라야** 킥드럼처럼 때린다.
    ⚠ 천천히 내리면(geomspace) 만화 '뿅' 소리가 된다 — 옛 판의 실수였다."""
    N = n(sec)
    t = np.arange(N) / SR
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    return sat(tone(f, N) * expdec(N, sec / 3.4), drive)


def metal_edge(sec=0.11, cs=(1500, 2600, 4200), tau=0.028, amp=0.5):
    """쇠날. **사인 배음이 아니라 좁은 대역 노이즈 여럿**이라 울리지 않고 스친다."""
    N = n(sec)
    out = np.zeros(N)
    src = noise(N)
    for i, c in enumerate(cs):
        out += bp(src, c * 0.86, c * 1.16, 2) * expdec(N, tau * (0.75 ** i)) * (0.85 ** i)
    return out * amp


def blade_ring(sec=0.16, base=1900, amp=0.6, tau=0.042):
    """칼·창날이 부딪을 때 나는 짧은 쇳소리(챙). **이 층이 냉병기와 격투를 가른다** —
    빼면 주먹으로 치는 소리가 되고(2026-08-19 사용자 지적), 늘리면 종소리가 된다.
    ⚠ 감쇠(tau)를 80ms 넘게 주지 말 것. 옛 판이 300~900ms 라 '뾰롱롱' 이 됐다.
    ⚠ 배음비는 비조화(1:1.47:2.09…)여야 한다. 정수배로 두면 악기 음정이 생긴다."""
    # ⚠ 기음을 매번 흔든다. 고정하면 연속타에서 **같은 배음선이 겹쳐 쌓여** 종소리로 돌아간다
    #   (2026-08-19 실측: 창병 연속찌르기 꼬리 첨도가 중앙값의 1.3만 배까지 솟았다).
    #   실제로도 칼마다·부딪는 자리마다 울리는 높이가 다르다.
    base = base * rng.uniform(0.87, 1.15)
    N = n(sec)
    t = np.arange(N) / SR
    out = np.zeros(N)
    for i, r in enumerate((1.0, 1.47, 2.09, 2.71, 3.53, 4.37, 5.61)):
        out += (np.sin(2 * np.pi * base * r * t + rng.uniform(0, 6.28))
                * np.exp(-t / (tau * (0.72 ** i))) * (0.85 ** i))
    friction = bp(noise(N), base * 0.8, min(base * 3.2, 18000), 2) * expdec(N, 0.009) * 0.9
    return (out * 0.5 + friction) * amp


def edge_whistle(sec=0.26, f0=900, f1=3600, amp=0.5):
    """날이 공기를 가르는 '쉭' — **좁은 공진**이 쓸려 올라간다.
    광대역 노이즈만 쓰면 팔을 휘두르는 소리가 되지 칼이 되지 않는다."""
    N = n(sec)
    sweep = np.geomspace(f0, f1, N)
    x = svf_bp(noise(N), sweep, 0.30)
    x2 = svf_bp(noise(N), np.clip(sweep * 1.55, 20, SR * 0.38), 0.44) * 0.5
    return (x + x2) * env(N, sec * 0.55, sec * 0.45, 1.8) * amp


def wood_thock(sec=0.20, base=250, amp=0.6):
    """나무 자루가 부딪는 소리 — 공진 몇 개가 빠르게 죽는다(창대·활대·방패).
    ⚠ blade_ring 과 같은 이유로 기음을 흔든다. 고정했더니 창병 연속찌르기에서 250Hz 한 줄이
      다섯 번 겹쳐 쌓여 웅 하고 울렸다(2026-08-19 실측: 중앙값의 8292배, 그 자리 그 주파수)."""
    base = base * rng.uniform(0.85, 1.18)
    N = n(sec)
    t = np.arange(N) / SR
    out = np.zeros(N)
    for r, d, a in ((1.0, 0.055, 1.0), (2.4, 0.038, 0.55), (4.1, 0.026, 0.30), (6.3, 0.018, 0.18)):
        out += np.sin(2 * np.pi * base * r * t + rng.uniform(0, 6.28)) * np.exp(-t / d) * a
    exc = bp(noise(N), 300, 2600, 2) * expdec(N, 0.010) * 0.9
    return (out * 0.45 + exc) * amp


def dirt(sec=0.45, amp=0.5):
    """흙·잔해가 흩어지는 꼬리 — 큰 타격 뒤에 깔면 '땅에서 벌어진 일'이 된다."""
    N = n(sec)
    grains = np.zeros(N)
    for _ in range(int(sec * 90)):
        at = rng.uniform(0.01, sec * 0.92)
        g = transient(0.006, 900, 5200, 0.0016) * rng.uniform(0.15, 0.6)
        place(grains, g, at)
    return (grains + bp(noise(N), 200, 1400, 2) * expdec(N, sec / 4.5) * 0.5) * amp


def rattle(sec=0.40, amp=0.5, dense=70):
    """갑옷·화살통이 흔들리는 금속 달그락."""
    N = n(sec)
    out = np.zeros(N)
    for _ in range(int(sec * dense)):
        at = rng.uniform(0, sec * 0.9)
        g = bp(noise(n(0.012)), 2200, 7000, 2) * expdec(n(0.012), 0.0035) * rng.uniform(0.2, 1.0)
        place(out, g, at)
    return out * amp


def crowd_shout(sec=0.75, amp=0.5):
    """멀리서 나는 함성 — 노이즈에 모음 포먼트를 씌우고 어둡게 깐다.
    사람 목소리를 흉내 내려 들면 실패한다. **'멀리 있는 무리'** 로만 들리면 성공이다."""
    N = n(sec)
    src = noise(N)
    v = np.zeros(N)
    for c, a in ((520, 1.0), (1080, 0.55), (2450, 0.22)):
        v += bp(src, c * 0.82, c * 1.22, 2) * a
    e = env(N, sec * 0.30, sec * 0.70, 1.6)
    # 여러 명이라 피치가 흔들린다
    wob = 1.0 + 0.25 * lp(noise(N), 7)
    return lp(v * e * wob, 4200) * amp


def war_drum(amp=1.0, low=False):
    """전쟁북 — 가죽 바디 + 깊은 서브. 자체강화 계열의 뼈대."""
    N = n(0.55)
    skin = bp(noise(N), 170, 1700, 2) * expdec(N, 0.052) * 1.40
    deep = sub(118 if not low else 92, 44 if not low else 36, 0.24, 0.020, 2.2) * 0.45
    tail = hp(lp(noise(N), 400), 90) * expdec(N, 0.14) * 0.30
    return sat(mix(skin, deep, tail) * amp, 1.6)


def horn(sec=0.9, f=78, amp=0.6):
    """낮은 뿔피리 — 홀수 배음 위주라 놋쇠처럼 들린다. 차임의 대체물이다."""
    N = n(sec)
    t = np.arange(N) / SR
    vib = 1.0 + 0.006 * np.sin(2 * np.pi * 5.2 * t)
    x = sum(tone(f * k * vib, N) * (0.9 / (k ** 0.92)) for k in (1, 2, 3, 4, 5, 7))
    breath = bp(noise(N), 400, 3400, 2) * 0.16
    e = env(N, sec * 0.34, sec * 0.66, 1.4)
    return lp(sat((x * 0.5 + breath) * e, 1.8), 3600) * amp


def whoosh(sec, f0, f1, q=1.4, curve=1.6, weight=0.55, edge=0.0):
    """휘두르는 소리 — 대역이 f0 에서 f1 로 쓸려 간다.
    ⚠ 저역 몸통(weight)만 깔면 주먹 휘두르는 소리다. **edge 로 날의 공진을 얹어야**
      칼·창이 된다(2026-08-19 사용자 지적: 「격투 느낌」의 절반이 여기서 나왔다)."""
    N = n(sec)
    sweep = np.geomspace(f0, f1, N)
    air = svf_bp(noise(N), sweep, q) * env(N, sec * 0.30, sec * 0.70, curve)
    # ⚠ 저역 몸통은 **아주 조금만**. 넉넉히 깔면 전 대역이 진흙이 된다(2026-08-19 실측:
    #   0.55~0.95 로 깔았더니 200Hz 이하가 전체의 95% 를 먹고 타격이 안 들렸다).
    low = hp(lp(noise(N), 300), 95) * env(N, sec * 0.42, sec * 0.58, curve) * weight * 0.22
    out = air + low
    if edge:
        out = out + edge_whistle(sec, f0 * 1.7, min(f1 * 1.9, 15000), edge)
    return out


def blade_hit(strength=1.0, bright=1.0, meat=1.0):
    """칼이 갑옷 입은 사람을 때리는 소리 = 마찰 + **쇳소리** + 살 + 서브.
    ⚠ 층별 비중은 진폭이 아니라 **에너지(진폭²×길이)** 로 봐야 한다. 서브는 길어서
      진폭이 같으면 트랜지언트의 수십 배가 된다 — 그래서 서브만 눈에 띄게 작게 준다.
    ⚠ 살(body)·서브를 키우고 쇠를 줄이면 **주먹질 소리**가 된다. 그 비율이 이 함수의 전부다."""
    N = n(0.42)
    out = np.zeros(N)
    place(out, transient(0.016, 2200 * bright, 12000, 0.0034) * 1.7, 0)
    place(out, blade_ring(0.15, 1750 * bright, 0.95, 0.040), 0.0004)
    place(out, metal_edge(0.10, (2100 * bright, 3600 * bright, 5600 * bright), 0.020, 0.85), 0.0006)
    place(out, body(0.20, 190, 1100, 0.038, 0.30) * 0.70 * meat, 0.0015)
    place(out, sub(150, 54, 0.10, 0.012, 2.8) * 0.24, 0.0025)
    return sat(out * strength, 1.45)


def blunt_hit(strength=1.0):
    """창대·방패가 부딪는 소리 — **나무 공진**이 주인공이고 쇠는 테두리만."""
    N = n(0.34)
    out = np.zeros(N)
    place(out, transient(0.012, 1100, 7000, 0.0030) * 1.25, 0)
    place(out, wood_thock(0.20, 250, 0.95), 0.0005)
    place(out, blade_ring(0.07, 2400, 0.28, 0.016), 0.0008)
    place(out, body(0.22, 150, 800, 0.045, 0.40) * 0.62, 0.001)
    place(out, sub(128, 50, 0.10, 0.013, 2.4) * 0.26, 0.002)
    return sat(out * strength, 1.4)


def pierce_hit(strength=1.0):
    """관통 — 짧고 젖은 소리. 쇠 성분을 거의 뺀다."""
    N = n(0.30)
    out = np.zeros(N)
    place(out, transient(0.010, 3000, 12000, 0.0024) * 1.20, 0)
    place(out, blade_ring(0.075, 2700, 0.46, 0.015), 0.0004)   # 창날이 갑옷을 긁고 든다
    place(out, body(0.17, 300, 2000, 0.024, 0.70) * 0.78, 0.0008)
    place(out, sub(140, 56, 0.08, 0.011, 2.6) * 0.20, 0.002)
    return sat(out * strength, 1.5)


def shaft_creak(sec=0.18, amp=0.4):
    """창대·활대가 삐걱이는 나무 소리."""
    N = n(sec)
    x = bp(noise(N), 380, 1700, 2)
    lfo = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(np.linspace(14, 30, N)) / SR)
    return x * lfo * env(N, sec * 0.45, sec * 0.55, 1.2) * amp


def string_draw(sec=0.5, amp=0.5):
    """시위를 당기는 삐걱 — 노이즈를 느리게 진폭 변조한다."""
    N = n(sec)
    creak = bp(noise(N), 600, 1900, 2)
    lfo = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(np.linspace(10, 24, N)) / SR)
    return creak * lfo * env(N, sec * 0.55, sec * 0.45, 1.1) * amp


def string_release(amp=1.0):
    """시위가 튕기는 순간 — 딱 소리 + 활대에 남는 낮은 진동."""
    N = n(0.26)
    # ⚠ 시위는 **줄**이다 — 튕기면 음정이 있는 떨림이 남는다. 그 떨림을 빼면 활이 아니라
    #   채찍·주먹 소리가 된다(2026-08-19 사용자 지적). 단 90ms 안에 죽여야 종소리가 안 된다.
    snap = bp(noise(N), 900, 7500, 2) * expdec(N, 0.009) * 1.40
    t = np.arange(N) / SR
    twang = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * a * np.exp(-t / d)
                for f, a, d in ((132.0, 0.70, 0.048), (266.0, 0.34, 0.034), (401.0, 0.17, 0.022)))
    creak = bp(noise(N), 400, 2200, 2) * expdec(N, 0.030) * 0.35   # 활대가 되돌아가며 삐걱
    thwack = body(0.16, 220, 1300, 0.024, 0.3) * 0.55
    low = sub(190, 70, 0.09, 0.011, 2.2) * 0.16
    return sat(mix(snap, twang * 0.62, creak, thwack, low) * amp, 1.5)


def arrow_fly(sec=0.40, p=0.0, amp=0.5):
    """화살 비행 — 좁은 대역이 위로 쓸린다(가까워지는 도플러)."""
    N = n(sec)
    a = svf_bp(noise(N), np.geomspace(2100, 5400, N), 0.32) * env(N, 0.02, sec * 0.95, 1.6)
    return pan(a * amp, p)


# ---------- 보병 ----------
def inf_skill1():
    """크게베기 — 한방. 준비 → 무거운 휘두름 → 큰 타격 → 잔해."""
    T = 1.15
    L, R = np.zeros(n(T)), np.zeros(n(T))
    pre = whoosh(0.20, 180, 420, 1.2, 1.2, 0.7, edge=0.22) * 0.35          # 치켜드는 소리
    pl, pr = pan(pre, -0.5)
    place(L, pl, 0.0); place(R, pr, 0.0)
    w = whoosh(0.34, 260, 1500, 1.3, 1.8, 0.85, edge=0.80) * 0.85          # 내려치는 궤적
    wl, wr = pan(w, -0.35)
    place(L, wl, 0.16); place(R, wr, 0.16)
    h = blade_hit(1.15, 1.0, 1.15)
    place(L, h, 0.47); place(R, h * 0.97, 0.4715)
    place(L, dirt(0.40, 0.30), 0.50); place(R, dirt(0.40, 0.28), 0.505)
    return L, R


def inf_skill2():
    """범위 — 회전베기. 두 번 돌며 여럿을 스친다."""
    T = 1.30
    L, R = np.zeros(n(T)), np.zeros(n(T))
    for st, p0, p1 in [(0.0, -0.95, 0.95), (0.34, 0.95, -0.95)]:
        w = whoosh(0.38, 200, 1250, 1.2, 1.5, 0.8, edge=0.72) * 0.7
        a = np.linspace(p0, p1, len(w))
        place(L, w * np.cos((a + 1) * np.pi / 4), st)
        place(R, w * np.sin((a + 1) * np.pi / 4), st)
    for t, p, s in [(0.30, -0.7, 0.72), (0.36, -0.1, 0.62), (0.42, 0.6, 0.68),
                    (0.64, 0.6, 0.66), (0.70, -0.2, 0.58), (0.76, -0.7, 0.74)]:
        hl, hr = pan(blade_hit(s, 0.95, 1.0), p)
        place(L, hl, t); place(R, hr, t)
    boom = sub(112, 44, 0.26, 0.024, 2.2) * 0.42                # 마무리 저역
    place(L, boom, 0.76); place(R, boom, 0.762)
    place(L, dirt(0.45, 0.26), 0.78); place(R, dirt(0.45, 0.24), 0.785)
    return L, R


def inf_skill3():
    """연속공격 — 점점 빨라지는 4연타. 앞은 건조하게, 마지막만 크게."""
    T = 1.10
    L, R = np.zeros(n(T)), np.zeros(n(T))
    at, gap = 0.0, 0.195
    for i, p in enumerate([-0.55, 0.45, -0.3, 0.55]):
        w = whoosh(max(0.09, gap * 0.7), 320, 1700 + i * 220, 1.5, 2.0, 0.5, edge=0.62) * (0.38 + 0.04 * i)
        wl, wr = pan(w, p * 0.8)
        place(L, wl, at); place(R, wr, at)
        hl, hr = pan(blade_hit(0.60 + 0.10 * i, 1.0 + 0.06 * i, 0.85), p)
        place(L, hl, at + gap * 0.58); place(R, hr, at + gap * 0.58)
        at += gap
        gap *= 0.80
    fin = blade_hit(1.25, 0.9, 1.25)
    place(L, fin, at + 0.03); place(R, fin * 0.97, at + 0.032)
    place(L, dirt(0.34, 0.22), at + 0.06); place(R, dirt(0.34, 0.2), at + 0.065)
    return L, R


def inf_skill4():
    """자체강화 — 북 두 방 · 뿔피리 · 갑옷 · 멀리서 함성. **차임 없음.**"""
    T = 1.55
    L, R = np.zeros(n(T)), np.zeros(n(T))
    d1 = war_drum(0.95)
    place(L, d1, 0.0); place(R, d1 * 0.98, 0.003)
    d2 = war_drum(0.85, low=True)
    place(L, d2, 0.30); place(R, d2 * 0.98, 0.303)
    hn = horn(0.80, 116, 0.34)
    place(L, hn, 0.16); place(R, hn * 0.97, 0.168)
    place(L, rattle(0.42, 0.72), 0.02); place(R, rattle(0.42, 0.68), 0.03)
    dr = mix(metal_edge(0.26, (1900, 3300, 5200), 0.070, 0.62),
             blade_ring(0.13, 2300, 0.55, 0.036))          # 칼을 뽑아 드는 소리
    place(L, dr, 0.05); place(R, dr * 0.95, 0.056)
    sh = crowd_shout(0.80, 0.60)
    place(L, sh, 0.52); place(R, sh * 0.96, 0.527)
    d3 = war_drum(1.0)
    place(L, d3, 0.86); place(R, d3 * 0.98, 0.863)
    return L, R


# ---------- 창병 ----------
def spear_skill1():
    """크게 찌르기 — 짧게 감았다 한 번에 꿰뚫는다."""
    T = 0.95
    L, R = np.zeros(n(T)), np.zeros(n(T))
    place(L, shaft_creak(0.16, 0.30), 0.0); place(R, shaft_creak(0.16, 0.28), 0.004)
    w = whoosh(0.20, 600, 2600, 0.6, 2.4, 0.45, edge=0.55) * 0.75          # 좁고 빠른 궤적
    wl, wr = pan(w, -0.25)
    place(L, wl, 0.10); place(R, wr, 0.10)
    h = pierce_hit(1.2)
    place(L, h, 0.29); place(R, h * 0.97, 0.2915)
    bl = blunt_hit(0.55)                                        # 자루가 몸에 부딪는 뒷소리
    place(L, bl, 0.302); place(R, bl * 0.95, 0.3035)
    place(L, dirt(0.30, 0.20), 0.33); place(R, dirt(0.30, 0.18), 0.335)
    return L, R


def spear_skill2():
    """범위 — 긴 창을 크게 휩쓴다. 궤적이 길고 낮다."""
    T = 1.25
    L, R = np.zeros(n(T)), np.zeros(n(T))
    w = whoosh(0.60, 240, 1450, 1.1, 1.3, 0.45, edge=0.58) * 0.9
    a = np.linspace(-1.0, 1.0, len(w))
    place(L, w * np.cos((a + 1) * np.pi / 4), 0.0)
    place(R, w * np.sin((a + 1) * np.pi / 4), 0.0)
    for t, p, s in [(0.32, -0.85, 0.62), (0.40, -0.3, 0.74), (0.48, 0.3, 0.68), (0.56, 0.85, 0.78)]:
        hl, hr = pan(mix(blunt_hit(s * 0.78), pierce_hit(s * 0.95)), p)
        place(L, hl, t); place(R, hr, t)
    boom = sub(104, 42, 0.28, 0.026, 2.2) * 0.45
    place(L, boom, 0.56); place(R, boom, 0.562)
    place(L, dirt(0.50, 0.30), 0.58); place(R, dirt(0.50, 0.28), 0.585)
    return L, R


def spear_skill3():
    """연속 찌르기 — 5연. 짧고 마른 관통음이 리듬을 만든다."""
    T = 1.10
    L, R = np.zeros(n(T)), np.zeros(n(T))
    at, gap = 0.0, 0.175
    for i, p in enumerate([-0.4, 0.35, -0.25, 0.45, 0.0]):
        w = whoosh(0.075, 700, 2900 + i * 200, 0.95, 2.6, 0.35, edge=0.45) * 0.45
        wl, wr = pan(w, p)
        place(L, wl, at); place(R, wr, at)
        h = mix(pierce_hit(0.62 + 0.09 * i), blunt_hit(0.26 + 0.05 * i))
        hl, hr = pan(h, p)
        place(L, hl, at + 0.068); place(R, hr, at + 0.068)
        at += gap
        gap *= 0.87
    return L, R


def spear_skill4():
    """자체강화 — 창대를 땅에 두 번 찍는다. 흙이 튀고 갑옷이 울린다."""
    T = 1.55
    L, R = np.zeros(n(T)), np.zeros(n(T))
    for t, amp in ((0.02, 1.0), (0.34, 0.86)):
        st = mix(transient(0.016, 700, 5000, 0.0034) * 1.0 * amp,
                 body(0.30, 130, 820, 0.052, 0.5) * 1.05 * amp,
                 sub(105, 44, 0.20, 0.018, 2.6) * 0.52 * amp)
        st = sat(st, 1.6)
        place(L, st, t); place(R, st * 0.98, t + 0.003)
        place(L, dirt(0.42, 0.34 * amp), t + 0.01); place(R, dirt(0.42, 0.32 * amp), t + 0.014)
    hn = horn(0.72, 104, 0.30)
    place(L, hn, 0.20); place(R, hn * 0.97, 0.208)
    place(L, rattle(0.45, 0.72), 0.04); place(R, rattle(0.45, 0.68), 0.05)
    dr = mix(metal_edge(0.24, (1700, 3000, 4800), 0.065, 0.55),
             wood_thock(0.18, 220, 0.5))                   # 창대를 고쳐 잡는 소리
    place(L, dr, 0.06); place(R, dr * 0.95, 0.066)
    sh = crowd_shout(0.75, 0.56)
    place(L, sh, 0.56); place(R, sh * 0.96, 0.566)
    # ⚠ 마무리 타격이 없으면 끝을 뿔피리 혼자 물고 늘어져 다시 '악기 소리'가 된다
    #   (2026-08-19 실측: 꼬리 첨도가 중앙값의 2만 배까지 솟았다).
    fin = mix(transient(0.016, 700, 5000, 0.0034) * 0.9,
              body(0.30, 130, 820, 0.052, 0.5) * 0.95,
              sub(105, 44, 0.20, 0.018, 2.6) * 0.46)
    fin = sat(fin, 1.6)
    place(L, fin, 0.92); place(R, fin * 0.98, 0.923)
    place(L, dirt(0.40, 0.30), 0.94); place(R, dirt(0.40, 0.28), 0.945)
    return L, R


# ---------- 궁병 ----------
def arc_skill1():
    """크게 조준 — 길게 당겼다 놓고, 화살이 날아가 꽂힌다."""
    T = 1.35
    L, R = np.zeros(n(T)), np.zeros(n(T))
    d = string_draw(0.50, 0.55)
    place(L, d, 0.0); place(R, d * 0.95, 0.006)
    place(L, shaft_creak(0.30, 0.22), 0.10); place(R, shaft_creak(0.30, 0.20), 0.108)
    rel = string_release(1.15)
    place(L, rel, 0.52); place(R, rel * 0.97, 0.5215)
    fl, fr = arrow_fly(0.52, 0.0, 0.62)
    place(L, fl, 0.55); place(R, fr, 0.55)
    h = pierce_hit(0.85)                                        # 멀리서 꽂히는 소리
    hl, hr = pan(h * 0.8, 0.1)
    place(L, hl, 1.02); place(R, hr, 1.022)
    return L, R


def arc_skill2():
    """멀티샷 — 한 번에 부채꼴로 흩뿌린다."""
    T = 1.20
    L, R = np.zeros(n(T)), np.zeros(n(T))
    d = string_draw(0.24, 0.40)
    place(L, d, 0.0); place(R, d, 0.004)
    rel = string_release(1.2)
    place(L, rel, 0.26); place(R, rel * 0.97, 0.2615)
    for i, p in enumerate([-0.95, -0.5, 0.0, 0.5, 0.95]):
        fl, fr = arrow_fly(0.46, p, 0.42)
        place(L, fl, 0.29 + i * 0.014); place(R, fr, 0.29 + i * 0.014)
    for i, (t, p) in enumerate([(0.86, -0.7), (0.90, 0.0), (0.95, 0.65)]):
        h = pierce_hit(0.55 - 0.06 * i)
        hl, hr = pan(h, p)
        place(L, hl, t); place(R, hr, t)
    return L, R


def arc_skill3():
    """연속발사 — 4연발. 릴리즈가 점점 촘촘해진다."""
    T = 1.20
    L, R = np.zeros(n(T)), np.zeros(n(T))
    at, gap = 0.0, 0.235
    for i, p in enumerate([-0.5, 0.4, -0.3, 0.55]):
        r = string_release(0.78 + 0.07 * i)
        rl, rr = pan(r, p * 0.5)
        place(L, rl, at); place(R, rr, at)
        fl, fr = arrow_fly(0.32, p, 0.40)
        place(L, fl, at + 0.03); place(R, fr, at + 0.03)
        h = pierce_hit(0.42)
        hl, hr = pan(h, p * 0.8)
        place(L, hl, at + 0.20); place(R, hr, at + 0.20)
        at += gap
        gap *= 0.88
    return L, R


def arc_skill4():
    """자체강화 — 활대에 힘이 실리는 저역 + 북 한 방 + 화살통 달그락. **차임 없음.**"""
    T = 1.50
    L, R = np.zeros(n(T)), np.zeros(n(T))
    hn = horn(0.95, 128, 0.34)
    place(L, hn, 0.0); place(R, hn * 0.97, 0.006)
    d = war_drum(0.80)
    place(L, d, 0.06); place(R, d * 0.98, 0.063)
    place(L, rattle(0.55, 0.66, 90), 0.10); place(R, rattle(0.55, 0.62, 90), 0.11)
    dr = string_draw(0.55, 0.42)
    place(L, dr, 0.42); place(R, dr * 0.94, 0.428)
    rel = string_release(0.70)
    place(L, rel, 0.92); place(R, rel * 0.96, 0.9215)
    sh = crowd_shout(0.70, 0.46)
    place(L, sh, 0.60); place(R, sh * 0.96, 0.607)
    return L, R


# 병종 · 파일명 · 함수 · 잔향(t60, mix) · 컴프(threshold, ratio)
SPEC = [
    ('inf',   'skill1_cleave',    inf_skill1,   0.34, 0.20, 0.26, 4.5),
    ('inf',   'skill2_sweep',     inf_skill2,   0.36, 0.22, 0.26, 4.5),
    ('inf',   'skill3_flurry',    inf_skill3,   0.28, 0.16, 0.24, 5.0),
    ('inf',   'skill4_buff',      inf_skill4,   0.55, 0.26, 0.30, 3.5),
    ('spear', 'skill1_thrust',    spear_skill1, 0.30, 0.18, 0.26, 4.5),
    ('spear', 'skill2_sweep',     spear_skill2, 0.36, 0.22, 0.26, 4.5),
    ('spear', 'skill3_flurry',    spear_skill3, 0.28, 0.16, 0.24, 5.0),
    ('spear', 'skill4_buff',      spear_skill4, 0.55, 0.26, 0.30, 3.5),
    ('arc',   'skill1_aimshot',   arc_skill1,   0.40, 0.20, 0.28, 4.0),
    ('arc',   'skill2_multishot', arc_skill2,   0.40, 0.20, 0.28, 4.0),
    ('arc',   'skill3_rapid',     arc_skill3,   0.32, 0.17, 0.26, 4.5),
    ('arc',   'skill4_buff',      arc_skill4,   0.50, 0.24, 0.30, 3.5),
]


def write_wav(path, st):
    d = (np.clip(st, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(d.tobytes())


def measure_lufs(path):
    """ffmpeg 로 통합 라우드니스를 잰다. 못 재면 None — 그때는 보정을 건너뛴다."""
    p = subprocess.run(['ffmpeg', '-i', path, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'],
                       capture_output=True, text=True, errors='ignore')
    m = re.findall(r'I:\s*(-?\d+\.?\d*)\s*LUFS', p.stderr)
    return float(m[-1]) if m else None


def finish(L, R, thr, ratio, peak=0.935):
    """정리 → 컴프 → 새추 → 공기 → 피크 정렬 → 짧은 페이드. 순서를 바꾸면 무게가 빠진다."""
    # 45Hz 아래는 안 들리면서 헤드룸만 먹는다 — 잘라야 나머지가 커진다.
    L, R = hp(L, 45), hp(R, 45)
    L, R = comp(L, thr, ratio), comp(R, thr, ratio)
    L, R = sat(L * 1.05, 1.35), sat(R * 1.05, 1.35)
    # 고역 셸프 — 날붙이·시위의 '날'을 되살린다. 없으면 담요를 덮은 소리가 된다.
    L, R = L + hp(L, 3200) * 0.95, R + hp(R, 3200) * 0.95
    m = max(np.max(np.abs(L)), np.max(np.abs(R)), 1e-9)
    L, R = L / m * peak, R / m * peak
    f = n(0.005)
    for a in (L, R):
        a[:f] *= np.linspace(0, 1, f)
        a[-f:] *= np.linspace(1, 0, f)
    return np.stack([L, R], axis=1)



# =====================================================================
#  v2 덮어쓰기 — 「딩딩 · 빈약」 을 「굵직한 쇳소리 + 웅장」 으로
#
#  ⚠ 2026-08-19 실측(12종 FFT). 옛 판이 왜 딩딩거렸는지는 감이 아니라 숫자로 나온다:
#        20~120Hz   평균 29%
#      120~1200Hz   평균 13%   ← 굵직함이 사는 자리가 통째로 비었다
#      1.2k~16kHz   평균 58%
#    arc/skill1 은 에너지의 91.5% 가 1.2kHz 위였다(= 정의상 차임벨).
#    inf/skill1(대검 내리치기)은 120~400Hz 가 0.9% 였다(= 물리적으로 불가능).
#
#  범인 셋:
#    (1) blade_ring 이 순수 사인 7개 — 마찰 노이즈가 9ms 에 죽고 사인만 남는다. 그게 「딩」.
#    (2) finish() 의 hp(x,3200)*0.95 한 줄 = 3.2kHz 위 +6dB.
#    (3) 저중역(120~1200Hz) 레이어가 아예 없었다.
#
#  이 블록은 원본 함수를 지우지 않는다 — 같은 이름으로 다시 정의해 덮을 뿐이다.
#  되돌리려면 이 블록만 지우면 원본 소리로 돌아간다.
# =====================================================================

def reso(x, f, q):
    """2극 공진기. **맞은 쇠와 종을 가르는 것이 이 함수다** — 종은 사인이 울리는 것이고,
    맞은 쇠는 '노이즈가 공진을 통과' 하는 것이다. 출력은 분산 1 로 맞춰 돌려준다."""
    f = min(f, SR * 0.45)
    r = np.exp(-np.pi * f / (q * SR))
    y = lfilter([1.0 - r], [1.0, -2 * r * np.cos(2 * np.pi * f / SR), r * r], x)
    s = y.std()
    return y / s if s > 1e-9 else y


def steel_mass(sec=0.40, base=200, amp=1.0, tau=0.16):
    """신설 — 쇳덩이의 '무게'. 옛 판에 통째로 빠져 있던 120~1200Hz 를 메운다.
    큰 칼·갑옷·투구가 맞을 때 몸에 오는 그 둔중한 울림이 여기서 나온다.
    ⚠ 비조화비다. 정수배로 두면 음정이 생겨 다시 악기가 된다."""
    # ⚠ Q 를 높게 주면 굵기가 아니라 **음정**이 생긴다. 1차 판이 Q=22 였는데 꼬리에서
    #   202~217Hz(보병)·265~282Hz(창병) 한 줄이 울었다 — 굵어진 게 아니라 조율된 것이다.
    #   Q 를 반으로 내리면 대역이 넓어져 '음' 이 아니라 '덩어리' 로 들린다.
    # ⚠ 기음 흔들림도 넓게. 좁으면 연타에서 같은 줄이 겹쳐 쌓인다(옛 blade_ring 과 같은 병).
    base = base * rng.uniform(0.80, 1.25)
    N = n(sec)
    src = noise(N)
    out = np.zeros(N)
    for i, r in enumerate((1.0, 1.58, 2.31, 3.14, 4.26)):
        out += reso(src, base * r, 10.0 - i * 1.3) * expdec(N, tau * (0.76 ** i)) * (0.78 ** i)
    return sat(out * amp * 0.30, 1.9)


def war_drum(amp=1.0, low=False):
    """v2 — 44Hz 로 처박는 서브를 줄이고 가죽 몸통을 키웠다.
    ⚠ 자체강화 2종이 옛 판에서 sub 71~87% 였던 주범이 이 층의 deep 이다.
      북은 '배가 울리는' 소리지 '땅이 꺼지는' 소리가 아니다."""
    N = n(0.55)
    skin = bp(noise(N), 190, 2100, 2) * expdec(N, 0.058) * 1.85
    ring = steel_mass(0.28, 240 if not low else 195, 0.38, 0.078)
    deep = sub(124 if not low else 98, 52 if not low else 44, 0.22, 0.020, 2.2) * 0.22
    tail = hp(lp(noise(N), 520), 120) * expdec(N, 0.15) * 0.34
    return sat(mix(skin, ring, deep, tail) * amp, 1.6)


def brass(sec=0.75, f=92, amp=0.32, rise=None, growl=0.6):
    """신설 — 낮은 금관. **워크래프트2 의 '웅장' 은 타격이 아니라 이 층에서 나온다.**
    타격음을 아무리 키워도 웅장해지지 않는다. 밑에 깔리는 놋쇠가 그걸 만든다.
    ⚠ 2.6kHz 위로 올리지 말 것 — 올리면 팡파르가 아니라 카주가 된다."""
    N = n(sec)
    t = np.arange(N) / SR
    rise = sec * 0.22 if rise is None else rise
    vib = 1.0 + 0.005 * np.sin(2 * np.pi * 5.0 * t) * np.minimum(1.0, t / 0.28)
    x = np.zeros(N)
    for det in (0.997, 1.004):            # 두 목소리 — 완전 순음이면 전자 오르간이 된다
        for k in range(1, 13):
            x += np.sin(2 * np.pi * f * det * k * vib * t + rng.uniform(0, 6.28)) / (k ** 1.12) * 0.5
    x = lp(sat(x * 0.45, 2.0 + growl * 2.2), 2600)
    # ⚠ 꼬리를 지수로 눌러 **타격보다 먼저 죽인다**. 안 그러면 스킬을 연달아 쓸 때
    #   앞 소리의 금관이 다음 타격 위에 남아 「삐—」 하고 걸린다
    #   (2026-08-19 실측: 꼬리 순음성이 26 → 36084 로 1400배 뛰었다).
    e = env(N, rise, max(1e-3, sec - rise), 1.5) * np.exp(-t / (sec * 0.40))
    breath = bp(noise(N), 800, 4200, 2) * e * 0.05 * growl
    return (x * e + breath) * amp


def blade_ring(sec=0.16, base=1900, amp=0.6, tau=0.042):
    """v2 — 사인을 주역에서 끌어내리고 **노이즈 공진**을 주역으로 올렸다.
    기음도 0.62 배로 낮춘다(큰 날은 낮게 운다). 옛 판의 사인 7개가 「딩」 의 본체였다."""
    base = base * rng.uniform(0.87, 1.15) * 0.74
    N = n(sec)
    t = np.arange(N) / SR
    src = noise(N)
    ring = np.zeros(N)
    for i, r in enumerate((1.0, 1.47, 2.09, 2.71, 3.53)):
        ring += reso(src, base * r, 24.0 - i * 3.0) * expdec(N, tau * (0.72 ** i)) * (0.82 ** i)
    sine = np.zeros(N)                      # 사인은 '심' 으로만 아주 조금 남긴다
    for i, r in enumerate((1.0, 1.47, 2.09)):
        sine += (np.sin(2 * np.pi * base * r * t + rng.uniform(0, 6.28))
                 * np.exp(-t / (tau * (0.72 ** i))) * (0.85 ** i))
    friction = bp(noise(N), base * 0.8, min(base * 3.0, 16000), 2) * expdec(N, 0.014) * 0.9
    return (ring * 0.34 + sine * 0.10 + friction * 1.05) * amp


def blade_hit(strength=1.0, bright=1.0, meat=1.0):
    """v2 — steel_mass 를 뼈대로 올리고 트랜지언트·쇠날의 고역 비중을 내렸다."""
    N = n(0.60)
    out = np.zeros(N)
    place(out, transient(0.016, 2300 * bright, 12000, 0.0034) * 1.85, 0)
    place(out, blade_ring(0.16, 1750 * bright, 0.78, 0.045), 0.0004)
    place(out, metal_edge(0.13, (2100 * bright, 3600 * bright, 5500 * bright), 0.030, 1.10), 0.0006)
    place(out, steel_mass(0.34, 205, 0.66, 0.100) * meat, 0.0010)          # 굵직함의 본체
    place(out, body(0.30, 150, 900, 0.075, 0.30) * 0.95 * meat, 0.0015)
    place(out, sub(150, 52, 0.20, 0.018, 2.8) * 0.34, 0.0025)
    return sat(out * strength, 1.55)


def blunt_hit(strength=1.0):
    """v2 — 나무 공진 + 쇳덩이 몸통."""
    N = n(0.52)
    out = np.zeros(N)
    place(out, transient(0.012, 900, 5500, 0.0030) * 0.85, 0)
    place(out, wood_thock(0.22, 235, 0.90), 0.0005)
    place(out, steel_mass(0.28, 175, 0.48, 0.090), 0.0008)
    place(out, blade_ring(0.08, 2400, 0.18, 0.018), 0.0010)
    place(out, body(0.32, 130, 700, 0.085, 0.40) * 0.85, 0.001)
    place(out, sub(128, 48, 0.20, 0.019, 2.4) * 0.36, 0.002)
    return sat(out * strength, 1.5)


def pierce_hit(strength=1.0):
    """v2 — 관통은 여전히 짧고 젖은 소리지만, 갑옷이 울리는 저중역을 넣었다.
    이게 없어서 궁병 전체가 91% 고역이었다."""
    N = n(0.44)
    out = np.zeros(N)
    place(out, transient(0.010, 2700, 11000, 0.0024) * 1.05, 0)
    place(out, blade_ring(0.08, 2700, 0.42, 0.016), 0.0004)
    place(out, steel_mass(0.24, 250, 0.44, 0.072), 0.0007)
    place(out, body(0.24, 240, 1600, 0.045, 0.70) * 0.90, 0.0008)
    place(out, sub(140, 54, 0.16, 0.015, 2.6) * 0.30, 0.002)
    return sat(out * strength, 1.5)


def string_release(amp=1.0):
    """v2 — 시위의 '딱' 은 그대로 두고 활대가 먹는 저중역을 크게 올렸다."""
    N = n(0.34)
    t = np.arange(N) / SR
    snap = bp(noise(N), 800, 6800, 2) * expdec(N, 0.010) * 1.25
    twang = sum(np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * a * np.exp(-t / d)
                for f, a, d in ((128.0, 0.80, 0.070), (258.0, 0.36, 0.046), (389.0, 0.16, 0.026)))
    creak = bp(noise(N), 350, 1900, 2) * expdec(N, 0.038) * 0.35
    thwack = body(0.24, 170, 1000, 0.055, 0.3) * 0.80
    limb = steel_mass(0.22, 185, 0.28, 0.062)          # 활대가 되튀며 먹는 무게
    low = sub(180, 62, 0.16, 0.016, 2.2) * 0.30
    return sat(mix(snap, twang * 0.70, creak, thwack, limb, low) * amp, 1.5)


def arrow_fly(sec=0.40, p=0.0, amp=0.5):
    """v2 — 쓸림 대역을 한 옥타브 내렸다. 옛 판(2.1k→5.4k)이 '띵띵' 의 한 축이었다."""
    N = n(sec)
    a = svf_bp(noise(N), np.geomspace(1500, 4200, N), 0.33) * env(N, 0.02, sec * 0.95, 1.6)
    a = a + hp(lp(noise(N), 700), 220) * env(N, 0.03, sec * 0.9, 1.6) * 0.22
    return pan(a * amp, p)


def finish(L, R, thr, ratio, peak=0.935):
    """v2 톤 밸런스. 옛 판의 마지막 줄 hp(x,3200)*0.95 가 3.2kHz 위를 +6dB 올렸다 —
    「가벼운 느낌」 의 절반이 그 한 줄이었다. 반대로 기울인다."""
    L, R = hp(L, 46), hp(R, 46)
    # 100Hz 아래는 -6dB. 스피커에서 안 들리면서 굵직함의 자리를 밀어낸다.
    L, R = L - lp(L, 100) * 0.50, R - lp(R, 100) * 0.50
    # 120~640Hz 를 들어올린다 — 비어 있던 굵직함의 자리
    L = L + lp(hp(L, 130), 560) * 0.22
    R = R + lp(hp(R, 130), 560) * 0.22
    L, R = comp(L, thr, ratio), comp(R, thr, ratio)
    L, R = sat(L * 1.10, 1.60), sat(R * 1.10, 1.60)
    L, R = L - hp(L, 7500) * 0.18, R - hp(R, 7500) * 0.18      # 쇳가루 같은 초고역만 깎는다
    L, R = L + hp(L, 1900) * 0.95, R + hp(R, 1900) * 0.95      # 날의 존재감은 조금 남긴다
    m = max(np.max(np.abs(L)), np.max(np.abs(R)), 1e-9)
    L, R = L / m * peak, R / m * peak
    f = n(0.005)
    for a in (L, R):
        a[:f] *= np.linspace(0, 1, f)
        a[-f:] *= np.linspace(1, 0, f)
    return np.stack([L, R], axis=1)


def spear_skill4():
    """v2 — 땅을 찍는 서브를 절반으로 줄이고 그 무게를 쇳덩이 공진으로 옮겼다.
    ⚠ 이 한 종만 옛 판에서 sub 87%(v2 1차에서도 68%) 였다. 땅 찍기가 두 번 + 마무리 한 번,
      즉 sub() 가 세 번 겹치는 유일한 스킬이라 전역 보정만으로는 안 잡힌다."""
    T = 1.55
    L, R = np.zeros(n(T)), np.zeros(n(T))
    for t, amp in ((0.02, 1.0), (0.34, 0.86)):
        st = mix(transient(0.016, 900, 6500, 0.0034) * 1.15 * amp,
                 steel_mass(0.30, 175, 0.68, 0.098) * amp,
                 body(0.30, 150, 950, 0.058, 0.5) * 1.15 * amp,
                 sub(112, 52, 0.18, 0.016, 2.6) * 0.24 * amp)
        st = sat(st, 1.6)
        place(L, st, t); place(R, st * 0.98, t + 0.003)
        place(L, dirt(0.42, 0.34 * amp), t + 0.01); place(R, dirt(0.42, 0.32 * amp), t + 0.014)
    hn = horn(0.72, 104, 0.30)
    place(L, hn, 0.20); place(R, hn * 0.97, 0.208)
    place(L, rattle(0.45, 0.72), 0.04); place(R, rattle(0.45, 0.68), 0.05)
    dr = mix(metal_edge(0.26, (2200, 3800, 5800), 0.075, 1.45),
             wood_thock(0.18, 220, 0.5),
             blade_ring(0.14, 2500, 0.60, 0.034))
    place(L, dr, 0.06); place(R, dr * 0.95, 0.066)
    sh = crowd_shout(0.75, 0.56)
    place(L, sh, 0.56); place(R, sh * 0.96, 0.566)
    fin = mix(transient(0.016, 900, 6500, 0.0034) * 1.05,
              steel_mass(0.30, 175, 0.64, 0.098),
              body(0.30, 150, 950, 0.058, 0.5) * 1.05,
              sub(112, 52, 0.18, 0.016, 2.6) * 0.22)
    fin = sat(fin, 1.6)
    place(L, fin, 0.92); place(R, fin * 0.98, 0.923)
    place(L, dirt(0.40, 0.30), 0.94); place(R, dirt(0.40, 0.28), 0.945)
    return L, R


def arc_skill4():
    """v2 — 저중역 74.6% 로 먹먹했다. 화살통·활고리가 부딪는 쇳소리를 얹어 균형을 잡는다.
    **차임 없음** 은 옛 판 그대로 지킨다."""
    T = 1.50
    L, R = np.zeros(n(T)), np.zeros(n(T))
    hn = horn(0.95, 128, 0.30)
    place(L, hn, 0.0); place(R, hn * 0.97, 0.006)
    d = war_drum(0.80)
    place(L, d, 0.06); place(R, d * 0.98, 0.063)
    place(L, rattle(0.55, 0.86, 110), 0.10); place(R, rattle(0.55, 0.82, 110), 0.11)
    qv = mix(metal_edge(0.22, (2400, 4100, 6200), 0.040, 1.20),
             blade_ring(0.10, 2900, 0.42, 0.022))        # 화살촉이 통 안에서 부딪는 소리
    place(L, qv, 0.16); place(R, qv * 0.95, 0.168)
    dr = string_draw(0.55, 0.42)
    place(L, dr, 0.42); place(R, dr * 0.94, 0.428)
    rel = string_release(0.70)
    place(L, rel, 0.92); place(R, rel * 0.96, 0.9215)
    sh = crowd_shout(0.70, 0.46)
    place(L, sh, 0.60); place(R, sh * 0.96, 0.607)
    return L, R


# --- 금관 베드: 스킬마다 밑에 깔리는 놋쇠. 없으면 아무리 때려도 웅장해지지 않는다 ---
BRASS_BED = {
    'skill1_cleave':    (0.58,  87, 0.26, 0.30),   # (길이초, 기음Hz, 크기, 시작초)
    'skill2_sweep':     (0.64,  82, 0.22, 0.20),
    'skill3_flurry':    (0.44,  98, 0.15, 0.34),
    'skill4_buff':      (0.90,  78, 0.38, 0.06),
    'skill1_thrust':    (0.52,  92, 0.23, 0.18),
    'skill1_aimshot':   (0.58,  98, 0.42, 0.44),
    'skill2_multishot': (0.48, 104, 0.19, 0.18),
    'skill3_rapid':     (0.44, 110, 0.14, 0.30),
}


def _bed(fn, name):
    spec = BRASS_BED.get(name)
    if not spec:
        return fn
    sec, f0, amp, at = spec

    def g():
        L, R = fn()
        b = brass(sec, f0, amp)
        place(L, b, at)
        place(R, b * 0.97, at + 0.006)
        return L, R
    return g


# 잔향을 길고 어둡게 — 워크래프트2 의 소리는 벌판이 아니라 홀 안에서 난다
# ⚠ fn 을 그대로 쓰면 안 된다 — SPEC 은 이 블록보다 **먼저** 만들어져서 원본 함수 객체를
#   붙잡고 있다. 위에서 같은 이름으로 다시 정의해도 SPEC 안의 것은 옛것 그대로다.
#   (2026-08-19 실측: spear_skill4 를 새로 써도 sub 67.9% 가 한 톨도 안 변했다.)
#   blade_hit·finish 같은 '안에서 불리는' 함수는 호출 시점에 찾으므로 이 문제가 없다.
SPEC = [(c, nm, _bed(globals().get(fn.__name__, fn), nm),
         rvt * 1.75, min(0.42, rvm * 1.55), cthr, crat)
        for c, nm, fn, rvt, rvm, cthr, crat in SPEC]

made = []
for cls, name, fn, rvt, rvm, cthr, crat in SPEC:
    L, R = fn()
    pk = max(np.max(np.abs(L)), np.max(np.abs(R)))
    assert pk < 50, '{}/{} 필터 발진: peak={:.3g}'.format(cls, name, pk)
    L, R = reverb(L, rvt, rvm), reverb(R, rvt, rvm)
    st = finish(L, R, cthr, crat)

    d = os.path.join(OUT, cls)
    os.makedirs(d, exist_ok=True)
    wav = os.path.join(d, name + '.wav')
    mp3 = os.path.join(d, name + '.mp3')
    write_wav(wav, st)

    # 게임의 다른 효과음과 같은 체감 크기로 맞춘다 — 피크만 맞추면 스킬만 작게 들린다.
    # ⚠ 한 번만 재서 맞추면 안 된다 — 넘치는 것을 눌러 담는 과정에서 크기가 다시 바뀌어
    #   실측 −9.7~−14.6 LUFS 로 벌어졌다(2026-08-19). 목표에 들 때까지 재고 고친다.
    lufs2, cur = None, st
    for _ in range(4):
        lufs2 = measure_lufs(wav)
        if lufs2 is None or abs(lufs2 - TARGET_LUFS) < 0.3:
            break
        cur = cur * (10 ** ((TARGET_LUFS - lufs2) / 20.0))
        m = np.max(np.abs(cur))
        if m > 0.97:                       # 넘치면 눌러서 담는다(자르지 않는다)
            cur = sat(cur * (0.97 / m) * 1.06, 1.25) * 0.97
        write_wav(wav, cur)

    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav,
                    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2', mp3],
                   check=True)
    os.remove(wav)
    made.append((cls, name, len(st) / SR, os.path.getsize(mp3), lufs2))

for c, nm, dur, sz, lu in made:
    print("{:6} {:18} {:.2f}s  {:5.1f}KB  {}".format(
        c, nm, dur, sz / 1024, "{:.1f} LUFS".format(lu) if lu is not None else "(미측정)"))
print("\n총 {}종".format(len(made)))
