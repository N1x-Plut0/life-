import sys; sys.argv=['x']
exec(open(__file__.replace('char-preview.py','char-variants.py')).read().split("if __name__=='__main__':")[0])
from PIL import ImageDraw, ImageFont
rows=[
 ('Сейчас в игре (дети из мудборда)',[('boy1','',{}),('girl1','',{}),('boy2','',{}),('girl2','',{})],1),
 ('Взрослые',[('boy1','папа',dict(top=(120,140,95),bottom=(80,78,70))),('girl1','мама',dict(top=(190,120,100),bottom=(90,100,130))),
              ('boy2','учитель',dict(top=(140,100,80),bottom=(70,70,80),hair=(60,45,35))),('girl1','учительница',dict(top=(150,130,170),bottom=(70,70,80),hair=(60,40,30))),
              ('boy2','коллега',dict(top=(110,130,170),bottom=(90,80,70),hair=(110,75,50))),('girl2','коллега',dict(top=(205,165,90),bottom=(80,80,90),hair=(70,50,40))),
              ('boy1','сосед',dict(top=(95,105,145),bottom=(170,150,120),hair=(45,35,30))),('girl2','тётя',dict(top=(120,140,170),bottom=(200,180,150),hair=(70,50,40)))],1.3),
 ('Пожилые',[('boy1','дедушка',dict(top=(165,150,130),bottom=(110,100,90),hair='grey')),('girl2','бабушка',dict(top=(170,120,130),bottom=(140,120,100),hair='grey')),
             ('boy2','дедушка',dict(top=(140,110,90),bottom=(90,90,95),hair='grey'))],1.2),
]
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',26); fs=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',20)
built=[]
for title,items,ratio in rows:
    ims=[]
    for k,lbl,o in items:
        o=dict(o); o['ratio']=ratio if lbl else 1
        im=make(k,**o); im=Image.fromarray(im); im=im.resize((int(im.width*0.55),int(im.height*0.55)),Image.LANCZOS); ims.append((lbl,im))
    built.append((title,ims))
W=max(sum(i.width+30 for _,i in ims)+40 for _,ims in built)
H=sum(max(i.height for _,i in ims)+100 for _,ims in built)+20
c=Image.new('RGB',(W,H),(248,236,217)); d=ImageDraw.Draw(c); y=20
for title,ims in built:
    d.text((30,y),title,fill=(91,65,48),font=f); y+=44
    hm=max(i.height for _,i in ims); x=30
    for lbl,i in ims:
        c.paste(i,(x,y+hm-i.height),i)
        if lbl: tw=d.textlength(lbl,font=fs); d.text((x+(i.width-tw)/2,y+hm+6),lbl,fill=(138,106,82),font=fs)
        x+=i.width+30
    y+=hm+56
c.save('/mnt/project-files/life-game/preview/characters-preview.png'); print(c.size)
