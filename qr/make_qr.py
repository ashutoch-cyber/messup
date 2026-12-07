import segno, math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
URL='https://messup.mrashutheboy.workers.dev/?from=qr'
F='/tmp/fonts/fontsource-fraunces-5.3.1/files/fraunces-latin-%d-normal.woff'
J='/tmp/fonts/fontsource-plus-jakarta-sans-5.3.1/files/plus-jakarta-sans-latin-%d-normal.woff'
INK=(42,31,23); CREAM=(250,243,232); A1=(255,181,71); A2=(255,122,89)
q=segno.make(URL,error='h',micro=False)
m=q.matrix; n=len(m)

def grad(w,h,c1,c2):
    g=Image.new('RGB',(w,h))
    px=g.load()
    for y in range(h):
        for x in range(w):
            t=(x+y)/(w+h)
            px[x,y]=tuple(int(c1[i]+(c2[i]-c1[i])*t) for i in range(3))
    return g

def qr_image(S=2000, quiet=4):
    cell=S/(n+2*quiet)
    img=Image.new('RGB',(S,S),CREAM); d=ImageDraw.Draw(img)
    mask=Image.new('L',(S,S),0); md=ImageDraw.Draw(mask)
    def finder(r,c):
        return (r<7 and c<7) or (r<7 and c>=n-7) or (r>=n-7 and c<7)
    # logo area kept clear (center ~ 22% of modules)
    clear=int(n*0.24)//2*2+1; c0=(n-clear)//2
    for r in range(n):
        for c in range(n):
            if not m[r][c] or finder(r,c): continue
            if c0<=r<c0+clear and c0<=c<c0+clear: continue
            x=(c+quiet)*cell; y=(r+quiet)*cell; p=cell*0.04
            d.rounded_rectangle([x+p,y+p,x+cell-p,y+cell-p],radius=cell*0.3,fill=INK)
    # finder eyes in brand gradient
    for (r,c) in [(0,0),(0,n-7),(n-7,0)]:
        x=(c+quiet)*cell; y=(r+quiet)*cell; s=7*cell
        md.rounded_rectangle([x,y,x+s,y+s],radius=cell*0.5,fill=255)
        md.rounded_rectangle([x+cell,y+cell,x+s-cell,y+s-cell],radius=cell*0.33,fill=0)
        md.rounded_rectangle([x+2*cell,y+2*cell,x+s-2*cell,y+s-2*cell],radius=cell*0.24,fill=255)
    img.paste(INK,(0,0),mask)   # eyes stay dark: scanners need strong contrast there
    # centre badge
    b=clear*cell*0.92; cx=S/2
    sh=Image.new('L',(S,S),0); ImageDraw.Draw(sh).rounded_rectangle([cx-b/2,cx-b/2+cell*.4,cx+b/2,cx+b/2+cell*.4],radius=b*0.26,fill=90)
    img.paste((0,0,0),(0,0),sh.filter(ImageFilter.GaussianBlur(cell*.6)))
    bm=Image.new('L',(S,S),0); ImageDraw.Draw(bm).rounded_rectangle([cx-b/2,cx-b/2,cx+b/2,cx+b/2],radius=b*0.26,fill=255)
    img.paste(grad(S,S,A1,A2),(0,0),bm)
    ImageDraw.Draw(img).rounded_rectangle([cx-b/2+cell*.45,cx-b/2+cell*.45,cx+b/2-cell*.45,cx+b/2-cell*.45],radius=b*0.22,fill=CREAM)
    # "M" + little up-arrow, like the logo
    f=ImageFont.truetype(F%800,int(b*0.62)); dd=ImageDraw.Draw(img)
    bb=dd.textbbox((0,0),'M',font=f); w=bb[2]-bb[0]; h=bb[3]-bb[1]
    dd.text((cx-w/2-bb[0]-b*0.04,cx-h/2-bb[1]+b*0.03),'M',font=f,fill=INK)
    tx=cx+w/2-b*0.02; ty=cx-h/2-b*0.02; ts=b*0.11
    dd.polygon([(tx,ty-ts),(tx-ts*0.85,ty+ts*0.5),(tx+ts*0.85,ty+ts*0.5)],fill=A2)
    return img

qr=qr_image()
qr.save('/home/claude/qr/MessUp-QR.png')

# plain SVG too (sharp at any size, for printers)
q.save('/home/claude/qr/MessUp-QR-plain.svg',scale=10,border=4,dark='#2a1f17',light='#faf3e8')

# A5 poster at 300 dpi
W,H=1748,2480
P=Image.new('RGB',(W,H),(246,238,226)); d=ImageDraw.Draw(P)
P.paste(grad(W,560,A1,A2),(0,0))
for i in range(0,W,46):
    for j in range(0,560,46): d.ellipse([i+20,j+20,i+26,j+26],fill=(255,214,150))
fl=ImageFont.truetype(F%800,190)
def ctext(y,s,font,fill):
    bb=d.textbbox((0,0),s,font=font); d.text(((W-(bb[2]-bb[0]))/2-bb[0],y),s,font=font,fill=fill); return bb
bb1=d.textbbox((0,0),'Mess',font=fl); bb2=d.textbbox((0,0),'Up',font=fl)
tw=(bb1[2]-bb1[0])+(bb2[2]-bb2[0]); x0=(W-tw)/2
d.text((x0-bb1[0],150),'Mess',font=fl,fill=INK); d.text((x0+(bb1[2]-bb1[0])-bb2[0],150),'Up',font=fl,fill=(255,255,255))
ax=x0+tw+18; ay=190; d.polygon([(ax,ay-26),(ax-22,ay+12),(ax+22,ay+12)],fill=INK)
ft=ImageFont.truetype(J%700,58)
ctext(400,"Your campus, sorted.",ft,INK)
# card with QR
cw=1240; cx0=(W-cw)//2; cy0=640
sh=Image.new('L',(W,H),0); ImageDraw.Draw(sh).rounded_rectangle([cx0,cy0+24,cx0+cw,cy0+cw+24],radius=90,fill=110)
P.paste((120,70,30),(0,0),sh.filter(ImageFilter.GaussianBlur(30)))
d.rounded_rectangle([cx0,cy0,cx0+cw,cy0+cw],radius=90,fill=CREAM)
P.paste(qr.resize((cw-80,cw-80),Image.LANCZOS),(cx0+40,cy0+40))
fh=ImageFont.truetype(F%800,104); ctext(1950,"Scan to join MessUp",fh,INK)
fb=ImageFont.truetype(J%600,48)
ctext(2090,"🍛 Today's mess menu  ·  🏪 Campus stores  ·  📚 Attendance".replace('🍛 ','').replace('🏪 ','').replace('📚 ',''),fb,(107,90,75))
fs=ImageFont.truetype(J%700,40)
d.rounded_rectangle([(W-1060)/2,2210,(W+1060)/2,2300],radius=45,fill=INK)
ctext(2232,"messup.mrashutheboy.workers.dev",fs,CREAM)
ctext(2350,"Sign up free with your college email",ImageFont.truetype(J%600,38),(163,145,127))
P.save('/home/claude/qr/MessUp-QR-poster.png',dpi=(300,300))
P.save('/home/claude/qr/MessUp-QR-poster.pdf','PDF',resolution=300)
print('modules',n)
