# Trains the number reader. python train.py "pieces*.npz" out seconds
import numpy as np, jax, jax.numpy as jnp, json, sys, time, glob, base64
F, OUT, BUDGET = sys.argv[1], sys.argv[2], float(sys.argv[3]); CH = [1, 24, 48, 48, 64, 18]; ST = [2, 2, 1, 2, 1]; SZ = [5, 3, 3, 3, 3]; NL = 5
d = [np.load(f) for f in sorted(glob.glob(F))]; X = np.concatenate([a['x'] for a in d]); Y = np.concatenate([a['y'] for a in d]).astype(np.int32); keep = Y > -2; X, Y = X[keep], Y[keep]; V = 6000; print('pieces', X.shape, 'numbers', (Y >= 0).mean())
def prep(x): # the same as in the page: brightness against the middle one, in units of the mean distance from it
    x = x.astype(np.float32).reshape(len(x), -1); m = np.median(x, 1, keepdims=True); s = np.abs(x - m).mean(1, keepdims=True) * 2 + 5; return ((x - m) / s).reshape(-1, 24, 24, 1)
def init(key):
    p = []
    for i in range(NL): key, k = jax.random.split(key); last = i == NL - 1; p.append(dict(w=jax.random.normal(k, (SZ[i], SZ[i], CH[i], CH[i + 1])) * (0.05 if last else np.sqrt(2 / (SZ[i] ** 2 * CH[i]))), g=jnp.ones(CH[i + 1]), b=jnp.zeros(CH[i + 1])))
    return p, [dict(m=jnp.zeros(c), v=jnp.ones(c)) for c in CH[1:]]
def net(p, st, x, train):
    new = []
    for i in range(NL):
        x = jax.lax.conv_general_dilated(x, p[i]['w'], (ST[i],) * 2, [(SZ[i] // 2,) * 2] * 2, dimension_numbers=('NHWC', 'HWIO', 'NHWC'))
        if i == NL - 1: return x[:, 1, 1] + p[i]['b'], new + [st[i]]
        if train: m = x.mean((0, 1, 2)); v = x.var((0, 1, 2)); new.append(dict(m=.97 * st[i]['m'] + .03 * m, v=.97 * st[i]['v'] + .03 * v))
        else: m, v = st[i]['m'], st[i]['v']; new.append(st[i])
        x = jax.nn.relu((x - m) / jnp.sqrt(v + 1e-4) * p[i]['g'] + p[i]['b'])
def loss(p, st, x, y):
    z, new = net(p, st, x, True); t = (y >= 0).astype(jnp.float32); r = jnp.maximum(y, 0); a = jnp.maximum(z[:, 0], 0) - z[:, 0] * t + jnp.log1p(jnp.exp(-jnp.abs(z[:, 0])))
    tens = -jnp.take_along_axis(jax.nn.log_softmax(z[:, 1:8]), (r // 10)[:, None], 1)[:, 0]; units = -jnp.take_along_axis(jax.nn.log_softmax(z[:, 8:18]), (r % 10)[:, None], 1)[:, 0]; return (a + t * (tens + units)).mean(), new
@jax.jit
def step(p, st, o, x, y, lr):
    (v, new), g = jax.value_and_grad(loss, has_aux=True)(p, st, x, y); t = o['t'] + 1; m = jax.tree.map(lambda a, b: .9 * a + .1 * b, o['m'], g); s = jax.tree.map(lambda a, b: .99 * a + .01 * b * b, o['s'], g)
    return jax.tree.map(lambda q, a, b: q - lr * (a / (1 - .9 ** t) / (jnp.sqrt(b / (1 - .99 ** t)) + 1e-7) + 2e-4 * q), p, m, s), new, dict(t=t, m=m, s=s), v
slow = jax.jit(lambda a, b: jax.tree.map(lambda x, y: x * .998 + y * .002, a, b)); pred = jax.jit(lambda p, st, x: net(p, st, x, False)[0])
XP = prep(X); VX, VY = XP[:V], Y[:V]; TX, TY = XP[V:], Y[V:]
p, st = init(jax.random.PRNGKey(0)); ep, est = p, st; z = jax.tree.map(jnp.zeros_like, p); o = dict(t=0, m=z, s=z); R = np.random.default_rng(0); t0 = time.time(); k = 0; BS = 256
def report():
    q = np.array(pred(ep, est, VX)); t = VY >= 0; n = VY[t]; a = q[t, 1:8].argmax(1) == n // 10; b = q[t, 8:].argmax(1) == n % 10; f = np.isin(n, [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]); return f'seen {((q[:, 0] > 0) == t).mean():.3f} false {(q[~t, 0] > 0).mean():.3f} missed {(q[t, 0] <= 0).mean():.3f} tens {a.mean():.3f} units {b.mean():.3f} both {(a & b).mean():.3f} fives {(a & b)[f].mean():.3f}'
while time.time() - t0 < BUDGET:
    i = R.integers(0, len(TX), BS); x = TX[i] * R.choice([-1, 1], (BS, 1, 1, 1), p=[.08, .92]).astype(np.float32); f = (time.time() - t0) / BUDGET; lr = 3e-3 * min(1, k / 200) * (0.5 + 0.5 * np.cos(np.pi * min(1, f))) + 1e-5
    p, st, o, v = step(p, st, o, x, TY[i], lr); ep, est = slow(ep, p), slow(est, st); k += 1
    if k % 600 == 0: print(k, f'{time.time() - t0:.0f}s loss {float(v):.3f}', report(), flush=True)
print('end', k, report()); layers = []
for i in range(NL):
    w, b = np.array(ep[i]['w']), np.array(ep[i]['b'])
    if i < NL - 1: s = np.array(ep[i]['g']) / np.sqrt(np.array(est[i]['v']) + 1e-4); b = b - np.array(est[i]['m']) * s; w = w * s
    sc = np.abs(w).max((0, 1, 2)) / 127; layers.append(dict(size=SZ[i], stride=ST[i], inputs=w.shape[2], outputs=w.shape[3], scale=[float(f'{v:.5g}') for v in sc], bias=[float(f'{v:.5g}') for v in b], weights=base64.b64encode(np.round(w / sc).astype(np.int8).transpose(3, 0, 1, 2).tobytes()).decode()))
json.dump(dict(classes=['number'] + [f't{i}' for i in range(7)] + [f'u{i}' for i in range(10)], layers=layers), open(OUT + '.json', 'w')); np.savez(OUT + '-check.npz', x=X[:64], z=np.array(pred(ep, est, XP[:64])))
