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
function parseMenuCard(raw,W){
  var words=mpWords(raw,W).sort(function(a,b){return a.cy-b.cy||a.x0-b.x0;}),lines=[];
  words.forEach(function(w){var L=null;for(var i=lines.length-1;i>=0&&i>=lines.length-4;i--)if(Math.abs(lines[i].cy-w.cy)<Math.max(lines[i].h,w.h)*.6){L=lines[i];break;}
    if(!L){L={cy:w.cy,h:w.h,ws:[]};lines.push(L);}L.ws.push(w);});
  var cats=[],cur=null,started=false;
  lines.forEach(function(l){var ws=l.ws.sort(function(a,b){return a.x0-b.x0;}),t=ws.map(function(w){return w.t;}).join(' ').replace(/\s+/g,' ').trim();
    var m=t.match(/^(.*?[A-Za-z].*?)[\s.\-–:…_·]*(?:₹|rs\.?|inr|r5\.?|z)?\s*(\d{1,4})(?:\s*\/-|\s*\/|\.00)?\s*$/i);
    if(/\d{5}\s?\d{5}|\+91|order|call|whats/i.test(t))return;   /* phone / contact line */
    if(m&&+m[2]>0&&+m[2]<=5000){var price=m[2],nt=m[1].split(/\s+/);
      /* drop rupee-sign misreads and duplicated price tokens from the end of the name: "Paneer Roll R", "Roll 80", "R60" */
      while(nt.length>1){var last=nt[nt.length-1].replace(/[.,:]/g,'');if(/^(₹|rs|inr|r|z|%|r5|\d+|r\d+|₹\d+)$/i.test(last))nt.pop();else break;}
      var name=nt.join(' ').replace(/[\s.\-–:…_·₹]+$/,'').trim();
      if(name.replace(/[^A-Za-z]/g,'').length<2)return;
      if(!cur){cur={cat:'Menu',items:[]};cats.push(cur);}started=true;
      if(name===name.toUpperCase()&&name.length>3)name=name.toLowerCase().replace(/\b[a-z]/g,function(c){return c.toUpperCase();});
      cur.items.push({n:name.slice(0,60),p:+m[2],v:/chicken|egg|fish|mutton|prawn|omelette/i.test(name)?false:true});return;}
    var letters=t.replace(/[^A-Za-z ]/g,'').trim();
    var realWord=letters.split(/\s+/).some(function(w){return w.length>=3&&/[aeiou]/i.test(w)&&new Set(w.toLowerCase()).size>2;});
    if(realWord&&letters.length>=3&&letters.length<=28&&t.split(' ').length<=4&&!/\d/.test(t)){
      if(cur&&!cur.items.length){cur.cat=letters;return;}
      cur={cat:(letters===letters.toUpperCase()?letters.toLowerCase().replace(/\b[a-z]/g,function(c){return c.toUpperCase();}):letters),items:[]};cats.push(cur);}
  });
  cats=cats.filter(function(c){return c.items.length;});
  if(!cats.length)return {error:'No items with prices found. Make sure prices are visible (like “Paneer Roll ₹70”).'};
  return {cats:cats,count:cats.reduce(function(s,c){return s+c.items.length;},0)};
}
if(typeof module!=='undefined')module.exports={parseMessMenu:parseMessMenu,parseMenuCard:parseMenuCard};
