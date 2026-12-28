import cv2, numpy as np, math, subprocess, sys
import birds as Bd
from birds import polymask, notsky, over, keys, hump, ease
from snow import Snow
L=12.0; fps=30
B=Bd.build('owl'); N=B['img']; H_,W_=N.shape[:2]
S=cv2.imread('/mnt/user-data/uploads/66af32f9-image.png'); Hf=cv2.imread('/mnt/user-data/uploads/ded05557-image.png')
def sprite(img, pts):
    pts=np.array(pts,np.float32); m=polymask(img.shape,pts,1.0)
    ns=notsky(img); ns=cv2.morphologyEx(ns,cv2.MORPH_CLOSE,np.ones((5,5))); ns=cv2.GaussianBlur(ns,(0,0),0.8)
    return img.astype(np.float32), m*np.clip(ns*1.3,0,1)
S_img,S_m=sprite(S,[(48,285),(100,268),(170,300),(195,298),(230,305),(290,278),(332,262),(352,300),(342,345),(300,402),(250,412),(216,396),(207,432),(196,442),(160,442),(150,426),(133,424),(148,396),(120,402),(70,372),(50,330)])
H_img,H_m=sprite(Hf,[(56,412),(80,368),(125,352),(150,372),(163,343),(196,338),(217,360),(217,386),(250,368),(292,384),(314,426),(298,446),(265,442),(216,447),(206,487),(190,497),(150,497),(138,482),(122,487),(108,482),(120,456),(85,467),(57,440)])
def match(img,m,ref,rm):
    a=cv2.cvtColor(np.clip(img,0,255).astype(np.uint8),cv2.COLOR_BGR2LAB).astype(np.float32); r=cv2.cvtColor(np.clip(ref,0,255).astype(np.uint8),cv2.COLOR_BGR2LAB).astype(np.float32)
    wa=m>0.6; wr=rm>0.6
    for c in range(3):
        ma,sa=a[...,c][wa].mean(),a[...,c][wa].std()+1e-3; mr,sr=r[...,c][wr].mean(),r[...,c][wr].std()+1e-3
        k=min(1.25,max(0.8,sr/sa)); a[...,c]=(a[...,c]-ma)*k+ma+(mr-ma)*0.8
    return cv2.cvtColor(np.clip(a,0,255).astype(np.uint8),cv2.COLOR_LAB2BGR).astype(np.float32)
_rm=np.clip(B['hm']+B['wm']+B['bm'],0,1)
S_img=match(S_img,S_m,N,_rm); H_img=match(H_img,H_m,N,_rm)
S_feet=(182.0,434.0); H_feet=(172.0,483.0); N_feet=(157.0,482.0)
# plate with the folded owl painted out above the branch
om=np.clip(B['hm']+B['wm']+B['bm'],0,1); om[462:,:]=0
hole=(cv2.dilate(om,np.ones((15,15)))>0.02).astype(np.uint8)*255
plate2=cv2.inpaint(np.clip(N,0,255).astype(np.uint8),hole,9,cv2.INPAINT_NS).astype(np.float32)
def place(img,m,feet,scale,deg=0,sx=1.0,sy=1.0):
    c,s=math.cos(math.radians(deg)),math.sin(math.radians(deg))
    A=np.array([[c*scale*sx, s*scale*sy],[-s*scale*sx, c*scale*sy]],np.float32)
    t=np.array(N_feet,np.float32)-A@np.array(feet,np.float32)
    M=np.hstack([A,t[:,None]])
    return cv2.warpAffine(img,M,(W_,H_),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT), cv2.warpAffine(m,M,(W_,H_),flags=cv2.INTER_LINEAR)
def pose(which,deg=0,sx=1.0,sy=1.0,grow=1.0):
    img,m,feet,sc=(S_img,S_m,S_feet,0.90) if which=='S' else (H_img,H_m,H_feet,0.80)
    a,b=place(img,m,feet,sc*grow,deg,sx,sy); return over(plate2.copy(),a,b)
T0=7.6
_b,_g,_r=[N[...,i] for i in range(3)]
am=np.clip((_g-_b+30)/50,0,1)*np.clip((_g-100)/60,0,1)*np.clip((_g-_r-20)/30,0,1)+0.7*np.clip((_r-_g-10)/40,0,1)*np.clip((_b-120)/50,0,1)
am[1200:,:]=0; am=cv2.GaussianBlur(np.clip(am,0,1),(0,0),3)
_sa=place(S_img,S_m,S_feet,0.90)[1]; am*=1-np.clip(cv2.GaussianBlur(cv2.dilate(np.maximum(_sa,_rm),np.ones((9,9))),(0,0),4)*1.5,0,1)
yy,xx=np.mgrid[0:H_,0:W_].astype(np.float32); uu=xx*0.80+yy*0.60; vv=-xx*0.60+yy*0.80   # along and across the band
glow=cv2.GaussianBlur(N*am[...,None],(0,0),14)
def aurora(f,t):
    p=2*math.pi
    k=0.42*np.sin(p*(uu/210-t/6))+0.26*np.sin(p*(uu/83+t/4)+vv/60)+0.20*np.sin(p*(uu/37-t/2.4))+0.14*np.sin(p*(vv/140+t/12))
    rays=0.16*np.sin(p*(uu/13-t/3))*np.clip(np.sin(p*(uu/260-t/12)),0,1)
    breathe=0.35+0.35*math.sin(p*t/12)
    return f+N*(am*(k+rays))[...,None]*0.75+glow*breathe*0.55
def frame(t):
    t=t%L
    folded=aurora(Bd.frame(B,t,L).astype(np.float32),t)
    u=t-T0
    if u<0 or u>4.2: return np.clip(folded,0,255).astype(np.uint8)
    P=lambda *a,**k: aurora(pose(*a,**k),t)
    if u<0.40:   # folded -> half open, the wings rising
        k=ease(u/0.40); out=folded*(1-k)+P('H',sx=0.86+0.14*k,grow=0.95+0.05*k)*k
    elif u<0.90: # half -> spread, the half pose widening as the full one comes in
        k=ease((u-0.40)/0.50); out=P('H',sx=1+0.18*k,grow=1+0.03*k)*(1-k)+P('S',sx=0.80+0.20*k,grow=0.97+0.03*k)*k
    elif u<1.7:  # hold: a slow stretch wider and a lift on the toes
        k=math.sin((u-0.90)/0.8*math.pi); out=P('S',sx=1+0.05*k,sy=1+0.02*k)
    elif u<3.0:  # ruffle: the whole bird shimmies while the wings beat in and out, building then fading
        v=(u-1.7)/1.3; env=math.sin(v*math.pi)**0.8; ph=(u-1.7)*2*math.pi
        out=P('S',deg=4.0*env*math.sin(ph*6.5),sx=1-0.20*env*(0.5-0.5*math.cos(ph*3.25)),sy=1+0.035*env*math.sin(ph*13))
    elif u<3.5:  # spread -> half
        k=ease((u-3.0)/0.5); out=P('S',sx=1-0.20*k)*(1-k)+P('H',sx=1.18-0.18*k,grow=1.03-0.03*k)*k
    else:        # half -> folded
        k=ease((u-3.5)/0.7); out=P('H',sx=1-0.14*k,grow=1-0.05*k)*(1-k)+folded*k
    return np.clip(out,0,255).astype(np.uint8)
if __name__=='__main__':
    x0,y0,x1,y1=(10,250,350,540)
    if len(sys.argv)>1:
        ims=[cv2.resize(frame(float(t))[y0:y1,x0:x1],None,fx=1.6,fy=1.6,interpolation=cv2.INTER_CUBIC) for t in sys.argv[1:]]
        cv2.imwrite('spread-sheet.png',np.hstack(ims)); sys.exit()
    W,Hh=1080,960; snow=Snow(False,L)
    ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{Hh}','-r',str(fps),'-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','20','owl.mp4'],stdin=subprocess.PIPE)
    for i in range(int(L*fps)):
        fr=snow.draw(frame(i/fps),i/fps); canvas=np.full((Hh,W,3),(40,30,24),np.uint8)
        canvas[:,:443]=cv2.resize(fr,(443,960),interpolation=cv2.INTER_AREA)
        cu=fr[y0:y1,x0:x1]; s=min(617/(x1-x0),900/(y1-y0)); cu=cv2.resize(cu,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
        oy=(Hh-cu.shape[0])//2; ox=443+(W-443-cu.shape[1])//2; canvas[oy:oy+cu.shape[0],ox:ox+cu.shape[1]]=cu
        ff.stdin.write(canvas.tobytes())
    ff.stdin.close(); ff.wait()
