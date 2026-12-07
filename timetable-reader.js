/* ===== MessUp timetable reader =====
   prepCanvas(): cleans a photo/screenshot for OCR (upscale, local threshold, erase grid lines)
   parseTimetable(): turns OCR word boxes into {subjects, slots} for grids with days as rows or columns */
function prepCanvas(src,doc,opts){
  doc=doc||document;
  var sw=src.width,sh=src.height,scale=Math.max(1,Math.min(3,(opts&&opts.target||2200)/sw));if(sw*scale>3600)scale=3600/sw;if(sh*scale>4200)scale=4200/sh;
  var W=Math.round(sw*scale),H=Math.round(sh*scale),c=doc.createElement('canvas');c.width=W;c.height=H;
  var ang=estimateSkew(src,doc);
  var x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';x.fillStyle='#fff';x.fillRect(0,0,W,H);
  x.save();x.translate(W/2,H/2);x.rotate(-ang);x.drawImage(src,-W/2,-H/2,W,H);x.restore();
  var img=x.getImageData(0,0,W,H),p=img.data,n=W*H,g=new Uint8Array(n),i,y,xx;
  for(i=0;i<n;i++)g[i]=(p[i*4]*299+p[i*4+1]*587+p[i*4+2]*114)/1000;
  /* light text on a dark background (menu boards, dark screenshots): flip it */
  var tot=0;for(i=0;i<n;i+=7)tot+=g[i];if(tot/Math.ceil(n/7)<110)for(i=0;i<n;i++)g[i]=255-g[i];
  /* local-mean threshold (handles coloured cells, shadows, uneven light) */
  var I=new Float64Array((W+1)*(H+1));
  for(y=0;y<H;y++){var rs=0;for(xx=0;xx<W;xx++){rs+=g[y*W+xx];I[(y+1)*(W+1)+xx+1]=I[y*(W+1)+xx+1]+rs;}}
  var r=Math.max(12,Math.round(W/70)),bin=new Uint8Array(n);
  for(y=0;y<H;y++){var y0=Math.max(0,y-r),y1=Math.min(H,y+r+1);for(xx=0;xx<W;xx++){var x0=Math.max(0,xx-r),x1=Math.min(W,xx+r+1);
    var s=I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0],m=s/((y1-y0)*(x1-x0)),v=g[y*W+xx];
    bin[y*W+xx]=(v<m*(opts&&opts.k||0.86)&&v<200)?1:0;}}
  /* erase long horizontal / vertical strokes = table borders */
  /* a border is a long run of dark pixels; looking at 3 neighbouring rows/cols at once also catches slightly wavy or tilted lines */
  var minH=Math.max(90,W*0.07),minV=Math.max(70,H*0.05),kill=new Uint8Array(n),run,st,k;
  function dk(xx2,yy2){return yy2>=0&&yy2<H&&xx2>=0&&xx2<W&&bin[yy2*W+xx2];}
  for(y=0;y<H;y++){run=0;for(xx=0;xx<=W;xx++){var on=xx<W&&(dk(xx,y)||dk(xx,y-1)||dk(xx,y+1));if(on){if(!run)st=xx;run++;}else{if(run>=minH)for(k=st;k<xx;k++){kill[y*W+k]=1;if(y>0)kill[(y-1)*W+k]=1;if(y<H-1)kill[(y+1)*W+k]=1;}run=0;}}}
  for(xx=0;xx<W;xx++){run=0;for(y=0;y<=H;y++){var on2=y<H&&(dk(xx,y)||dk(xx-1,y)||dk(xx+1,y));if(on2){if(!run)st=y;run++;}else{if(run>=minV)for(k=st;k<y;k++){kill[k*W+xx]=1;if(xx>0)kill[k*W+xx-1]=1;if(xx<W-1)kill[k*W+xx+1]=1;}run=0;}}}
  /* mode 'bin' (default): clean black text on white. mode 'gray': keep greyscale, only wipe borders/background */
  var gray=opts&&opts.mode==='gray',thick=opts&&opts.mode==='soft';
  for(i=0;i<n;i++){var v2;if(kill[i])v2=255;else if(gray){v2=bin[i]?Math.min(255,g[i]*0.6):255;}else v2=bin[i]?0:255;
    p[i*4]=p[i*4+1]=p[i*4+2]=v2;p[i*4+3]=255;}
  x.putImageData(img,0,0);
  return c;
}

/* straighten a tilted photo: the angle where text rows + grid lines line up best */
function estimateSkew(src,doc){
  var w=Math.min(700,src.width),h=Math.round(src.height*w/src.width),c=doc.createElement('canvas');c.width=w;c.height=h;
  var x=c.getContext('2d',{willReadFrequently:true});x.drawImage(src,0,0,w,h);var p=x.getImageData(0,0,w,h).data,n=w*h,g=new Uint8Array(n),sum=0,i;
  for(i=0;i<n;i++){g[i]=(p[i*4]*299+p[i*4+1]*587+p[i*4+2]*114)/1000;sum+=g[i];}
  var mean=sum/n,pts=[];for(var y=0;y<h;y++)for(var xx=0;xx<w;xx++)if(g[y*w+xx]<mean*.7)pts.push(xx,y);
  if(pts.length<200)return 0;
  var best=0,bs=-1,D=Math.ceil(Math.hypot(w,h))+2;
  for(var a=-4;a<=4.001;a+=0.1){var r=a*Math.PI/180,cs=Math.cos(r),sn=Math.sin(r),hist=new Float64Array(D*2),s=0;
    for(i=0;i<pts.length;i+=2){var yy=Math.round(pts[i+1]*cs-pts[i]*sn)+D;hist[yy]++;}
    for(i=0;i<hist.length;i++)s+=hist[i]*hist[i];if(s>bs){bs=s;best=r;}}
  return Math.abs(best)<0.0035?0:best;
}

function parseTimetable(rawWords,W,H,fullText){
  var DAYS={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6},FULL=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  var NOISE=/^[|\-_—–=.,:;'"`~()\[\]{}\/\\!*+°»«]+$/;
  var words=rawWords.map(function(w){return {t:String(w.t||'').trim(),x0:w.x0,y0:w.y0,x1:w.x1,y1:w.y1,c:w.c==null?90:w.c};})
    .filter(function(w){return w.t&&!NOISE.test(w.t)&&w.c>=15&&(w.x1-w.x0)<W*.5&&!/^[A-Za-z]$/.test(w.t);});
  function geo(w){w.cx=(w.x0+w.x1)/2;w.cy=(w.y0+w.y1)/2;w.h=Math.max(1,w.y1-w.y0);return w;}
  words.forEach(geo);
  function lev(a,b){var d=[],i,j;for(i=0;i<=a.length;i++){d[i]=[i];}for(j=0;j<=b.length;j++)d[0][j]=j;for(i=1;i<=a.length;i++)for(j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length];}
  var FIX={'m0n':'mon','tve':'tue','wcd':'wed','thv':'thu','tmu':'thu','fn':'fri','frl':'fri','sal':'sat','5at':'sat','5un':'sun'};
  function dayOf(t){var m=t.toLowerCase().replace(/[^a-z0-9]/g,'').replace(/^[0-9]+|[0-9]+$/g,'');if(m.length<2||m.length>10)return -1;
    var k=FIX[m.slice(0,3)]||FIX[m]||m.slice(0,3);if(!(k in DAYS))return -1;var f=FULL[DAYS[k]];
    return (m.length<=4||f.indexOf(m)===0||lev(m,f)<=2||lev(m,f.slice(0,m.length))<=1)?DAYS[k]:-1;}

  /* ---- skew: day labels should sit on a straight vertical (or horizontal) line ---- */
  function clusters(list){
    function best(axis,tol){var b=[];list.forEach(function(a){var grp=list.filter(function(o){return Math.abs(o['c'+axis]-a['c'+axis])<tol;}),seen={},u=grp.filter(function(o){if(seen[o.day])return false;seen[o.day]=1;return true;});if(u.length>b.length)b=u;});return b;}
    return {col:best('x',W*.08),row:best('y',H*.04)};}
  var dw=words.filter(function(w){w.day=dayOf(w.t);return w.day>=0;});
  var cl=clusters(dw),trans=cl.row.length>cl.col.length,an=trans?cl.row:cl.col;
  if(an.length>=3){
    var ax=trans?'cx':'cy',ay=trans?'cy':'cx',mx=0,my=0;an.forEach(function(a){mx+=a[ax];my+=a[ay];});mx/=an.length;my/=an.length;
    var sxy=0,sxx=0;an.forEach(function(a){sxy+=(a[ax]-mx)*(a[ay]-my);sxx+=(a[ax]-mx)*(a[ax]-mx);});
    var b=sxx?sxy/sxx:0;   /* drift per pixel along the anchor line */
    if(Math.abs(b)>0.004&&Math.abs(b)<0.15){
      var cs=Math.cos(Math.atan(b)),sn=Math.sin(Math.atan(b));
      words.forEach(function(w){var hw=(w.x1-w.x0)/2,hh=(w.y1-w.y0)/2,cx=w.cx,cy=w.cy,nx,ny;
        if(!trans){nx=cx*cs-cy*sn;ny=cx*sn+cy*cs;}   /* rows layout: anchors drift in x as y grows */
        else{nx=cx*cs+cy*sn;ny=-cx*sn+cy*cs;}
        w.x0=nx-hw;w.x1=nx+hw;w.y0=ny-hh;w.y1=ny+hh;geo(w);});
    }
  }
  /* ---- lines -> phrases ---- */
  var sorted=words.slice().sort(function(a,b){return a.cy-b.cy||a.x0-b.x0;}),lines=[];
  sorted.forEach(function(w){var L=null;for(var i=lines.length-1;i>=0&&i>=lines.length-8;i--){var l=lines[i];if(Math.abs(l.cy-w.cy)<Math.max(l.h,w.h)*.55){L=l;break;}}
    if(!L){L={cy:w.cy,h:w.h,ws:[]};lines.push(L);}L.ws.push(w);});
  var phrases=[];
  lines.forEach(function(l){l.ws.sort(function(a,b){return a.x0-b.x0;});var cur=null;
    l.ws.forEach(function(w){if(cur&&w.x0-cur.x1<Math.max(w.h,cur.h)*1.0){cur.t+=' '+w.t;cur.x1=Math.max(cur.x1,w.x1);cur.y0=Math.min(cur.y0,w.y0);cur.y1=Math.max(cur.y1,w.y1);cur.ws.push(w);}
      else{cur={t:w.t,x0:w.x0,y0:w.y0,x1:w.x1,y1:w.y1,h:w.h,ws:[w]};phrases.push(cur);}});});
  var TIME_RX=/(\d{1,2})\s*[:.]\s*(\d{2})\s*(am|pm|a\.m\.?|p\.m\.?)?/gi;
  function timesIn(t){var out=[],m;TIME_RX.lastIndex=0;while((m=TIME_RX.exec(t))){var h=+m[1],mi=+m[2];if(h>23||mi>59)continue;
      var ap=(m[3]||'').toLowerCase().replace(/\./g,'');if(ap==='pm'&&h<12)h+=12;if(ap==='am'&&h===12)h=0;out.push({h:h,m:mi,ap:!!ap});}
    if(!out.length){var r=t.replace(/\s/g,'').match(/^(\d{1,2})(am|pm)?[-–]+(\d{1,2})(am|pm)?$/i);if(r&&+r[1]<=12&&+r[3]<=12)out=[{h:+r[1]+(r[2]&&/pm/i.test(r[2])&&+r[1]<12?12:0),m:0,ap:!!r[2]},{h:+r[3]+(r[4]&&/pm/i.test(r[4])&&+r[3]<12?12:0),m:0,ap:!!r[4]}];}
    return out;}
  function toMin(o){var h=o.h;if(!o.ap&&h<7)h+=12;return h*60+o.m;}
  phrases.forEach(function(p){p.cx=(p.x0+p.x1)/2;p.cy=(p.y0+p.y1)/2;p.times=timesIn(p.t);p.day=p.ws.length<=2?dayOf(p.t.replace(/\s/g,'')):-1;});

  /* ---- orientation ---- */
  var dp=phrases.filter(function(p){return p.day>=0;}),c2=clusters(dp);
  var transpose=c2.row.length>c2.col.length,anchors=transpose?c2.row:c2.col;
  if(anchors.length<2)return {error:'days',msg:'Could not find the day names (Mon, Tue…) in the picture.'};
  function T(o){var r={};for(var k in o)r[k]=o[k];if(transpose){r.x0=o.y0;r.x1=o.y1;r.y0=o.x0;r.y1=o.x1;r.cx=o.cy;r.cy=o.cx;r.h=o.x1-o.x0;}r.o=o.o||o;return r;}
  var P=phrases.map(function(p){var q=T(p);q.ws=p.ws.map(T);return q;});
  var A=anchors.map(T).sort(function(a,b){return a.cy-b.cy;}),WW=transpose?H:W;
  if(A.length>=2){
    var per=[];for(var q=1;q<A.length;q++){var dd=A[q].day-A[q-1].day;if(dd>0)per.push((A[q].cy-A[q-1].cy)/dd);}
    per.sort(function(a,b){return a-b;});var step=per.length?per[Math.floor(per.length/2)]:0,add=[];
    if(step>0){for(q=1;q<A.length;q++){var gapD=A[q].day-A[q-1].day;if(gapD>1&&gapD<=3&&Math.abs((A[q].cy-A[q-1].cy)/gapD-step)<step*.35)
        for(var z=1;z<gapD;z++)add.push({day:A[q-1].day+z,cy:A[q-1].cy+step*z,cx:A[q-1].cx,x0:A[q-1].x0,x1:A[q-1].x1,y0:A[q-1].y0+step*z,y1:A[q-1].y1+step*z,h:A[q-1].h,synthetic:true});}
      var last=A[A.length-1],nd=last.day+1;
      if(nd<=6&&P.some(function(p){return p.cy>last.cy+step*.6&&p.cy<last.cy+step*1.4&&p.cx>last.x1&&/[A-Za-z]{2,}\s?-?\d{3,4}|[a-z]{4,}/i.test(p.t)&&!p.times.length;})){
        var lastH=P.filter(function(p){return p.cy>last.cy+step*.6&&p.cy<last.cy+step*1.4;});
        if(lastH.length>=2&&!/[:–=]/.test(lastH.map(function(p){return p.t;}).join(' ')))add.push({day:nd,cy:last.cy+step,cx:last.cx,x0:last.x0,x1:last.x1,y0:last.y0+step,y1:last.y1+step,h:last.h,synthetic:true});}
    }
    if(add.length){add.forEach(function(a){a.o=a;});A=A.concat(add).sort(function(a,b){return a.cy-b.cy;});}
  }
  /* a day listed twice (e.g. title) - keep the ones in the anchor line only */
  var firstTop=A[0].y0,dayRight=Math.max.apply(null,A.map(function(a){return a.x1;}));

  /* ---- time header ---- */
  var tp=P.filter(function(p){return p.times.length&&p.cy<firstTop+A[0].h*.5&&p.cx>dayRight-2;});
  var cols=[];
  if(tp.length){
    var groups=[];tp.forEach(function(p){var g=null;for(var i=0;i<groups.length;i++)if(Math.abs(groups[i].cy-p.cy)<Math.max(p.h*2.5,transpose?WW*.05:0)){g=groups[i];break;}if(!g){g={cy:p.cy,ps:[]};groups.push(g);}g.ps.push(p);});
    groups.sort(function(a,b){return b.ps.length-a.ps.length;});
    var hdr=groups[0].ps.slice().sort(function(a,b){return a.cx-b.cx;}),merged=[];
    hdr.forEach(function(p){var m=merged[merged.length-1];if(m&&m.times.length===1&&p.x0-m.x1<p.h*3){m.times=m.times.concat(p.times);m.x1=p.x1;m.cx=(m.x0+m.x1)/2;m.y1=Math.max(m.y1,p.y1);}else merged.push({x0:p.x0,x1:p.x1,cx:p.cx,y1:p.y1,times:p.times.slice()});});
    cols=merged.map(function(m){return {cx:m.cx,x0:m.x0,x1:m.x1,s:toMin(m.times[0]),e:m.times[1]?toMin(m.times[1]):null,y1:m.y1};});
    for(var i=1;i<cols.length;i++){if(cols[i].s<cols[i-1].s)cols[i].s+=12*60;}
    for(i=0;i<cols.length;i++){if(cols[i].e!=null&&cols[i].e<=cols[i].s)cols[i].e+=12*60;if(cols[i].e==null)cols[i].e=cols[i+1]?cols[i+1].s:cols[i].s+60;}
  }
  if(cols.length<2)return {error:'times',msg:'Found the days but not the class timings.'};
  /* OCR slips like 08:38 for 08:55: snap a column to the usual period length when it fits */
  cols.forEach(function(c){if(c.s%5&&c.s%5<=2)c.s-=c.s%5;if(c.e%5)c.e-=c.e%5;});   /* timetables use 5-minute steps */
  var durs={};cols.forEach(function(c){var d=c.e-c.s;durs[d]=(durs[d]||0)+1;});
  var common=+Object.keys(durs).sort(function(a,b){return durs[b]-durs[a];})[0];
  if(durs[common]>=Math.max(2,cols.length*.4))cols.forEach(function(c,i){var d=c.e-c.s,nx=cols[i+1];
    if(Math.abs(d-common)>2&&Math.abs(d-common)<=25&&(!nx||c.s+common<=nx.s))c.e=c.s+common;});
  var hdrBottom=Math.max.apply(null,cols.map(function(c){return c.y1;}));
  for(i=0;i<cols.length;i++){var gap=cols.length>1?(i?cols[i].cx-cols[i-1].cx:cols[1].cx-cols[0].cx):200;
    cols[i].L=i?(cols[i-1].cx+cols[i].cx)/2:Math.max(dayRight,cols[i].cx-gap/2);cols[i].R=i<cols.length-1?(cols[i].cx+cols[i+1].cx)/2:Math.min(WW,cols[i].cx+gap/2);}
  for(i=0;i<A.length;i++){var sp=A.length>1?(i?A[i].cy-A[i-1].cy:A[1].cy-A[0].cy):A[0].h*4;A[i].T=i?(A[i-1].cy+A[i].cy)/2:Math.max(hdrBottom,A[i].cy-sp/2);A[i].B=i<A.length-1?(A[i].cy+A[i+1].cy)/2:A[i].cy+sp/2;}

  /* ---- content phrases -> cells (phrase level keeps "CSE3141 LAB" together) ---- */
  var cells={},lastB=A[A.length-1].B,anchorSet=A.map(function(a){return a.o;});
  P.forEach(function(p){if(anchorSet.indexOf(p.o)>=0)return;if(p.cy<=hdrBottom+1||p.cy>lastB||p.cx<=dayRight)return;
    var r=-1,c=-1;for(var i=0;i<A.length;i++)if(p.cy>=A[i].T&&p.cy<A[i].B){r=i;break;}
    for(i=0;i<cols.length;i++)if(p.cx>=cols[i].L&&p.cx<cols[i].R){c=i;break;}
    if(r<0||c<0)return;
    var cMin=c,cMax=c,pw=p.x1-p.x0;
    for(i=0;i<cols.length;i++){var ov=Math.min(p.x1,cols[i].R)-Math.max(p.x0,cols[i].L);if(ov>Math.min(pw,cols[i].R-cols[i].L)*.3){cMin=Math.min(cMin,i);cMax=Math.max(cMax,i);}}
    var k=r+'_'+c,cell=cells[k]||(cells[k]={ps:[],cMin:c,cMax:c});cell.ps.push(p);cell.cMin=Math.min(cell.cMin,cMin);cell.cMax=Math.max(cell.cMax,cMax);});
  var BREAK=/^(lunch|break|recess|lunchbreak|teabreak|free|library|lib|sports|---?)$/i;
  function cellText(ps){return ps.slice().sort(function(a,b){var A1=a.o,B1=b.o;return Math.abs(A1.cy-B1.cy)>Math.min(A1.h,B1.h)*.6?A1.cy-B1.cy:A1.x0-B1.x0;}).map(function(p){return p.t;}).join(' ').replace(/\s+/g,' ').trim();}

  /* ---- what is in a cell ---- */
  var STOP=/^(LAB|LH|SH|RM|ROOM|NO|SEC|SEM|YR|PG)$/i;
  function readCell(t){
    var s=t.replace(/[|]/g,' ').replace(/\s+/g,' ').trim(),code='',room='',lab=/\blab\b|practical|\(p\)|workshop|\bpr\b|\(lab\)/i.test(s),m,re=/\b([A-Za-z]{2,4})\s?-?\s?(\d{3,4}[A-Za-z]?)\b/g;
    while((m=re.exec(s))){if(STOP.test(m[1]))continue;code=(m[1]+m[2]).toUpperCase();s=s.replace(m[0],' ');break;}
    var r=s.match(/\b(?:room|rm)\.?\s*(?:no\.?)?\s*([A-Z0-9][A-Z0-9-]{0,7})\b|\b(LAB\s?-?\s?\d{1,2}[A-Z]?|LH\s?-?\s?\d{1,3}|SH\s?-?\s?\d{1,2}|[A-Z]{1,2}\s?-\s?\d{2,4}[A-Z]?|[A-Z]\d{3}[A-Z]?)\b/i);
    if(r){room=(r[1]||r[2]).replace(/\s+/g,'').toUpperCase();s=s.replace(r[0],' ');}
    var name=s.replace(/\((?:l|t|p|th|pr|lec|tut|lab)\)/ig,' ').replace(/\blab\b/ig,' ').replace(/[^A-Za-z0-9&+.' -]/g,' ').replace(/\s+/g,' ').replace(/^[-.\s]+|[-.\s]+$/g,'').trim();
    if(name.replace(/[^A-Za-z]/g,'').length<3)name='';
    if(lab&&!code&&name)name+=' Lab';
    return {code:code,room:room,lab:lab,name:name};}
  var legend={};String(fullText||'').replace(/\b([A-Za-z]{2,4})\s?-?\s?(\d{3,4}[A-Za-z]?)\s*[:=–—-]\s*([A-Za-z][A-Za-z &/.'()+-]{2,60}?)\s*(?=[·•,;|\n]|\b[A-Za-z]{2,4}\s?-?\s?\d{3,4}[A-Za-z]?\s*[:=–—-]|$)/g,function(_,a,b,n){var nm=n.replace(/[\s.\-–—]+$/,'').trim();if(nm.length>2&&!STOP.test(a))legend[(a+b).toUpperCase()]=nm;return _;});

  var subjects={},slots=[],order=0;
  A.forEach(function(a,r){
    var row=[];
    for(var c=0;c<cols.length;c++){var cl=cells[r+'_'+c];var t=cl?cellText(cl.ps):'';
      if(!t||BREAK.test(t.replace(/[^A-Za-z-]/g,''))||t.replace(/[^A-Za-z0-9]/g,'').length<2){row.push(null);continue;}
      var info=readCell(t);info.raw=t;info.key=info.code||info.name.toLowerCase();info.c0=cl.cMin;info.c1=cl.cMax;row.push(info);}
    /* orphans (only a room / "LAB") join the neighbour they belong to */
    for(c=0;c<row.length;c++){var x=row[c];if(!x||x.key)continue;var L=row[c-1],R=row[c+1];
      var tgt=(L&&L.key)?L:(R&&R.key)?R:null;
      if(tgt){if(x.room&&!tgt.room)tgt.room=x.room;if(x.lab)tgt.lab=true;tgt.c0=Math.min(tgt.c0,c);tgt.c1=Math.max(tgt.c1,c);tgt.raw+=' '+x.raw;}
      row[c]=null;}
    for(c=0;c<row.length;c++){x=row[c];if(!x)continue;for(var j=x.c0;j<=x.c1;j++)if(j!==c&&!row[j])row[j]=x;}
    for(c=0;c<row.length;c++){var cur=row[c];if(!cur)continue;var end=c;
      while(end+1<row.length&&row[end+1]&&(row[end+1]===cur||row[end+1].key===cur.key))end++;
      var guessed=false;
      if(end===c&&cur.lab&&c+1<row.length&&!row[c+1]&&cols[c+1].s-cols[c].e<=15){end=c+1;guessed=true;}
      var sk=cur.key;if(!subjects[sk])subjects[sk]={key:sk,code:cur.code,name:legend[cur.code]||cur.name||cur.code,lab:cur.lab,count:0,order:order++};
      subjects[sk].count++;if(cur.lab||/\blab\b/i.test(subjects[sk].name))subjects[sk].lab=true;
      slots.push({day:a.day,sub:sk,start:cols[c].s,end:cols[end].e,room:cur.room,w:end-c+1,guess:guessed,raw:cur.raw});
      c=end;}
  });
  var keys=Object.keys(subjects),remap={};
  keys.forEach(function(k){var s=subjects[k];if(s.count>2)return;var best=null;
    keys.forEach(function(k2){if(k2===k||remap[k2])return;var o=subjects[k2];if(o.count<s.count||(o.count===s.count&&o.order>s.order)||!!o.lab!==!!s.lab)return;
      var d=lev(k.toLowerCase(),k2.toLowerCase()),lim=s.code?1:(k.length>6?2:1);
      if(d<=lim&&(!best||o.count>best.count))best=o;});
    if(best){remap[k]=best.key;best.count+=s.count;delete subjects[k];}});
  slots.forEach(function(s){if(remap[s.sub])s.sub=remap[s.sub];});
  /* two back-to-back slots of the same subject after remapping become one */
  slots.sort(function(a,b){return a.day-b.day||a.start-b.start;});
  for(var z2=slots.length-1;z2>0;z2--){var A1=slots[z2-1],B1=slots[z2];if(A1.day===B1.day&&A1.sub===B1.sub&&B1.start-A1.end<=10){A1.end=B1.end;A1.w+=B1.w;A1.room=A1.room||B1.room;slots.splice(z2,1);}}
  var subs=Object.keys(subjects).map(function(k){return subjects[k];}).sort(function(a,b){return a.order-b.order;});
  if(!slots.length)return {error:'empty',msg:'Found the grid but could not read any subjects in it.'};
  return {subjects:subs,slots:slots,cols:cols.map(function(c){return [c.s,c.e];}),days:A.map(function(a){return a.day;}),transposed:transpose,legend:legend};
}
if(typeof module!=='undefined')module.exports={parseTimetable:parseTimetable,prepCanvas:prepCanvas};

/* merge two OCR passes: keep every word, and where two words overlap keep the more confident one */
function mergeWords(a,b){
  var out=a.slice();
  b.forEach(function(w){var hit=-1;for(var i=0;i<out.length;i++){var o=out[i],ix=Math.min(o.x1,w.x1)-Math.max(o.x0,w.x0),iy=Math.min(o.y1,w.y1)-Math.max(o.y0,w.y0);
      if(ix>0&&iy>0&&ix*iy>Math.min((o.x1-o.x0)*(o.y1-o.y0),(w.x1-w.x0)*(w.y1-w.y0))*.4){hit=i;break;}}
    if(hit<0)out.push(w);else if(w.c>out[hit].c+5)out[hit]=w;});
  return out;
}
if(typeof module!=='undefined')module.exports.mergeWords=mergeWords;
