import cv2, numpy as np, math, subprocess, sys
from snow import Snow
def P(pts, o, s=4): return np.array([[o[0]+x/s, o[1]+y/s] for x,y in pts], np.float32)
def polymask(shape, pts, feather=1.2):
    m=np.zeros(shape[:2],np.uint8); cv2.fillPoly(m,[np.round(pts*16).astype(np.int32)],255,lineType=cv2.LINE_AA,shift=4)
    return cv2.GaussianBlur(m.astype(np.float32)/255,(0,0),feather)
def notsky(img):
    b,g,r=[img[...,i].astype(np.int32) for i in range(3)]
    return ((b-r)<18).astype(np.float32)
def part(img, pts, usecolor=True, feather=1.2):
    m=polymask(img.shape,pts,feather)
    if usecolor:
        ns=cv2.GaussianBlur(cv2.dilate(notsky(img),np.ones((3,3))),(0,0),0.8); m=m*np.clip(ns*1.2,0,1)
    return m
def warp(img, mask, pivot, deg, sx=1.0, dx=0, dy=0):
    M=cv2.getRotationMatrix2D(tuple(pivot),deg,1.0)
    if sx!=1.0:
        S=np.array([[sx,0,pivot[0]*(1-sx)],[0,1,0],[0,0,1]]); M=(np.vstack([M,[0,0,1]])@S)[:2]
    M[0,2]+=dx; M[1,2]+=dy
    h,w=img.shape[:2]
    return cv2.warpAffine(img,M,(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT), cv2.warpAffine(mask,M,(w,h),flags=cv2.INTER_LINEAR)
def over(base, spr, a): return base*(1-a[...,None])+spr*a[...,None]
def ease(x): x=min(1,max(0,x)); return x*x*(3-2*x)
def keys(t, ks):  # ks: [(time,value)], eased between
    if t<=ks[0][0]: return ks[0][1]
    for (t0,v0),(t1,v1) in zip(ks,ks[1:]):
        if t<=t1: return v0+(v1-v0)*ease((t-t0)/(t1-t0))
    return ks[-1][1]

def build(which):
    if which=='card':
        img=cv2.imread('/mnt/user-data/uploads/fd68b0bd-image.png'); o=(40,300)
        head=P([(350,140),(372,138),(400,150),(440,205),(468,236),(440,262),(432,298),(385,296),(335,275),(322,235),(342,190)],o); hp=P([(385,282)],o)[0]
        wing=P([(355,268),(368,300),(335,362),(262,402),(200,412),(212,382),(250,322),(300,275)],o); wp=P([(350,280)],o)[0]
        body=P([(340,268),(432,292),(442,360),(402,412),(330,426),(260,422),(203,414),(250,320)],o); fp=P([(345,430)],o)[0]; eyes=[]
        roi=(70,320,190,440)
    else:
        img=cv2.imread('/mnt/user-data/uploads/6b116c00-image.png'); o=(50,320)
        th=np.linspace(0,2*math.pi,40,endpoint=False); head=P([(522+116*math.cos(a),236+124*math.sin(a)) for a in th],o); hp=P([(512,348)],o)[0]
        wing=P([(405,325),(418,400),(335,500),(232,565),(148,606),(146,560),(188,460),(250,360),(330,298)],o); wp=P([(398,335)],o)[0]
        body=P([(400,318),(602,345),(596,470),(540,590),(470,602),(400,612),(330,622),(250,602),(150,608),(144,560),(186,460),(248,360),(330,296)],o); fp=P([(430,622)],o)[0]
        eyes=[(P([(490,240)],o)[0],5.6),(P([(568,250)],o)[0],5.2)]
        roi=(70,330,250,540)
    f=img.astype(np.float32)
    hm=part(img,head); wm=part(img,wing,feather=1.0); bm=part(img,body,feather=1.0)*(1-np.clip(hm*1.5,0,1))
    himg=f.copy()
    # plate: remove the head (fill with sky) above the neck, and soften under the wing
    hole=(cv2.dilate(hm,np.ones((5,5)))>0.05).astype(np.uint8)*255
    neck=np.zeros_like(hole); yy=int(hp[1])-(3 if which=='card' else 8); neck[:yy,:]=255
    plate=cv2.inpaint(img,cv2.bitwise_and(hole,neck),5,cv2.INPAINT_TELEA).astype(np.float32)
    return dict(img=f,plate=plate,hm=hm,wm=wm,bm=bm,hp=hp,wp=wp,fp=fp,eyes=eyes,roi=roi,which=which)

def burst(t, t0, dur, n):
    u=t-t0
    return abs(math.sin(u/dur*math.pi*n))*math.sin(u/dur*math.pi) if 0<=u<dur else 0
def hump(t, t0, dur):
    u=t-t0
    return math.sin(u/dur*math.pi)**2 if 0<=u<dur else 0
def scale_about(img, mask, pivot, s, extra_deg=0):
    M=cv2.getRotationMatrix2D(tuple(pivot),extra_deg,s); h,w=img.shape[:2]
    return cv2.warpAffine(img,M,(w,h),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT), cv2.warpAffine(mask,M,(w,h),flags=cv2.INTER_LINEAR)
def frame(B,t,L):
    t=t%L; w=B['which']; out=B['plate'].copy(); blink=0
    if w=='card':
        # quick looks left and right, two pecks at the wing, three wing flutters, a feather puff
        hd=keys(t,[(0,0),(0.5,0),(0.6,20),(1.5,20),(1.6,-16),(2.5,-16),(2.6,8),(3.2,8),(3.3,0),(4.3,0),(4.4,24),(5.0,24),(5.1,-12),(5.9,-12),(6.0,0),
                   (7.9,0),(8.0,-20),(8.8,-20),(8.9,18),(9.7,18),(9.8,0),(L,0)])
        peck=hump(t,6.4,0.35)+hump(t,6.9,0.35)
        hd+= -38*peck; hdx=-3.0*peck; hdy=5.0*peck
        fl=burst(t,3.4,0.8,4)+burst(t,7.0,0.8,4)+burst(t,10.3,1.0,5)
        wd=-fl*42; puff=1+0.09*hump(t,10.2,1.6)+0.05*fl; hx=1.0; lean=fl*3
    else:
        # slow owl: big tilt left, big tilt right, blinks, then a feather puff with a wing stretch
        hd=keys(t,[(0,0),(0.8,0),(1.8,19),(3.4,19),(4.2,-5),(4.8,-5),(5.5,23),(6.6,23),(7.3,0),(L,0)])
        hx=keys(t,[(0,1),(0.8,1),(1.8,0.93),(3.4,0.93),(4.2,1),(4.8,1),(5.5,0.92),(6.6,0.92),(7.3,1),(L,1)])
        hdx=0; hdy=2.2*hump(t,7.3,0.9)
        blink=max(hump(t,2.6,0.36),hump(t,4.5,0.36),hump(t,6.0,0.36))
        st=hump(t,11.1,0.85); wd=st*5; puff=1+0.06*st; lean=0
    fp=B['fp']
    bs,ba=scale_about(B['img'],B['bm'],fp,puff,lean); out=over(out,bs,ba)
    # the wing and head ride on the puffed body
    def ride(p): return (fp[0]+(p[0]-fp[0])*puff, fp[1]+(p[1]-fp[1])*puff)
    wpv=ride(B['wp']); ws,wa=warp(B['img'],B['wm'],B['wp'],wd,1.0,wpv[0]-B['wp'][0],wpv[1]-B['wp'][1]); out=over(out,ws,wa)
    src=B['img']
    if blink>0.02:
        src=src.copy()
        for (ex,ey),r in B['eyes']:
            lid=np.zeros(src.shape[:2],np.float32); cv2.ellipse(lid,(int(ex*16),int(ey*16)),(int(r*16),int(r*16)),0,180,180+360*0+360,1.0,-1,cv2.LINE_AA,4)
            yy=np.arange(src.shape[0],dtype=np.float32)[:,None]; cut=np.clip(((ey-r)+2*r*blink-yy)*2,0,1)  # lid comes down from the top
            lid=cv2.GaussianBlur(lid*cut,(0,0),0.5); src=over(src,np.full_like(src,(176,180,186)),lid)
    hpv=ride(B['hp']); hs,ha=warp(src,B['hm'],B['hp'],hd,hx,hpv[0]-B['hp'][0]+hdx,hpv[1]-B['hp'][1]+hdy); out=over(out,hs,ha)
    return np.clip(out,0,255).astype(np.uint8)

if __name__=='__main__':
    which=sys.argv[1]; L=12.0; fps=30; B=build(which)
    if len(sys.argv)>2:
        for t in map(float,sys.argv[2:]):
            x0,y0,x1,y1=B['roi']; fr=frame(B,t,L)[y0:y1,x0:x1]; cv2.imwrite(f'{which}-{t}.png',cv2.resize(fr,None,fx=4,fy=4,interpolation=cv2.INTER_CUBIC))
        sys.exit()
    W,H=1080,960; x0,y0,x1,y1=B['roi']
    ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(fps),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','20',f'{which}.mp4'],stdin=subprocess.PIPE)
    snow=Snow(which=='card',L)
    for i in range(int(L*fps)):
        fr=snow.draw(frame(B,i/fps,L),i/fps); canvas=np.full((H,W,3),(40,30,24),np.uint8)
        full=cv2.resize(fr,(443,960),interpolation=cv2.INTER_AREA); canvas[:,:443]=full
        cu=fr[y0:y1,x0:x1]; s=min(600/(x1-x0),900/(y1-y0)); cu=cv2.resize(cu,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
        oy=(H-cu.shape[0])//2; ox=443+(W-443-cu.shape[1])//2; canvas[oy:oy+cu.shape[0],ox:ox+cu.shape[1]]=cu
        ff.stdin.write(canvas.tobytes())
    ff.stdin.close(); ff.wait()
