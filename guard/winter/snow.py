import cv2, numpy as np, math
H,W=1846,852
class Snow:
    """Falling snow in three depths. Far flakes are small, slow and faint; near ones are big, fast and out of focus."""
    def __init__(s, heavy, L, seed=7):
        r=np.random.default_rng(seed); s.L=L; s.layers=[]
        spec=[(900,1.5,2.4,1,0.9,0.8,6),(380,2.8,4.4,1,1.6,0.9,14),(60,7.0,12.0,2,6.0,0.6,30)] if heavy else \
             [(200,1.4,2.2,1,0.9,0.7,5),(70,2.6,3.8,1,1.5,0.8,10),(9,6.0,9.0,2,5.0,0.45,22)]
        for n,r0,r1,loops,blur,alpha,sway in spec:
            s.layers.append(dict(x=r.uniform(-40,W+40,n),y=r.uniform(0,H,n),rad=r.uniform(r0,r1,n),ph=r.uniform(0,6.28,n),
                k=r.integers(1,3,n),v=(loops+r.integers(0,2,n))*H/L,blur=blur,alpha=alpha,sway=sway,wind=sway*1.2))
        s.haze=0.10 if heavy else 0.0
    def draw(s, frame, t):
        out=frame.astype(np.float32)
        if s.haze: out=out*(1-s.haze)+255*s.haze
        for l in s.layers:
            m=np.zeros((H,W),np.float32)
            y=(l['y']+l['v']*t)%H
            x=l['x']+l['sway']*np.sin(2*math.pi*l['k']*t/s.L+l['ph'])+l['wind']*np.sin(2*math.pi*t/s.L)
            for xi,yi,ri in zip(x,y,l['rad']):
                cv2.circle(m,(int(xi*16),int(yi*16)),int(ri*16),1.0,-1,cv2.LINE_AA,4)
            m=cv2.GaussianBlur(m,(0,0),l['blur'])*l['alpha']
            out=out*(1-m[...,None])+np.array([255,250,246],np.float32)*m[...,None]
        return np.clip(out,0,255).astype(np.uint8)
