# Draws pieces of a breadboard's edge, 24 x 24 pixels at 16 pixels per hole distance, with or without a printed
# row number in the middle. python make.py out.npz count seed
import sys, numpy as np, cv2, glob
from PIL import Image, ImageDraw, ImageFont
OUT, COUNT, SEED = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); R = np.random.default_rng(SEED)
K, N = 4, 24; C = K * N; P = 16 * K                                   # drawn 4 times as large; P pixels per hole distance
FONTS = [f for f in glob.glob('/usr/share/fonts/**/*.[to]tf', recursive=True) if any(k in f for k in ('LiberationSans-Regular', 'LiberationSans-Bold.', 'DejaVuSans.ttf', 'DejaVuSans-Bold.ttf', 'FreeSans.', 'FreeSansBold.', 'Carlito-Regular', 'Carlito-Bold.', 'Loma.', 'Inter', 'LiberationMono-Regular', 'DejaVuSansMono.ttf', 'JetBrainsMono'))]
G = {}
for f in FONTS[:40]:
    try: F = ImageFont.truetype(f, 120)
    except Exception: continue
    box = F.getbbox('0'); row = {}
    for ch in '0123456789ABCDEFGHIJabcdefghij+-':
        w = max(8, int(round(F.getlength(ch)))); im = Image.new('L', (w, box[3] + 24), 0); ImageDraw.Draw(im).text((0, 0), ch, font=F, fill=255); a = np.array(im, np.float32) / 255; row[ch] = a[box[1]:box[3] + (24 if ch in 'gj' else 0)] if ch in 'gj' else a[box[1]:box[3]]
    G[f] = row
names = list(G); print(len(names), 'typefaces')
def text(s, high, ratio, font, gap):                                 # the number as ink, `high` pixels tall
    parts = []
    for ch in s:
        g = G[font][ch]; w = max(2, int(round(high * ratio * g.shape[1] / g.shape[0] / .76))); parts.append(cv2.resize(g, (w, int(round(high * g.shape[0] / G[font]['0'].shape[0]))), interpolation=cv2.INTER_AREA)); parts.append(np.zeros((1, max(0, int(round(gap * high)))), np.float32))
    parts = parts[:-1] or parts; H = max(p.shape[0] for p in parts); return np.concatenate([np.pad(p, ((0, H - p.shape[0]), (0, 0))) if p.shape[0] > 1 else np.zeros((H, p.shape[1]), np.float32) for p in parts], 1)
def put(ink, t, x, y, turn=0., amount=1.):                           # adds t to ink with its middle at (x, y)
    h, w = t.shape; M = cv2.getRotationMatrix2D((w / 2, h / 2), turn, 1); M[0, 2] += x - w / 2; M[1, 2] += y - h / 2; np.maximum(ink, amount * cv2.warpAffine(t, M, (C, C), flags=cv2.INTER_LINEAR), out=ink)
def smooth(n):                                                       # soft light and dirt
    a = R.normal(0, 1, (n, n)).astype(np.float32); return cv2.resize(a, (C, C), interpolation=cv2.INTER_CUBIC)
def one():
    tall = R.random() < .6; fl = R.random(); y = 0                   # tall: the edge runs up the piece; else across it
    light = R.uniform(.5, .97) if R.random() < .9 else R.uniform(.05, .4); im = np.full((C, C), light, np.float32); im += smooth(3) * R.uniform(0, .05) + smooth(12) * R.uniform(0, .015)
    off = R.uniform(.5, 1.42); du = R.normal(0, .1); far = R.choice([-1, 1])        # the row of holes lies `off` before the text
    mid = .95; w = lambda d: C / 2 + far * (d - mid) * P                 # where a distance d from the holes falls across the edge
    def at(along, across): return (w(across), C / 2 + along * P) if tall else (C / 2 + along * P, w(across))
    ink = np.zeros((C, C), np.float32); style = R.random(); every = R.random() < .25; kind = R.random(); r = int(R.integers(0, 61)) if every or R.random() < .5 else int(R.choice([0, 1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]))
    font = names[R.integers(len(names))]; high = R.uniform(.38, .68) * P; ratio = R.uniform(.5, .82); gap = R.uniform(-.02, .12); target = -1
    wide = 2 * high * ratio + gap * high
    if not tall and every and wide > .9 * P: every = False
    if kind < .56:                                                   # a number, and with every row numbered its neighbours too
        target = r; x, y = at(du, off); put(ink, text(str(r), high, ratio, font, gap), x, y, R.normal(0, 3))
        if every:
            for s in (-1, 1):
                if 0 <= r + s <= 63: x, y = at(du + s, off); put(ink, text(str(r + s), high, ratio, font, gap), x, y, 0)
    elif kind < .70:                                                 # a number turned the wrong way
        x, y = at(du, off); put(ink, text(str(r), high, ratio, font, gap), x, y, float(R.choice([90, 180, 270])) + R.normal(0, 3))
        if str(r) in ('0',) : target = -2
    elif kind < .78:                                                 # the number of the next row, half in view
        x, y = at(R.choice([-1, 1]) * R.uniform(.5, 1.05), off); put(ink, text(str(r), high, ratio, font, gap), x, y, R.normal(0, 3))
    elif kind < .84:
        x, y = at(R.normal(0, .3), off); put(ink, text(str(R.choice(list('ABCDEFGHIJabcdefghij+-'))), high * R.uniform(.8, 1.4), ratio * 1.1, font, 0), x, y, float(R.choice([0, 90, 180, 270])))
    dark = R.uniform(.02, .5) * light if light > .42 else min(1., light + R.uniform(.25, .7)); strength = R.uniform(.45, 1)
    if R.random() < .3: ink = cv2.dilate(ink, np.ones((R.integers(2, 6),) * 2, np.uint8))
    elif R.random() < .2: ink = cv2.erode(ink, np.ones((2, 2), np.uint8))
    if R.random() < .15: ink *= np.clip(.8 + smooth(10) * .5, 0, 1)  # worn print
    im = im * (1 - ink * strength) + dark * ink * strength
    # holes, the line beside the rail, the step between the strips
    size = R.uniform(.2, .36) * P; hole = light * R.uniform(.05, .9); ring = R.random() < .3
    for k in (-1, 0, 1):
        for d in (0, -1):
            if R.random() < .93:
                x, y = at(k, d * 1. + R.normal(0, .01)); a, b = int(x - size / 2), int(y - size / 2)
                if ring: cv2.rectangle(im, (int(a - size * .5), int(b - size * .5)), (int(a + size * 1.5), int(b + size * 1.5)), float(light * R.uniform(.85, 1.1)), -1)
                cv2.rectangle(im, (a, b), (int(a + size), int(b + size)), float(hole), -1)
    for d, p in ((R.uniform(1.45, 2.2), .6), (R.uniform(1.3, 2.), .4)):
        if R.random() < p: a, b = at(-2, d), at(2, d); cv2.line(im, tuple(map(int, a)), tuple(map(int, b)), float(light * R.uniform(.1, .9)), int(R.integers(2, 9)))
    cover = 0                                                        # wires and parts in front
    if R.random() < .3:
        mask = np.zeros((C, C), np.float32)
        for _ in range(R.integers(1, 3)):
            p = R.uniform(-.3, 1.3, (4, 2)) * C; t = np.linspace(0, 1, 14)[:, None]; q = ((1 - t) ** 3 * p[0] + 3 * (1 - t) ** 2 * t * p[1] + 3 * (1 - t) * t * t * p[2] + t ** 3 * p[3]).astype(int); th = int(R.uniform(.1, .7) * P); tone = R.uniform(.03, 1)
            m = np.zeros((C, C), np.float32); cv2.polylines(m, [q.reshape(-1, 1, 2)], False, 1., th); core = np.zeros((C, C), np.float32); cv2.polylines(core, [q.reshape(-1, 1, 2)], False, 1., max(1, th // 3)); shade = cv2.GaussianBlur(core, (0, 0), max(1, th / 5)); im = im * (1 - m) + m * np.clip(tone * (.7 + .5 * shade), 0, 1.05); mask = np.maximum(mask, m)
        cover = float((ink * mask).sum() / max(1e-3, ink.sum()))
    if R.random() < .2: g = np.linspace(R.uniform(-.25, .25), R.uniform(-.25, .25), C)[:, None]; im = im * (1 + (g if R.random() < .5 else g.T))
    a = R.normal(0, .035, (2, 2)) + np.eye(2); M = np.concatenate([a, (np.array([C / 2, C / 2]) - a @ np.array([C / 2, C / 2]))[:, None]], 1); im = cv2.warpAffine(im, M, (C, C), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    s = R.choice([R.uniform(.3, 2.), R.uniform(2., 5.5)], p=[.55, .45]); im = cv2.GaussianBlur(im, (0, 0), float(s))
    if R.random() < .12: k = int(R.integers(3, 9)); ker = np.zeros((k, k), np.float32); ker[k // 2] = 1 / k; im = cv2.filter2D(im, -1, ker if R.random() < .5 else ker.T)
    if R.random() < .4: m = int(R.integers(12, 24)); im = cv2.resize(cv2.resize(im, (m, m), interpolation=cv2.INTER_AREA), (N, N), interpolation=cv2.INTER_LINEAR)
    else: im = cv2.resize(im, (N, N), interpolation=cv2.INTER_AREA)
    im += R.normal(0, R.uniform(0, .03), im.shape); im = np.clip(im * R.uniform(.7, 1.15), 0, 1)
    if R.random() < .1: im = 1 - im
    if target >= 0 and (cover > .6 or strength * abs(dark - light) < .07): target = -1 if cover > .85 else -2
    return im, target
X, Y = np.zeros((COUNT, N, N), np.uint8), np.zeros(COUNT, np.int16)
for i in range(COUNT): im, t = one(); X[i] = np.round(im * 255); Y[i] = t
np.savez(OUT, x=X, y=Y); print(OUT, X.shape, 'numbers', (Y >= 0).mean().round(3), 'skipped', (Y == -2).mean().round(3))
