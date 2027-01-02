# Trains the reader: one answer per breadboard hole. python train.py sheetsDir out epochs '' seconds
import numpy as np, jax, jax.numpy as jnp, json, sys, time, glob, base64
from functools import partial
D=sys.argv[1]; OUT=sys.argv[2]; EPOCHS=float(sys.argv[3]); INIT=sys.argv[4] if len(sys.argv)>4 else None; BUDGET=float(sys.argv[5]) if len(sys.argv)>5 else 1e9
CH=[4,16,24,32,48,48,48]; NC=7; PX=16; COLS=32; NL=len(CH)-1
def load(kind,rows):
    X=[];L=[];P=[]
    for f in sorted(glob.glob(f'{D}/p*.{kind}')):
        x=np.fromfile(f,np.int8).reshape(-1,rows*PX,COLS*PX,4); l=np.fromfile(f+'l',np.int8).reshape(-1,rows,COLS); X.append(x);L.append(l);P+=[f]*len(x)
    X=np.concatenate(X);L=np.concatenate(L);P=np.array(P); hold=P==P[-1]; return X[~hold],L[~hold],X[hold],L[hold]
Xs,Ls,Vs,Ms=load('strip',14); Xr,Lr,Vr,Mr=load('rail',4); print('train',Xs.shape,Xr.shape,'hold-out',Vs.shape,Vr.shape,'class counts',np.bincount(np.concatenate([Ls[Ls>=0],Lr[Lr>=0]]),minlength=NC),flush=True)
def init(key):
    p=[]
    for i in range(NL):
        key,k=jax.random.split(key); fan=9*CH[i]; p.append(dict(w=jax.random.normal(k,(3,3,CH[i],CH[i+1]))*np.sqrt(2/fan),g=jnp.ones(CH[i+1]),b=jnp.zeros(CH[i+1])))
    key,k=jax.random.split(key); p.append(dict(w=jax.random.normal(k,(1,1,CH[-1],NC))*0.05,b=jnp.array([2.5]+[0.]*6))); return p,[dict(m=jnp.zeros(c),v=jnp.ones(c)) for c in CH[1:]]
def conv(x,w,s): return jax.lax.conv_general_dilated(x,w,(s,s),[(w.shape[0]//2,)*2]*2,dimension_numbers=('NHWC','HWIO','NHWC'))
def net(p,st,x,train):
    new=[]
    for i in range(NL):
        x=conv(x,p[i]['w'],2 if i<4 else 1)
        if train: m=x.mean((0,1,2)); v=x.var((0,1,2)); new.append(dict(m=.95*st[i]['m']+.05*m,v=.95*st[i]['v']+.05*v))
        else: m,v=st[i]['m'],st[i]['v']; new.append(st[i])
        x=jax.nn.relu((x-m)/jnp.sqrt(v+1e-4)*p[i]['g']+p[i]['b'])
    return conv(x,p[NL]['w'],1)+p[NL]['b'],new
CW=jnp.array([1.,2.5,2.5,3.,3.,3.,1.5])
def loss(p,st,x,l):
    z,new=net(p,st,x,True); lp=jax.nn.log_softmax(z); ok=l>=0; y=jnp.maximum(l,0); ce=-jnp.take_along_axis(lp,y[...,None],-1)[...,0]; w=CW[y]*ok; return (ce*w).sum()/w.sum(),new
@jax.jit
def step(p,st,o,x,l,lr):
    (v,new),g=jax.value_and_grad(loss,has_aux=True)(p,st,x,l); t=o['t']+1; m=jax.tree.map(lambda a,b:.9*a+.1*b,o['m'],g); s=jax.tree.map(lambda a,b:.99*a+.01*b*b,o['s'],g)
    p=jax.tree.map(lambda q,a,b:q-lr*(a/(1-.9**t)/(jnp.sqrt(b/(1-.99**t))+1e-7)+1e-4*q),p,m,s); return p,new,dict(t=t,m=m,s=s),v
slow=jax.jit(lambda a,b,d:jax.tree.map(lambda x,y:x*d+y*(1-d),a,b))
pred=jax.jit(lambda p,st,x:jax.nn.softmax(net(p,st,x,False)[0]))
p,st=init(jax.random.PRNGKey(0))
if INIT: q=np.load(INIT,allow_pickle=True)['a'].item(); p=jax.tree.map(jnp.array,q['p']); st=jax.tree.map(jnp.array,q['st'])
ep,est=p,st
z=jax.tree.map(jnp.zeros_like,p); o=dict(t=0,m=z,s=z); R=np.random.default_rng(1)
def aug(x,l):
    x=x.astype(np.float32)/127
    if R.random()<.5: x=x[:,::-1]; l=l[:,::-1]
    if R.random()<.5: x=x[:,:,::-1]; l=l[:,:,::-1]
    n=len(x); x=x*np.concatenate([np.repeat(R.uniform(.75,1.3,(n,1,1,1)),2,-1),np.repeat(R.uniform(.5,1.4,(n,1,1,1)),2,-1)],-1).astype(np.float32); x[...,:2]+=R.normal(0,R.uniform(0,.05),x[...,:2].shape).astype(np.float32); return x,l.astype(np.int32)
def evaluate():
    a=[];b=[]
    for X,L in [(Vs,Ms),(Vr,Mr)]:
        for i in range(0,len(X),16): q=np.array(pred(ep,est,X[i:i+16].astype(np.float32)/127)); l=L[i:i+16]; a.append(q[l>=0]); b.append(l[l>=0])
    a=np.concatenate(a); b=np.concatenate(b); plug=1-a[:,0]; y=b>0; res=[]
    for th in [.3,.5,.7,.9]: pos=plug>th; res.append(f'{th}: P {(pos&y).sum()/max(1,pos.sum()):.3f} R {(pos&y).sum()/y.sum():.3f}')
    cls=a[:,1:].argmax(1)+1; return ' | '.join(res)+' | type right when plugged '+f'{(cls[y]==b[y]).mean():.3f} | recall@.5 by type '+' '.join(f'{k}:{(plug[b==i]>.5).mean():.2f}' for i,k in enumerate(['','jumper','flat','resist','led','button','other']) if i)
def save():
    np.savez(OUT+'.npz',a=np.array(dict(p=jax.tree.map(np.array,ep),st=jax.tree.map(np.array,est)),dtype=object)); layers=[]
    for i in range(NL+1):
        w=np.array(ep[i]['w']); b=np.array(ep[i]['b'])
        if i<NL: s=np.array(ep[i]['g'])/np.sqrt(np.array(est[i]['v'])+1e-4); b=b-np.array(est[i]['m'])*s; w=w*s
        scale=np.abs(w).max((0,1,2))/127; layers.append(dict(size=w.shape[0],stride=2 if i<4 else 1,inputs=w.shape[2],outputs=w.shape[3],scale=[float(f'{v:.5g}') for v in scale],bias=[float(f'{v:.5g}') for v in b],weights=base64.b64encode(np.round(w/scale).astype(np.int8).transpose(3,0,1,2).tobytes()).decode()))
    json.dump(dict(classes=['empty','jumper','flat','resistor','led','button','other'],layers=layers),open(OUT+'.json','w'))
BEST=None; BS=16; steps=int(EPOCHS*len(Xs)/BS); t0=time.time(); ema=None
for k in range(steps):
    frac=max(k/steps,(time.time()-t0)/BUDGET)
    if frac>=1: break
    lr=3e-3*min(1,(k+1)/60)*(0.5+0.5*np.cos(np.pi*frac))+2e-5
    i=np.sort(R.integers(0,len(Xs),BS)); p,st,o,v=step(p,st,o,*aug(Xs[i],Ls[i]),lr); i=np.sort(R.integers(0,len(Xr),BS*2)); p,st,o,v2=step(p,st,o,*aug(Xr[i],Lr[i]),lr); d=min(.995,(k+1)/(k+20)); ep=slow(ep,p,d); est=slow(est,st,d); ema=float(v) if ema is None else .97*ema+.03*float(v)
    if k%400==399: save()
    if k%1000==0 or k==20: print(f'{k}/{steps} loss {ema:.4f} {time.time()-t0:.0f}s',evaluate() if k>20 else '',flush=True)
print('done',f'{time.time()-t0:.0f}s',evaluate(),flush=True); save()
