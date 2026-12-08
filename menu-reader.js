/* ===== MessUp admin readers =====
   parseMessMenu(): photo of a weekly mess menu (days x meals grid, either orientation) -> {grid[day][meal] = [items]}
   parseMenuCard(): photo of a store's menu card -> [{cat, items:[{n,p}]}]
   Both take OCR word boxes [{t,x0,y0,x1,y1,c}]. */
var MP_DAYS={sun:0,mon:1,tue:2,wed:3,thu:4,fri:5,sat:6},MP_FULL=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
function mpLev(a,b){var d=[],i,j;for(i=0;i<=a.length;i++)d[i]=[i];for(j=0;j<=b.length;j++)d[0][j]=j;for(i=1;i<=a.length;i++)for(j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length];}
function mpDay(t){var m=String(t).toLowerCase().replace(/[^a-z]/g,'');if(m.length<3||m.length>10)return -1;var k=m.slice(0,3);
  var fix={tve:'tue',thv:'thu',tmu:'thu',wcd:'wed',frl:'fri',sal:'sat'};k=fix[k]||k;if(!(k in MP_DAYS))return -1;var f=MP_FULL[MP_DAYS[k]];
  return (m.length<=4||f.indexOf(m)===0||mpLev(m,f)<=2)?MP_DAYS[k]:-1;}
function mpMeal(t){var m=String(t).toLowerCase().replace(/[^a-z]/g,'');if(m.length<4||m.length>14)return null;
  var map={breakfast:'breakfast',bfast:'breakfast',tiffin:'breakfast',lunch:'lunch',snacks:'snacks',snack:'snacks',eveningsnacks:'snacks',teatime:'snacks',dinner:'dinner',supper:'dinner'};
  if(map[m])return map[m];for(var k in map)if(k.length>=5&&mpLev(m,k)<=(k.length>7?2:1))return map[k];return null;}
function mpWords(raw,W){var NOISE=/^[|\-_—–=.,:;'"`~()\[\]{}\\!*+°»«‘’“”]+$/;
  return raw.map(function(w){return {t:String(w.t||'').trim(),x0:w.x0,y0:w.y0,x1:w.x1,y1:w.y1,c:w.c==null?90:w.c};})
   .filter(function(w){return w.t&&!NOISE.test(w.t)&&w.c>=15&&(w.x1-w.x0)<W*.6;})
   .map(function(w){w.cx=(w.x0+w.x1)/2;w.cy=(w.y0+w.y1)/2;w.h=Math.max(1,w.y1-w.y0);return w;});}
/* small-angle straightening using anchor words that should sit on a line */
function mpDeskew(words,anchors,vertical){if(anchors.length<3)return;var ax=vertical?'cy':'cx',ay=vertical?'cx':'cy',mx=0,my=0;
  anchors.forEach(function(a){mx+=a[ax];my+=a[ay];});mx/=anchors.length;my/=anchors.length;var sxy=0,sxx=0;
  anchors.forEach(function(a){sxy+=(a[ax]-mx)*(a[ay]-my);sxx+=(a[ax]-mx)*(a[ax]-mx);});var b=sxx?sxy/sxx:0;if(Math.abs(b)<.004||Math.abs(b)>.15)return;
  var cs=Math.cos(Math.atan(b)),sn=Math.sin(Math.atan(b));
  words.forEach(function(w){var hw=(w.x1-w.x0)/2,hh=(w.y1-w.y0)/2,nx,ny;if(vertical){nx=w.cx*cs-w.cy*sn;ny=w.cx*sn+w.cy*cs;}else{nx=w.cx*cs+w.cy*sn;ny=-w.cx*sn+w.cy*cs;}
    w.cx=nx;w.cy=ny;w.x0=nx-hw;w.x1=nx+hw;w.y0=ny-hh;w.y1=ny+hh;});}
function mpCluster(list,axis,tol){var best=[];list.forEach(function(a){var g=list.filter(function(o){return Math.abs(o['c'+axis]-a['c'+axis])<tol;}),seen={},u=[];
  g.forEach(function(o){if(!seen[o.key]){seen[o.key]=1;u.push(o);}});if(u.length>best.length)best=u;});return best;}

function parseMessMenu(raw,W,H,vocab){
  var words=mpWords(raw,W);
  var dw=[],mw=[];words.forEach(function(w){var d=mpDay(w.t);if(d>=0){w.key='d'+d;w.day=d;dw.push(w);}else{var m=mpMeal(w.t);if(m){w.key=m;w.meal=m;mw.push(w);}}});
  /* "EVENING SNACKS" / "MORNING BREAKFAST" written as two words */
  var dCol=mpCluster(dw,'x',W*.08),dRow=mpCluster(dw,'y',H*.035),daysVertical=dCol.length>=dRow.length;
  var anchorsD=daysVertical?dCol:dRow;
  if(anchorsD.length<3)return {error:'Could not find the day names (Monday, Tuesday…) in the picture.'};
  mpDeskew(words,anchorsD,daysVertical);
  var mRow=mpCluster(mw,daysVertical?'y':'x',daysVertical?H*.04:W*.08);
  if(mRow.length<2)return {error:'Found the days but not the meal names (Breakfast, Lunch…).'};
  /* canonical frame: days go down (y), meals go across (x) */
  function T(w){if(daysVertical)return w;var r={};for(var k in w)r[k]=w[k];r.x0=w.y0;r.x1=w.y1;r.y0=w.x0;r.y1=w.x1;r.cx=w.cy;r.cy=w.cx;r.h=w.x1-w.x0;r.o=w;return r;}
  var Ws=words.map(T),D=anchorsD.map(T).sort(function(a,b){return a.cy-b.cy;}),M=mRow.map(T).sort(function(a,b){return a.cx-b.cx;}),WW=daysVertical?W:H;
  var dayRight=Math.max.apply(null,D.map(function(d){return d.x1;})),hdrBottom=Math.max.apply(null,M.map(function(m){return m.y1;}));
  if(D[0].cy<hdrBottom)D=D.filter(function(d){return d.cy>hdrBottom;});
  if(D.length<2)return {error:'The layout looks unusual. Try a straight, cropped photo of just the menu table.'};
  var step=[];for(var i=1;i<D.length;i++)step.push((D[i].cy-D[i-1].cy)/Math.max(1,D[i].day-D[i-1].day||1));step.sort(function(a,b){return a-b;});var sp=step[Math.floor(step.length/2)]||D[0].h*4;
  D.forEach(function(d,i){d.T=i?(D[i-1].cy+d.cy)/2:Math.max(hdrBottom,d.cy-sp/2);d.B=i<D.length-1?(d.cy+D[i+1].cy)/2:d.cy+sp/2;});
  var mGap=M.length>1?(M[M.length-1].cx-M[0].cx)/(M.length-1):WW/4;
  M.forEach(function(m,i){m.L=i?(M[i-1].cx+m.cx)/2:Math.max(dayRight,m.cx-mGap/2);m.R=i<M.length-1?(m.cx+M[i+1].cx)/2:Math.min(WW,m.cx+mGap/2);});
  var anchorSet=D.concat(M).map(function(a){return a.o||a;});
  var cells={};
  Ws.forEach(function(w){var src=w.o||w;if(anchorSet.indexOf(src)>-1)return;if(w.cy<=hdrBottom||w.cx<=dayRight)return;
    var r=-1,c=-1,i;for(i=0;i<D.length;i++)if(w.cy>=D[i].T&&w.cy<D[i].B){r=i;break;}
    for(i=0;i<M.length;i++)if(w.cx>=M[i].L&&w.cx<M[i].R){c=i;break;}
    if(r<0||c<0)return;(cells[r+'_'+c]=cells[r+'_'+c]||[]).push(src);});
  var FOOD='aloo paratha curd pickle tea coffee rice roti chapati puri dal makhani bhindi fry salad veg cutlet sauce egg curry paneer masala kheer idli sambar coconut chutney rajma gobi papad samosa green pulao raita chicken mix poha jalebi banana dalma fish mushroom bread pakoda biryani gulab jamun upma ghuguni chana cabbage pasta kadhi jeera dosa fried manchurian soup pani bhurji rasgulla butter jam boiled soyabean maggi chole bhaja ice cream bhature lassi mutton cake milkshake chilli besara uttapam bara chop ambula rai noodles gupchup biscuit tawa bun papdi chat vada idiyappam omelette sandwich halwa kofta korma tadka kurma matar aloo jeera rasam dahi boondi khichdi sabji sabzi palak saag methi baingan bharta lauki kaddu tinda karela tikka butter naan kulcha laddoo sooji suji semiya sewai custard fruit juice sprouts corn cutlets momos patties kachori dhokla pav bhaji khaman chakuli pitha santula dalma khatta';
  var vocabSet={};FOOD.split(' ').forEach(function(x){vocabSet[x]=1;});(vocab||[]).forEach(function(v){String(v).toLowerCase().split(/[^a-z]+/).forEach(function(x){if(x.length>=4)vocabSet[x]=1;});});
  var vocabList=Object.keys(vocabSet);
  vocabList=Object.keys(vocabSet);
  function fixWord(wd){wd=wd.replace(/^[^A-Za-z0-9\/]+|[^A-Za-z0-9\/)]+$/g,'');var lw=wd.toLowerCase();if(lw.length<3||vocabSet[lw]||!/^[a-z]+$/i.test(wd))return wd;
    var best=null,bd=9;vocabList.forEach(function(v){if(Math.abs(v.length-lw.length)>2)return;var d=mpLev(lw,v);if(d<bd||(d===bd&&best&&Math.abs(v.length-lw.length)<Math.abs(best.length-lw.length))){bd=d;best=v;}});
    var lim=lw.length>=6?2:1;if(best&&bd<=lim){var out=best;if(wd[0]===wd[0].toUpperCase())out=out[0].toUpperCase()+out.slice(1);if(wd===wd.toUpperCase())out=out.toUpperCase();return out;}return wd;}
  function items(ws){
    ws.sort(function(a,b){return a.cy-b.cy;});var lines=[];
    ws.forEach(function(w){var L=null;for(var i=0;i<lines.length;i++)if(Math.abs(lines[i].cy-w.cy)<Math.max(lines[i].h,w.h)*.6){L=lines[i];break;}if(!L){L={cy:w.cy,h:w.h,ws:[]};lines.push(L);}L.ws.push(w);});
    lines.sort(function(a,b){return a.cy-b.cy;});
    var SHORT={tea:1,dal:1,egg:1,jam:1,veg:1,mix:1,fry:1,pav:1,rai:1,bun:1,'/':1,'&':1};
    var ls=lines.map(function(l){return l.ws.sort(function(a,b){return a.x0-b.x0;}).map(function(w){var raw=w.t,f=fixWord(raw),core=f.replace(/[^A-Za-z\/&]/g,'');
        if(core.length<=2&&!SHORT[core.toLowerCase()])return /,$/.test(raw)?',':'';
        if(core.length===3&&!SHORT[core.toLowerCase()]&&!vocabSet[core.toLowerCase()]&&/[.]$/.test(raw))return '';
        return f+(/,$/.test(raw)&&!/,$/.test(f)?',':'');}).filter(Boolean).join(' ').replace(/\s+,/g,',');});
    var all=ls.join(' '),parts;
    if(/[,;•]/.test(all))parts=ls.join(' ').replace(/-\s+/g,'-').split(/\s*[,;•]+\s*/);
    else parts=ls;
    return parts.map(function(s){return s.replace(/^[\s\d.)\-*•·]+/,'').replace(/[\s.\-:|]+$/,'').replace(/\s+/g,' ').replace(/\s*\/\s*/g,' / ').trim();})
      .filter(function(s){return s.replace(/[^A-Za-z]/g,'').length>=2;})
      .map(function(s){return s.length>2&&s===s.toUpperCase()?s.toLowerCase().replace(/\b[a-z]/g,function(c){return c.toUpperCase();}):s;});
  }
  var grid={},found=0,meals=M.map(function(m){return m.meal;});
  D.forEach(function(d,r){grid[d.day]={};M.forEach(function(m,c){var it=cells[r+'_'+c]?items(cells[r+'_'+c]):[];grid[d.day][m.meal]=it;found+=it.length;});});
  if(!found)return {error:'Found the table but could not read any food items in it.'};
  return {grid:grid,days:D.map(function(d){return d.day;}),meals:meals,items:found,transposed:!daysVertical};
}

/* store menu card: "Paneer Roll .... ₹70" lines, with category headings */
/* ---------- store menu card ----------
   Works on single-column cards with dotted leaders, two-column cards, and tables with HALF / FULL (or S / M / L) price columns.
   Price = right-most number of each dish line; the rupee sign is often misread (₹70 -> "270", "©70", "¥70"): the width
   of the word box tells whether a rupee glyph is hiding in it. */
var MC_CUR=/^(₹|rs\.?|inr|r5\.?|[©¥€£%=$&?¢#*~]|[zfrtx])$/i;
function mcPrice(t){var s=String(t).replace(/^[([{]+|[)\]}.,:;]+$/g,''),pre='';
  var m=s.match(/^(₹|rs\.?|inr|r5\.?|[©¥€£%=$&?¢#*~»«{}<>§¶]|[zfrtxZFRTX])?\s*(\d{1,4})(?:\/-?|-|\.00|\.0|\/=)?$/);
  if(!m)m=s.match(/^(rs\.?|inr)\s*(\d{1,4})(?:\/-?|-|\.00)?$/i);
  if(!m)return null;var v=+m[2];if(!v||v>5000)return null;return {p:v,pre:!!m[1],digits:m[2],raw:s};}
/* a price read again from a small crop: "₹ 60", "Rs.60", "60/-"; with a rupee-style card, "260" in a crop as wide as "₹60" is 60 */
function mcReadPrice(t,styled){var ws=String(t||'').replace(/[|]/g,' ').trim().split(/\s+/).filter(Boolean),best=null;
  ws.forEach(function(w){var pr=mcPrice(w);if(pr)best=pr;});if(!best)return 0;var d=best.digits;
  if(styled&&!best.pre&&d.length>=3&&/^[2347]/.test(d)&&!/(₹|rs|©|¥|€)/i.test(t))return +d.slice(1);return best.p;}
function mcVeg(n){return /chicken|chiken|egg|omel|fish|mutton|prawn|keema|kheema|beef|pork|crab|lamb|meat|non[\s-]?veg|tuna|bacon|salami|sausage|kebab|kabab|tikka(?!.*paneer)/i.test(n)&&!/paneer|veg(?!.*non)|mushroom|gobi|aloo/i.test(n.replace(/non[\s-]?veg/i,''))?false:/chicken|egg|omel|fish|mutton|prawn|keema|beef|pork|crab|lamb|meat|non[\s-]?veg|tuna/i.test(n)?false:true;}
function mcTitle(t){return t===t.toUpperCase()&&/[A-Z]{3}/.test(t)?t.toLowerCase().replace(/(^|[\s(\/-])([a-z])/g,function(_,a,b){return a+b.toUpperCase();}):t;}
function parseMenuCard(raw,W,H,fullText){
  var NOISE=/^[|\-_—–=.,:;'"`~()\[\]{}\\!*+°»«‘’“”•·]+$/;
  var words=raw.map(function(w){return {t:String(w.t||'').trim(),x0:w.x0,y0:w.y0,x1:w.x1,y1:w.y1,c:w.c==null?90:w.c};})
    .filter(function(w){return w.t&&!NOISE.test(w.t)&&(w.x1-w.x0)<W*.6&&(w.c>=15||/\d/.test(w.t)&&w.t.length<=6);})
    .map(function(w){w.cx=(w.x0+w.x1)/2;w.cy=(w.y0+w.y1)/2;w.h=Math.max(1,w.y1-w.y0);w.pr=mcPrice(w.t);return w;});
  /* junk from leader lines and smudges: very low confidence, or letter soup */
  function junk(w){if(w.pr)return false;var t=w.t;if(w.c<35&&!/^[A-Za-z]{3,}$/.test(t))return true;if(w.c<20)return true;
    if(/(.)\1{3,}/.test(t)||/^[^A-Za-z0-9(]+$/.test(t))return true;if(t.replace(/[A-Za-z0-9()&'.,\/-]/g,'').length>t.length*.3)return true;return false;}
  /* lines */
  var srt=words.slice().sort(function(a,b){return a.cy-b.cy||a.x0-b.x0;}),lines=[];
  srt.forEach(function(w){var L=null;for(var i=lines.length-1;i>=0&&i>=lines.length-4;i--){var l=lines[i];if(Math.abs(l.cy-w.cy)<Math.max(Math.min(l.h,w.h)*.65,4)){L=l;break;}}
    if(!L){L={cy:w.cy,h:w.h,ws:[]};lines.push(L);}L.ws.push(w);if(!w.pr&&!junk(w)&&w.c>=50)L.h=Math.max(L.h,w.h);});
  lines.forEach(function(l){l.ws.sort(function(a,b){return a.x0-b.x0;});
    /* the two OCR passes can both keep the same word: drop repeats that overlap */
    l.ws=l.ws.filter(function(w,i){var p=l.ws[i-1];return !(p&&p.t.toLowerCase()===w.t.toLowerCase()&&w.x0<p.x1);});});
  /* the right-most price-like word of each line, then the columns those prices line up in */
  var P=[];lines.forEach(function(l){l.ws.forEach(function(w){if(w.pr&&!/^\d{5,}/.test(w.t))P.push(w);});});
  if(!P.length)return {error:'No prices found. Make sure prices are visible (like “Paneer Roll ₹70”).'};
  var hs=lines.map(function(l){return l.h;}).sort(function(a,b){return a-b;}),medH=hs[Math.floor(hs.length/2)]||20;
  var tol=Math.max(medH*2.2,W*.035),cl=[];
  P.slice().sort(function(a,b){return a.x1-b.x1;}).forEach(function(w){var c=cl[cl.length-1];if(c&&w.x1-c.x1s[c.x1s.length-1]<=tol){c.ws.push(w);c.x1s.push(w.x1);}else cl.push({ws:[w],x1s:[w.x1]});});
  cl.forEach(function(c){c.x1=c.x1s[Math.floor(c.x1s.length/2)];c.x0=Math.min.apply(null,c.ws.map(function(w){return w.x0;}));c.lines=0;});
  /* a real price column is long and neatly right-aligned; numbers inside dish names ("Paneer 65", "250 ml") are scattered */
  var maxN=Math.max.apply(null,cl.map(function(c){return c.ws.length;}));cl=cl.filter(function(c){return c.ws.length>=Math.max(2,maxN*.3);});
  P=[];cl.forEach(function(c){P=P.concat(c.ws);});
  if(!cl.length)return {error:'No prices found. Make sure prices are visible (like “Paneer Roll ₹70”).'};
  /* rupee hidden in a word box: estimate glyph width from boxes with an explicit symbol (or from the widest per-digit boxes) */
  var gl=P.filter(function(w){return w.pr.pre;}).map(function(w){return (w.x1-w.x0)/w.pr.raw.replace(/\s/g,'').length;});
  var dg=P.filter(function(w){return !w.pr.pre;}).map(function(w){return (w.x1-w.x0)/w.pr.digits.length;}).sort(function(a,b){return a-b;});
  if(!gl.length&&dg.length)gl=dg.slice(0,Math.max(1,Math.ceil(dg.length/2)));gl.sort(function(a,b){return a-b;});var g=gl.length?gl[Math.floor(gl.length/2)]:medH*.55;
  var styled=P.filter(function(w){return w.pr.pre||(w.x1-w.x0)/w.pr.digits.length>g*1.25;}).length>=P.length*.4;
  P.forEach(function(w){var pr=w.pr,d=pr.digits;
    if(styled&&!pr.pre&&d.length>=3&&/^[2347]/.test(d)&&Math.abs((w.x1-w.x0)/d.length-g)<g*.22){
      /* as wide as the other "₹ + digits" boxes, not one glyph wider: the first "digit" is the rupee sign */
      var same=P.filter(function(o){return o!==w&&Math.abs((o.x1-o.x0)-(w.x1-w.x0))<g*.5;}),narrowerDigits=same.filter(function(o){return o.pr.digits.length===d.length-1;}).length,sameDigits=same.filter(function(o){return o.pr.digits.length===d.length&&!/^[2347]/.test(o.pr.digits);}).length;
      if(narrowerDigits>=sameDigits){pr.p=+d.slice(1);pr.fixed=true;}}});
  /* regions: two price columns with dish names between them = a two-column card; with nothing between = HALF/FULL style price columns */
  cl.sort(function(a,b){return a.x1-b.x1;});var regions=[],cur={x0:0,cols:[cl[0]]};
  for(var ci=1;ci<cl.length;ci++){var A=cl[ci-1],B=cl[ci];
    var between=words.filter(function(w){return !w.pr&&!junk(w)&&w.c>=55&&w.x0>A.x1+medH*.5&&w.x1<B.x0-medH*.3&&/[A-Za-z]{3}/.test(w.t);}).length;
    if(between>=2){cur.x1=A.x1+medH;regions.push(cur);cur={x0:A.x1+medH,cols:[B]};}else cur.cols.push(B);}
  cur.x1=W+1;regions.push(cur);
  /* text height of dish lines, to tell headings (bigger or ALL CAPS) from dishes whose price wasn't read */
  var ih=[],caps=0,nItems=0;lines.forEach(function(l){var pw=l.ws.filter(function(w){return w.pr&&P.indexOf(w)>=0;});if(!pw.length)return;
    var nw=l.ws.filter(function(w){return !w.pr&&!junk(w)&&w.c>=60&&/[A-Za-z]{2}/.test(w.t);});if(!nw.length)return;nItems++;
    ih.push(nw.map(function(w){return w.h;}).sort(function(a,b){return a-b;})[Math.floor(nw.length/2)]);var tx=nw.map(function(w){return w.t;}).join('');if(tx===tx.toUpperCase())caps++;});
  ih.sort(function(a,b){return a-b;});var itemH=ih.length?ih[Math.floor(ih.length/2)]:medH,itemsCaps=caps>nItems*.5;
  var cats=[],count=0,need=0;
  regions.forEach(function(R){
    var colX=R.cols.map(function(c){return c.x1;}),firstPX=Math.min.apply(null,R.cols.map(function(c){return c.x0;}));
    function colOf(w){for(var i=0;i<colX.length;i++)if(Math.abs(w.x1-colX[i])<=tol)return i;return -1;}
    var labels=R.cols.map(function(){return '';}),curCat=null,started=false;
    lines.forEach(function(l){
      var ws=l.ws.filter(function(w){return w.cx>=R.x0&&w.cx<R.x1;});if(!ws.length)return;
      var t=ws.map(function(w){return w.t;}).join(' ');
      if(/\d{5}\s?\d{5}|\+91|whats ?app|call|order|phone|mob(ile)?\b|timing|open\s|closed|gst|www\.|@/i.test(t)&&!ws.some(function(w){return w.pr&&colOf(w)>=0;}))return;
      var prices=[];ws.forEach(function(w){if(w.pr&&!(w.pr.digits.length>=5)){var k=colOf(w);if(k>=0&&w.x0>=firstPX-medH*3)prices[k]=w;}});
      var nameWs=ws.filter(function(w){return w.x1<=firstPX+medH*.5&&prices.indexOf(w)<0;});
      if(prices.filter(Boolean).length){
        /* dish name: words from the left until a wide gap or junk (leader dots) */
        var nm=[];for(var i=0;i<nameWs.length;i++){var w=nameWs[i],pv=nm[nm.length-1];
          if(junk(w))break;if(pv&&w.x0-pv.x1>Math.max(w.h,pv.h)*2.2)break;if(w.pr&&MC_CUR.test(w.t))break;nm.push(w);}
        while(nm.length&&(MC_CUR.test(nm[nm.length-1].t)||/^[^A-Za-z0-9(]+$/.test(nm[nm.length-1].t)||(nm[nm.length-1].c<45&&nm[nm.length-1].t.length<=2)))nm.pop();
        var name=nm.map(function(w){return w.t;}).join(' ').replace(/\s+/g,' ').replace(/[\s.\-–:…_·₹©¥€]+$/,'').replace(/^[\s.\-–:…_·•*]+/,'').trim();
        if(name.replace(/[^A-Za-z]/g,'').length<2)return;
        name=mcTitle(name);if(/\([^)]*$/.test(name))name+=')';
        if(!curCat){curCat={cat:'Menu',items:[]};cats.push(curCat);}started=true;
        prices.forEach(function(pw,k){if(!pw)return;var lab=R.cols.length>1?(labels[k]||(R.cols.length===2?['Half','Full'][k]:'Size '+(k+1))):'';
          curCat.items.push({n:(name+(lab?' ('+lab+')':'')).slice(0,60),p:pw.pr.p,v:mcVeg(name),fixed:!!pw.pr.fixed});count++;});
        return;}
      /* no price: HALF / FULL labels over the price columns */
      if(R.cols.length>1){var hit=0;ws.forEach(function(w){var k=colOf(w);if(k<0){for(var j=0;j<colX.length;j++)if(w.cx>R.cols[j].x0-medH*2&&w.cx<colX[j]+medH)k=j;}if(k>=0&&/^[A-Za-z][A-Za-z.\/]{0,9}$/.test(w.t)&&!/^(item|items|price|rate|rs|name|dish)$/i.test(w.t)){labels[k]=mcTitle(w.t.replace(/\.$/,''));hit++;}});if(hit>=2)return;}
      /* category heading */
      var good=nameWs.filter(function(w){return !junk(w)&&w.c>=50;}),txt=good.map(function(w){return w.t;}).join(' ').replace(/[^A-Za-z&' -]/g,' ').replace(/\s+/g,' ').trim();
      if(!txt||txt.length<3||txt.length>30||good.length>4||good.length<nameWs.length*.6)return;
      if(/^(item|items|menu|price|rate|name|dish|half|full)( (item|items|price|rate|half|full|name))*$/i.test(txt))return;
      var gh=good.map(function(w){return w.h;}).sort(function(a,b){return a-b;})[Math.floor(good.length/2)];
      var looksHeading=(txt===txt.toUpperCase()&&!itemsCaps)||gh>=itemH*1.3||!started;
      if(!looksHeading&&started&&curCat&&good.length<=6){
        /* a dish whose price wasn't read: keep it, and say where its price should be so the app can look again */
        var bx=R.cols.map(function(c){return [Math.max(R.x0,c.x0-medH*2.5),l.cy-l.h*.9,Math.min(R.x1,c.x1+medH*1.2),l.cy+l.h*.9];});
        var nm2=mcTitle(good.map(function(w){return w.t;}).join(' ').replace(/[\s.\-–:…_·₹©¥€]+$/,''));
        R.cols.forEach(function(c,k){var lab=R.cols.length>1?(labels[k]||(R.cols.length===2?['Half','Full'][k]:'Size '+(k+1))):'';
          curCat.items.push({n:(nm2+(lab?' ('+lab+')':'')).slice(0,60),p:0,v:mcVeg(nm2),need:true,box:bx[k]});count++;need++;});
        return;}
      var heading={cat:mcTitle(txt),items:[]};
      if(curCat&&!curCat.items.length){curCat.cat=heading.cat;return;}
      curCat=heading;cats.push(curCat);});
  });
  cats=cats.filter(function(c){return c.items.length;});
  /* same heading in two regions (rare): keep separate; drop exact duplicate items */
  cats.forEach(function(c){var seen={};c.items=c.items.filter(function(it){var k=it.n.toLowerCase()+'|'+it.p;if(seen[k])return false;seen[k]=1;return true;});});
  if(!cats.length)return {error:'No dishes with prices found. Try a straighter, closer photo with the prices visible.'};
  return {cats:cats,need:need,styled:styled,count:cats.reduce(function(s,c){return s+c.items.length;},0),fixed:cats.reduce(function(s,c){return s+c.items.filter(function(i){return i.fixed;}).length;},0)};
}
if(typeof module!=='undefined')module.exports={parseMessMenu:parseMessMenu,parseMenuCard:parseMenuCard,mcReadPrice:mcReadPrice};
