import numpy as np, cv2, pickle
from PIL import Image
A='/home/user/life-/public/art/'
def load(k): return np.array(Image.open(A+f'char-{k}.png').convert('RGBA'))
def lab(rgb): return cv2.cvtColor(np.ascontiguousarray(rgb), cv2.COLOR_RGB2LAB).astype(float)
# зоны в долях исходного рисунка: rect=(x0,y0,x1,y1); face=(cx,cy,rx,ry); seed=(x,y)
Z={
 'boy1': dict(neck=.30, skin=(.5,.24), hair=dict(rect=(0,0,1,.29),face=(.49,.255,.23,.055),seed=[(.5,.06),(.2,.15)]),
              top=dict(rect=(.08,.29,.92,.6),seed=[(.5,.45),(.3,.5),(.7,.5),(.5,.36),(.25,.4)]), bottom=dict(rect=(.1,.55,.9,.93),seed=[(.35,.75),(.65,.75)])),
 'girl1':dict(neck=.31, skin=(.5,.26), hair=dict(rect=(0,0,1,.6),face=(.5,.245,.22,.075),seed=[(.5,.05),(.12,.35),(.88,.35),(.1,.5)]),
              top=dict(rect=(.12,.3,.88,.53),seed=[(.36,.42),(.64,.42),(.3,.5),(.7,.5)]), bottom=dict(rect=(.22,.49,.78,.68),seed=[(.4,.58),(.6,.58),(.5,.64),(.32,.62),(.68,.62)])),
 'boy2': dict(neck=.29, skin=(.5,.24), hair=dict(rect=(0,0,1,.27),face=(.47,.245,.24,.055),seed=[(.5,.06),(.25,.12)]),
              top=dict(rect=(.05,.28,.95,.6),seed=[(.5,.45)]), bottom=dict(rect=(.1,.56,.9,.93),seed=[(.35,.75),(.65,.75)])),
 'girl2':dict(neck=.35, skin=(.55,.30), hair=dict(rect=(0,0,1,.38),face=(.56,.30,.22,.065),seed=[(.3,.06),(.5,.13),(.3,.28)]),
              top=dict(rect=(.05,.34,.95,.62),seed=[(.5,.47)]), bottom=dict(rect=(.15,.57,.9,.93),seed=[(.4,.75),(.62,.75)])),
}
def med(L,x,y):
    H,W=L.shape[:2]; X,Y=int(x*W),int(y*H); return np.median(L[max(0,Y-3):Y+4,max(0,X-3):X+4].reshape(-1,3),0)
def dist(L,r): return np.sqrt(((L-r)**2*np.array([.25,1,1])).sum(2))
def zone_mask(im, z, part):
    L=lab(im[:,:,:3]); a=im[:,:,3]>60; H,W=L.shape[:2]
    p=z[part]; x0,y0,x1,y1=p['rect']
    yy,xx=np.mgrid[0:H,0:W]; fy,fx=yy/H,xx/W
    m=a&(fx>=x0)&(fx<=x1)&(fy>=y0)&(fy<=y1)
    if 'face' in p:
        cx,cy,rx,ry=p['face']; m&=((fx-cx)/(rx*0.95))**2+((fy-cy-ry*0.15)/(ry*0.95))**2>1
    if 'cut' in p:
        c0,c1,c2,c3=p['cut']; m&=~((fx>=c0)&(fx<=c2)&(fy>=c1)&(fy<=c3)&(fy>z['neck']))
    refs=[med(L,x,y) for x,y in p['seed']]; skin=med(L,*z['skin'])
    d=np.min([dist(L,r) for r in refs],0); ds=dist(L,skin)
    for other in ('hair','top','bottom'):
        if other==part: continue
        do=np.min([dist(L,med(L,x,y)) for x,y in z[other]['seed']],0)
        ds=np.minimum(ds,do)
    w=np.clip(((50 if part=='hair' else 46)-d)/14,0,1)*(d<ds-1)
    w*=(L[...,0]>45)  # контур не трогаем
    w=w*m
    w=cv2.morphologyEx((w>0.5).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)).astype(float)*m*(L[...,0]>45)
    return cv2.GaussianBlur(w,(3,3),0)
def recolor(im, w, target=None, grey=False):
    o=im.astype(float); L=lab(im[:,:,:3])
    if grey:
        new=np.dstack([np.clip(L[...,0]*0.2+196,0,255),np.full(L.shape[:2],128.),np.full(L.shape[:2],123.)])
        w=w*np.clip((L[...,0]-58)/14,0,1)
    else:
        t=lab(np.uint8([[target]]))[0,0]; ww=w>0.9; mean=L[ww].mean(0) if ww.any() else t
        dl=np.clip(L[...,0]-mean[0],-40,40)*0.35
        new=np.dstack([np.clip(t[0]+dl,0,255), t[1]+(L[...,1]-mean[1])*.15, t[2]+(L[...,2]-mean[2])*.15])
        w=w*np.clip((L[...,0]-(mean[0]-45))/15,0,1)
    nr=cv2.cvtColor(np.clip(new,0,255).astype(np.uint8),cv2.COLOR_LAB2RGB).astype(float)
    o[:,:,:3]=o[:,:,:3]*(1-w[...,None])+nr*w[...,None]; return np.clip(o,0,255).astype(np.uint8)
def stretch(im, n, k):
    return np.vstack([im[:n], cv2.resize(im[n:],(im.shape[1],int((im.shape[0]-n)*k)),interpolation=cv2.INTER_CUBIC)])
def make(k, top=None, bottom=None, hair=None, ratio=1.3):
    im=load(k); z=Z[k]
    ws={p:zone_mask(im,z,p) for p in ('hair','top','bottom')}
    out=im
    if top: out=recolor(out,ws['top'],top)
    if bottom: out=recolor(out,ws['bottom'],bottom)
    if hair=='grey': out=recolor(out,ws['hair'],grey=True)
    elif hair: out=recolor(out,ws['hair'],hair)
    # чистые цвета: убираем крапинки внутри заливок, затем резкость
    rgb=np.ascontiguousarray(out[:,:,:3])
    flat=cv2.bilateralFilter(cv2.medianBlur(rgb,5),9,30,9)
    tot=np.clip(ws['top']+ws['bottom']+ws['hair'],0,1)[...,None]
    rgb=(rgb*(1-tot)+flat*tot).astype(np.uint8)
    blur=cv2.GaussianBlur(rgb,(0,0),1.2); rgb=cv2.addWeighted(rgb,1.5,blur,-0.5,0)
    Hs=cv2.cvtColor(rgb,cv2.COLOR_RGB2HSV).astype(float); Hs[...,1]=np.clip(Hs[...,1]*1.12,0,255)
    out=out.copy(); out[:,:,:3]=cv2.cvtColor(Hs.astype(np.uint8),cv2.COLOR_HSV2RGB)
    n=int(im.shape[0]*z['neck'])
    return stretch(out,n,ratio) if ratio!=1 else out
V=[
 ('boy1','папа',dict(top=(120,140,95),bottom=(80,78,70))),
 ('boy2','отец',dict(top=(110,130,170),bottom=(90,80,70),hair=(110,75,50))),
 ('boy1','дедушка',dict(top=(165,150,130),bottom=(110,100,90),hair='grey',ratio=1.2)),
 ('boy2','учитель',dict(top=(140,100,80),bottom=(70,70,80),hair=(60,45,35))),
 ('girl1','мама',dict(top=(190,120,100),bottom=(90,100,130))),
 ('girl2','тётя',dict(top=(120,140,170),bottom=(200,180,150),hair=(70,50,40))),
 ('girl2','бабушка',dict(top=(170,120,130),bottom=(140,120,100),hair='grey',ratio=1.2)),
 ('girl1','учительница',dict(top=(150,130,170),bottom=(70,70,80),hair=(60,40,30))),
]
if __name__=='__main__':
    imgs=[(lbl,make(k,**opts)) for k,lbl,opts in V]
    Hm=max(o.shape[0] for _,o in imgs); W=sum(o.shape[1]+24 for _,o in imgs)+24
    c=Image.new('RGB',(W,Hm+40),(248,236,217)); x=24
    for lbl,o in imgs:
        p=Image.fromarray(o); c.paste(p,(x,20+Hm-o.shape[0]),p); x+=o.shape[1]+24
    c.save('/tmp/shots/var5.png')
