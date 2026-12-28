"""Night background video for Winter lake (Lee, Dec 28): his 12 s owl video made into a seamless loop,
with the northern lights travelling along their bands. 30 fps, H.264 for iPhone."""
import cv2, numpy as np, math, subprocess, sys
SRC='/mnt/user-data/uploads/1285d433-Snowy-Lake-Owl-Gaze.mov'; W,H=852,1846; FPS=30; K=15
OUT=sys.argv[1]; LIMIT=int(sys.argv[2]) if len(sys.argv)>2 else 0
rd=subprocess.Popen(['ffmpeg','-loglevel','error','-i',SRC,'-vf',f'fps={FPS}','-f','rawvideo','-pix_fmt','bgr24','-'],stdout=subprocess.PIPE)
frames=[]
while True:
    b=rd.stdout.read(W*H*3)
    if len(b)<W*H*3: break
    frames.append(np.frombuffer(b,np.uint8).reshape(H,W,3))
N=len(frames); M=N-K; L=M/FPS; print('frames',N,'loop',M,L,'s')
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); uu=xx*0.80+yy*0.60; vv=-xx*0.60+yy*0.80
keep=np.ones((H,W),np.float32); keep[1200:,:]=0
# keep the glow off the owl's corner of the sky
box=np.zeros((H,W),np.float32); box[240:540,0:360]=1; box=cv2.GaussianBlur(box,(0,0),25)
def mask(f):
    b,g,r=[f[...,i] for i in range(3)]
    am=np.clip((g-b+30)/50,0,1)*np.clip((g-100)/60,0,1)*np.clip((g-r-20)/30,0,1)+0.7*np.clip((r-g-10)/40,0,1)*np.clip((b-120)/50,0,1)
    return cv2.GaussianBlur(np.clip(am,0,1)*keep,(0,0),3)
f0=frames[0].astype(np.float32); glow=cv2.GaussianBlur(f0*mask(f0)[...,None],(0,0),14)*(1-box)[...,None]
p=2*math.pi
def aurora(f,t):
    x=t/L  # 0..1 around the loop, so every wave comes back to where it started
    k=0.42*np.sin(p*(uu/210-2*x))+0.26*np.sin(p*(uu/83+3*x)+vv/60)+0.20*np.sin(p*(uu/37-5*x))+0.14*np.sin(p*(vv/140+x))
    rays=0.16*np.sin(p*(uu/13-4*x))*np.clip(np.sin(p*(uu/260-x)),0,1)
    return f+f*(mask(f)*(k+rays))[...,None]*0.75+glow*(0.35+0.35*math.sin(p*x))*0.55
wr=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-an','-c:v','libx264','-profile:v','high','-level','4.1','-pix_fmt','yuv420p',
    '-preset','slow','-crf','27','-maxrate','1500k','-bufsize','3000k','-g','60','-movflags','+faststart',OUT],stdin=subprocess.PIPE)
for i in range(M if not LIMIT else LIMIT):
    f=frames[i].astype(np.float32)
    if i<K:  # the end of the clip melts into its start
        a=(i+0.5)/K; a=a*a*(3-2*a); f=frames[M+i].astype(np.float32)*(1-a)+f*a
    out=np.clip(aurora(f,i/FPS),0,255).astype(np.uint8)
    if i==0: cv2.imwrite('night-poster.png',out)
    wr.stdin.write(out.tobytes())
wr.stdin.close(); wr.wait()
