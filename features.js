/* >>> FEATURES: Wrapped · Dish of the week · Can I bunk? · Stores map · Group order */
var FXV='1';
document.body.insertAdjacentHTML('beforeend','<div class="fxl" id="fxl" role="dialog" aria-modal="true" aria-hidden="true"><div class="fxl-bar"><button class="icon-btn" id="fxX" aria-label="Close">✕</button><b id="fxT"></b><span id="fxR"></span></div><div class="fxl-in" id="fxIn"></div></div>');
var FX={on:null,timer:null,onClose:null};
function fxOpen(kind,title,html,right){
  var fx=$('fxl');FX.on=kind;fx.className='fxl on fxl-'+kind;fx.setAttribute('aria-hidden','false');$('fxT').textContent=title||'';$('fxR').innerHTML=right||'';$('fxIn').innerHTML=html||'';$('fxIn').scrollTop=0;
  document.body.style.overflow='hidden';haptic();sfx.tock();
  try{if(!history.state||!history.state.fx)history.pushState({fx:kind},'',location.href);}catch(e){}}
function fxClose(fromPop){if(!FX.on)return;var k=FX.on;FX.on=null;clearInterval(FX.timer);clearTimeout(FX.timer);FX.timer=null;
  var fx=$('fxl');fx.classList.remove('on');fx.setAttribute('aria-hidden','true');if(!sState.open)document.body.style.overflow='';
  if(FX.onClose){var c=FX.onClose;FX.onClose=null;try{c(k);}catch(e){}}
  setTimeout(function(){if(!FX.on)$('fxIn').innerHTML='';},350);sfx.unpop();
  if(!fromPop){try{if(history.state&&history.state.fx)history.back();}catch(e){}}}
$('fxX').addEventListener('click',function(){fxClose();});
window.addEventListener('popstate',function(){if(FX.on)fxClose(true);});
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&FX.on)fxClose();});
function rnd(n){var b=new Uint8Array(n);(window.crypto||window.msCrypto).getRandomValues(b);return Array.prototype.map.call(b,function(x){return ('0'+x.toString(16)).slice(-2);}).join('');}
function rpc(name,body){if(!REMOTE.on)return Promise.reject(new Error('offline'));return sbFetch('rpc/'+name,{method:'POST',body:body||{}});}
/* copy text: clipboard API, or the old select-and-copy way when it's blocked */
function copyText(t,ok){function old(){try{var a=document.createElement('textarea');a.value=t;a.setAttribute('readonly','');a.style.cssText='position:fixed;opacity:0;top:0';document.body.appendChild(a);a.select();var r=document.execCommand('copy');a.remove();toast(r?ok:'Copy this: '+t);}catch(e){toast('Copy this: '+t);}}
  try{if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(function(){toast(ok);},old);else old();}catch(e){old();}}
function inr(n){return '₹'+Math.round(n||0).toLocaleString('en-IN');}
function todayKey(){return dateKey(new Date());}

/* ---------- activity log (stays on this phone): days opened, meals checked ---------- */
var WR=(function(w){w=(w&&typeof w==='object')?w:{};var D=/^\d{4}-\d{2}-\d{2}$/,M=/^\d{4}-\d{2}-\d{2}\|(breakfast|lunch|snacks|dinner)$/;
  var o={since:D.test(w.since)?w.since:todayKey(),days:{},meals:{}};
  Object.keys(w.days||{}).filter(function(k){return D.test(k);}).sort().slice(-400).forEach(function(k){o.days[k]=1;});
  Object.keys(w.meals||{}).filter(function(k){return M.test(k);}).sort().slice(-1500).forEach(function(k){o.meals[k]=1;});return o;})(store.get('wr',null));
function wrTouch(){var k=todayKey(),ch=false;if(!WR.days[k]){WR.days[k]=1;ch=true;}
  var L=liveStatus(new Date());if(L.state==='now'){var mk=k+'|'+L.meal.type;if(!WR.meals[mk]){WR.meals[mk]=1;ch=true;}}
  if(ch)store.set('wr',WR);}
wrTouch();document.addEventListener('visibilitychange',function(){if(!document.hidden)wrTouch();});setInterval(wrTouch,5*60e3);

/* ================= DISH OF THE WEEK ================= */
/* my votes: "2026-12-25|lunch|Chicken Biryani" -> 1 / -1 */
var DV=(function(v){var o={};if(v&&typeof v==='object')Object.keys(v).slice(-3000).forEach(function(k){if(/^\d{4}-\d{2}-\d{2}\|(breakfast|lunch|snacks|dinner)\|.{2,60}$/.test(k)&&(v[k]===1||v[k]===-1))o[k]=v[k];});return o;})(store.get('dv',null));
var DOTW={data:store.get('dotw',null),at:0,local:false};
function dishName(raw){return clampStr(splitQty(raw).name.replace(/\s+/g,' '),60);}
function mealDishes(d,type){var out=[];itemsFor(d,type,state.hostel).forEach(function(raw){raw.split(/\s+\/\s+/).forEach(function(p){var n=dishName(p);if(n.length>=2&&out.indexOf(n)<0)out.push(n);});});return out;}
/* a meal can be rated once it has started, today or yesterday */
function canRate(d,type){var k=dateKey(d),t=todayKey(),y=dateKey(addDays(new Date(),-1));if(k===y)return true;if(k!==t)return false;return nowMins(new Date())>=slot(mealObj(type),d).s;}
function myVotesFor(d,type){var k=dateKey(d)+'|'+type+'|',n=0;Object.keys(DV).forEach(function(x){if(x.indexOf(k)===0)n++;});return n;}
function rateCTA(){var sd=selDate(),m=state.meal;if(!canRate(sd,m)||!mealDishes(sd,m).length)return '';var n=myVotesFor(sd,m),all=mealDishes(sd,m).length;
  return '<button class="mr-cta'+(n?' done':'')+'" data-fx="rateMeal"><span class="e">'+(n?'✅':'⭐')+'</span><span><b>'+(n?'You rated '+n+' of '+all+' dishes':'How was '+mealObj(m).label.toLowerCase()+'?')+'</b><small>'+(n?'Tap to change · helps pick the Dish of the week':'Rate the dishes 👍 👎 · crowns the Dish of the week')+'</small></span><span class="go">›</span></button>';}
function paintRateCTA(){var p=$('plate');if(!p)return;var el=$('rateWrap');if(!el){p.insertAdjacentHTML('beforeend','<div id="rateWrap"></div>');el=$('rateWrap');}el.innerHTML=rateCTA();}
function rateSheet(){var sd=selDate(),m=state.meal,mo=mealObj(m),list=mealDishes(sd,m),k=dateKey(sd);
  var h='<h3>'+mo.emoji+' Rate '+(k===todayKey()?'today’s':'yesterday’s')+' '+mo.label.toLowerCase()+'</h3><div class="sub">Tap 👍 or 👎 for what you ate. Anonymous. Skip anything you didn’t try.</div><div class="dv-list">';
  list.forEach(function(n){var v=DV[k+'|'+m+'|'+n]||0;h+='<div class="dv"><span class="ic">'+emojiFor(n)+'</span><span class="nm">'+esc(n)+'</span><button class="tv tv-up" data-dv="1" data-n="'+esc(n)+'" aria-pressed="'+(v===1)+'" aria-label="Liked '+esc(n)+'">👍</button><button class="tv tv-dn" data-dv="-1" data-n="'+esc(n)+'" aria-pressed="'+(v===-1)+'" aria-label="Didn’t like '+esc(n)+'">👎</button></div>';});
  h+='</div><div class="att-actions"><button class="abtn pri wide" data-fx="rateDone">Done</button><button class="abtn wide" data-fx="dotwSheet">🏆 See Dish of the week</button></div>';
  asOpen(h);$('asBody').dataset.rk=k+'|'+m;logView('dish_vote');}
function castVote(btn){var rk=$('asBody').dataset.rk;if(!rk)return;var p=rk.split('|'),day=p[0],meal=p[1],n=btn.dataset.n,want=+btn.dataset.dv,key=rk+'|'+n,cur=DV[key]||0,v=cur===want?0:want;
  if(v)DV[key]=v;else delete DV[key];store.set('dv',DV);
  btn.parentNode.querySelectorAll('.tv').forEach(function(b){b.setAttribute('aria-pressed',String(+b.dataset.dv===v));});
  if(v===1){sfx.pop();haptic(10);}else if(v===-1){sfx.unpop();haptic([6,20,6]);}else sfx.tick();
  if(btn.animate&&v)btn.animate([{transform:'scale(1)'},{transform:'scale(1.35) rotate('+(v>0?-12:12)+'deg)'},{transform:'scale(1)'}],{duration:380,easing:'cubic-bezier(.34,1.56,.64,1)'});
  rpc('vote_dish',{p_device:DEVICE,p_day:day,p_meal:meal,p_dish:n,p_vote:v}).then(function(){DOTW.at=0;},function(){});
  paintRateCTA();}
/* this week's votes from everyone (or just mine when offline) */
function weekStart(d){d=midnight(d||new Date());var dow=(d.getDay()+6)%7;return addDays(d,-dow);}
function localWeek(){var s=dateKey(weekStart()),agg={};Object.keys(DV).forEach(function(k){var p=k.split('|');if(p[0]<s)return;var a=agg[p[2]]||(agg[p[2]]={dish:p[2],up:0,down:0,n:0});if(DV[k]>0)a.up++;else a.down++;a.n++;});
  var list=Object.keys(agg).map(function(k){var a=agg[k];a.score=(a.up+3)/(a.n+5);return a;}).sort(function(a,b){return b.score-a.score||b.n-a.n;});return {week_start:s,voters:list.length?1:0,dishes:list,local:true};}
function loadDotw(force){if(!REMOTE.on){DOTW.data=localWeek();return Promise.resolve(DOTW.data);}
  if(!force&&DOTW.data&&Date.now()-DOTW.at<10*60e3)return Promise.resolve(DOTW.data);
  return rpc('dish_week',{}).then(function(r){if(r&&Array.isArray(r.dishes)){DOTW.data=r;DOTW.at=Date.now();store.set('dotw',r);}return DOTW.data;},function(){DOTW.data=localWeek();return DOTW.data;});}
function dotwPick(d){var L=(d&&d.dishes||[]).filter(function(x){return x.n>=(d.local?1:3);});if(!L.length)return null;
  var best=L[0],worst=L.slice().sort(function(a,b){return a.score-b.score||b.n-a.n;})[0];return {best:best,worst:worst!==best&&worst.score<best.score?worst:null,list:L};}
function pctLiked(x){return Math.round(x.up/x.n*100);}
function paintDotw(){var p=$('plate');if(!p)return;var el=$('dotw');if(!el){p.insertAdjacentHTML('afterend','<div class="dotw" id="dotw" role="button" tabindex="0" data-fx="dotwSheet"></div>');el=$('dotw');}
  var d=DOTW.data,pk=dotwPick(d);
  if(!pk){el.innerHTML='<div class="dw-h"><span>🏆 Dish of the week</span><small>'+(d&&d.voters?d.voters+' rating so far':'no votes yet')+'</small></div><div class="dw-empty">Rate your meals with 👍 👎 and the most-loved dish gets crowned here every week.</div>';return;}
  el.innerHTML='<div class="dw-h"><span>🏆 Dish of the week</span><small>'+(d.local?'from your ratings':(d.voters||0)+' student'+(d.voters===1?'':'s')+' voted')+' ›</small></div>'
    +'<div class="dw-row dw-best"><span class="ic">'+emojiFor(pk.best.dish)+'</span><span class="nm"><b>'+esc(pk.best.dish)+'</b><small>'+pctLiked(pk.best)+'% loved it · '+pk.best.n+' vote'+(pk.best.n>1?'s':'')+'</small></span><span class="crown">👑</span></div>'
    +(pk.worst?'<div class="dw-row dw-worst"><span class="ic">'+emojiFor(pk.worst.dish)+'</span><span class="nm"><b>'+esc(pk.worst.dish)+'</b><small>needs work · '+pctLiked(pk.worst)+'% liked</small></span><span class="crown">🥄</span></div>':'');}
function dotwSheet(){logView('dish_week');loadDotw(true).then(function(d){var pk=dotwPick(d),ws=parseKey(d.week_start||dateKey(weekStart()));
  var h='<h3>🏆 Dish of the week</h3><div class="sub">Week of '+ws.toLocaleDateString('en-IN',{day:'numeric',month:'short'})+' · '+(d.local?'from your own ratings (go online to see everyone’s)':(d.voters||0)+' students voted')+'</div>';
  if(!pk){h+='<div class="noclass"><span class="e">🍽️</span>No votes yet this week. Rate a meal to get it started!</div>';}
  else{var top=pk.list.filter(function(x){return pctLiked(x)>=50;}).slice(0,5),bot=pk.list.filter(function(x){return pctLiked(x)<50;}).sort(function(a,b){return a.score-b.score;}).slice(0,5);
    function row(x,i,good){var p=pctLiked(x);return '<div class="dw-r"><span class="rk">'+(good?['🥇','🥈','🥉','4','5'][i]:'😬')+'</span><span class="nm">'+esc(x.dish)+'<small>'+x.up+' 👍 · '+x.down+' 👎</small></span><span class="dw-bar"><i style="width:'+p+'%;background:'+(p>=60?'#22c55e':p>=40?'#f59e0b':'#ef4444')+'"></i></span><b>'+p+'%</b></div>';}
    if(top.length)h+='<div class="dw-sec">Most loved</div>'+top.map(function(x,i){return row(x,i,true);}).join('');
    if(bot.length)h+='<div class="dw-sec">Needs work</div>'+bot.map(function(x,i){return row(x,i,false);}).join('');}
  h+='<div class="att-actions">'+(pk?'<button class="abtn pri wide" data-fx="dotwShare">📣 Share the results</button>':'')+'<button class="abtn wide" data-fx="rateMealFromWeek">⭐ Rate a meal</button></div>';
  asOpen(h);paintDotw();});}
function dotwShare(){var pk=dotwPick(DOTW.data);if(!pk)return;var t='🏆 MessUp Dish of the week: '+pk.best.dish+' ('+pctLiked(pk.best)+'% loved it)'+(pk.worst?'\n🥄 Needs work: '+pk.worst.dish+' ('+pctLiked(pk.worst)+'% liked)':'')+'\n\nRate your mess food on MessUp: '+location.origin+location.pathname;
  if(navigator.share)navigator.share({text:t}).catch(function(){});else copyText(t,'Copied, paste it in your group 📋');logView('share');}

/* ================= CAN I BUNK? ================= */
var BK2={from:'',to:'',off:{}};
function bunkSheet(){if(!ATT.subjects.length){toast('Add your timetable first');return;}
  if(!BK2.from){var d=new Date();BK2.from=dateKey(d);BK2.to=dateKey(addDays(d,1));}
  logView('bunk');asOpen('<h3>🏖️ Can I bunk?</h3><div class="sub">Pick the days you’ll miss. See every subject’s attendance afterwards.</div>'
   +'<div class="pickrow" id="bkQuick"><button class="pk" data-q="today">Today</button><button class="pk" data-q="tom">Tomorrow</button><button class="pk" data-q="fri">This Fri–Sat</button><button class="pk" data-q="mon">Next Mon–Wed</button><button class="pk" data-q="week">Next 7 days</button></div>'
   +'<div class="row2"><label class="fld"><span>From</span><input type="date" id="bkF" value="'+BK2.from+'"></label><label class="fld"><span>To</span><input type="date" id="bkT" value="'+BK2.to+'"></label></div>'
   +'<div id="bkOut"></div>');paintBunk();}
function bunkDays(){var out=[],f=parseKey(BK2.from),t=parseKey(BK2.to),now=new Date(),today=midnight(now),nm=nowMins(now);if(t<f){var x=f;f=t;t=x;}
  if(f<today)f=today;for(var d=f,i=0;d<=t&&i<31;d=addDays(d,1),i++){var k=dateKey(d),sl=slotsOn(d).filter(function(s){if(recFor(k,s.id))return false;if(k===dateKey(today)&&mins(s.end)<=nm)return false;return true;});out.push({d:d,k:k,slots:sl});}
  return out;}
function paintBunk(){var el=$('bkOut');if(!el)return;var days=bunkDays(),miss={},R=reqPct();
  days.forEach(function(x){if(BK2.off[x.k])return;x.slots.forEach(function(s){miss[s.sub]=(miss[s.sub]||0)+(s.w||1);});});
  var h='<div class="bk-days">';days.forEach(function(x){var n=x.slots.length;h+='<button class="bk-day'+(BK2.off[x.k]?' off':'')+(n?'':' none')+'" data-bkd="'+x.k+'"'+(n?'':' disabled')+'><b>'+DSHORT[x.d.getDay()]+'</b><span>'+x.d.getDate()+'</span><small>'+(n?(BK2.off[x.k]?'going':n+' class'+(n>1?'es':'')):isHol(x.k)?'holiday':'free')+'</small></button>';});
  h+='</div>';if(days.length)h+='<div class="st-note" style="margin:-4px 0 12px">Tap a day to keep it (you’ll attend). Struck days are the ones you skip.</div>';
  var rows=[],bad=[],lost=[],oa=0,ot=0,oa2=0,ot2=0;
  ATT.subjects.forEach(function(sb){var x=subStats(sb.id),w=miss[sb.id]||0,after={a:x.a,t:x.t+w,p:(x.t+w)?x.a/(x.t+w)*100:null};oa+=x.a;ot+=x.t;oa2+=x.a;ot2+=x.t+w;
    if(!w)return;var below=after.p!=null&&after.p<R-1e-9,rec=null;
    if(below){var need=needToReach(after),rem=remainingAfter(sb.id);rec={need:need,rem:rem,ok:rem==null?null:rem>=need};if(rec.ok===false)lost.push(sb);bad.push(sb);}
    rows.push({sb:sb,x:x,w:w,after:after,below:below,rec:rec});});
  var total=Object.keys(miss).reduce(function(s,k){return s+miss[k];},0);
  if(!total){h+='<div class="noclass"><span class="e">😎</span>'+(days.length?'No classes to miss on these days. Enjoy!':'Pick dates from today onwards.')+'</div>';el.innerHTML=h;return;}
  var verdict=lost.length?{c:'bad',e:'❌',t:'Risky: '+lost.map(function(s){return esc(s.short||s.name);}).join(', ')+' can’t get back to '+R+'% this semester'}:bad.length?{c:'edge',e:'⚠️',t:bad.length+' subject'+(bad.length>1?'s':'')+' drop below '+R+'%: you’ll need to attend extra after'}:{c:'ok',e:'✅',t:'Go for it! Everything stays above '+R+'%'};
  h+='<div class="bk-verdict c-'+verdict.c+'"><span class="e">'+verdict.e+'</span><span><b>'+verdict.t+'</b><small>You’d miss '+total+' class'+(total>1?'es':'')+' · overall '+pctTxt(ot?oa/ot*100:null)+' → '+pctTxt(ot2?oa2/ot2*100:null)+'</small></span></div>';
  rows.sort(function(a,b){return (a.after.p||0)-(b.after.p||0);}).forEach(function(r){var lv=r.after.p==null?'none':r.below?'bad':r.after.p<R+3?'edge':'ok';
    h+='<div class="bk-row c-'+lv+'" style="--c:'+r.sb.color+'"><div class="t"><span class="dot"></span><b>'+esc(r.sb.name)+'</b><span class="m">−'+r.w+'</span></div>'
      +'<div class="p"><span>'+pctTxt(r.x.p)+'</span><span class="ar">→</span><b class="txt-'+lv+'">'+pctTxt(r.after.p)+'</b></div>'
      +'<div class="bar75"><div class="f" style="width:'+Math.min(100,r.after.p||0)+'%"></div><div class="m" style="left:'+R+'%"></div></div>'
      +(r.rec?'<div class="n">'+(r.rec.ok===false?'❌ Only '+r.rec.rem+' class'+(r.rec.rem===1?'':'es')+' left this semester, you’d need '+r.rec.need+'. Better not skip.':'Attend the next '+r.rec.need+' class'+(r.rec.need>1?'es':'')+' after to get back to '+R+'%'+(r.rec.ok?' ✓ doable before sem ends':''))+'</div>':(safeBunks(r.after)>0?'<div class="n ok">Safe · '+safeBunks(r.after)+' more skip'+(safeBunks(r.after)===1?'':'s')+' left after this</div>':'<div class="n">Safe, but no more skips after this one</div>'))+'</div>';});
  var safe=ATT.subjects.filter(function(sb){return !miss[sb.id];});if(safe.length)h+='<div class="st-note" style="margin-top:8px">Not affected: '+safe.map(function(s){return esc(s.short||s.name);}).join(', ')+'</div>';
  if(!ATT.settings.semEnd)h+='<div class="st-note">Tip: add your last working day in ⚙️ Semester settings to see if you can recover in time.</div>';
  el.innerHTML=h;}
/* classes of a subject still to come after the planned days, until the semester ends */
function remainingAfter(id){var e=ATT.settings.semEnd;if(!e)return null;var end=parseKey(e),t=parseKey(BK2.to>BK2.from?BK2.to:BK2.from),d=addDays(t,1),w=0;for(var i=0;i<400&&d<=end;i++,d=addDays(d,1)){slotsOn(d).forEach(function(s){if(s.sub===id)w+=s.w||1;});}return w;}
function bunkQuick(q){var d=midnight(new Date()),dow=d.getDay(),f,t;
  if(q==='today'){f=t=d;}else if(q==='tom'){f=t=addDays(d,1);}
  else if(q==='fri'){f=addDays(d,(5-dow+7)%7);t=addDays(f,1);}else if(q==='mon'){f=addDays(d,((1-dow+7)%7)||7);t=addDays(f,2);}else{f=addDays(d,1);t=addDays(d,7);}
  BK2.from=dateKey(f);BK2.to=dateKey(t);BK2.off={};$('bkF').value=BK2.from;$('bkT').value=BK2.to;paintBunk();sfx.tick();}

/* ================= STORES: distance + map ================= */
var CAMPUS=[20.2590,85.7918];
var SPOT=(function(s){return s&&isFinite(s.lat)&&isFinite(s.lng)&&Math.abs(s.lat)<=90&&Math.abs(s.lng)<=180?{lat:+s.lat,lng:+s.lng,label:clampStr(s.label,30)||'My spot'}:null;})(store.get('spot',null));
function geoOf(s){var g=s&&s.geo;return Array.isArray(g)&&g.length===2&&isFinite(g[0])&&isFinite(g[1])&&Math.abs(g[0])<=90&&Math.abs(g[1])<=180?[+g[0],+g[1]]:null;}
function distM(a,b){var R=6371000,r=Math.PI/180,dl=(b[0]-a[0])*r,dn=(b[1]-a[1])*r,x=Math.sin(dl/2)*Math.sin(dl/2)+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dn/2)*Math.sin(dn/2);return 2*R*Math.asin(Math.sqrt(x));}
function storeDist(s){var g=geoOf(s);return g&&SPOT?distM([SPOT.lat,SPOT.lng],g):null;}
function distTxt(m){if(m==null)return '';var walk=Math.max(1,Math.round(m*1.25/80));return (m<950?(Math.round(m/10)*10)+' m':(m/1000).toFixed(1)+' km')+' · '+(walk>45?'🛵 ride':walk+' min walk');}
function setSpot(lat,lng,label){SPOT={lat:+lat.toFixed(6),lng:+lng.toFixed(6),label:label||'My spot'};store.set('spot',SPOT);if(state.view==='stores'&&!sState.open)renderStores(false);}
function locateMe(cb){if(!navigator.geolocation){toast('Location isn’t available on this device');return;}toast('Finding you…');
  navigator.geolocation.getCurrentPosition(function(p){setSpot(p.coords.latitude,p.coords.longitude,'My location');toast('📍 Distances are from where you are now');cb&&cb(true);},
    function(){toast('Couldn’t get your location. You can tap the map to set your hostel instead.');cb&&cb(false);},{enableHighAccuracy:true,timeout:12000,maximumAge:120000});}
/* stores list: distance chip + nearest sort */
var _renderStores=renderStores;
renderStores=function(animate){
  if(FILTERS.every(function(f){return f[0]!=='near';}))FILTERS.splice(1,0,['near','📍 Nearest']);
  var useNear=(sState.filter==='near'||((sState.filter==='open'||sState.filter==='late')&&SPOT));
  if(sState.filter==='near'&&!SPOT&&!MAP.asked){MAP.asked=true;locateMe();}
  if(useNear){var keep=STORES;STORES=STORES.slice().sort(function(a,b){var oa=storeStatus(a).open?0:1,ob=storeStatus(b).open?0:1,da=storeDist(a),db=storeDist(b);return (oa-ob)||((da==null?1e9:da)-(db==null?1e9:db));});
    var f=sState.filter;if(f==='near')sState.filter='all';try{_renderStores(animate);}finally{sState.filter=f;STORES=keep;}
    if(f==='near')document.querySelectorAll('#fchips .fchip').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.f==='near'));});
    var list=$('storeList'),order=[];list.querySelectorAll('.store[data-s]').forEach(function(el){order.push(el);});
    order.sort(function(x,y){var a=storeById(x.dataset.s),b=storeById(y.dataset.s),oa=storeStatus(a).open?0:1,ob=storeStatus(b).open?0:1,da=storeDist(a),db=storeDist(b);return (oa-ob)||((da==null?1e9:da)-(db==null?1e9:db));}).forEach(function(el){list.appendChild(el);});}
  else _renderStores(animate);
  document.querySelectorAll('#storeList .store[data-s]').forEach(function(el){var s=storeById(el.dataset.s),m=storeDist(s);if(m!=null&&!el.querySelector('.dist')){var st=el.querySelector('.st');if(st)st.insertAdjacentHTML('afterend','<span class="dist">📍 '+distTxt(m)+'</span>');}});
  var hd=document.querySelector('#view-stores .section-h');if(hd&&!$('mapBtn'))hd.insertAdjacentHTML('beforeend','<button class="mapbtn" id="mapBtn" data-fx="map">🗺️ Map</button>');
  paintGroupBanner();};
var LEAF={p:null};
function loadLeaflet(){if(window.L&&window.L.map)return Promise.resolve();if(LEAF.p)return LEAF.p;
  LEAF.p=new Promise(function(res,rej){var c=document.createElement('link');c.rel='stylesheet';c.href='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';c.integrity='sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H';c.crossOrigin='anonymous';document.head.appendChild(c);
    var s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';s.integrity='sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH';s.crossOrigin='anonymous';
    s.onload=function(){res();};s.onerror=function(){LEAF.p=null;rej(new Error('leaflet'));};document.head.appendChild(s);});return LEAF.p;}
var MAP={m:null,layer:null,me:null,only:'open'};
function mapOpen(){logView('map');
  fxOpen('map','Stores map','<div class="map-wrap"><div id="mapEl" class="map-el"><div class="map-load">Loading map…</div></div>'
    +'<div class="map-ctl"><div class="pickrow" id="mapSeg"><button class="pk" data-o="open" aria-pressed="'+(MAP.only==='open')+'">🟢 Open now</button><button class="pk" data-o="late" aria-pressed="'+(MAP.only==='late')+'">🌙 Late night</button><button class="pk" data-o="all" aria-pressed="'+(MAP.only==='all')+'">All</button></div>'
    +'<button class="abtn" data-fx="locate">📍 Use my location</button></div><div class="map-list" id="mapList"></div></div>');
  FX.onClose=function(){if(MAP.m){MAP.m.remove();MAP.m=null;}};
  paintMapList();
  loadLeaflet().then(function(){if(FX.on!=='map')return;var L=window.L,el=$('mapEl');el.innerHTML='';
    var pts=STORES.map(geoOf).filter(Boolean),c=SPOT?[SPOT.lat,SPOT.lng]:pts.length?pts[0]:CAMPUS;
    MAP.m=L.map(el,{zoomControl:true,attributionControl:true}).setView(c,16);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(MAP.m);
    MAP.m.on('click',function(e){var ll=e.latlng;MAP.pending=[ll.lat,ll.lng];L.popup().setLatLng(ll).setContent('<button class="abtn pri" data-fx="spotHere">🏠 Set as my hostel / spot</button>').openOn(MAP.m);});
    paintMapPins();if(pts.length>1&&!SPOT)MAP.m.fitBounds(pts,{padding:[40,40],maxZoom:17});
    setTimeout(function(){if(MAP.m)MAP.m.invalidateSize();},250);},
    function(){var el=$('mapEl');if(el)el.innerHTML='<div class="map-load">Map needs internet. The list below still works.</div>';});}
function mapFilter(s){var st=storeStatus(s);return MAP.only==='all'?true:MAP.only==='open'?st.open:(s.tags||[]).indexOf('late')>-1||lateOpen(s);}
function lateOpen(s){return DK.some(function(k,i){return rangesFor(s,i).some(function(r){var a=mins(r[0]),b=mins(r[1]);return b<=a||b>=23*60;});});}
function paintMapPins(){if(!MAP.m||!window.L)return;var L=window.L;if(MAP.layer)MAP.layer.remove();MAP.layer=L.layerGroup().addTo(MAP.m);
  STORES.forEach(function(s){var g=geoOf(s);if(!g||!mapFilter(s))return;var st=storeStatus(s);
    var ic=L.divIcon({className:'pin-wrap',html:'<div class="pin'+(st.open?' open':'')+'"><span>'+esc(s.emoji||'🏪')+'</span></div>',iconSize:[42,48],iconAnchor:[21,46],popupAnchor:[0,-40]});
    L.marker(g,{icon:ic,title:s.name}).addTo(MAP.layer).bindPopup('<div class="pop"><b>'+esc(s.name)+'</b>'+statusHTML(s)+(storeDist(s)!=null?'<span class="dist">📍 '+distTxt(storeDist(s))+'</span>':'')+'<div class="pop-b"><button class="abtn pri" data-fx="mapStore" data-s="'+esc(s.id)+'">Menu</button>'+(s.whatsapp?'<a class="abtn" href="'+waLink(s.whatsapp,'Hi '+s.name+'! (via MessUp)')+'" target="_blank" rel="noopener">WhatsApp</a>':'')+'<a class="abtn" href="https://www.google.com/maps/dir/?api=1&destination='+g[0]+','+g[1]+'" target="_blank" rel="noopener">Directions</a></div></div>');});
  if(MAP.me)MAP.me.remove();if(SPOT)MAP.me=L.marker([SPOT.lat,SPOT.lng],{icon:L.divIcon({className:'pin-wrap',html:'<div class="me-dot"></div>',iconSize:[22,22],iconAnchor:[11,11]}),title:SPOT.label,zIndexOffset:1000}).addTo(MAP.m).bindPopup('🏠 '+esc(SPOT.label));}
function paintMapList(){var el=$('mapList');if(!el)return;var L=STORES.filter(mapFilter).map(function(s){return {s:s,st:storeStatus(s),d:storeDist(s),g:geoOf(s)};})
    .sort(function(a,b){return (a.st.open?0:1)-(b.st.open?0:1)||((a.d==null?1e9:a.d)-(b.d==null?1e9:b.d));});
  if(!L.length){el.innerHTML='<div class="noclass"><span class="e">🌙</span>'+(MAP.only==='open'?'Nothing open right now. Try “All”.':'No stores here yet.')+'</div>';return;}
  el.innerHTML=(SPOT?'':'<div class="st-note">📍 Tap “Use my location” or tap the map to set your hostel and see distances.</div>')+L.map(function(x){var s=x.s;return '<div class="ml-row'+(x.st.open?'':' closed')+'" data-fx="mapFocus" data-s="'+esc(s.id)+'"><span class="em">'+esc(s.emoji||'🏪')+'</span><span class="nm"><b>'+esc(s.name)+'</b>'+statusHTML(s)+(x.d!=null?'<span class="dist">📍 '+distTxt(x.d)+'</span>':x.g?'':'<span class="dist muted">No map pin yet</span>')+'</span>'
    +(s.whatsapp?'<a class="qbtn wa" href="'+waLink(s.whatsapp,'Hi '+s.name+'! (via MessUp)')+'" target="_blank" rel="noopener" aria-label="WhatsApp '+esc(s.name)+'">'+WA_SVG+'</a>':'')+'</div>';}).join('');}

/* ================= GROUP ORDER ================= */
var GO=(function(g){var o={};if(g&&typeof g==='object')Object.keys(g).forEach(function(c){var x=g[c];if(/^[a-z2-9]{10}$/.test(c)&&x&&/^[0-9a-f]{40}$/.test(x.me||'')&&(!x.host||/^[0-9a-f]{40}$/.test(x.host))&&Date.now()-(+x.at||0)<24*36e5)o[c]={me:x.me,host:x.host||'',store:clampStr(x.store,60),at:+x.at,name:clampStr(x.name,40)};});return o;})(store.get('go',null));
var GV={code:null,data:null,items:{},dirty:false,saveT:null,q:''};
function goSave(){store.set('go',GO);}
function goLink(code){return location.origin+location.pathname+'?g='+code;}
function goNeed(){if(!REMOTE.on){toast('Group orders need the online backend');return false;}if(navigator.onLine===false){toast('You’re offline');return false;}return true;}
function myName(){return (AU.profile&&AU.profile.name)||store.get('oname','')||'';}
function goStart(s){if(!goNeed())return;if(!s.whatsapp){toast('This store takes orders by phone only');return;}
  asOpen('<h3>👥 Start a group order</h3><div class="sub">'+esc(s.name)+' · friends add their own items from a link, you send one order and everyone pays you their share.</div>'
   +'<label class="fld"><span>Your name</span><input id="goN" maxlength="40" value="'+esc(myName())+'" placeholder="e.g. Ashu"></label>'
   +'<label class="fld"><span>Your UPI ID (so friends can pay you)</span><input id="goU" maxlength="100" placeholder="name@okaxis" autocapitalize="off" autocomplete="off" spellcheck="false" value="'+esc(store.get('upi',''))+'"></label>'
   +'<label class="fld"><span>Delivery / packing charge to split (₹)</span><input id="goE" inputmode="numeric" maxlength="4" placeholder="0" value="'+(/deliver/i.test(s.delivery||'')&&(s.delivery.match(/₹\s?(\d{1,4})/)||[])[1]||'')+'"></label>'
   +'<div class="att-actions"><button class="abtn pri wide" data-fx="goCreate" data-s="'+esc(s.id)+'">Create & get link</button></div><p class="st-note">Your current cart items are added as yours. The order is deleted automatically after 24 hours.</p>');}
function goCreate(sid){var s=storeById(sid),n=clampStr($('goN').value,40),u=clampStr($('goU').value,100).replace(/\s/g,''),e=Math.max(0,Math.min(2000,parseInt($('goE').value,10)||0));
  if(!n){toast('Add your name');$('goN').focus();return;}if(u&&!/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$/.test(u)){toast('That UPI ID doesn’t look right (like name@okaxis)');return;}
  var hs=rnd(20),ms=rnd(20),btn=document.querySelector('[data-fx="goCreate"]');if(btn){btn.disabled=true;btn.textContent='Creating…';}
  store.set('oname',n);if(u)store.set('upi',u);
  rpc('group_create',{p_store:sid,p_name:n,p_upi:u||null,p_host_secret:hs,p_member_secret:ms,p_extra:e}).then(function(code){
    if(!/^[a-z2-9]{10}$/.test(code||''))throw new Error('bad');GO[code]={me:ms,host:hs,store:sid,at:Date.now(),name:n};goSave();
    var mine=JSON.parse(JSON.stringify(cartOf(sid)));return rpc('group_set',{p_code:code,p_member_secret:ms,p_name:n,p_items:mine}).then(function(){asClose();logView('group');goOpen(code,true);});})
  .catch(function(err){if(btn){btn.disabled=false;btn.textContent='Create & get link';}toast(String(err&&err.message)==='404'?'Group orders aren’t switched on yet (database update pending)':'Couldn’t create the order. Try again.');});}
function goOpen(code,fresh){if(!goNeed())return;GV={code:code,data:null,items:{},dirty:false,saveT:null,q:''};
  fxOpen('group','Group order','<div class="go-load">Loading the order…</div>','<button class="icon-btn" data-fx="goShare" aria-label="Share link">🔗</button>');
  FX.onClose=function(){goFlush();clearInterval(GV.poll);GV.code=null;paintGroupBanner();};
  goPull(true).then(function(){if(fresh)goShare();});GV.poll=setInterval(function(){if(!document.hidden&&FX.on==='group')goPull(false);},4000);}
function goPull(first){var me=GO[GV.code];return rpc('group_get',{p_code:GV.code,p_member_secret:me?me.me:null}).then(function(d){
    if(!d){if(GO[GV.code]){delete GO[GV.code];goSave();}$('fxIn').innerHTML='<div class="noclass"><span class="e">⌛</span>This group order has ended or the link is wrong.</div>';return;}
    GV.data=d;var mine=(d.members||[]).filter(function(m){return m.me;})[0];if(mine&&(first||!GV.dirty))GV.items=JSON.parse(JSON.stringify(mine.items||{}));
    if(!me&&!mine){goJoinForm();return;}
    if(me&&!mine){delete GO[GV.code];goSave();$('fxIn').innerHTML='<div class="noclass"><span class="e">👋</span>You’re no longer in this group order.</div>';clearInterval(GV.poll);return;}
    goRender();},function(err){if(first)$('fxIn').innerHTML='<div class="noclass"><span class="e">📡</span>'+(String(err&&err.message)==='404'?'Group orders aren’t switched on yet.':'Couldn’t load the order. Check your internet.')+'</div>';});}
function goJoinForm(){var d=GV.data,s=storeById(d.store_id);
  $('fxIn').innerHTML='<div class="go-join"><div class="big">👥</div><h3>'+esc(d.host_name)+' invited you to a group order</h3><p>'+esc(s?s.name:'A campus store')+' · '+(d.members||[]).length+' joined so far</p>'
    +(d.status!=='open'?'<div class="bk-verdict c-edge"><span class="e">🔒</span><span><b>The host has locked this order</b><small>Ask them to reopen it to add your items.</small></span></div>':'<label class="fld"><span>Your name</span><input id="goJN" maxlength="40" value="'+esc(myName())+'" placeholder="Your name"></label><button class="abtn pri wide" data-fx="goJoin">Join & add my items</button>')+'</div>';}
function goJoin(){var n=clampStr($('goJN').value,40);if(!n){toast('Add your name');return;}var ms=rnd(20);
  rpc('group_set',{p_code:GV.code,p_member_secret:ms,p_name:n,p_items:{}}).then(function(r){if(r==='joined'||r==='ok'){GO[GV.code]={me:ms,host:'',store:GV.data.store_id,at:Date.now(),name:n};goSave();store.set('oname',n);sfx.done();toast('You’re in! Add your items 🍜');logView('group');goPull(true);}
    else toast(r==='full'?'This order is full (15 people)':r==='locked'?'The host locked the order':'Couldn’t join. Try again.');},function(){toast('Couldn’t join. Try again.');});}
function priceOf(s,n){var p=0;(s&&s.menu||[]).forEach(function(c){c.items.forEach(function(it){if(it.n===n)p=it.p||0;});});return p;}
function goTotals(){var d=GV.data,s=storeById(d.store_id),ms=(d.members||[]).map(function(m){var items=m.me?GV.items:m.items,sub=0,n=0;Object.keys(items||{}).forEach(function(k){sub+=priceOf(s,k)*items[k];n+=items[k];});return {m:m,items:items,sub:sub,n:n};});
  var buyers=ms.filter(function(x){return x.n>0;}),share=buyers.length?(d.extra||0)/buyers.length:0;ms.forEach(function(x){x.share=x.n?share:0;x.due=x.sub+x.share;});
  return {s:s,ms:ms,sum:ms.reduce(function(a,x){return a+x.sub;},0),extra:buyers.length?(d.extra||0):0,count:ms.reduce(function(a,x){return a+x.n;},0)};}
function goRender(){var d=GV.data,me=GO[GV.code]||{},isHost=!!me.host,T=goTotals(),s=T.s,open=d.status==='open';
  if(!s){$('fxIn').innerHTML='<div class="noclass"><span class="e">🏪</span>This store isn’t on MessUp any more.</div>';return;}
  var mine=T.ms.filter(function(x){return x.m.me;})[0]||{sub:0,due:0,n:0},left=Math.max(0,Math.round((new Date(d.expires_at)-Date.now())/36e5));
  var h='<div class="go-head" style="--c1:'+(s.colors||['#ffb547'])[0]+';--c2:'+(s.colors||['','#ff6b6b'])[1]+'"><span class="em">'+esc(s.emoji||'🏪')+'</span><div><b>'+esc(s.name)+'</b><small>'+esc(d.host_name)+'’s group order · '+(d.members||[]).length+((d.members||[]).length===1?' person':' people')+' · ends in '+(left>=1?left+'h':'under an hour')+'</small></div>'
    +'<span class="go-st s-'+d.status+'">'+(d.status==='open'?'🟢 Open':d.status==='locked'?'🔒 Locked':'✅ Sent')+'</span></div>'
    +'<div class="go-share"><code>'+esc(goLink(d.code).replace(/^https?:\/\//,''))+'</code><button class="abtn" data-fx="goShare">Invite friends</button></div>';
  /* my items */
  h+='<div class="go-sec"><h4>Your items'+(mine.n?' · '+inr(mine.sub):'')+'</h4>'+(open?'<label class="search go-q"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="goQ" type="search" placeholder="Search '+esc(s.name)+' menu" value="'+esc(GV.q)+'"></label>':'<p class="st-note">'+(d.status==='locked'?'The host locked the order, so items can’t change now.':'This order was sent to the store.')+'</p>')+'<div class="go-menu" id="goMenu"></div></div>';
  /* everyone */
  h+='<div class="go-sec"><h4>Everyone’s order</h4>';
  T.ms.forEach(function(x){var lines=Object.keys(x.items||{});h+='<div class="go-m'+(x.m.me?' me':'')+'"><div class="go-mh"><span class="av">'+esc((x.m.name||'?').slice(0,1).toUpperCase())+'</span><b>'+esc(x.m.name)+(x.m.host?' <small>host</small>':'')+(x.m.me?' <small>you</small>':'')+'</b><span class="amt">'+inr(x.due)+'</span>'
      +(x.m.paid?'<span class="paid">✅ paid</span>':x.m.host?'':'<span class="unpaid">'+(x.n?'to pay':'no items')+'</span>')+'</div>'
      +(lines.length?'<div class="go-ml">'+lines.map(function(k){return x.items[k]+' × '+esc(k);}).join(' · ')+(x.share?' <span class="muted">+ '+inr(x.share)+' delivery share</span>':'')+'</div>':'<div class="go-ml muted">Still choosing…</div>')
      +(isHost&&!x.m.host?'<div class="go-hb"><button class="gob" data-fx="goPaid" data-id="'+esc(x.m.id)+'" data-v="'+(x.m.paid?'unpaid':'paid')+'">'+(x.m.paid?'Mark unpaid':'Mark paid ✅')+'</button><button class="gob" data-fx="goRemove" data-id="'+esc(x.m.id)+'">Remove</button></div>':'')+'</div>';});
  h+='<div class="go-tot"><span>'+T.count+' item'+(T.count===1?'':'s')+' · food '+inr(T.sum)+(T.extra?' + delivery '+inr(T.extra):'')+'</span><b>'+inr(T.sum+T.extra)+'</b></div></div>';
  /* actions */
  h+='<div class="att-actions">';
  if(isHost){h+='<button class="abtn pri wide" data-fx="goSend"'+(T.count?'':' disabled')+'>'+WA_SVG+' Send the order to '+esc(s.name)+'</button>'
      +'<button class="abtn" data-fx="goLock">'+(open?'🔒 Lock order':'🔓 Reopen')+'</button><button class="abtn" data-fx="goEdit">⚙️ UPI & delivery</button>'
      +'<button class="abtn danger wide" data-fx="goCancel">Cancel this group order</button>';}
  else{if(mine.n&&d.host_upi&&!(T.ms.filter(function(x){return x.m.me;})[0]||{m:{}}).m.paid)h+='<a class="abtn pri wide" href="'+upiLink(d.host_upi,d.host_name,mine.due)+'">💸 Pay '+inr(mine.due)+' to '+esc(d.host_name)+' (UPI)</a><button class="abtn wide" data-fx="goCopyUpi">Copy UPI ID: '+esc(d.host_upi)+'</button>';
    else if(mine.n&&!d.host_upi)h+='<p class="st-note" style="text-align:center">Pay '+esc(d.host_name)+' '+inr(mine.due)+' when the food arrives.</p>';
    h+='<button class="abtn danger wide" data-fx="goLeave">Leave this order</button>';}
  h+='</div>';
  var keepQ=document.activeElement&&document.activeElement.id==='goQ',sel=keepQ?document.activeElement.selectionStart:0,sc=$('fxIn').scrollTop;
  $('fxIn').innerHTML=h;goMenu();$('fxIn').scrollTop=sc;if(keepQ){var q=$('goQ');q.focus();try{q.setSelectionRange(sel,sel);}catch(e){}}}
function goMenu(){var el=$('goMenu');if(!el)return;var d=GV.data,s=storeById(d.store_id),open=d.status==='open',q=GV.q.toLowerCase().trim(),h='';
  (s.menu||[]).forEach(function(c){var its=c.items.filter(function(it){return !q||it.n.toLowerCase().indexOf(q)>-1||(GV.items[it.n]||0);});if(!its.length)return;
    if(!open)its=its.filter(function(it){return GV.items[it.n];});if(!its.length)return;
    h+='<div class="go-cat">'+esc(c.cat)+'</div>'+its.map(function(it){var n=GV.items[it.n]||0;return '<div class="go-it'+(n?' on':'')+'"><span class="nm">'+(it.v===false?'<span class="vdot nv"></span>':it.v===true?'<span class="vdot"></span>':'')+esc(it.n)+'</span><span class="pr">'+inr(it.p)+'</span>'
      +(open?(n?'<span class="step"><button data-fx="goQty" data-d="-1" data-n="'+esc(it.n)+'" aria-label="Remove one">−</button><span>'+n+'</span><button data-fx="goQty" data-d="1" data-n="'+esc(it.n)+'" aria-label="Add one">+</button></span>':'<button class="addb" data-fx="goQty" data-d="1" data-n="'+esc(it.n)+'">Add</button>'):'<b>× '+n+'</b>')+'</div>';}).join('');});
  el.innerHTML=h||'<div class="st-note">'+(q?'Nothing matches “'+esc(q)+'”.':'No items yet.')+'</div>';}
function goQty(n,dlt){var cur=GV.items[n]||0,v=Math.max(0,Math.min(20,cur+dlt));if(v)GV.items[n]=v;else delete GV.items[n];if(Object.keys(GV.items).length>40){delete GV.items[n];toast('That’s a lot of different items!');return;}
  GV.dirty=true;dlt>0?sfx.pop():sfx.unpop();haptic(dlt>0?10:6);goRender();clearTimeout(GV.saveT);GV.saveT=setTimeout(goFlush,600);}
function goFlush(){if(!GV.dirty||!GV.code)return;var me=GO[GV.code];if(!me)return;GV.dirty=false;var items=JSON.parse(JSON.stringify(GV.items)),code=GV.code;
  rpc('group_set',{p_code:code,p_member_secret:me.me,p_name:me.name||'',p_items:items}).then(function(r){if(r==='locked'){toast('The host locked the order');goPull(true);}else if(r==='gone'){toast('This order has ended');}},function(){GV.dirty=true;});}
function upiLink(vpa,name,amt){return 'upi://pay?pa='+encodeURIComponent(vpa)+'&pn='+encodeURIComponent(name||'Friend')+'&am='+(Math.round(amt*100)/100).toFixed(2)+'&cu=INR&tn='+encodeURIComponent('MessUp group order');}
function goShare(){var d=GV.data;if(!d)return;var s=storeById(d.store_id),url=goLink(d.code),t='🍜 Join my group order from '+(s?s.name:'a campus store')+' on MessUp! Add what you want here: '+url;
  if(navigator.share)navigator.share({title:'MessUp group order',text:t,url:url}).catch(function(){});else copyText(url,'Link copied 📋 Send it to your friends');}
function goSendText(){var T=goTotals(),d=GV.data,s=T.s,all={};T.ms.forEach(function(x){Object.keys(x.items||{}).forEach(function(k){all[k]=(all[k]||0)+x.items[k];});});
  var room=clampStr(store.get('oroom',''),60);
  return 'Hi '+s.name+'! 👋 Group order ('+T.ms.filter(function(x){return x.n;}).length+' people):\n\n'+Object.keys(all).map(function(k){return '• '+all[k]+' × '+k+'  (₹'+all[k]*priceOf(s,k)+')';}).join('\n')+'\n\nTotal: ₹'+T.sum+'\nName: '+d.host_name+(room?'\nDeliver to: '+room:'')
    +'\n\nPacked separately please:\n'+T.ms.filter(function(x){return x.n;}).map(function(x){return '– '+x.m.name+': '+Object.keys(x.items).map(function(k){return x.items[k]+'× '+k;}).join(', ');}).join('\n')+'\n\n— sent via MessUp';}
function goHost(action,value){var me=GO[GV.code];if(!me||!me.host)return Promise.resolve();return rpc('group_host',{p_code:GV.code,p_host_secret:me.host,p_action:action,p_value:value==null?null:String(value)}).then(function(r){if(r!=='ok')toast(r==='bad-upi'?'That UPI ID doesn’t look right':'Couldn’t do that ('+r+')');return goPull(true);},function(){toast('Couldn’t reach the server');});}
function goEdit(){var d=GV.data;asOpen('<h3>⚙️ Payment & delivery</h3><label class="fld"><span>Your UPI ID</span><input id="geU" value="'+esc(d.host_upi||'')+'" placeholder="name@okaxis" autocapitalize="off" spellcheck="false"></label><label class="fld"><span>Delivery / packing charge (₹), split between everyone who ordered</span><input id="geE" inputmode="numeric" maxlength="4" value="'+(d.extra||0)+'"></label><div class="att-actions"><button class="abtn pri wide" data-fx="goEditSave">Save</button></div>');}
function paintGroupBanner(){var el=$('goBanner'),codes=Object.keys(GO);if(!codes.length){if(el)el.remove();return;}
  if(!el){var a=$('fchips');if(!a)return;a.insertAdjacentHTML('beforebegin','<div id="goBanner"></div>');el=$('goBanner');}
  el.innerHTML=codes.slice(0,3).map(function(c){var s=storeById(GO[c].store);return '<button class="go-ban" data-fx="goOpen" data-c="'+c+'"><span class="e">👥</span><span><b>Group order'+(s?' · '+esc(s.name):'')+'</b><small>'+(GO[c].host?'You’re the host':'You joined')+' · tap to open</small></span><span class="go">›</span></button>';}).join('');}

/* ================= MESSUP WRAPPED ================= */
function semLabel(d){d=d||new Date();var m=d.getMonth();return (m>=6?'Odd':'Even')+' Sem '+d.getFullYear();}
function wrappedSeason(){var t=new Date(),m=t.getMonth(),dd=t.getDate(),e=ATT.settings.semEnd;
  if(e){var left=Math.round((parseKey(e)-midnight(t))/864e5);if(left<=21&&left>=-21)return true;}return (m===11&&dd>=1)||(m===4&&dd>=10)||(m===5&&dd<=20);}
function wrappedStats(){var since=(ATT.settings.semStart&&ATT.settings.semStart<=todayKey())?ATT.settings.semStart:WR.since,days=Object.keys(WR.days).filter(function(k){return k>=since;}).sort();
  var best=0,cur=0,prev=null;days.forEach(function(k){var d=parseKey(k);cur=(prev&&Math.round((d-prev)/864e5)===1)?cur+1:1;if(cur>best)best=cur;prev=d;});
  var meals=Object.keys(WR.meals).filter(function(k){return k>=since;}),byMeal={};meals.forEach(function(k){var t=k.split('|')[1];byMeal[t]=(byMeal[t]||0)+1;});
  var topMeal=Object.keys(byMeal).sort(function(a,b){return byMeal[b]-byMeal[a];})[0]||null;
  var likes={},votes=0;Object.keys(DV).forEach(function(k){var p=k.split('|');if(p[0]<since)return;votes++;if(DV[k]>0)likes[p[2]]=(likes[p[2]]||0)+1;});
  var fav=Object.keys(likes).sort(function(a,b){return likes[b]-likes[a];})[0]||null,favN=fav?likes[fav]:0;
  if(!fav&&state.favs.length){fav=state.favs[0].replace(/\b\w/g,function(c){return c.toUpperCase();});favN=0;}
  var o=overall(),bestSub=null;ATT.subjects.forEach(function(sb){var x=subStats(sb.id);if(x.t>=3&&(!bestSub||x.p>bestSub.p))bestSub={name:sb.short||sb.name,p:x.p};});
  var since0=parseKey(since).getTime(),sc={},late=0,orders=0;RT.events.forEach(function(e){if(e.at<since0)return;sc[e.s]=(sc[e.s]||0)+(EV_W[e.k]||1);var h=new Date(e.at).getHours();if(h>=23||h<4)late++;if(e.k==='order'||e.k==='wa')orders++;});
  var topId=Object.keys(sc).sort(function(a,b){return sc[b]-sc[a];})[0],top=topId?storeById(topId):null;
  var st={label:semLabel(),since:since,days:days.length,streak:best,meals:meals.length,topMeal:topMeal,fav:fav,favN:favN,votes:votes,att:o.t?o.p:null,attA:o.a,attT:o.t,bestSub:bestSub,top:top,orders:orders,late:late};
  st.persona=persona(st);return st;}
function persona(s){if(s.fav&&/biryani/i.test(s.fav))return ['🍛','The Biryani Hunter','Never missed biryani day. Probably.'];
  if(s.late>=3)return ['🦉','The Night Owl','Midnight Maggi is a lifestyle.'];if(s.att!=null&&s.att>=85)return ['🎓','The Front Bencher','Attendance so good the professor knows your name.'];
  if(s.votes>=25)return ['🧑‍🍳','The Food Critic','The mess fears your thumbs.'];if(s.meals>=60)return ['🍽️','The Mess Regular','First in line, every single meal.'];
  if(s.streak>=7)return ['🔥','The Streak Keeper',s.streak+' days in a row. Respect.'];if(s.att!=null&&s.att<75)return ['🏖️','The Bunk Master','Living life on the edge of 75%.'];return ['✨','The MessUp Explorer','Here for the menu, stayed for the vibes.'];}
function wrappedSlides(s){var mo=s.topMeal?mealObj(s.topMeal):null,first=parseKey(s.since).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  return [
    {c:'w1',h:'<div class="w-k">MessUp Wrapped</div><div class="w-big">'+esc(s.label)+'</div><div class="w-e">🎁</div><p>Your semester, plate by plate.<br>Since '+first+'.</p><small>Tap to continue →</small>'},
    {c:'w2',h:'<div class="w-k">You showed up</div><div class="w-num" data-n="'+s.days+'">'+s.days+'</div><p>day'+(s.days===1?'':'s')+' on MessUp</p><div class="w-line">and checked the menu for <b>'+s.meals+'</b> meal'+(s.meals===1?'':'s')+(mo?', mostly '+mo.emoji+' <b>'+mo.label.toLowerCase()+'</b>':'')+'</div>'},
    {c:'w3',h:'<div class="w-k">Your favourite dish</div>'+(s.fav?'<div class="w-e">'+emojiFor(s.fav)+'</div><div class="w-big">'+esc(s.fav)+'</div><p>'+(s.favN?'You gave it 👍 '+s.favN+' time'+(s.favN>1?'s':''):'Saved in your favourites')+'</p>':'<div class="w-e">🤔</div><div class="w-big">Still deciding</div><p>Rate meals with 👍 next sem and we’ll find out.</p>')+(s.votes?'<div class="w-line"><b>'+s.votes+'</b> dish ratings from you</div>':'')},
    {c:'w4',h:'<div class="w-k">Attendance</div>'+(s.att!=null?'<div class="w-num" data-n="'+Math.round(s.att)+'">'+Math.round(s.att)+'%</div><p>'+s.attA+' of '+s.attT+' classes attended</p>'+(s.bestSub?'<div class="w-line">Star subject: <b>'+esc(s.bestSub.name)+'</b> at '+Math.round(s.bestSub.p)+'%</div>':''):'<div class="w-e">📚</div><div class="w-big">No classes tracked</div><p>Scan your timetable next sem and never fall below 75%.</p>')},
    {c:'w5',h:'<div class="w-k">Longest streak</div><div class="w-e">🔥</div><div class="w-num" data-n="'+s.streak+'">'+s.streak+'</div><p>day'+(s.streak===1?'':'s')+' in a row</p>'},
    {c:'w6',h:'<div class="w-k">Your go-to store</div>'+(s.top?'<div class="w-e">'+esc(s.top.emoji||'🏪')+'</div><div class="w-big">'+esc(s.top.name)+'</div><p>'+(s.orders?s.orders+' order'+(s.orders>1?'s':'')+' & chats':'Your most visited')+'</p>'+(s.late?'<div class="w-line">🌙 '+s.late+' late-night visit'+(s.late>1?'s':'')+'</div>':''):'<div class="w-e">🏪</div><div class="w-big">Mess loyalist</div><p>You stuck with the mess this sem.</p>')},
    {c:'w7',h:'<div class="w-k">Your MessUp persona</div><div class="w-e">'+s.persona[0]+'</div><div class="w-big">'+esc(s.persona[1])+'</div><p>'+esc(s.persona[2])+'</p>'+(typeof badgeCount==='function'&&badgeCount()?'<div class="w-line">🏅 '+badgeCount()+' badge'+(badgeCount()>1?'s':'')+' earned</div>':'')+'<div class="w-acts"><button class="abtn pri wide" data-fx="wShare">📲 Share to story</button><button class="abtn wide" data-fx="wSave">⬇️ Save image</button><button class="abtn wide" data-fx="wReplay">↺ Replay</button></div>'}];}
var WS={i:0,s:null,slides:null};
function wrappedOpen(){WS.s=wrappedStats();WS.slides=wrappedSlides(WS.s);WS.i=0;logView('wrapped');
  fxOpen('story','','<div class="w-prog">'+WS.slides.map(function(){return '<i><b></b></i>';}).join('')+'</div><div class="w-stage" id="wStage"></div><button class="w-nav l" data-fx="wPrev" aria-label="Previous"></button><button class="w-nav r" data-fx="wNext" aria-label="Next"></button>');
  wShow(0);}
function wShow(i){WS.i=Math.max(0,Math.min(WS.slides.length-1,i));var sl=WS.slides[WS.i],st=$('wStage');if(!st)return;
  st.className='w-stage '+sl.c;st.innerHTML='<div class="w-card">'+sl.h+'</div>';
  document.querySelectorAll('.w-prog i').forEach(function(el,j){el.className=j<WS.i?'done':j===WS.i?'now':'';});
  var nums=st.querySelectorAll('.w-num');nums.forEach(function(el){var to=+el.dataset.n||0,suf=/%$/.test(el.textContent)?'%':'',t0=null;function f(ts){if(!t0)t0=ts;var k=Math.min(1,(ts-t0)/900),e=1-Math.pow(1-k,3);el.textContent=Math.round(to*e)+suf;if(k<1)requestAnimationFrame(f);}requestAnimationFrame(f);});
  var last=WS.i===WS.slides.length-1;document.querySelectorAll('.w-nav').forEach(function(b){b.hidden=last;});
  clearTimeout(FX.timer);if(!last)FX.timer=setTimeout(function(){if(FX.on==='story')wShow(WS.i+1);},5200);sfx.tick();haptic(6);
  if(last)sfx.done();}
function themeColors(){var t=state.theme;return t==='pop'?{bg1:'#ffd84a',bg2:'#ff8fb1',ink:'#111',card:'#ffffff',acc:'#2ec27e',line:'#111',pop:true}:t==='canteen'?{bg1:'#fbe3c0',bg2:'#f3b07a',ink:'#3a1f14',card:'#fffaf0',acc:'#c2410c',line:'rgba(58,31,20,.25)'}:t==='light'?{bg1:'#fff1d6',bg2:'#ffc9b5',ink:'#1b1530',card:'#ffffff',acc:'#ff7a59',line:'rgba(0,0,0,.08)'}:t==='mango'?{bg1:'#ffe08a',bg2:'#ffa94d',ink:'#3b2200',card:'#fffaf0',acc:'#e8590c',line:'rgba(140,80,0,.18)'}:t==='pista'?{bg1:'#e6f4e3',bg2:'#b8e0c2',ink:'#15301f',card:'#ffffff',acc:'#2f9e44',line:'rgba(30,80,45,.14)'}:t==='monsoon'?{bg1:'#12343f',bg2:'#081419',ink:'#e4f3f0',card:'rgba(200,255,250,.08)',acc:'#2ec4b6',line:'rgba(170,230,225,.16)'}:t==='neon'?{bg1:'#1a0b2e',bg2:'#05040a',ink:'#f5f3ff',card:'rgba(255,255,255,.06)',acc:'#39ff88',line:'rgba(57,255,136,.35)'}:{bg1:'#2a1f4a',bg2:'#120d24',ink:'#f6efe4',card:'rgba(255,255,255,.08)',acc:'#ffb547',line:'rgba(255,255,255,.14)'};}
function storyCanvas(s){var W=1080,H=1920,c=document.createElement('canvas');c.width=W;c.height=H;var x=c.getContext('2d'),C=themeColors(),F=getComputedStyle(document.documentElement).getPropertyValue('--font-d').trim()||'system-ui,sans-serif',B='"Plus Jakarta Sans",system-ui,sans-serif';
  var g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,C.bg1);g.addColorStop(1,C.bg2);x.fillStyle=g;x.fillRect(0,0,W,H);
  /* confetti dots */
  for(var i=0;i<70;i++){x.globalAlpha=.18;x.fillStyle=['#fff','#000',C.acc][i%3];x.beginPath();x.arc((i*137.5)%W,(i*263.1)%H,6+(i%5)*3,0,7);x.fill();}x.globalAlpha=1;
  function rr(X,Y,w,h,r,fill,stroke){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+w,Y,X+w,Y+h,r);x.arcTo(X+w,Y+h,X,Y+h,r);x.arcTo(X,Y+h,X,Y,r);x.arcTo(X,Y,X+w,Y,r);x.closePath();
    if(C.pop&&stroke){x.save();x.translate(10,10);x.fillStyle='#111';x.fill();x.restore();}x.fillStyle=fill;x.fill();if(stroke){x.lineWidth=C.pop?7:3;x.strokeStyle=C.line;x.stroke();}}
  function txt(t,X,Y,size,font,color,align,maxW){var wt=(font.match(/^(\d{3})\s+/)||[])[1]||'400',fam=font.replace(/^\d{3}\s+/,'');x.font=wt+' '+size+'px '+fam;x.fillStyle=color;x.textAlign=align||'left';x.textBaseline='alphabetic';var s0=size;while(maxW&&x.measureText(t).width>maxW&&s0>20){s0-=4;x.font=wt+' '+s0+'px '+fam;}x.fillText(t,X,Y);}
  txt('MessUp',90,170,92,'800 '+F,C.ink);txt('WRAPPED · '+s.label.toUpperCase(),90,235,38,'800 '+B,C.ink);
  rr(90,300,W-180,330,48,C.card,true);txt(s.persona[0],W/2,470,150,'400 system-ui',C.ink,'center');txt(s.persona[1],W/2,560,64,'800 '+F,C.ink,'center',W-260);txt(s.persona[2],W/2,612,32,'600 '+B,C.ink,'center',W-260);
  var tiles=[['📅',s.days+'','days on MessUp'],['🔥',s.streak+'','day streak'],['🎓',s.att!=null?Math.round(s.att)+'%':'–','attendance'],['🍽️',s.meals+'','meals checked']];
  tiles.forEach(function(t,i){var X=90+(i%2)*((W-200)/2+20),Y=680+Math.floor(i/2)*330,w=(W-200)/2;rr(X,Y,w,300,40,C.card,true);txt(t[0],X+50,Y+95,64,'400 system-ui',C.ink);txt(t[1],X+50,Y+205,100,'800 '+F,C.ink,'left',w-80);txt(t[2],X+50,Y+260,32,'700 '+B,C.ink);});
  rr(90,1360,W-180,170,40,C.card,true);txt('❤️ '+(s.fav||'Still deciding'),130,1435,52,'800 '+F,C.ink,'left',W-260);txt('favourite dish',130,1490,30,'700 '+B,C.ink);
  rr(90,1560,W-180,170,40,C.card,true);txt((s.top?(s.top.emoji||'🏪')+' '+s.top.name:'🍛 Mess loyalist'),130,1635,52,'800 '+F,C.ink,'left',W-260);txt('go-to store',130,1690,30,'700 '+B,C.ink);
  txt('Get yours → '+location.host,W/2,1840,34,'700 '+B,C.ink,'center');return c;}
function wImage(){return new Promise(function(res){var go=function(){storyCanvas(WS.s).toBlob(function(b){res(b);},'image/png');};if(document.fonts&&document.fonts.ready)document.fonts.ready.then(go,go);else go();});}
function wShare(){wImage().then(function(b){var f=new File([b],'messup-wrapped.png',{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[f]}))navigator.share({files:[f],title:'My MessUp Wrapped',text:'My '+WS.s.label+' on MessUp 🎁 '+location.origin+location.pathname}).catch(function(){});else wDownload(b);logView('share');});}
function wDownload(b){var u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='messup-wrapped.png';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(u);a.remove();},2000);toast('Saved ⬇️ Post it on your story!');}
function paintWrappedBanner(){var el=$('wBan');if(!wrappedSeason()||store.get('wGone','')===semLabel()){if(el)el.remove();return;}
  if(!el){var sp=$('spot');if(!sp)return;sp.insertAdjacentHTML('beforebegin','<div class="w-ban" id="wBan" role="button" tabindex="0" data-fx="wrapped"><span class="e">🎁</span><span><b>Your '+esc(semLabel())+' Wrapped is here</b><small>Days, dishes, streaks & your MessUp persona</small></span><button class="x" data-fx="wGone" aria-label="Hide">✕</button></div>');}}

/* ================= hooks into existing screens ================= */
var _renderItems=renderItems;renderItems=function(a){_renderItems(a);paintRateCTA();paintDotw();};
var _renderClasses=renderClasses;renderClasses=function(a){_renderClasses(a);var acts=document.querySelectorAll('#classesBody .att-actions');var last=acts[acts.length-1];if(last&&ATT.subjects.length&&!last.querySelector('[data-fx="bunk"]'))last.insertAdjacentHTML('afterbegin','<button class="abtn pri wide" data-fx="bunk">🏖️ Can I bunk? Plan days off</button>');};
var _renderDetail=renderDetail;renderDetail=function(s){_renderDetail(s);var c=document.querySelector('#sdIn .contact');if(c&&s.whatsapp&&REMOTE.on)c.insertAdjacentHTML('afterend','<button class="go-start" data-fx="goStartBtn" data-s="'+esc(s.id)+'"><span class="e">👥</span><span><b>Group order with friends</b><small>Everyone adds their items · split the bill on UPI</small></span><span class="go">›</span></button>');};
var _profileSheet=profileSheet;profileSheet=function(){_profileSheet();var b=$('asBody'),h=b&&b.querySelector('.pf-head');if(h&&!b.querySelector('[data-fx="wrapped"]'))h.insertAdjacentHTML('afterend','<button class="w-pbtn" data-fx="wrapped">🎁 <b>Your '+esc(semLabel())+' Wrapped</b><span>›</span></button>');};

document.addEventListener('click',function(e){var t=e.target.closest('[data-fx]');
  var bq=e.target.closest('#bkQuick .pk');if(bq){bunkQuick(bq.dataset.q);return;}
  var bd=e.target.closest('[data-bkd]');if(bd){var k=bd.dataset.bkd;if(BK2.off[k])delete BK2.off[k];else BK2.off[k]=1;paintBunk();sfx.tick();return;}
  var dv=e.target.closest('.dv .tv');if(dv){castVote(dv);return;}
  var ms=e.target.closest('#mapSeg button');if(ms){MAP.only=ms.dataset.o;document.querySelectorAll('#mapSeg button').forEach(function(b){b.setAttribute('aria-pressed',String(b===ms));});paintMapPins();paintMapList();sfx.tick();return;}
  if(!t)return;var a=t.dataset.fx;
  switch(a){
    case 'rateMeal':rateSheet();break;
    case 'rateMealFromWeek':asClose();setTimeout(function(){if(canRate(selDate(),state.meal))rateSheet();else{var L=liveStatus(new Date());toast('Pick a meal that has started, then tap “How was it?”');}},250);break;
    case 'rateDone':asClose();sfx.done();toast('Thanks! Your votes count towards the Dish of the week 🏆');loadDotw(true).then(paintDotw);break;
    case 'dotwSheet':dotwSheet();break;
    case 'dotwShare':dotwShare();break;
    case 'bunk':bunkSheet();break;
    case 'map':mapOpen();break;
    case 'locate':locateMe(function(ok){if(ok){paintMapPins();paintMapList();if(MAP.m)MAP.m.setView([SPOT.lat,SPOT.lng],16);}});break;
    case 'spotHere':if(MAP.pending){setSpot(MAP.pending[0],MAP.pending[1],'My hostel');MAP.m.closePopup();paintMapPins();paintMapList();toast('🏠 Saved. Distances are from here now');}break;
    case 'mapStore':var sid=t.dataset.s;fxClose();setTimeout(function(){if(state.view!=='stores')setView('stores');openStore(sid);},350);break;
    case 'mapFocus':if(e.target.closest('a'))return;var s2=storeById(t.dataset.s),g2=geoOf(s2);if(g2&&MAP.m){MAP.m.setView(g2,17);MAP.layer&&MAP.layer.eachLayer(function(l){if(l.options&&l.options.title===s2.name)l.openPopup();});$('mapEl').scrollIntoView({behavior:'smooth',block:'start'});}else{fxClose();setTimeout(function(){openStore(s2.id);},350);}break;
    case 'goStartBtn':goStart(storeById(t.dataset.s));break;
    case 'goCreate':goCreate(t.dataset.s);break;
    case 'goOpen':goOpen(t.dataset.c);break;
    case 'goJoin':goJoin();break;
    case 'goQty':goQty(t.dataset.n,+t.dataset.d);break;
    case 'goShare':goShare();break;
    case 'goLock':goHost(GV.data.status==='open'?'lock':'open');break;
    case 'goPaid':goHost(t.dataset.v,t.dataset.id);break;
    case 'goRemove':if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again';return;}goHost('remove',t.dataset.id);break;
    case 'goEdit':goEdit();break;
    case 'goEditSave':var u=clampStr($('geU').value,100).replace(/\s/g,''),ex=Math.max(0,Math.min(2000,parseInt($('geE').value,10)||0));if(u&&!/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,64}$/.test(u)){toast('That UPI ID doesn’t look right');return;}if(u)store.set('upi',u);asClose();goHost('upi',u).then(function(){return goHost('extra',ex);});break;
    case 'goSend':var T0=goTotals();if(!T0.count)return;var w=window.open(waLink(T0.s.whatsapp,goSendText()),'_blank','noopener');goHost('sent');logEvent(T0.s.id,'order');sfx.done();toast('Order opened in WhatsApp. Hit send!');break;
    case 'goCancel':if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again to cancel for everyone';return;}var cc=GV.code;goHost('cancel').then(function(){delete GO[cc];goSave();fxClose();toast('Group order cancelled');});break;
    case 'goLeave':if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again to leave';return;}var lc=GV.code,me=GO[lc];rpc('group_leave',{p_code:lc,p_member_secret:me?me.me:''}).then(function(){delete GO[lc];goSave();fxClose();toast('You left the group order');},function(){toast('Couldn’t reach the server');});break;
    case 'goCopyUpi':copyText(GV.data.host_upi,'UPI ID copied 📋');break;
    case 'wrapped':if(e.target.closest('.x'))return;asClose();wrappedOpen();break;
    case 'wGone':e.stopPropagation();store.set('wGone',semLabel());paintWrappedBanner();break;
    case 'wNext':wShow(WS.i+1);break;
    case 'wPrev':wShow(WS.i-1);break;
    case 'wReplay':wShow(0);break;
    case 'wShare':wShare();break;
    case 'wSave':wImage().then(wDownload);break;
  }});
document.addEventListener('input',function(e){
  if(e.target.id==='bkF'||e.target.id==='bkT'){BK2.from=$('bkF').value||BK2.from;BK2.to=$('bkT').value||BK2.to;BK2.off={};paintBunk();}
  if(e.target.id==='goQ'){GV.q=e.target.value;goMenu();}});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('#dotw,#wBan')){e.preventDefault();e.target.click();}});
paintWrappedBanner();
loadDotw(false).then(function(){if(state.view==='today')paintDotw();});
if(state.view==='today'){paintRateCTA();paintDotw();}
/* a shared group order link: ?g=code */
(function(){var m=location.search.match(/[?&]g=([a-z2-9]{10})\b/);if(!m)return;try{history.replaceState(history.state,'',location.pathname+location.search.replace(/([?&])g=[a-z2-9]{10}&?/,'$1').replace(/[?&]$/,'')+location.hash);}catch(e){}
  setTimeout(function(){goOpen(m[1]);},700);})();
/* <<< FEATURES */
