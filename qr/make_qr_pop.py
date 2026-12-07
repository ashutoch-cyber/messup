# MessUp QR code + A5 poster in the Pop Thali theme (yellow, pink, black outlines, hard shadows)
import segno
from PIL import Image, ImageDraw, ImageFont
URL='https://messup.mrashutheboy.workers.dev/?from=qr'
B='/tmp/fonts/bricolage/files/bricolage-grotesque-latin-%d-normal.woff'
J='/tmp/fonts/fontsource-plus-jakarta-sans-5.3.1/files/plus-jakarta-sans-latin-%d-normal.woff'
INK=(17,17,17); BG=(255,246,214); YEL=(255,210,63); PINK=(255,93,115); BLUE=(61,123,255); WHITE=(255,255,255); MINT=(200,247,197)
q=segno.make(URL,error='h'); m=q.matrix; n=len(m)

def qr_image(S=2000,quiet=4,bg=WHITE):
    cell=S/(n+2*quiet); img=Image.new('RGB',(S,S),bg); d=ImageDraw.Draw(img)
    fin=lambda r,c:(r<7 and c<7) or (r<7 and c>=n-7) or (r>=n-7 and c<7)
    clear=int(n*0.24)//2*2+1; c0=(n-clear)//2
    for r in range(n):
        for c in range(n):
            if not m[r][c] or fin(r,c) or (c0<=r<c0+clear and c0<=c<c0+clear): continue
            x=(c+quiet)*cell; y=(r+quiet)*cell; p=cell*0.04
            d.rounded_rectangle([x+p,y+p,x+cell-p,y+cell-p],radius=cell*0.3,fill=INK)
    for (r,c) in [(0,0),(0,n-7),(n-7,0)]:
        x=(c+quiet)*cell; y=(r+quiet)*cell; s=7*cell
        d.rounded_rectangle([x,y,x+s,y+s],radius=cell*0.5,fill=INK)
        d.rounded_rectangle([x+cell,y+cell,x+s-cell,y+s-cell],radius=cell*0.33,fill=bg)
        d.rounded_rectangle([x+2*cell,y+2*cell,x+s-2*cell,y+s-2*cell],radius=cell*0.24,fill=INK)
    # centre sticker: yellow tile, black outline + hard shadow, "M" in Bricolage
    b=clear*cell*0.86; cx=S/2; sh=cell*0.55; bw=max(4,int(cell*0.32))
    d.rounded_rectangle([cx-b/2+sh,cx-b/2+sh,cx+b/2+sh,cx+b/2+sh],radius=b*0.22,fill=INK)
    d.rounded_rectangle([cx-b/2,cx-b/2,cx+b/2,cx+b/2],radius=b*0.22,fill=YEL,outline=INK,width=bw)
    f=ImageFont.truetype(B%800,int(b*0.66)); bb=d.textbbox((0,0),'M',font=f)
    d.text((cx-(bb[2]-bb[0])/2-bb[0],cx-(bb[3]-bb[1])/2-bb[1]),'M',font=f,fill=INK)
    dr=b*0.13; dx=cx+b/2-dr*1.1; dy=cx-b/2+dr*1.1
    d.ellipse([dx-dr,dy-dr,dx+dr,dy+dr],fill=PINK,outline=INK,width=max(3,bw//2))
    return img

def pop_box(d,box,fill,r=40,sh=16,bw=7):
    x0,y0,x1,y1=box
    d.rounded_rectangle([x0+sh,y0+sh,x1+sh,y1+sh],radius=r,fill=INK)
    d.rounded_rectangle(box,radius=r,fill=fill,outline=INK,width=bw)

qr=qr_image(); qr.save('/home/claude/qr/MessUp-QR-pop.png')

W,H=1748,2480
P=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(P)
for i in range(0,W,40):
    for j in range(0,H,40): d.ellipse([i+18,j+18,i+23,j+23],fill=(232,222,190))
def textw(s,f): bb=d.textbbox((0,0),s,font=f); return bb[2]-bb[0],bb
# header card
pop_box(d,[110,110,W-126,600],YEL,r=56,sh=20,bw=8)
fl=ImageFont.truetype(B%800,200)
w1,b1=textw('Mess',fl); w2,b2=textw('Up',fl)
pad=34; tot=w1+24+w2+2*pad; x0=(W-tot)/2; y0=170
d.text((x0-b1[0],y0-b1[1]+20),'Mess',font=fl,fill=INK)
# "Up" in a tilted white sticker, like the app's Pop Thali logo
st=Image.new('RGBA',(w2+2*pad+40,(b2[3]-b2[1])+2*pad+40),(0,0,0,0)); sd=ImageDraw.Draw(st)
sw,shh=w2+2*pad,(b2[3]-b2[1])+2*pad
sd.rounded_rectangle([14,14,14+sw,14+shh],radius=34,fill=INK)
sd.rounded_rectangle([0,0,sw,shh],radius=34,fill=PINK,outline=INK,width=8)
sd.text((pad-b2[0],pad-b2[1]),'Up',font=fl,fill=WHITE)
st=st.rotate(5,resample=Image.BICUBIC,expand=True)
P.paste(st,(int(x0+w1+24),int(y0-6)),st)
ft=ImageFont.truetype(B%700,64); tw,tb=textw('Your campus, sorted.',ft)
d.text(((W-tw)/2-tb[0],470),'Your campus, sorted.',font=ft,fill=INK)
# QR card
cw=1180; cx0=(W-cw)//2; cy0=720
pop_box(d,[cx0,cy0,cx0+cw,cy0+cw],WHITE,r=60,sh=22,bw=9)
P.paste(qr.resize((cw-90,cw-90),Image.LANCZOS),(cx0+45,cy0+45))
# "SCAN ME" sticker
sc=Image.new('RGBA',(560,190),(0,0,0,0)); s2=ImageDraw.Draw(sc)
s2.rounded_rectangle([12,12,532,172],radius=80,fill=INK); s2.rounded_rectangle([0,0,520,160],radius=80,fill=BLUE,outline=INK,width=7)
fs=ImageFont.truetype(B%800,84); bw_,bb_=(lambda b:(b[2]-b[0],b))(s2.textbbox((0,0),'SCAN ME!',font=fs))
s2.text(((520-bw_)/2-bb_[0],(160-(bb_[3]-bb_[1]))/2-bb_[1]),'SCAN ME!',font=fs,fill=WHITE)
sc=sc.rotate(-8,resample=Image.BICUBIC,expand=True); P.paste(sc,(W-560-40,cy0-120),sc)
# chips
fc=ImageFont.truetype(B%700,50); chips=[('Mess menu',YEL),('Campus stores',MINT),('Attendance',(160,231,255))]
widths=[textw(c,fc)[0]+90 for c,_ in chips]; gap=30; x=(W-sum(widths)-gap*2)/2; y=2000
for (c,col),wd in zip(chips,widths):
    pop_box(d,[x,y,x+wd,y+96],col,r=48,sh=8,bw=5); tw,tb=textw(c,fc); d.text((x+(wd-tw)/2-tb[0],y+(96-(tb[3]-tb[1]))/2-tb[1]),c,font=fc,fill=INK); x+=wd+gap
# address pill
fa=ImageFont.truetype(B%700,46); aw,ab=textw('messup.mrashutheboy.workers.dev',fa)
bx=[(W-aw)/2-60,2160,(W+aw)/2+60,2260]; pop_box(d,bx,INK,r=50,sh=0,bw=5)
d.text(((W-aw)/2-ab[0],2210-(ab[3]-ab[1])/2-ab[1]),'messup.mrashutheboy.workers.dev',font=fa,fill=YEL)
fn=ImageFont.truetype(B%700,44); tw,tb=textw('Scan with your phone camera · sign up free',fn)
d.text(((W-tw)/2-tb[0],2320),'Scan with your phone camera · sign up free',font=fn,fill=(60,60,60))
P.save('/home/claude/qr/MessUp-QR-poster-pop.png',dpi=(300,300)); P.save('/home/claude/qr/MessUp-QR-poster-pop.pdf','PDF',resolution=300)
