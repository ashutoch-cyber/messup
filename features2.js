/* >>> FEATURES2: streaks & badges · Lost & found · icon shortcuts */

/* ================= STREAKS & BADGES ================= */
var ACT=(function(a){a=(a&&typeof a==='object')?a:{};return {wrapped:+a.wrapped||0,lfFound:+a.lfFound||0,lfPost:+a.lfPost||0,hosted:+a.hosted||0,joined:+a.joined||0};})(store.get('act',null));
var BDG=(function(b){var o={};if(b&&typeof b==='object')Object.keys(b).forEach(function(k){if(/^[a-z0-9]{2,20}$/.test(k)&&+b[k]>0)o[k]=+b[k];});return o;})(store.get('bdg',null));
function actSet(k,v){ACT[k]=Math.max(ACT[k]||0,v);store.set('act',ACT);}
function streakInfo(){var days=Object.keys(WR.days).sort(),best=0,run=0,prev=null;
  days.forEach(function(k){var d=parseKey(k);run=(prev&&Math.round((d-prev)/864e5)===1)?run+1:1;if(run>best)best=run;prev=d;});
  var cur=0,d=midnight(new Date());if(!WR.days[dateKey(d)])d=addDays(d,-1);while(WR.days[dateKey(d)]&&cur<2000){cur++;d=addDays(d,-1);}
  return {cur:cur,best:Math.max(best,cur)};}
/* attendance that never dipped under the target once 10 classes were marked */
function neverBelow(){var R=REQ(),ks=Object.keys(ATT.records).sort(),a=0,t=0,ok=true;
  ATT.subjects.forEach(function(s){a+=+s.baseA||0;t+=+s.baseT||0;});
  ks.forEach(function(k){var r=ATT.records[k];if(!subjOf(r.sub))return;if(r.st==='P'){a+=r.w;t+=r.w;}else if(r.st==='A')t+=r.w;if(t>=10&&a/t<R-1e-9)ok=false;});
  return {ok:ok,t:t};}
function badgeStats(){var st=streakInfo(),o=overall(),nb=neverBelow(),seen={},late=0,marked=0;
  RT.events.forEach(function(e){if(e.k==='view')seen[e.s]=1;var h=new Date(e.at).getHours();if(h>=23||h<4)late++;});
  Object.keys(ATT.records).forEach(function(k){if(ATT.records[k].st!=='C')marked++;});
  var hosted=ACT.hosted,joined=ACT.joined;Object.keys(GO).forEach(function(c){if(GO[c].host)hosted=Math.max(hosted,1);else joined=Math.max(joined,1);});
  if(hosted>ACT.hosted)actSet('hosted',hosted);if(joined>ACT.joined)actSet('joined',joined);
  return {cur:st.cur,best:st.best,meals:Object.keys(WR.meals).length,votes:Object.keys(DV).length,favs:state.favs.length,marked:marked,
    nb:nb,att:o.t?o.p:null,attT:o.t,stores:Object.keys(seen).length,late:late,hosted:hosted,joined:joined,lfFound:ACT.lfFound,wrapped:ACT.wrapped};}
var BADGES=[
  ['streak3','🔥','On a roll','Open MessUp 3 days in a row',function(S){return [S.best,3];}],
  ['streak7','🔥','Week warrior','Keep a 7-day streak',function(S){return [S.best,7];}],
  ['streak30','☄️','Unstoppable','Keep a 30-day streak',function(S){return [S.best,30];}],
  ['meals25','🍽️','Mess regular','Check the menu during 25 meals',function(S){return [S.meals,25];}],
  ['meals100','🥇','Mess legend','Check the menu during 100 meals',function(S){return [S.meals,100];}],
  ['critic10','🧑‍🍳','Food critic','Rate 10 mess dishes',function(S){return [S.votes,10];}],
  ['critic50','📝','Head chef','Rate 50 mess dishes',function(S){return [S.votes,50];}],
  ['fav5','💖','Foodie','Save 5 favourite dishes',function(S){return [S.favs,5];}],
  ['mark50','✍️','Attendance pro','Mark 50 classes',function(S){return [S.marked,50];}],
  ['safe75','🛡️','Never below 75%','Mark 20+ classes without ever dropping under your target',function(S){return S.nb.ok?[Math.min(S.nb.t,20),20]:[0,20,'broken'];}],
  ['top90','🎓','Front bencher','90%+ attendance over 30+ classes',function(S){return S.attT>=30&&S.att>=90?[1,1]:[Math.min(S.attT,30),30,S.attT>=30?'below':''];}],
  ['explore5','🗺️','Explorer','Open 5 different campus stores',function(S){return [S.stores,5];}],
  ['owl3','🦉','Night owl','Check stores late at night 3 times',function(S){return [S.late,3];}],
  ['squad','👥','Squad leader','Host a group order',function(S){return [S.hosted,1];}],
  ['team','🤝','Team player','Join a friend’s group order',function(S){return [S.joined,1];}],
  ['helper','🔎','Good samaritan','Post something you found on Lost & found',function(S){return [S.lfFound,1];}],
  ['wrapped','🎁','Wrapped up','Watch your MessUp Wrapped',function(S){return [S.wrapped,1];}]];
function badgeCount(){return BADGES.filter(function(b){return BDG[b[0]];}).length;}
var BQ=[];
function checkBadges(quiet){var S=badgeStats(),neu=[];
  BADGES.forEach(function(b){var p=b[4](S);if(!BDG[b[0]]&&p[0]>=p[1]&&!p[2]){BDG[b[0]]=Date.now();neu.push(b);}});
  if(neu.length){store.set('bdg',BDG);if(!quiet){var fam=function(b){return b[0].replace(/\d+$/,'');},show=neu.filter(function(b,i){return !neu.some(function(c,j){return j>i&&fam(c)===fam(b);});});BQ=BQ.concat(show);if(BQ.length===show.length)setTimeout(popBadge,400);}}
  paintStreak();return neu;}
function popBadge(){if(!BQ.length)return;var many=BQ.length>2,list=many?BQ.splice(0,BQ.length):[BQ.shift()],b=list[0];
  var el=$('bdgPop');if(!el){document.body.insertAdjacentHTML('beforeend','<button class="bdg-pop" id="bdgPop" data-fx2="badges" aria-live="polite"></button>');el=$('bdgPop');}
  el.innerHTML='<span class="bp-e">'+(many?list.slice(0,4).map(function(x){return x[1];}).join(''):b[1])+'</span><span class="bp-t"><small>'+(many?list.length+' new badges!':'New badge unlocked!')+'</small><b>'+esc(many?list.map(function(x){return x[2];}).slice(0,3).join(', ')+(list.length>3?'…':''):b[2])+'</b><i>'+esc(many?'Tap to see them all':b[3])+'</i></span>';
  el.classList.remove('on');void el.offsetWidth;el.classList.add('on');sfx.done();haptic([12,40,12,40,20]);
  var r=el.getBoundingClientRect();if(typeof burst==='function')burst(r.left+r.width/2,r.top+r.height/2);
  clearTimeout(popBadge.t);popBadge.t=setTimeout(function(){el.classList.remove('on');setTimeout(popBadge,500);},3800);}
function paintStreak(){var v=$('view-today'),hero=$('hero');if(!v||!hero)return;var el=$('streakRow');
  if(!el){hero.insertAdjacentHTML('beforebegin','<button class="streak-row" id="streakRow" data-fx2="badges"></button>');el=$('streakRow');}
  var st=streakInfo(),n=badgeCount();
  el.innerHTML='<span class="sr-fire'+(st.cur>=3?' lit':'')+'">🔥</span><b>'+st.cur+'-day streak</b><span class="sr-dot">·</span><span>🏅 '+n+' of '+BADGES.length+' badges</span><span class="sr-go">›</span>';}
function badgesSheet(){var S=badgeStats(),n=badgeCount();logView('badges');
  var h='<h3>🏅 Streaks & badges</h3><div class="sub">Earned by using MessUp. Kept on this phone.</div>'
   +'<div class="bd-top"><div class="bd-big"><span>🔥</span><b>'+S.cur+'</b><small>day streak</small></div><div class="bd-big"><span>🏆</span><b>'+S.best+'</b><small>best streak</small></div><div class="bd-big"><span>🏅</span><b>'+n+'/'+BADGES.length+'</b><small>badges</small></div></div>'
   +(S.cur?'<p class="st-note" style="text-align:center;margin:-2px 0 12px">'+(S.cur>=S.best&&S.cur>1?'Your best ever! ':'')+'Open MessUp tomorrow to keep it going.</p>':'')
   +'<div class="bd-grid">';
  BADGES.slice().sort(function(a,b){return (BDG[b[0]]?1:0)-(BDG[a[0]]?1:0);}).forEach(function(b){var on=!!BDG[b[0]],p=b[4](S),pc=Math.max(0,Math.min(100,p[0]/p[1]*100));
    h+='<div class="bd'+(on?' on':'')+'"><span class="be">'+b[1]+'</span><b>'+esc(b[2])+'</b><small>'+esc(b[3])+'</small>'
      +(on?'<i class="bd-date">✓ '+new Date(BDG[b[0]]).toLocaleDateString('en-IN',{day:'numeric',month:'short'})+'</i>':p[2]==='broken'?'<i class="bd-date">Dipped once · can’t earn this sem</i>':p[2]==='below'?'<i class="bd-date">Get above 90% to earn it</i>':'<span class="bd-bar"><i style="width:'+pc+'%"></i></span><i class="bd-date">'+Math.min(p[0],p[1])+' / '+p[1]+'</i>')+'</div>';});
  h+='</div>';asOpen(h);}

/* ================= LOST & FOUND ================= */
var LF={list:store.get('lf',null)||[],at:0,tab:'all',q:'',reported:store.get('lfRep',[])||[]};
function loadLF(force){if(!REMOTE.on)return Promise.resolve(LF.list);if(!force&&Date.now()-LF.at<3*60e3)return Promise.resolve(LF.list);
  return rpc('lf_list',{}).then(function(r){if(Array.isArray(r)){LF.list=r;LF.at=Date.now();store.set('lf',r.map(function(x){var y={};for(var k in x)if(k!=='thumb')y[k]=x[k];return y;}));}return LF.list;},function(){return LF.list;});}
function ago(t){var s=(Date.now()-new Date(t))/1000;if(s<90)return 'just now';if(s<3600)return Math.max(1,Math.round(s/60))+' min ago';if(s<86400)return Math.round(s/3600)+'h ago';var d=Math.round(s/86400);return d===1?'yesterday':d+' days ago';}
function paintLFCard(){var anchor=$('dotw')||$('plate');if(!anchor||!REMOTE.on)return;var el=$('lfCard');
  if(!el){anchor.insertAdjacentHTML('afterend','<div class="lf-card" id="lfCard" role="button" tabindex="0" data-fx2="lf"></div>');el=$('lfCard');}
  var open=LF.list.filter(function(x){return x.status==='open';}),lost=open.filter(function(x){return x.kind==='lost';}).length,fnd=open.length-lost;
  el.innerHTML='<div class="lfc-h"><span>🔎 Lost & found</span><small>'+(open.length?lost+' lost · '+fnd+' found':'nothing posted')+' ›</small></div>'
    +(open.length?open.slice(0,2).map(function(x){return '<div class="lfc-r"><span class="k k-'+x.kind+'">'+(x.kind==='lost'?'Lost':'Found')+'</span><b>'+esc(x.title)+'</b><small>'+esc(x.place||'')+'</small></div>';}).join(''):'<div class="lfc-e">Lost something on campus, or found something? Post it here, it stays up for 7 days.</div>');}
function lfOpen(){logView('lostfound');fxOpen('lf','Lost & found','<div class="go-load">Loading…</div>','<button class="mapbtn" data-fx2="lfNew">＋ Post</button>');lfList();loadLF(true).then(function(){if(FX.on==='lf'&&!LF.detail&&!LF.form)lfList();paintLFCard();});}
function lfList(){LF.detail=null;LF.form=false;var q=LF.q.toLowerCase().trim(),L=LF.list.filter(function(x){return (LF.tab==='all'||x.kind===LF.tab)&&(!q||(x.title+' '+x.place+' '+x.details).toLowerCase().indexOf(q)>-1);});
  var h='<div class="pickrow" id="lfTabs">'+[['all','All'],['lost','🔴 Lost'],['found','🟢 Found']].map(function(t){return '<button class="pk" data-t="'+t[0]+'" aria-pressed="'+(LF.tab===t[0])+'">'+t[1]+'</button>';}).join('')+'</div>'
    +'<label class="search lf-q"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input id="lfQ" type="search" placeholder="Search: bottle, ID card, umbrella…" value="'+esc(LF.q)+'"></label>';
  if(!REMOTE.on)h+='<div class="noclass"><span class="e">📡</span>Lost & found needs the online backend.</div>';
  else if(!L.length)h+='<div class="noclass"><span class="e">🔎</span>'+(q?'Nothing matches “'+esc(LF.q)+'”.':'Nothing here right now. Tap ＋ Post if you lost or found something.')+'</div>';
  else h+='<div class="lf-list">'+L.map(function(x){return '<button class="lf-it'+(x.status==='resolved'?' done':'')+'" data-fx2="lfShow" data-id="'+x.id+'"><span class="lf-th">'+(x.thumb?'<img src="'+esc(x.thumb)+'" alt="">':'<span>'+(x.kind==='lost'?'❓':'🎒')+'</span>')+'</span><span class="lf-tx"><span class="k k-'+x.kind+'">'+(x.kind==='lost'?'Lost':'Found')+'</span>'+(x.status==='resolved'?'<span class="k k-done">✅ '+(x.kind==='lost'?'Found':'Returned')+'</span>':'')+(x.mine?'<span class="k k-me">Your post</span>':'')+'<b>'+esc(x.title)+'</b><small>'+(x.place?'📍 '+esc(x.place)+' · ':'')+ago(x.created_at)+'</small></span></button>';}).join('')+'</div>';
  h+='<p class="st-note" style="text-align:center;margin-top:14px">Posts disappear after 7 days. Never share ID numbers or bank details here.</p>';
  var sc=$('fxIn').scrollTop,focus=document.activeElement&&document.activeElement.id==='lfQ';$('fxIn').innerHTML=h;$('fxIn').scrollTop=sc;if(focus){var i=$('lfQ');i.focus();i.setSelectionRange(i.value.length,i.value.length);}}
function lfById(id){for(var i=0;i<LF.list.length;i++)if(String(LF.list[i].id)===String(id))return LF.list[i];return null;}
function phoneOf(c){var d=String(c||'').replace(/\D/g,'');if(d.length===12&&d.indexOf('91')===0)d=d.slice(2);return /^[6-9]\d{9}$/.test(d)?d:'';}
function lfShow(id){var x=lfById(id);if(!x)return;LF.detail=id;var ph=phoneOf(x.contact),days=Math.max(0,Math.ceil((new Date(x.expires_at)-Date.now())/864e5));
  var h='<button class="link lf-back" data-fx2="lfBack">‹ All posts</button><div class="lf-d"><div class="lf-pic" id="lfPic">'+(x.thumb?'<img src="'+esc(x.thumb)+'" alt="'+esc(x.title)+'">':'<span>'+(x.kind==='lost'?'❓':'🎒')+'</span>')+'</div>'
    +'<div class="lf-tags"><span class="k k-'+x.kind+'">'+(x.kind==='lost'?'🔴 Lost':'🟢 Found')+'</span>'+(x.status==='resolved'?'<span class="k k-done">✅ '+(x.kind==='lost'?'Found':'Returned')+'</span>':'')+'</div>'
    +'<h3>'+esc(x.title)+'</h3>'+(x.place?'<p class="lf-pl">📍 '+esc(x.place)+'</p>':'')+(x.details?'<p class="lf-dt">'+esc(x.details)+'</p>':'')
    +'<p class="st-note">Posted '+ago(x.created_at)+' · disappears in '+days+' day'+(days===1?'':'s')+'</p>';
  if(x.contact&&x.status==='open')h+='<div class="lf-ct"><small>'+(x.mine?'People will reach you on':x.kind==='lost'?'Found it? Contact':'Is it yours? Contact')+'</small>'+(ph&&!x.mine?'<div class="lf-cb"><a class="abtn pri" href="'+waLink(ph,'Hi! About your MessUp '+(x.kind==='lost'?'lost':'found')+' post: '+x.title)+'" target="_blank" rel="noopener">'+WA_SVG+' WhatsApp</a><a class="abtn" href="'+telLink(ph)+'">📞 Call</a></div>':'<b>'+esc(x.contact)+'</b>')+'</div>';
  h+='<div class="att-actions">';
  if(x.mine)h+=(x.status==='open'?'<button class="abtn pri wide" data-fx2="lfResolve" data-id="'+x.id+'">✅ '+(x.kind==='lost'?'I got it back':'Returned to owner')+'</button>':'<button class="abtn wide" data-fx2="lfReopen" data-id="'+x.id+'">↺ Reopen</button>')+'<button class="abtn danger wide" data-fx2="lfDelete" data-id="'+x.id+'">Delete post</button>';
  else h+='<button class="abtn wide" data-fx2="lfShare" data-id="'+x.id+'">↗ Share with friends</button>'+(LF.reported.indexOf(x.id)>-1?'<p class="st-note" style="text-align:center">You reported this post.</p>':'<button class="abtn wide lf-rep" data-fx2="lfReport" data-id="'+x.id+'">🚩 Report (spam or inappropriate)</button>');
  h+='</div></div>';$('fxIn').innerHTML=h;$('fxIn').scrollTop=0;
  if(x.has_photo)rpc('lf_photo',{p_id:x.id}).then(function(p){var el=$('lfPic');if(el&&LF.detail===id&&typeof p==='string'&&/^data:image\/(jpeg|webp|png);base64,/.test(p))el.innerHTML='<img src="'+p+'" alt="'+esc(x.title)+'">';},function(){});}
function canPost(){return signedIn()&&AU.live&&AU.profile&&!AU.profile.preview&&AU.session&&AU.session.access_token;}
function lfNew(){LF.form=true;LF.pic=null;
  if(!canPost()){$('fxIn').innerHTML='<button class="link lf-back" data-fx2="lfBack">‹ All posts</button><div class="go-join"><div class="big">🔐</div><h3>Sign in to post</h3><p>Posts are tied to your MessUp account so the board stays safe. Browsing doesn’t need an account.</p><button class="abtn pri wide" data-fx2="lfSignin">Sign in or sign up</button></div>';return;}
  $('fxIn').innerHTML='<button class="link lf-back" data-fx2="lfBack">‹ All posts</button><h3 class="lf-fh">Post on Lost & found</h3>'
   +'<div class="pickrow" id="lfKind"><button class="pk" data-k="lost" aria-pressed="true">🔴 I lost something</button><button class="pk" data-k="found" aria-pressed="false">🟢 I found something</button></div>'
   +'<label class="fld"><span>What is it?</span><input id="lfT" maxlength="60" placeholder="e.g. Black Milton water bottle"></label>'
   +'<label class="fld"><span>Where?</span><input id="lfP" maxlength="60" placeholder="e.g. Block C library, 2nd floor"></label>'
   +'<label class="fld"><span>Details (optional)</span><textarea id="lfD" maxlength="300" rows="3" placeholder="Colour, stickers, when you last had it…"></textarea></label>'
   +'<label class="fld"><span>How to reach you (shown to everyone)</span><input id="lfC" maxlength="60" inputmode="tel" placeholder="WhatsApp number or hostel room"></label>'
   +'<div class="fld"><span>Photo (optional)</span><label class="lf-up" id="lfUp"><input type="file" id="lfFile" accept="image/*" hidden><span>📷 Add a photo</span></label></div>'
   +'<div class="att-actions"><button class="abtn pri wide" data-fx2="lfSubmit">Post for 7 days</button></div><p class="st-note">Found someone’s ID card or wallet? Don’t photograph the details: write “ID card found near Gate 2” and hand it to the hostel office.</p>';
  setTimeout(function(){var t=$('lfT');if(t)t.focus();},300);}
/* shrink a photo to a small JPEG/WebP data URL that fits the limit */
function shrink(file,maxSide,limit){return new Promise(function(res,rej){var img=new Image(),u=URL.createObjectURL(file);img.onload=function(){URL.revokeObjectURL(u);var w=img.naturalWidth,h=img.naturalHeight,s=Math.min(1,maxSide/Math.max(w,h)),q=.78,out='';
    for(var i=0;i<8;i++){var c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
      out=c.toDataURL('image/webp',q);if(!/^data:image\/webp/.test(out))out=c.toDataURL('image/jpeg',q);if(out.length<=limit)return res(out);q=Math.max(.4,q-.1);s*=.82;}
    rej(new Error('too big'));};img.onerror=function(){URL.revokeObjectURL(u);rej(new Error('not an image'));};img.src=u;});}
function lfSubmit(btn){var kind=(document.querySelector('#lfKind .pk[aria-pressed="true"]')||{dataset:{k:'lost'}}).dataset.k,t=clampStr($('lfT').value,60),pl=clampStr($('lfP').value,60),d=clampStr($('lfD').value,300),c=clampStr($('lfC').value,60);
  if(t.length<3){toast('Say what it is (at least 3 letters)');$('lfT').focus();return;}
  btn.disabled=true;btn.textContent='Posting…';
  var exp=+(AU.session&&AU.session.expires_at)||0,fresh=exp&&exp*1000<Date.now()+90e3&&typeof refreshSession==='function'?refreshSession():Promise.resolve();
  fresh.then(function(){return rpc('lf_post',{p_kind:kind,p_title:t,p_details:d,p_place:pl,p_contact:c,p_thumb:LF.pic?LF.pic.thumb:'',p_photo:LF.pic?LF.pic.photo:''});}).then(function(r){
    var M={'sign-in':'Please sign in again','confirm-email':'Confirm your email first (check your inbox)','limit-day':'You can post 3 times a day. Try tomorrow.','limit-open':'You have 8 open posts. Mark some as found first.','title':'Say what it is','bad-photo':'That photo couldn’t be used. Try another.'};
    if(/^\d+$/.test(String(r))){sfx.done();toast('Posted! It stays up for 7 days 📌');logView('lf_post');ACT.lfPost++;if(kind==='found')ACT.lfFound++;store.set('act',ACT);checkBadges();LF.at=0;LF.tab='all';loadLF(true).then(function(){lfList();paintLFCard();});return;}
    toast(M[r]||'Couldn’t post. Try again.');btn.disabled=false;btn.textContent='Post for 7 days';})
  .catch(function(e){toast(/401|403/.test(String(e&&e.message))?'Please sign in again to post':'Couldn’t post. Check your internet.');btn.disabled=false;btn.textContent='Post for 7 days';});}
function lfAct(fn,id,msg){var exp=+(AU.session&&AU.session.expires_at)||0,fresh=exp&&exp*1000<Date.now()+90e3&&typeof refreshSession==='function'?refreshSession():Promise.resolve();
  return fresh.then(function(){return rpc(fn.name,fn.body);}).then(function(r){if(r==='ok'){if(msg)toast(msg);LF.at=0;return loadLF(true).then(function(){paintLFCard();return true;});}toast(r==='not-yours'?'Only the person who posted can do that':'Couldn’t do that ('+r+')');return false;},function(){toast('Couldn’t reach the server');return false;});}

/* ================= icon shortcuts & app badge ================= */
function paintAppBadge(){try{if(!navigator.setAppBadge)return;var n=ATT.subjects.length?pendingList(21).length:0;if(n)navigator.setAppBadge(n).catch(function(){});else navigator.clearAppBadge().catch(function(){});}catch(e){}}
(function(){var m=location.search.match(/[?&]go=(today|classes|stores|map|lf|badges)\b/);if(!m)return;
  try{history.replaceState(history.state,'',location.pathname+location.search.replace(/([?&])go=[a-z]+&?/,'$1').replace(/[?&]$/,'')+location.hash);}catch(e){}
  var g=m[1];logView('shortcut');setTimeout(function(){if(g==='today'||g==='badges')setView('today');else if(g==='classes')setView('classes');else setView('stores');
    if(g==='map')setTimeout(mapOpen,300);if(g==='lf')setTimeout(lfOpen,300);if(g==='badges')setTimeout(badgesSheet,300);},500);})();

/* ================= hooks ================= */
var _wrappedOpen=wrappedOpen;wrappedOpen=function(){actSet('wrapped',1);_wrappedOpen();setTimeout(function(){checkBadges();},6000);};
var _castVote=castVote;castVote=function(b){_castVote(b);clearTimeout(castVote.t);castVote.t=setTimeout(function(){checkBadges();},900);};
var _setRecord=setRecord;setRecord=function(key,sub,w,st){var r=_setRecord(key,sub,w,st);setTimeout(function(){checkBadges();paintAppBadge();},700);return r;};
var _toggleFav=toggleFav;toggleFav=function(raw,btn,ev){var r=_toggleFav(raw,btn,ev);setTimeout(function(){checkBadges();},900);return r;};
var _openStore=openStore;openStore=function(id,el){_openStore(id,el);setTimeout(function(){checkBadges();},1500);};
var _goSave=goSave;goSave=function(){_goSave();setTimeout(function(){checkBadges();},1200);};
var _renderItems2=renderItems;renderItems=function(a){_renderItems2(a);paintLFCard();};
var _profileSheet2=profileSheet;profileSheet=function(){_profileSheet2();var b=$('asBody'),w=b&&b.querySelector('[data-fx="wrapped"]');if(!w||b.querySelector('.pf-bdg'))return;
  var got=BADGES.filter(function(x){return BDG[x[0]];});w.insertAdjacentHTML('afterend','<button class="pf-bdg" data-fx2="badges"><span class="pe">'+(got.length?got.slice(0,8).map(function(x){return x[1];}).join(''):'🏅')+'</span><span><b>'+got.length+' of '+BADGES.length+' badges</b><small>🔥 '+streakInfo().cur+'-day streak</small></span><span class="go">›</span></button>');};

document.addEventListener('click',function(e){
  var lt=e.target.closest('#lfTabs .pk');if(lt){LF.tab=lt.dataset.t;lfList();sfx.tick();return;}
  var lk=e.target.closest('#lfKind .pk');if(lk){document.querySelectorAll('#lfKind .pk').forEach(function(b){b.setAttribute('aria-pressed',String(b===lk));});sfx.tick();return;}
  var t=e.target.closest('[data-fx2]');if(!t)return;var a=t.dataset.fx2;
  switch(a){
    case 'badges':var bp=$('bdgPop');if(bp)bp.classList.remove('on');if(FX.on)fxClose();setTimeout(badgesSheet,FX.on?350:0);break;
    case 'lf':lfOpen();break;
    case 'lfShow':lfShow(t.dataset.id);break;
    case 'lfBack':lfList();break;
    case 'lfNew':lfNew();break;
    case 'lfSignin':fxClose();setTimeout(function(){showAuth('login');},350);break;
    case 'lfSubmit':lfSubmit(t);break;
    case 'lfResolve':lfAct({name:'lf_mine',body:{p_id:+t.dataset.id,p_action:'resolve'}},t.dataset.id,'Marked ✅ Glad it worked out!').then(function(ok){if(ok){sfx.done();lfShow(t.dataset.id);}});break;
    case 'lfReopen':lfAct({name:'lf_mine',body:{p_id:+t.dataset.id,p_action:'reopen'}},t.dataset.id,'Reopened').then(function(ok){if(ok)lfShow(t.dataset.id);});break;
    case 'lfDelete':if(t.dataset.sure!=='1'){t.dataset.sure='1';t.textContent='Tap again to delete';return;}lfAct({name:'lf_mine',body:{p_id:+t.dataset.id,p_action:'delete'}},t.dataset.id,'Post deleted').then(function(ok){if(ok)lfList();});break;
    case 'lfReport':var id=+t.dataset.id;rpc('lf_report',{p_id:id,p_device:DEVICE}).then(function(){LF.reported.push(id);store.set('lfRep',LF.reported.slice(-200));toast('Thanks, we’ll take a look 🚩');lfShow(id);},function(){toast('Couldn’t send the report');});break;
    case 'lfShare':var x=lfById(t.dataset.id);if(!x)return;var txt=(x.kind==='lost'?'🔴 LOST: ':'🟢 FOUND: ')+x.title+(x.place?' near '+x.place:'')+'. Seen it? Check MessUp Lost & found: '+location.origin+location.pathname+'?go=lf';if(navigator.share)navigator.share({text:txt}).catch(function(){});else copyText(txt,'Copied, paste it in your hostel group 📋');break;
  }});
document.addEventListener('input',function(e){if(e.target.id==='lfQ'){LF.q=e.target.value;lfList();}});
document.addEventListener('change',function(e){if(e.target.id!=='lfFile')return;var f=e.target.files&&e.target.files[0];if(!f)return;var up=$('lfUp');up.innerHTML='<span>Shrinking photo…</span>';
  Promise.all([shrink(f,900,195000),shrink(f,220,29000)]).then(function(r){LF.pic={photo:r[0],thumb:r[1]};up.innerHTML='<input type="file" id="lfFile" accept="image/*" hidden><img src="'+r[1]+'" alt=""><span>Change photo</span>';},
    function(){LF.pic=null;up.innerHTML='<input type="file" id="lfFile" accept="image/*" hidden><span>📷 That didn’t work. Try another photo</span>';});});
document.addEventListener('keydown',function(e){if((e.key==='Enter'||e.key===' ')&&e.target.matches&&e.target.matches('#lfCard')){e.preventDefault();e.target.click();}});

setTimeout(function(){checkBadges();paintAppBadge();},2600);
paintStreak();
loadLF(false).then(paintLFCard);
document.addEventListener('visibilitychange',function(){if(!document.hidden){paintStreak();paintAppBadge();}});
/* <<< FEATURES2 */
