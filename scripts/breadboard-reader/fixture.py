# What the trained reader answers for a few small sheets, for the browser test.
import numpy as np, json, sys, base64
model=json.load(open(sys.argv[1])); src=sys.argv[2]; out=sys.argv[3]
x=np.fromfile(src,np.int8).reshape(-1,14*16,32*16,4)
rng=np.random.default_rng(3); picks=[]
for k in range(3):
    i=int(rng.integers(0,len(x))); c=int(rng.integers(2,27)); r=int(rng.integers(1,9)); picks.append(x[i,r*16:(r+3)*16,c*16:(c+4)*16])
def conv(x,l):
    n,s,ci,co=l['size'],l['stride'],l['inputs'],l['outputs']; w=np.frombuffer(base64.b64decode(l['weights']),np.int8).reshape(co,n,n,ci).astype(np.float32)*np.array(l['scale'],np.float32)[:,None,None,None]; p=n//2
    h,wd,_=x.shape; x=np.pad(x,((p,p),(p,p),(0,0))); H,W=(h+2*p-n)//s+1,(wd+2*p-n)//s+1; o=np.zeros((H,W,co),np.float32)
    for a in range(H):
        for b in range(W): o[a,b]=(w*x[a*s:a*s+n,b*s:b*s+n][None]).sum((1,2,3))
    return o+np.array(l['bias'],np.float32)
res=[]
for q in picks:
    z=q.astype(np.float32)/127
    for i,l in enumerate(model['layers']): z=conv(z,l); z=np.maximum(z,0) if i<len(model['layers'])-1 else z
    e=np.exp(z-z.max(-1,keepdims=True)); e/=e.sum(-1,keepdims=True); res.append(dict(cols=4,rows=3,sheet=base64.b64encode(q.astype(np.int8).tobytes()).decode(),answer=[float(f'{v:.5f}') for v in e.reshape(-1)]))
json.dump(res,open(out,'w')); print('cases',len(res),'bytes',len(json.dumps(res)))
