"""Builds the Winter lake look's pictures and its generated CSS (positions + keyframes) from the same code as the previews."""
import cv2, numpy as np, math, os, json
import birds as Bd
import owl2 as O
from birds import keys, hump, burst, ease
OUT='/home/claude/bp-diary/public/scenes'; CSS='/home/claude/bp-diary/src/winter.gen.css'
W,H=852,1846
css=[]; sizes={}
def fix_corners(img):
    m=np.zeros(img.shape[:2],np.uint8); r=46
    for (y0,x0) in ((0,0),(0,W-r),(H-r,0),(H-r,W-r)):
        blk=img[y0:y0+r,x0:x0+r]; m[y0:y0+r,x0:x0+r]=(blk.min(axis=2)>226).astype(np.uint8)*255
    m[:3,:]=255; m[-3:,:]=255; m[:,:3]=255; m[:,-3:]=255
    yy,xx=np.mgrid[0:H,0:W]; d=np.minimum.reduce([np.hypot(xx-0,yy-0),np.hypot(xx-W,yy-0),np.hypot(xx-0,yy-H),np.hypot(xx-W,yy-H)]); m[d>70]=np.where((np.minimum(xx,W-1-xx)<3)|(np.minimum(yy,H-1-yy)<3),255,0)[d>70]
    return cv2.inpaint(img,cv2.dilate(m,np.ones((5,5))),6,cv2.INPAINT_TELEA)
def save(name,bgr,alpha=None,q=84,scale=1.0):
    bgr=np.clip(bgr,0,255).astype(np.uint8)
    if alpha is not None:
        a=np.clip(alpha*255,0,255).astype(np.uint8); im=np.dstack([bgr,a])
    else: im=bgr
    if scale!=1.0: im=cv2.resize(im,None,fx=scale,fy=scale,interpolation=cv2.INTER_AREA)
    p=f'{OUT}/{name}.webp'; cv2.imwrite(p,im,[cv2.IMWRITE_WEBP_QUALITY,q]); sizes[name]=os.path.getsize(p)//1024
def bbox(a,pad=3):
    ys,xs=np.where(a>0.02); return max(0,xs.min()-pad),max(0,ys.min()-pad),min(W,xs.max()+pad+1),min(H,ys.max()+pad+1)
def union(*bs): return min(b[0] for b in bs),min(b[1] for b in bs),max(b[2] for b in bs),max(b[3] for b in bs)
f=lambda v,n=3: (f'{v:.{n}f}'.rstrip('0').rstrip('.') or '0')
def rect(cls,b,parent=(0,0,W,H),origin=None,extra=''):
    px,py,pw,ph=parent[0],parent[1],parent[2]-parent[0],parent[3]-parent[1]
    s=f'.{cls}{{position:absolute;left:{f((b[0]-px)/pw*100)}%;top:{f((b[1]-py)/ph*100)}%;width:{f((b[2]-b[0])/pw*100)}%;height:{f((b[3]-b[1])/ph*100)}%;'
    if origin is not None: s+=f'transform-origin:{f((origin[0]-b[0])/(b[2]-b[0])*100)}% {f((origin[1]-b[1])/(b[3]-b[1])*100)}%;'
    css.append(s+extra+'}')
def keyframes(name,dur,samples,fmt,tol):
    """samples: [(t, {prop: value})]; drops points a straight line already covers; fmt(dict) -> css declarations"""
    ks=list(samples[0][1].keys()); keep=[0]; i=0; n=len(samples)
    while i<n-1:
        j=i+1
        while j<n-1:
            ok=True
            for m in range(i+1,j+1):
                u=(samples[m][0]-samples[i][0])/(samples[j+1][0]-samples[i][0])
                for k in ks:
                    if abs(samples[i][1][k]+(samples[j+1][1][k]-samples[i][1][k])*u-samples[m][1][k])>tol[k]: ok=False; break
                if not ok: break
            if not ok: break
            j+=1
        keep.append(j); i=j
    body=''.join(f'{f(samples[i][0]/dur*100,2)}%{{{fmt(samples[i][1])}}}' for i in keep)
    css.append(f'@keyframes {name}{{{body}}}'); return len(keep)
def sample(fn,dur,fps=30,t0=0.0): return [(i/fps,fn(t0+i/fps)) for i in range(int(dur*fps)+1)]

# ---------- day: the cardinal ----------
C=Bd.build('card'); L=12.0
save('winter-day',fix_corners(np.clip(C['plate'],0,255).astype(np.uint8)),q=82)
cb,cw,ch=bbox(C['bm']),bbox(C['wm']),bbox(C['hm'],6)
G=union(cb,cw,ch); G=(G[0]-14,G[1]-18,G[2]+14,G[3]+4)
def crop(img,a,b): return img[b[1]:b[3],b[0]:b[2]],a[b[1]:b[3],b[0]:b[2]]
for n,a,b in (('winter-card-body',C['bm'],cb),('winter-card-wing',C['wm'],cw),('winter-card-head',C['hm'],ch)): save(n,*crop(C['img'],a,b),q=90)
rect('wn-card',G,origin=C['fp'],extra='animation:wn-card-g 12s linear infinite;')
rect('wn-card-body',cb,G); rect('wn-card-wing',cw,G,origin=C['wp'],extra='animation:wn-card-w 12s linear infinite;'); rect('wn-card-head',ch,G,origin=C['hp'],extra='animation:wn-card-h 12s linear infinite;')
def card(t):
    hd=keys(t,[(0,0),(0.5,0),(0.6,20),(1.5,20),(1.6,-16),(2.5,-16),(2.6,8),(3.2,8),(3.3,0),(4.3,0),(4.4,24),(5.0,24),(5.1,-12),(5.9,-12),(6.0,0),(7.9,0),(8.0,-20),(8.8,-20),(8.9,18),(9.7,18),(9.8,0),(L,0)])
    peck=hump(t,6.4,0.35)+hump(t,6.9,0.35); fl=burst(t,3.4,0.8,4)+burst(t,7.0,0.8,4)+burst(t,10.3,1.0,5)
    return dict(hd=hd-38*peck,hdx=-3.0*peck,hdy=5.0*peck,wd=-fl*42,puff=1+0.09*hump(t,10.2,1.6)+0.05*fl,lean=fl*3)
S=sample(card,L); hw,hh=ch[2]-ch[0],ch[3]-ch[1]
keyframes('wn-card-h',L,[(t,dict(a=-v['hd'],x=v['hdx']/hw*100,y=v['hdy']/hh*100)) for t,v in S],lambda v:f"transform:translate({f(v['x'],2)}%,{f(v['y'],2)}%) rotate({f(v['a'],2)}deg)",dict(a=0.35,x=0.4,y=0.4))
keyframes('wn-card-w',L,[(t,dict(a=-v['wd'])) for t,v in S],lambda v:f"transform:rotate({f(v['a'],2)}deg)",dict(a=0.6))
keyframes('wn-card-g',L,[(t,dict(a=-v['lean'],s=v['puff'])) for t,v in S],lambda v:f"transform:rotate({f(v['a'],2)}deg) scale({f(v['s'],4)})",dict(a=0.12,s=0.002))

# ---------- night: the owl ----------
B=O.B; N=O.N
save('winter-night',fix_corners(np.clip(O.plate2,0,255).astype(np.uint8)),q=82)
rm=np.clip(B['hm']+B['wm']+B['bm'],0,1); basea=cv2.GaussianBlur(cv2.dilate(rm,np.ones((5,5))),(0,0),1.0); basea[474:,:]*=0   # the feet and branch stay in the painting
ob,ow,oh,oa=bbox(B['bm']),bbox(B['wm']),bbox(B['hm'],6),bbox(basea)
save('winter-owl-base',*crop(B['plate'],basea,oa),q=90)
for n,a,b in (('winter-owl-body',B['bm'],ob),('winter-owl-wing',B['wm'],ow),('winter-owl-head',B['hm'],oh)): save(n,*crop(B['img'],a,b),q=90)
shut=B['img'].copy()
for (ex,ey),r in B['eyes']:
    lid=np.zeros(shut.shape[:2],np.float32); cv2.circle(lid,(int(ex*16),int(ey*16)),int(r*16),1.0,-1,cv2.LINE_AA,4); lid=cv2.GaussianBlur(lid,(0,0),0.5)
    shut=Bd.over(shut,np.full_like(shut,(176,180,186)),lid)
save('winter-owl-shut',*crop(shut,B['hm'],oh),q=90)
OG=union(ob,ow,oh,oa); OG=(OG[0]-10,OG[1]-14,OG[2]+10,OG[3]+4)
rect('wn-owl',OG,extra='animation:wn-owl-o 36s linear infinite;')
rect('wn-owl-g',(OG[0],OG[1],OG[2],OG[3]),OG,origin=B['fp'],extra='animation:wn-owl-g 12s linear infinite;')
rect('wn-owl-base',oa,OG); rect('wn-owl-body',ob,OG); rect('wn-owl-wing',ow,OG,origin=B['wp'],extra='animation:wn-owl-w 12s linear infinite;')
rect('wn-owl-head',oh,OG,origin=B['hp'],extra='animation:wn-owl-h 12s linear infinite;')
css.append('.wn-owl-head img{position:absolute;inset:0;width:100%;height:100%}.wn-owl-shut{opacity:0;animation:wn-owl-b 12s linear infinite}')
def owl(t):
    hd=keys(t,[(0,0),(0.8,0),(1.8,19),(3.4,19),(4.2,-5),(4.8,-5),(5.5,23),(6.6,23),(7.3,0),(L,0)])
    hx=keys(t,[(0,1),(0.8,1),(1.8,0.93),(3.4,0.93),(4.2,1),(4.8,1),(5.5,0.92),(6.6,0.92),(7.3,1),(L,1)])
    blink=max(hump(t,2.6,0.36),hump(t,4.5,0.36),hump(t,6.0,0.36)); st=hump(t,11.1,0.85)
    return dict(hd=hd,hx=hx,hdy=2.2*hump(t,7.3,0.9),blink=blink,wd=st*5,puff=1+0.06*st)
S=sample(owl,L); hh=oh[3]-oh[1]
keyframes('wn-owl-h',L,[(t,dict(a=-v['hd'],y=v['hdy']/hh*100,s=v['hx'])) for t,v in S],lambda v:f"transform:translateY({f(v['y'],2)}%) rotate({f(v['a'],2)}deg) scaleX({f(v['s'],4)})",dict(a=0.3,y=0.3,s=0.002))
keyframes('wn-owl-b',L,[(t,dict(o=1.0 if v['blink']>0.45 else 0.0)) for t,v in S],lambda v:f"opacity:{f(v['o'],2)}",dict(o=0.01))
keyframes('wn-owl-w',L,[(t,dict(a=-v['wd'])) for t,v in S],lambda v:f"transform:rotate({f(v['a'],2)}deg)",dict(a=0.2))
keyframes('wn-owl-g',L,[(t,dict(s=v['puff'])) for t,v in S],lambda v:f"transform:scale({f(v['s'],4)})",dict(s=0.0015))
# the half-open and spread owls, already sized and standing on the same branch
for nm,(img,m,feet,sc) in (('half',(O.H_img,O.H_m,O.H_feet,0.80)),('spread',(O.S_img,O.S_m,O.S_feet,0.90))):
    a,b=O.place(img,m,feet,sc); bb=bbox(b); save(f'winter-owl-{nm}',*crop(a,b,bb),q=88)
    rect(f'wn-owl-{nm}',bb,origin=O.N_feet,extra=f'opacity:0;animation:wn-owl-{nm} 36s linear infinite;')
T0=O.T0
def seq(t):   # the wing sequence once every 36 s; times are seconds into that cycle
    u=t-T0; fo,ho,so=1.0,0.0,0.0; h=dict(sx=1,sy=1,g=1,a=0); s=dict(sx=1,sy=1,g=1,a=0)
    late=lambda k: 1.0 if k<0.5 else 1-(k-0.5)*2
    if 0<=u<0.40: k=ease(u/0.40); fo=late(k); ho=k; h.update(sx=0.86+0.14*k,g=0.95+0.05*k)
    elif 0.40<=u<0.90: k=ease((u-0.40)/0.50); fo=0; ho=late(k); so=k; h.update(sx=1+0.18*k,g=1+0.03*k); s.update(sx=0.80+0.20*k,g=0.97+0.03*k)
    elif 0.90<=u<1.7: k=math.sin((u-0.90)/0.8*math.pi); fo=0; so=1; s.update(sx=1+0.05*k,sy=1+0.02*k)
    elif 1.7<=u<3.0:
        v=(u-1.7)/1.3; env=math.sin(v*math.pi)**0.8; ph=(u-1.7)*2*math.pi; fo=0; so=1
        s.update(a=4.0*env*math.sin(ph*6.5),sx=1-0.20*env*(0.5-0.5*math.cos(ph*3.25)),sy=1+0.035*env*math.sin(ph*13))
    elif 3.0<=u<3.5: k=ease((u-3.0)/0.5); fo=0; so=late(k); ho=k; s.update(sx=1-0.20*k); h.update(sx=1.18-0.18*k,g=1.03-0.03*k)
    elif 3.5<=u<=4.2: k=ease((u-3.5)/0.7); fo=k; ho=late(k); h.update(sx=1-0.14*k,g=1-0.05*k)
    return fo,ho,so,h,s
D=36.0; S=[(i/60,seq(i/60)) for i in range(int(D*60)+1)]
tf=lambda v:f"opacity:{f(v['o'],3)};transform:rotate({f(-v['a'],2)}deg) scale({f(v['g']*v['sx'],4)},{f(v['g']*v['sy'],4)})"
keyframes('wn-owl-o',D,[(t,dict(o=v[0])) for t,v in S],lambda v:f"opacity:{f(v['o'],3)}",dict(o=0.01))
keyframes('wn-owl-half',D,[(t,dict(o=v[1],**v[3])) for t,v in S],tf,dict(o=0.01,sx=0.003,sy=0.003,g=0.003,a=0.15))
keyframes('wn-owl-spread',D,[(t,dict(o=v[2],**v[4])) for t,v in S],tf,dict(o=0.01,sx=0.004,sy=0.003,g=0.003,a=0.2))

# ---------- northern lights: three slices that brighten one after another, so the light travels along the bands ----------
am=O.am; bright=np.clip(N*1.55+12,0,255)
for i in range(3):
    w=0.5+0.5*np.sin(2*math.pi*(O.uu/230)+i*2*math.pi/3)
    save(f'winter-aurora-{i+1}',bright[:1200],np.clip(am[:1200]*w[:1200]*0.8,0,1),q=80,scale=0.5)
rect('wn-aurora',(0,0,W,1200),extra='opacity:.12;animation:wn-aurora 12s ease-in-out infinite;')
css.append('.wn-aurora.b{animation-delay:-4s}.wn-aurora.c{animation-delay:-8s}@keyframes wn-aurora{0%,100%{opacity:.12}50%{opacity:1}}')

# ---------- snow: wrap-around tiles in three depths ----------
TH=923
def tile(name,n,r0,r1,blur,alpha,seed):
    r=np.random.default_rng(seed); m=np.zeros((TH,W),np.float32)
    for x,y,rad in zip(r.uniform(0,W,n),r.uniform(0,TH,n),r.uniform(r0,r1,n)):
        for dx in (-W,0,W):
            for dy in (-TH,0,TH): cv2.circle(m,(int((x+dx)*16),int((y+dy)*16)),int(rad*16),1.0,-1,cv2.LINE_AA,4)
    p=40; m=cv2.GaussianBlur(np.pad(m,p,mode='wrap'),(0,0),blur)[p:-p,p:-p]*alpha
    save(name,np.full((TH,W,3),(255,250,246),np.float32),m,q=70,scale=0.75 if blur<3 else 0.4)
tile('winter-snow-day-1',450,1.5,2.4,0.9,0.8,1); tile('winter-snow-day-2',190,2.8,4.4,1.6,0.9,2); tile('winter-snow-day-3',30,7.0,12.0,6.0,0.6,3)
tile('winter-snow-night-1',100,1.4,2.2,0.9,0.7,4); tile('winter-snow-night-2',35,2.6,3.8,1.5,0.8,5); tile('winter-snow-night-3',5,6.0,9.0,5.0,0.45,6)
# thumbnails and the colours at the very top of each painting (for the phone's status band)
day=cv2.imread(f'{OUT}/winter-day.webp'); night=cv2.imread(f'{OUT}/winter-night.webp')
cv2.imwrite(f'{OUT}/winter-thumb.webp',cv2.resize(day[380:380+609,0:852],(168,120),interpolation=cv2.INTER_AREA),[cv2.IMWRITE_WEBP_QUALITY,82])
top=lambda im:'#%02x%02x%02x'%tuple(int(v) for v in im[2:14].reshape(-1,3).mean(axis=0)[::-1])
open(CSS,'w').write('/* Generated by the winter scene build (Dec 28, 2026): positions are percentages of the 852 x 1846 painting. Do not edit by hand. */\n'+'\n'.join(css)+'\n')
print(json.dumps(sizes)); print('total KB',sum(sizes.values()),'css KB',os.path.getsize(CSS)//1024,'top',top(day),top(night))
