# -*- coding: utf-8 -*-
"""강남 4국 대장전 — 병종별 스킬 효과음 12종 합성 (외부 서비스 없이 절차적 생성)."""
import numpy as np, os, subprocess, sys, wave
from scipy.signal import fftconvolve

SR = 44100
rng = np.random.default_rng(20260818)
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


def svf_bp(x, fc, q=1.2):
    """시변 대역통과(Chamberlin SVF). fc 가 배열이면 대역이 그걸 따라 쓸려 간다 = 휙 지나가는 소리."""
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


def svf_lp(x, fc, q=0.8):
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
        out[i] = low
    return out


def tone(freq, N, phase=0.0):
    """freq 는 스칼라 또는 배열(글리산도)."""
    f = np.broadcast_to(np.asarray(freq, dtype=float), (N,))
    return np.sin(2 * np.pi * np.cumsum(f) / SR + phase)


def metal(N, base, ratios, decays, amps):
    """비조화 배음 다발 = 금속. 종·칼·투구가 전부 이 모양이다."""
    out = np.zeros(N)
    t = np.arange(N) / SR
    for r, d, a in zip(ratios, decays, amps):
        out += a * np.sin(2 * np.pi * base * r * t + rng.uniform(0, 6.28)) * np.exp(-t / d)
    return out


def whoosh(sec, f0, f1, q=1.6, curve=1.6):
    """휘두르는 소리 — 대역이 f0 에서 f1 로 쓸려 간다."""
    N = n(sec)
    sweep = np.geomspace(f0, f1, N)
    return svf_bp(noise(N), sweep, q) * env(N, sec * 0.28, sec * 0.72, curve)


def reverb(x, t60=0.35, mix=0.22, pre=0.012):
    """짧은 방 울림 — 붙이면 '녹음된 소리'가 되고 없으면 삑삑거린다."""
    L = n(t60)
    ir = noise(L) * np.exp(-np.arange(L) / (SR * t60 / 5.0))
    ir[0] = 0
    wet = fftconvolve(x, ir, mode='full')
    wet = np.concatenate([np.zeros(n(pre)), wet])
    out_len = len(x) + L
    wet = wet[:out_len]
    wet = np.pad(wet, (0, max(0, out_len - len(wet))))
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


def finish(L, R, peak=0.89):
    m = max(np.max(np.abs(L)), np.max(np.abs(R)), 1e-9)
    L, R = L / m * peak, R / m * peak
    L, R = np.tanh(L * 1.25) / np.tanh(1.25), np.tanh(R * 1.25) / np.tanh(1.25)
    f = n(0.006)
    for a in (L, R):
        a[:f] *= np.linspace(0, 1, f)
        a[-f:] *= np.linspace(1, 0, f)
    return np.stack([L, R], axis=1)


# ---------- 소재 ----------
def blade_hit(strength=1.0, bright=1.0):
    N = n(0.45)
    m = metal(N, 520 * bright, [1, 1.71, 2.43, 3.86, 5.1],
              [0.09, 0.07, 0.05, 0.035, 0.02], [1.0, 0.7, 0.5, 0.34, 0.2])
    nc = n(0.05)
    click = svf_bp(noise(nc), np.geomspace(6500, 1800, nc), 1.0) * env(nc, 0.0005, 0.05, 3)
    body = svf_lp(noise(N), np.geomspace(900, 120, N), 0.9) * env(N, 0.001, 0.28, 2.6)
    out = np.zeros(N)
    place(out, m * 0.75, 0)
    place(out, click, 0)
    place(out, body * 0.85, 0.001)
    nt = n(0.3)
    thump = tone(np.geomspace(150, 52, nt), nt) * env(nt, 0.002, 0.3, 2.2)
    place(out, thump * 0.7 * strength, 0.004)
    return out * strength


def wood_hit(strength=1.0):
    N = n(0.3)
    m = metal(N, 300, [1, 2.2, 3.4, 4.9], [0.05, 0.035, 0.025, 0.015], [1.0, 0.6, 0.4, 0.25])
    body = svf_bp(noise(N), np.geomspace(2400, 400, N), 1.1) * env(N, 0.0008, 0.2, 3)
    return (m * 0.6 + body * 0.9) * strength


def string_release():
    """시위가 튕기는 순간 — 딱 소리 + 낮은 진동."""
    N = n(0.28)
    snap = svf_bp(noise(N), np.geomspace(3800, 700, N), 0.9) * env(N, 0.0006, 0.22, 3.4)
    twang = (tone(np.geomspace(210, 128, N), N) * 0.6
             + tone(np.geomspace(420, 262, N), N) * 0.3) * env(N, 0.001, 0.26, 2.4)
    return snap * 0.9 + twang * 0.8


def string_draw(sec=0.5):
    """시위를 당기는 삐걱 — 노이즈를 느리게 진폭 변조한다."""
    N = n(sec)
    creak = svf_bp(noise(N), np.geomspace(700, 1500, N), 0.40)
    lfo = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(np.linspace(11, 26, N)) / SR)
    return creak * lfo * env(N, sec * 0.5, sec * 0.5, 1.1) * 0.5


def arrow_fly(sec=0.42, p=0.0):
    N = n(sec)
    a = svf_bp(noise(N), np.geomspace(2600, 5200, N), 0.45) * env(N, 0.02, sec * 0.95, 1.5)
    return pan(a * 0.55, p)


def power_swell(sec, f_lo=110, up=3.0):
    """자체강화 — 낮은 데서 차오르며 배음이 열린다."""
    N = n(sec)
    g = np.geomspace(f_lo, f_lo * up, N)
    body = sum(tone(g * k, N) * (0.9 / k) for k in (1, 2, 3, 5))
    body *= env(N, sec * 0.62, sec * 0.38, 1.5)
    air = svf_bp(noise(N), np.geomspace(600, 5200, N), 0.70) * env(N, sec * 0.7, sec * 0.3, 1.4)
    return body * 0.5 + air * 0.35


def chime(sec, base):
    N = n(sec)
    return metal(N, base, [1, 2.01, 2.99, 4.21, 5.43],
                 [sec * .8, sec * .6, sec * .45, sec * .3, sec * .2],
                 [1, .55, .4, .25, .15]) * env(N, 0.004, sec, 1.8)


# ---------- 보병 ----------
def inf_skill1():
    """크게베기 — 한방"""
    T = 1.0
    L, R = np.zeros(n(T)), np.zeros(n(T))
    w = whoosh(0.42, 380, 2600, 1.5) * 0.75
    wl, wr = pan(w, -0.7)
    place(L, wl, 0.0); place(R, wr, 0.0)
    w2 = whoosh(0.30, 2600, 500, 1.3) * 0.6
    w2l, w2r = pan(w2, 0.6)
    place(L, w2l, 0.28); place(R, w2r, 0.28)
    h = blade_hit(1.0, 1.0)
    place(L, h, 0.40); place(R, h * 0.96, 0.402)
    return L, R


def inf_skill2():
    """범위 — 회전베기"""
    T = 1.15
    L, R = np.zeros(n(T)), np.zeros(n(T))
    for st, p0, p1 in [(0.0, -0.9, 0.9), (0.30, 0.9, -0.9)]:
        w = whoosh(0.34, 300, 2200, 1.4) * 0.62
        a = np.linspace(p0, p1, len(w))
        place(L, w * np.cos((a + 1) * np.pi / 4), st)
        place(R, w * np.sin((a + 1) * np.pi / 4), st)
    for t, p, s in [(0.34, -0.6, 0.72), (0.40, 0.1, 0.62), (0.46, 0.7, 0.66),
                    (0.62, 0.5, 0.6), (0.68, -0.4, 0.55), (0.74, 0.0, 0.7)]:
        hl, hr = pan(blade_hit(s, 1.05), p)
        place(L, hl, t); place(R, hr, t)
    nl = n(0.5)
    low = tone(np.geomspace(120, 45, nl), nl) * env(nl, 0.005, 0.5, 2.0) * 0.5
    place(L, low, 0.40); place(R, low, 0.40)
    return L, R


def inf_skill3():
    """연속공격 — 점점 빨라지는 4연타"""
    T = 1.05
    L, R = np.zeros(n(T)), np.zeros(n(T))
    at, gap = 0.0, 0.20
    for i, p in enumerate([-0.6, 0.5, -0.35, 0.65]):
        w = whoosh(max(0.10, gap * 0.8), 500, 3000 + i * 350, 1.8) * (0.45 + 0.05 * i)
        wl, wr = pan(w, p * 0.8)
        place(L, wl, at); place(R, wr, at)
        hl, hr = pan(blade_hit(0.62 + 0.13 * i, 1.05 + 0.09 * i), p)
        place(L, hl, at + gap * 0.62); place(R, hr, at + gap * 0.62)
        at += gap
        gap *= 0.78
    hl, hr = pan(blade_hit(1.0, 0.9), 0.0)
    place(L, hl, at + 0.02); place(R, hr, at + 0.02)
    return L, R


def inf_skill4():
    """자체강화 — 기합"""
    T = 1.4
    L, R = np.zeros(n(T)), np.zeros(n(T))
    s = power_swell(0.95, 96, 3.2) * 0.85
    place(L, s, 0.0); place(R, s * 0.97, 0.004)
    hit = blade_hit(0.8, 0.8) * 0.7
    place(L, hit, 0.90); place(R, hit, 0.902)
    c = chime(0.5, 780) * 0.45
    place(L, c, 0.92); place(R, c * 0.9, 0.93)
    return L, R


# ---------- 창병 ----------
def spear_skill1():
    """크게 찌르기 — 관통 한방"""
    T = 0.9
    L, R = np.zeros(n(T)), np.zeros(n(T))
    w = whoosh(0.26, 900, 4200, 0.45, 2.2) * 0.7
    wl, wr = pan(w, -0.25)
    place(L, wl, 0.02); place(R, wr, 0.02)
    np_ = n(0.22)
    pierce = svf_bp(noise(np_), np.geomspace(5200, 1200, np_), 1.4) * env(np_, 0.0006, 0.2, 3.2) * 0.8
    place(L, pierce, 0.26); place(R, pierce * 0.95, 0.262)
    place(L, wood_hit(0.85), 0.26); place(R, wood_hit(0.85), 0.262)
    nt = n(0.34)
    thump = tone(np.geomspace(135, 48, nt), nt) * env(nt, 0.003, 0.34, 2.1) * 0.75
    place(L, thump, 0.265); place(R, thump, 0.265)
    return L, R


def spear_skill2():
    """범위 — 긴 창 휩쓸기"""
    T = 1.1
    L, R = np.zeros(n(T)), np.zeros(n(T))
    w = whoosh(0.55, 200, 1500, 1.2, 1.3) * 0.8
    a = np.linspace(-1.0, 1.0, len(w))
    place(L, w * np.cos((a + 1) * np.pi / 4), 0.0)
    place(R, w * np.sin((a + 1) * np.pi / 4), 0.0)
    for t, p, s in [(0.30, -0.8, 0.6), (0.38, -0.3, 0.7), (0.46, 0.25, 0.65), (0.54, 0.8, 0.72)]:
        hl, hr = pan(mix(wood_hit(s), blade_hit(s * 0.55, 0.85)), p)
        place(L, hl, t); place(R, hr, t)
    nl = n(0.55)
    low = tone(np.geomspace(110, 42, nl), nl) * env(nl, 0.01, 0.55, 1.9) * 0.55
    place(L, low, 0.30); place(R, low, 0.30)
    return L, R


def spear_skill3():
    """연속 찌르기"""
    T = 1.05
    L, R = np.zeros(n(T)), np.zeros(n(T))
    at, gap = 0.0, 0.185
    for i, p in enumerate([-0.4, 0.35, -0.25, 0.45, 0.0]):
        w = whoosh(0.085, 1100, 4600 + i * 260, 0.40, 2.4) * 0.5
        wl, wr = pan(w, p)
        place(L, wl, at); place(R, wr, at)
        h = mix(wood_hit(0.5 + 0.1 * i), blade_hit(0.3 + 0.07 * i, 1.15)) * 0.8
        hl, hr = pan(h, p)
        place(L, hl, at + 0.075); place(R, hr, at + 0.075)
        at += gap
        gap *= 0.86
    return L, R


def spear_skill4():
    """자체강화 — 창대를 땅에 찍는다"""
    T = 1.4
    L, R = np.zeros(n(T)), np.zeros(n(T))
    ns, nt = n(0.35), n(0.4)
    stomp = svf_lp(noise(ns), np.geomspace(700, 70, ns), 0.7) * env(ns, 0.001, 0.33, 2.4) * 0.85
    place(L, stomp, 0.02); place(R, stomp * 0.98, 0.022)
    boom = tone(np.geomspace(95, 38, nt), nt) * env(nt, 0.002, 0.4, 2.0) * 0.8
    place(L, boom, 0.02); place(R, boom, 0.022)
    s = power_swell(0.95, 82, 3.6) * 0.8
    place(L, s, 0.12); place(R, s * 0.96, 0.126)
    c = chime(0.55, 640) * 0.4
    place(L, c, 0.95); place(R, c * 0.9, 0.96)
    return L, R


# ---------- 궁병 ----------
def arc_skill1():
    """크게 조준 — 당겼다 쏜다"""
    T = 1.25
    L, R = np.zeros(n(T)), np.zeros(n(T))
    d = string_draw(0.52) * 0.8
    place(L, d, 0.0); place(R, d * 0.95, 0.006)
    rel = string_release()
    place(L, rel, 0.54); place(R, rel * 0.97, 0.542)
    fl, fr = arrow_fly(0.55, 0.0)
    place(L, fl * 1.2, 0.58); place(R, fr * 1.2, 0.58)
    nh = n(0.2)
    hit = svf_bp(noise(nh), np.geomspace(2600, 500, nh), 1.2) * env(nh, 0.0008, 0.19, 3) * 0.55
    place(L, hit, 1.02); place(R, hit, 1.022)
    return L, R


def arc_skill2():
    """멀티샷 — 한 번에 부채꼴로"""
    T = 1.05
    L, R = np.zeros(n(T)), np.zeros(n(T))
    d = string_draw(0.26) * 0.55
    place(L, d, 0.0); place(R, d, 0.004)
    rel = string_release() * 1.05
    place(L, rel, 0.27); place(R, rel * 0.97, 0.272)
    for i, p in enumerate([-0.95, -0.5, 0.0, 0.5, 0.95]):
        fl, fr = arrow_fly(0.5, p)
        place(L, fl * 0.85, 0.30 + i * 0.012)
        place(R, fr * 0.85, 0.30 + i * 0.012)
    return L, R


def arc_skill3():
    """연속발사 — 4연발"""
    T = 1.15
    L, R = np.zeros(n(T)), np.zeros(n(T))
    at, gap = 0.0, 0.24
    for i, p in enumerate([-0.5, 0.4, -0.3, 0.55]):
        r = string_release() * (0.7 + 0.07 * i)
        rl, rr = pan(r, p * 0.5)
        place(L, rl, at); place(R, rr, at)
        fl, fr = arrow_fly(0.34, p)
        place(L, fl * 0.8, at + 0.03); place(R, fr * 0.8, at + 0.03)
        at += gap
        gap *= 0.87
    return L, R


def arc_skill4():
    """자체강화 — 시위 진동 + 차임"""
    T = 1.4
    L, R = np.zeros(n(T)), np.zeros(n(T))
    nh = n(0.95)
    hum = sum(tone(np.geomspace(150 * k, 150 * k * 2.6, nh), nh) * (0.8 / k) for k in (1, 2, 3))
    hum *= env(nh, 0.6, 0.35, 1.4) * 0.55
    place(L, hum, 0.0); place(R, hum * 0.96, 0.005)
    d = string_draw(0.6) * 0.45
    place(L, d, 0.05); place(R, d * 0.9, 0.06)
    rel = string_release() * 0.65
    place(L, rel, 0.88); place(R, rel * 0.95, 0.882)
    for i, (b, t) in enumerate([(880, 0.90), (1180, 0.97), (1560, 1.04)]):
        c = chime(0.45, b) * (0.42 - 0.07 * i)
        cl, cr = pan(c, -0.3 + 0.3 * i)
        place(L, cl, t); place(R, cr, t)
    return L, R


SPEC = [
    ('inf',   'skill1_cleave',    inf_skill1,   0.30, 0.20),
    ('inf',   'skill2_sweep',     inf_skill2,   0.34, 0.24),
    ('inf',   'skill3_flurry',    inf_skill3,   0.26, 0.16),
    ('inf',   'skill4_buff',      inf_skill4,   0.55, 0.30),
    ('spear', 'skill1_thrust',    spear_skill1, 0.28, 0.18),
    ('spear', 'skill2_sweep',     spear_skill2, 0.34, 0.22),
    ('spear', 'skill3_flurry',    spear_skill3, 0.26, 0.16),
    ('spear', 'skill4_buff',      spear_skill4, 0.55, 0.30),
    ('arc',   'skill1_aimshot',   arc_skill1,   0.40, 0.20),
    ('arc',   'skill2_multishot', arc_skill2,   0.38, 0.20),
    ('arc',   'skill3_rapid',     arc_skill3,   0.30, 0.16),
    ('arc',   'skill4_buff',      arc_skill4,   0.55, 0.28),
]


def write_wav(path, st):
    d = (np.clip(st, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(d.tobytes())


made = []
for cls, name, fn, rvt, rvm in SPEC:
    L, R = fn()
    pk = max(np.max(np.abs(L)), np.max(np.abs(R)))
    assert pk < 50, '{}/{} 필터 발진: peak={:.3g}'.format(cls, name, pk)
    L, R = reverb(L, rvt, rvm), reverb(R, rvt, rvm)
    st = finish(L, R)
    d = os.path.join(OUT, cls)
    os.makedirs(d, exist_ok=True)
    wav = os.path.join(d, name + '.wav')
    mp3 = os.path.join(d, name + '.mp3')
    write_wav(wav, st)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav,
                    '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '44100', '-ac', '2', mp3],
                   check=True)
    os.remove(wav)
    made.append((cls, name, len(st) / SR, os.path.getsize(mp3)))

for c, nm, dur, sz in made:
    print("{:6} {:18} {:.2f}s  {:.1f}KB".format(c, nm, dur, sz / 1024))
print("\n총 {}종".format(len(made)))
