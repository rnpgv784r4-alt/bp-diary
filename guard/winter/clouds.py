"""Winter lake, day: drifting clouds (Lee, Dec 28: "see the clouds animating in the background for the day time").
A wrap-around strip of the painting's own clouds travels left to right inside the open sky, right of the birch.
A still copy of the painting with a soft-edged opening sits in front, so clouds fade in and out at the edges
and never cross the branches, the pines or the mountains. No masks on moving pieces."""
import cv2, numpy as np
OUT='/home/claude/bp-diary/public/scenes'
d=cv2.imread('/mnt/user-data/uploads/fd68b0bd-image.png'); H,W=d.shape[:2]
BX,BY,BW,BH=430,0,422,360           # the sky window
def cut(x0,y0,x1,y1,thr=172,soft=46):
    p=d[y0:y1,x0:x1].astype(np.float32); r=p[...,2]; b=p[...,0]
    a=np.clip((r-thr)/soft,0,1)*np.clip((r-b+70)/40,0,1)      # white and peach, not the blue
    h,w=a.shape; yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
    e=np.clip(1-(((xx-w/2)/(w/2))**2+((yy-h/2)/(h/2))**2),0,1)**0.6   # soft oval edge
    return p, cv2.GaussianBlur((a**1.4)*np.clip(e*1.3,0,1),(0,0),5.0)*0.92
A=cut(470,70,700,205); Bc=cut(660,140,852,320); C=cut(480,285,800,395,thr=205,soft=40)
SW=BW*2; strip=np.full((BH,SW,3),(252,246,242),np.float32); alpha=np.zeros((BH,SW),np.float32)
def put(sp,x,y,scale=1.0,flip=False,op=1.0):
    p,a=sp
    if flip: p=p[:,::-1]; a=a[:,::-1]
    if scale!=1.0: p=cv2.resize(p,None,fx=scale,fy=scale,interpolation=cv2.INTER_CUBIC); a=cv2.resize(a,None,fx=scale,fy=scale,interpolation=cv2.INTER_LINEAR)
    h,w=a.shape
    for j in range(h):
        yy=y+j
        if yy<0 or yy>=BH: continue
        xs=(x+np.arange(w))%SW; aa=a[j]*op
        k=np.clip(aa/np.maximum(alpha[yy,xs]*(1-aa)+aa,1e-3),0,1); strip[yy,xs]=strip[yy,xs]*(1-k[:,None])+p[j]*k[:,None]; alpha[yy,xs]=alpha[yy,xs]*(1-aa)+aa
def save(name):
    rgba=np.dstack([np.clip(strip,0,255),np.clip(alpha*255,0,255)]).astype(np.uint8)
    cv2.imwrite(f'{OUT}/winter-clouds-{name}.webp',rgba,[cv2.IMWRITE_WEBP_QUALITY,82])
    return strip.copy(), alpha.copy()
# near: smaller clouds, the faster layer
put(A,40,40,0.8); put(Bc,300,150,0.62,flip=True,op=.95); put(C,520,250,0.6,op=.8); put(A,640,20,0.6,flip=True,op=.9); put(Bc,180,230,0.5,op=.85)
near=save('day')
# far: big clouds behind them, the slower layer (Lee: "bigger clouds in the background move slower")
strip[:]=(252,246,242); alpha[:]=0
put(Bc,-40,20,1.9,op=.8); put(A,360,150,2.0,flip=True,op=.75); put(Bc,600,-30,1.6,flip=True,op=.7)
far=save('day-far')
strip,alpha=near
# still front: the painting around the window, with a soft-edged opening
FX,FY,FW,FH=390,0,462,420
hole=np.zeros((H,W),np.float32); cv2.fillPoly(hole,[np.array([(462,-40),(900,-40),(900,300),(700,316),(462,322)],np.int32)],1.0)
hole=cv2.GaussianBlur(hole,(0,0),22)
fa=(1-hole)[FY:FY+FH,FX:FX+FW]
front=np.dstack([d[FY:FY+FH,FX:FX+FW],np.clip(fa*255,0,255)]).astype(np.uint8)
cv2.imwrite(f'{OUT}/winter-day-front.webp',front,[cv2.IMWRITE_WEBP_QUALITY,84])
pc=lambda v,t: f'{v/t*100:.3f}%'
print(f".wn-sky {{ left: {pc(BX,W)}; top: {pc(BY,H)}; width: {pc(BW,W)}; height: {pc(BH,H)}; }}")
print(f".wn-sky-front {{ left: {pc(FX,W)}; top: {pc(FY,H)}; width: {pc(FW,W)}; height: {pc(FH,H)}; }}")
import os; print(os.path.getsize(f'{OUT}/winter-clouds-day-far.webp')//1024, os.path.getsize(f'{OUT}/winter-clouds-day.webp')//1024, os.path.getsize(f'{OUT}/winter-day-front.webp')//1024,'KB')
# check picture: the strip at a few offsets inside the scene
for k,off in enumerate((0,250,560)):
    s=d[0:620].astype(np.float32).copy()
    for (st,al),o in ((far,int(off*0.4)),(near,off)):
        tile=np.roll(st,o,axis=1)[:, :BW]; ta=np.roll(al,o,axis=1)[:, :BW]
        s[BY:BY+BH,BX:BX+BW]=s[BY:BY+BH,BX:BX+BW]*(1-ta[...,None])+tile*ta[...,None]
    f=front.astype(np.float32); a=f[...,3:]/255; s[FY:FY+FH,FX:FX+FW]=s[FY:FY+FH,FX:FX+FW]*(1-a)+f[...,:3]*a
    cv2.imwrite(f'cl{k}.png',s.astype(np.uint8))
cv2.imwrite('cl-sheet.png',np.hstack([cv2.imread(f'cl{k}.png') for k in range(3)]))
