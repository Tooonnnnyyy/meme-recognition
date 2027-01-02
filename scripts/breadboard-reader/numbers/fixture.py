# What the trained number reader answers for a few pieces, for the browser test.
# python fixture.py numbers.json numbers-check.npz ../../../tests/fixtures/breadboard-print.json
import numpy as np, json, sys, base64
model = json.load(open(sys.argv[1])); pieces = np.load(sys.argv[2])['x'].reshape(-1, 24, 24)[:6]
def conv(x, l):
    n, s, ci, co = l['size'], l['stride'], l['inputs'], l['outputs']; w = np.frombuffer(base64.b64decode(l['weights']), np.int8).reshape(co, n, n, ci).astype(np.float64) * np.array(l['scale'])[:, None, None, None]; p = n // 2
    h, wd, _ = x.shape; x = np.pad(x, ((p, p), (p, p), (0, 0))); H, W = (h + 2 * p - n) // s + 1, (wd + 2 * p - n) // s + 1; o = np.zeros((H, W, co))
    for a in range(H):
        for b in range(W): o[a, b] = (w * x[a * s:a * s + n, b * s:b * s + n][None]).sum((1, 2, 3))
    return o + np.array(l['bias'])
answers = []
for q in pieces:
    x = q.astype(np.float64); m = np.median(x); z = ((x - m) / (np.abs(x - m).mean() * 2 + 5))[:, :, None]
    for i, l in enumerate(model['layers']): z = conv(z, l); z = np.maximum(z, 0) if i < len(model['layers']) - 1 else z
    answers.append([float(f'{v:.5f}') for v in z[1, 1]])
json.dump(dict(pieces=[base64.b64encode(q.astype(np.uint8).tobytes()).decode() for q in pieces], answers=answers), open(sys.argv[3], 'w'))
