(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function show(id,on){var e=typeof id==='string'?$(id):id;if(e)e.classList.toggle('hide',!on)}
function fmt(n){return Math.round(n).toLocaleString('fr-FR').replace(/\s/g,' ')+' F'}
function esc(fn){try{return fn()}catch(e){return null}}

/* ================= profil (stocké sur l'appareil) ================= */
var SKIN=['#3b2417','#5a3825','#7a4b2f','#8d5a3b','#a56b44'];
var CLOTH=['#c0392b','#e3a52e','#2e86ab','#5fa05f','#8e5bb5','#d9703c','#2f9e8f','#c2487a'];
var WRAP=['#e3a52e','#d65a3b','#3d8fd1','#7bb661','#b565c9','#f2e8d9','#e0587d','#2fb4a0'];
var STYLE_N=['Foulard','Cheveux courts','Afro'];
var ACC_N=['Aucun','Lunettes','Boucles','Casquette','Collier','Couronne'];
var ACC_LVL=[1,1,2,3,4,6];
function lvlOf(xp){return 1+Math.floor(Math.sqrt(Math.max(0,xp)/40))}
function xpAt(l){return 40*(l-1)*(l-1)}
function randAv(){return {skin:Math.floor(Math.random()*5),style:Math.floor(Math.random()*3),cloth:Math.floor(Math.random()*8),wrap:Math.floor(Math.random()*8),eye:Math.floor(Math.random()*2),acc:0}}
function newSid(){var a=new Uint8Array(12);(window.crypto||window.msCrypto).getRandomValues(a);var s='';for(var i=0;i<a.length;i++)s+=('0'+a[i].toString(16)).slice(-2);return s}
var P=null;
try{var raw=localStorage.getItem('palabre_profile');if(raw)P=JSON.parse(raw)}catch(e){P=null}
if(P&&(!P.sid||!P.name||!P.av))P=null;
function normProfile(){
  P.xp=P.xp||0;P.games=P.games||0;P.wins=P.wins||0;P.roles=P.roles||{};P.awards=P.awards||{};P.history=P.history||[];P.met=P.met||[];P.friends=P.friends||[];P.blocked=P.blocked||[];P.reqs=P.reqs||[];
}
if(P)normProfile();
function save(){try{localStorage.setItem('palabre_profile',JSON.stringify(P))}catch(e){}}
function myLvl(){return P?lvlOf(P.xp):1}
function isBlocked(pub){return !!pub&&P&&P.blocked.indexOf(pub)>=0}
function friendOf(pub){for(var i=0;i<P.friends.length;i++)if(P.friends[i].pub===pub)return P.friends[i];return null}

/* ================= avatars ================= */
function hash(s){var h=2166136261;s=String(s);for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function colorOf(k){return WRAP[(hash(k)>>6)%8]}
function avatarHTML(av){
  av=av||{skin:2,style:0,cloth:0,wrap:0,eye:0,acc:0};
  var skin=SKIN[av.skin%5],cloth=CLOTH[av.cloth%8],wrap=WRAP[av.wrap%8],dark='#1a110b',eye=av.eye?2.2:1.7;
  var s='<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="#d9c3a0"/>';
  if(av.style===2)s+='<circle cx="32" cy="23" r="17" fill="'+dark+'"/>';
  s+='<path d="M6 64 Q8 46 32 46 Q56 46 58 64Z" fill="'+cloth+'"/>';
  s+='<rect x="27" y="39" width="10" height="9" fill="'+skin+'"/><rect x="27" y="39" width="10" height="4" fill="#000" opacity=".18"/>';
  s+='<ellipse cx="32" cy="30" rx="13" ry="15" fill="'+skin+'"/>';
  if(av.style===0){s+='<path d="M16 27 Q16 8 32 8 Q48 8 48 27 Q40 19 32 19 Q24 19 16 27Z" fill="'+wrap+'"/><path d="M20 15 Q32 9 44 15" stroke="#fff" stroke-opacity=".5" stroke-width="2" fill="none"/><circle cx="33" cy="7" r="5" fill="'+wrap+'"/>'}
  else if(av.style===1){s+='<path d="M18 27 Q19 11 32 11 Q45 11 46 27 Q39 18 32 18 Q25 18 18 27Z" fill="'+dark+'"/>'}
  else{s+='<path d="M19 26 Q22 15 32 15 Q42 15 45 26 Q38 20 32 20 Q26 20 19 26Z" fill="'+dark+'"/>'}
  s+='<circle cx="26" cy="31" r="'+eye+'" fill="#fff"/><circle cx="38" cy="31" r="'+eye+'" fill="#fff"/><circle cx="26.4" cy="31.2" r="1.1" fill="'+dark+'"/><circle cx="38.4" cy="31.2" r="1.1" fill="'+dark+'"/>';
  s+='<path d="M27 38 Q32 42.5 37 38" stroke="'+dark+'" stroke-width="1.8" fill="none" stroke-linecap="round"/>';
  if(av.acc===1)s+='<circle cx="26" cy="31" r="4.6" fill="none" stroke="#222" stroke-width="1.3"/><circle cx="38" cy="31" r="4.6" fill="none" stroke="#222" stroke-width="1.3"/><path d="M30.6 31 h2.8" stroke="#222" stroke-width="1.3"/>';
  if(av.acc===2)s+='<circle cx="19" cy="37" r="2.2" fill="#ffd25a"/><circle cx="45" cy="37" r="2.2" fill="#ffd25a"/>';
  if(av.acc===3)s+='<path d="M17 22 Q32 5 47 22Z" fill="#2e86ab"/><rect x="13" y="21" width="24" height="4" rx="2" fill="#1d5f7d"/>';
  if(av.acc===4)s+='<path d="M23 47 Q32 57 41 47" stroke="#ffd25a" stroke-width="2.4" fill="none"/><circle cx="32" cy="54" r="2.2" fill="#ffd25a"/>';
  if(av.acc===5)s+='<path d="M19 13 L23 3 L28 10 L32 1 L36 10 L41 3 L45 13Z" fill="#ffd25a" stroke="#b8860b" stroke-width="1"/>';
  return s+'</svg>';
}
function avBox(av,lvl,cls){var d=el('div','av '+(lvl>=6?'lv3':lvl>=3?'lv2':'')+(cls?' '+cls:''));d.innerHTML=avatarHTML(av);return d}

/* ================= sons ================= */
var AC=null,muted=false;
try{muted=localStorage.getItem('palabre_mute')==='1'}catch(e){}
function ac(){
  if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}
  if(AC&&AC.state==='suspended'){try{AC.resume()}catch(e){}}
  return AC;
}
document.addEventListener('pointerdown',function(){ac()});
function tone(f,t0,dur,type,vol,f2){
  var a=AC;if(!a||muted||a.state!=='running')return;
  var o=a.createOscillator(),g=a.createGain(),t=a.currentTime+t0;
  o.type=type;o.frequency.setValueAtTime(f,t);
  if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+dur+.03);
}
function drum(t0,low){tone(low?110:180,t0,.4,'sine',.55,low?42:60)}
var SND={
  night:function(){drum(0,1);drum(.55,1);drum(1.1,1)},
  day:function(){drum(0);drum(.22);drum(.44);drum(.66);tone(660,.7,.25,'triangle',.12)},
  vote:function(){drum(0);drum(.3);drum(.6,1)},
  result:function(){tone(196,0,1.8,'sine',.35);tone(294,0,1.6,'triangle',.14);tone(392,0,1.2,'sine',.08)},
  coin:function(){tone(1200,0,.08,'triangle',.1);tone(1600,.08,.12,'triangle',.1)},
  event:function(){tone(440,0,.15,'triangle',.15);tone(554,.15,.15,'triangle',.15);tone(660,.3,.3,'triangle',.15)},
  win:function(){[523,659,784,1047].forEach(function(f,i){tone(f,i*.14,.5,'triangle',.2)})},
  lose:function(){tone(220,0,.9,'sawtooth',.12,90)},
  pop:function(){tone(520,0,.09,'sine',.12,760)},
  ding:function(){tone(880,0,.2,'sine',.15);tone(1320,.15,.3,'sine',.12)},
  tick:function(){tone(900,0,.05,'square',.05)}
};
function snd(n){if(AC&&!muted&&SND[n])SND[n]()}
function muteUI(){$('mute').textContent=muted?'🔇':'🔊'}
muteUI();
$('mute').onclick=function(){muted=!muted;muteUI();try{localStorage.setItem('palabre_mute',muted?'1':'0')}catch(e){};ac();if(!muted)snd('pop')};

/* ================= réseau ================= */
var ws=null,connected=false,retry=0,wantClose=false;
var token=null,myPub=null,hub=null,state=null,offset=0,tab='place';
var pendingJoin=null;
try{token=localStorage.getItem('palabre_token')}catch(e){}
try{var qs=new URLSearchParams(location.search).get('salon');if(qs)pendingJoin=qs.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,8)}catch(e){}
function send(o){if(ws&&ws.readyState===1)ws.send(JSON.stringify(o))}
function friendPubs(){return P.friends.map(function(f){return f.pub})}
function sendFriends(){send({t:'friends',list:friendPubs()})}
function setToken(t){token=t;try{if(t)localStorage.setItem('palabre_token',t);else localStorage.removeItem('palabre_token')}catch(e){}}
function connect(){
  var proto=location.protocol==='https:'?'wss://':'ws://';
  ws=new WebSocket(proto+location.host);
  ws.onopen=function(){
    retry=0;
    send({t:'hello',sid:P.sid,name:P.name,av:P.av,lvl:myLvl(),friends:friendPubs(),token:token||undefined});
  };
  ws.onmessage=function(ev){
    var m;try{m=JSON.parse(ev.data)}catch(e){return}
    onMsg(m);
  };
  ws.onclose=function(){
    connected=false;
    if(wantClose)return;
    $('bootMsg').textContent='Connexion perdue, reconnexion...';
    render();
    retry++;setTimeout(connect,Math.min(5000,500*retry));
  };
}
function onMsg(m){
  if(m.t==='welcome'){
    connected=true;myPub=m.pub;
    if(m.token)setToken(m.token);
    if(!m.token&&!m.code&&pendingJoin){send({t:'join',code:pendingJoin});pendingJoin=null}
    render();
  }
  else if(m.t==='nosession'){setToken(null);state=null}
  else if(m.t==='hub'){hub=m;connected=true;if(!state)render()}
  else if(m.t==='state'){
    offset=m.now-Date.now();
    state=m;render();
  }
  else if(m.t==='left'||m.t==='closed'){setToken(null);state=null;resetRoomFx();render()}
  else if(m.t==='notice'){toast(m.text)}
  else if(m.t==='fx'){onFx(m)}
  else if(m.t==='friendreq'){onFriendReq(m)}
  else if(m.t==='invite'){onInvite(m)}
}

/* ================= toasts ================= */
function toast(text,actions){
  var t=el('div','toast');t.appendChild(el('div',null,text));
  if(actions&&actions.length){
    var r=el('div','row');
    actions.forEach(function(a){var b=el('button',a.pri?'pri':'',a.label);b.onclick=function(){a.fn();if(t.parentNode)t.parentNode.removeChild(t)};r.appendChild(b)});
    t.appendChild(r);
  }
  $('toasts').appendChild(t);
  setTimeout(function(){if(t.parentNode)t.parentNode.removeChild(t)},actions&&actions.length?15000:4500);
}

/* ================= scène ================= */
var cotStarted=false,lastKey=null,tallyKey=null,endKey=null,lastN=0,curRoom=null,bubbles={};
function banner(t,s){var b=$('banner');$('banT').textContent=t;$('banS').textContent=s||'';b.classList.remove('show');void b.offsetWidth;b.classList.add('show')}
function setScene(s){
  var p='day';
  if(s&&s.phase==='night')p='night';else if(s&&s.phase==='vote')p='vote';
  $('scene').setAttribute('data-p',p);
  var c=$('coins'),sc=$('scene');
  if(s&&s.phase==='cotisation'){
    if(!cotStarted){cotStarted=true;sc.classList.remove('cot');c.style.transform='scaleY(0.02)';void c.getBoundingClientRect();sc.classList.add('cot');c.style.transform='scaleY(1)'}
    return;
  }
  cotStarted=false;sc.classList.remove('cot');
  var f=s&&s.phase!=='lobby'&&s.caisse!=null?Math.max(.02,Math.min(1,s.caisse/30000)):1;
  c.style.transform='scaleY('+f+')';
}
function resetRoomFx(){lastKey=null;tallyKey=null;endKey=null;lastN=0;curRoom=null;bubbles={};cotStarted=false;replyUntil=0}
var EVT={registre:['📜','Le registre disparu'],rumeur:['🗣️','La rumeur du marché'],temoin:['👁️','Le témoin surprise'],soupcon:['🔦','Le soupçon collectif']};
function phaseFx(s){
  var key=s.phase+':'+s.round+':'+(s.event?s.event.k:'');
  if(key===lastKey)return;
  lastKey=key;
  if(s.phase==='lobby')return;
  if(s.phase==='cotisation'){banner('La cotisation','Chacun verse sa part dans la caisse');snd('coin');setTimeout(function(){snd('coin')},700);setTimeout(function(){snd('coin')},1400);cotisationFx(s)}
  else if(s.phase==='night'){banner('Nuit '+s.round,'Le village s\'endort.');snd('night')}
  else if(s.phase==='day'){
    if(s.event){var e=EVT[s.event.k];banner(e[0]+' '+e[1],s.event.text);snd('event')}
    else{banner('Jour '+s.round,'La palabre commence');snd('day')}
  }
  else if(s.phase==='vote'){banner('Le vote','Qui est le voleur ?');snd('vote')}
  else if(s.phase==='result'){
    var l=s.last,d=l&&l.counts?l.counts.length*500+500:600;
    setTimeout(function(){if(state&&state.phase==='result'){banner(l&&l.out?l.out.name+' est éliminé':'Personne n\'est éliminé',l&&l.out?'C\'était : '+l.out.role:'');snd('result')}},Math.min(d,4000));
  }
  else if(s.phase==='end'&&s.over){
    var thief=s.me.role==='Voleur';
    var won=thief?s.over.winner==='voleur':s.over.winner==='village';
    banner(won?'Victoire !':'Défaite','Le voleur était '+s.over.thief);snd(won?'win':'lose');
  }
}
function cotisationFx(s){
  setTimeout(function(){
    var cards=document.querySelectorAll('#players .pl');
    for(var i=0;i<cards.length;i++){(function(c,i){setTimeout(function(){floatOn(c,'+'+fmt(s.contrib),'coin')},i*250)})(cards[i],i)}
  },100);
}

/* ================= réactions et gestes ================= */
var EMO=['😂','🤣','👀','🤔','😱','😡','🤝','👏','❤️','🤫','🔥','🤥','🕵️','💀'];
var EMON=['Rire','Mort de rire','Je te surveille','Je réfléchis','Surprise','Colère','Accord','Applaudissements','Soutien','Silence','Ça devient intéressant','Tu mens !','Je mène mon enquête','Tu es suspect !'];
var GEST=[['salue','👋','Saluer'],['applaudit','👏','Applaudir'],['rit','😆','Rire'],['mefiance','🤨','Méfiance'],['cache','🙈','Se cacher'],['pleure','😭','Pleurer'],['celebre','🎉','Célébrer'],['etonne','😮','Étonnement']];
var GLYPH={salue:'👋',applaudit:'👏',rit:'😆',mefiance:'🤨',pointe:'👉',cache:'🙈',pleure:'😭',celebre:'🎉',etonne:'😮'};
var lastFxSend=0;
(function buildBars(){
  var rb=$('reactBar');
  EMO.forEach(function(e,i){var b=el('button',null,e);b.type='button';b.setAttribute('aria-label',EMON[i]);b.title=EMON[i];b.onclick=function(){var n=Date.now();if(n-lastFxSend<400)return;lastFxSend=n;send({t:'react',e:i})};rb.appendChild(b)});
  var gb=$('gestBar');
  GEST.forEach(function(g){var b=el('button',null,g[1]+' '+g[2]);b.type='button';b.onclick=function(){var n=Date.now();if(n-lastFxSend<600)return;lastFxSend=n;send({t:'gesture',g:g[0]})};gb.appendChild(b)});
})();
function cardOf(id){return document.querySelector('#s-room [data-id="'+id+'"]')}
function floatOn(card,glyph,cls){
  if(!card)return;
  var f=el('div','fl'+(cls?' '+cls:''),glyph);card.appendChild(f);
  setTimeout(function(){if(f.parentNode)f.parentNode.removeChild(f)},1800);
}
var replyUntil=0;
function playerById(id){if(!state)return null;for(var i=0;i<state.players.length;i++)if(state.players[i].id===id)return state.players[i];return null}
function onFx(m){
  if(!state)return;
  var who=playerById(m.from);
  if(who&&isBlocked(who.pub))return;
  var card=cardOf(m.from);
  if(m.k==='emoji'){floatOn(card,EMO[m.e]||'💬');if(m.from!==state.me.id)snd('pop')}
  else if(m.k==='gesture'){
    var cls='g-'+m.g;
    if(m.g==='pointe'){
      var tc=cardOf(m.target);
      floatOn(card,'👉');
      if(tc){tc.classList.add('accused');setTimeout(function(){tc.classList.remove('accused')},900)}
      if(m.target===state.me.id&&m.from!==state.me.id){replyUntil=Date.now()+14000;renderReply()}
      snd('pop');
    }else{
      floatOn(card,GLYPH[m.g]||'');
      if(card){card.classList.add(cls);setTimeout(function(){card.classList.remove(cls)},1100)}
    }
  }
}
function renderReply(){
  var box=$('reply');
  if(!state||Date.now()>replyUntil||!state.me.alive){show(box,false);return}
  box.innerHTML='';
  box.appendChild(el('h2',null,'On t\'accuse ! Réponds :'));
  var r=el('div','row');
  [['Vous faites erreur !','chat'],['Je demande la parole.','chat']].forEach(function(x){var b=el('button',null,x[0]);b.onclick=function(){send({t:'chat',text:x[0]})};r.appendChild(b)});
  [[11,'🤥 Tu mens !'],[5,'😡 Colère']].forEach(function(x){var b=el('button',null,x[1]);b.onclick=function(){send({t:'react',e:x[0]})};r.appendChild(b)});
  var g=el('button',null,'😭 Faire semblant de pleurer');g.onclick=function(){send({t:'gesture',g:'pleure'})};r.appendChild(g);
  box.appendChild(r);
  show(box,true);
  setTimeout(function(){if(Date.now()>=replyUntil)show(box,false)},replyUntil-Date.now()+50);
}

/* ================= profil : amis, demandes, invitations ================= */
function addFriend(pub,name){
  if(!pub||!P||pub===myPub)return;
  if(!friendOf(pub)){P.friends.push({pub:pub,name:name||'Ami',ok:false})}
  save();sendFriends();send({t:'friendreq',pub:pub});
  render();
}
function removeFriend(pub){P.friends=P.friends.filter(function(f){return f.pub!==pub});save();sendFriends();render()}
function onFriendReq(m){
  if(!P||isBlocked(m.pub))return;
  var f=friendOf(m.pub);
  if(f){f.ok=true;f.name=m.name;save();snd('ding');toast(m.name+' est maintenant ton ami.');render();return}
  for(var i=0;i<P.reqs.length;i++)if(P.reqs[i].pub===m.pub)return;
  P.reqs.push({pub:m.pub,name:m.name,av:m.av});save();snd('ding');
  toast(m.name+' veut t\'ajouter en ami.',[{label:'Accepter',pri:true,fn:function(){acceptReq(m.pub)}},{label:'Refuser',fn:function(){declineReq(m.pub)}}]);
  render();
}
function acceptReq(pub){
  var r=null;P.reqs.forEach(function(x){if(x.pub===pub)r=x});
  if(!r)return;
  P.reqs=P.reqs.filter(function(x){return x.pub!==pub});
  P.friends.push({pub:pub,name:r.name,ok:true});save();sendFriends();send({t:'friendreq',pub:pub});render();
}
function declineReq(pub){P.reqs=P.reqs.filter(function(x){return x.pub!==pub});save();render()}
function onInvite(m){
  if(state)return;
  snd('ding');
  toast(m.from+' t\'invite à jouer.',[{label:'Rejoindre',pri:true,fn:function(){send({t:'join',code:m.code})}},{label:'Plus tard',fn:function(){}}]);
}
function toggleBlock(pub,name){
  var i=P.blocked.indexOf(pub);
  if(i>=0){P.blocked.splice(i,1);toast(name+' est débloqué.')}
  else{P.blocked.push(pub);toast(name+' est bloqué : tu ne verras plus ses messages ni ses réactions.')}
  save();render();
}

/* ================= fiche joueur (menu) ================= */
function openSheet(pl){
  var box=$('sheetBox');box.innerHTML='';
  var head=el('div','listrow');
  head.appendChild(avBox(pl.av,pl.lvl||1));
  var inf=el('div','info');inf.appendChild(el('b',null,pl.name));inf.appendChild(el('small',null,'Niveau '+(pl.lvl||1)+(pl.bot?' · joueur simulé (bot)':'')));
  head.appendChild(inf);box.appendChild(head);
  var r=el('div','row');r.style.marginTop='10px';
  var close=function(){show('sheet',false)};
  if(state&&pl.id&&state.me.alive&&pl.id!==state.me.id&&(state.phase==='day'||state.phase==='vote')){
    var t=playerById(pl.id);
    if(t&&t.alive){var b0=el('button','danger','👉 Pointer du doigt');b0.onclick=function(){send({t:'gesture',g:'pointe',target:pl.id});close()};r.appendChild(b0)}
  }
  if(pl.pub&&!pl.bot&&pl.pub!==myPub){
    var fr=friendOf(pl.pub);
    if(!fr){var b1=el('button',null,'➕ Ajouter en ami');b1.onclick=function(){addFriend(pl.pub,pl.name);toast('Demande envoyée à '+pl.name+'.');close()};r.appendChild(b1)}
    else r.appendChild(el('span','note',fr.ok?'Déjà ton ami.':'Demande envoyée.'));
    var b2=el('button',null,'🚩 Signaler');b2.onclick=function(){send(state?{t:'report',pub:pl.pub}:{t:'hubreport',pub:pl.pub});close()};r.appendChild(b2);
    var b3=el('button',null,isBlocked(pl.pub)?'Débloquer':'🚫 Bloquer');b3.onclick=function(){toggleBlock(pl.pub,pl.name);close()};r.appendChild(b3);
  }
  var b4=el('button',null,'Fermer');b4.onclick=close;r.appendChild(b4);
  box.appendChild(r);
  show('sheet',true);
}
$('sheet').onclick=function(e){if(e.target===$('sheet'))show('sheet',false)};

/* ================= créateur de personnage ================= */
function buildCreator(container,av,lvl,onChange){
  container.innerHTML='';
  var wrap=el('div','creator');
  var prev=el('div','prev');prev.innerHTML=avatarHTML(av);wrap.appendChild(prev);
  var opts=el('div','opts');wrap.appendChild(opts);
  function upd(){prev.innerHTML=avatarHTML(av);if(onChange)onChange(av);draw()}
  function draw(){
    opts.innerHTML='';
    function row(label,n,key,names,colors,minLvl){
      var r=el('div','opt');r.appendChild(el('label',null,label));
      for(var i=0;i<n;i++)(function(i){
        var b;
        if(colors){b=el('button','swatch'+(av[key]===i?' on':''));b.style.background=colors[i];b.setAttribute('aria-label',label+' '+(i+1))}
        else{b=el('button',av[key]===i?'on':'',names[i]+(minLvl&&minLvl[i]>lvl?' 🔒'+minLvl[i]:''))}
        if(minLvl&&minLvl[i]>lvl)b.disabled=true;
        b.type='button';
        b.onclick=function(){av[key]=i;upd()};r.appendChild(b);
      })(i);
      opts.appendChild(r);
    }
    row('Peau',5,'skin',null,SKIN);
    row('Coiffure',3,'style',STYLE_N);
    row('Couleur',8,'wrap',null,WRAP);
    row('Vêtement',8,'cloth',null,CLOTH);
    row('Yeux',2,'eye',['Ronds','Grands']);
    row('Accessoire',6,'acc',ACC_N,null,ACC_LVL);
    var rnd=el('button',null,'🎲 Au hasard');rnd.type='button';rnd.style.marginTop='6px';rnd.onclick=function(){var a=randAv();a.acc=0;for(var k in a)av[k]=a[k];upd()};opts.appendChild(rnd);
  }
  draw();container.appendChild(wrap);
}

/* ================= onboarding ================= */
var obAv=randAv();
buildCreator($('creatorOnb'),obAv,1,null);
$('obGo').onclick=function(){
  ac();
  var n=$('obName').value.replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,16);
  if(!n){$('obErr').textContent='Choisis un pseudo (lettres et chiffres).';return}
  P={sid:newSid(),name:n,av:obAv,xp:0,games:0,wins:0,roles:{},awards:{},history:[],met:[],friends:[],blocked:[],reqs:[],seen:false};
  save();startNet();
};
$('obName').addEventListener('keydown',function(e){if(e.key==='Enter')$('obGo').click()});

/* ================= panneau profil ================= */
$('meBtn').onclick=function(){openProfile()};
function openProfile(){
  var box=$('profileBox');box.innerHTML='';
  var lv=myLvl(),cur=xpAt(lv),nxt=xpAt(lv+1);
  var h=el('div','row');h.style.justifyContent='space-between';h.appendChild(el('h2',null,'Mon profil'));
  var x=el('button',null,'Fermer');x.onclick=function(){show('profile',false)};h.appendChild(x);box.appendChild(h);
  var nameRow=el('div','row');
  var inp=el('input');inp.value=P.name;inp.maxLength=16;inp.setAttribute('aria-label','Pseudo');inp.style.flex='1 1 160px';
  nameRow.appendChild(inp);box.appendChild(nameRow);
  var cr=el('div');cr.style.marginTop='10px';box.appendChild(cr);
  var av=JSON.parse(JSON.stringify(P.av));
  buildCreator(cr,av,lv,null);
  var sv=el('button','pri','Enregistrer mon personnage');sv.style.marginTop='10px';
  sv.onclick=function(){
    var n=inp.value.replace(/[^\p{L}\p{N} _.-]/gu,'').trim().slice(0,16);
    if(n)P.name=n;P.av=av;save();
    if(!state)send({t:'profile',name:P.name,av:P.av,lvl:lv});
    toast(state?'Enregistré. Les changements seront visibles à la prochaine partie.':'Personnage enregistré.');
    show('profile',false);render();
  };
  box.appendChild(sv);
  box.appendChild(el('h3',null,'Niveau '+lv));
  var xb=el('div','xpbar');var xi=el('i');xi.style.width=Math.min(100,Math.round(100*(P.xp-cur)/Math.max(1,nxt-cur)))+'%';xb.appendChild(xi);box.appendChild(xb);
  box.appendChild(el('p','note',(P.xp-cur)+' / '+(nxt-cur)+' points avant le niveau '+(lv+1)+'. Ton niveau est stocké sur cet appareil : il sert à t\'amuser, pas à comparer sérieusement.'));
  var rl=Object.keys(P.roles).sort(function(a,b){return P.roles[b]-P.roles[a]})[0];
  var st=el('div','stats');
  [['Parties',P.games],['Victoires',P.wins],['% de victoires',P.games?Math.round(100*P.wins/P.games)+' %':'-'],['Rôle le plus joué',rl||'-']].forEach(function(a){var d=el('div');d.appendChild(el('b',null,String(a[1])));d.appendChild(el('small',null,a[0]));st.appendChild(d)});
  box.appendChild(st);
  box.appendChild(el('h3',null,'Distinctions obtenues'));
  var ak=Object.keys(P.awards);
  box.appendChild(el('p','note',ak.length?ak.map(function(k){return '🏆 '+k+' ×'+P.awards[k]}).join('  ·  '):'Aucune pour l\'instant.'));
  box.appendChild(el('h3',null,'Dernières parties'));
  if(!P.history.length)box.appendChild(el('p','note','Aucune partie jouée.'));
  P.history.slice(0,8).forEach(function(g){box.appendChild(el('div','note',(g.won?'✅ ':'❌ ')+g.role+' · '+g.rounds+' jour(s) · avec '+g.with.slice(0,4).join(', ')+(g.awards.length?' · 🏆 '+g.awards.join(', '):'')))});
  box.appendChild(el('h3',null,'Joueurs bloqués'));
  if(!P.blocked.length)box.appendChild(el('p','note','Personne.'));
  P.blocked.forEach(function(pub){var m=null;P.met.forEach(function(x){if(x.pub===pub)m=x});var r=el('div','row');r.appendChild(el('span',null,m?m.name:pub.slice(0,6)));var b=el('button',null,'Débloquer');b.onclick=function(){toggleBlock(pub,m?m.name:'Joueur');openProfile()};r.appendChild(b);box.appendChild(r)});
  box.appendChild(el('p','note','Données stockées uniquement sur cet appareil (profil, amis, historique). Si tu changes de téléphone ou effaces les données du navigateur, elles sont perdues.'));
  show('profile',true);
}
$('profile').onclick=function(e){if(e.target===$('profile'))show('profile',false)};

/* ================= mise à jour du profil en fin de partie ================= */
function recordEnd(s){
  var key=s.room+':'+s.over.at;
  if(key===endKey)return;
  endKey=key;
  var me=s.me,thief=me.role==='Voleur';
  var won=thief?s.over.winner==='voleur':s.over.winner==='village';
  var mine=(s.over.awards||[]).filter(function(a){return a.id===me.id}).map(function(a){return a.title});
  var before=myLvl();
  P.games++;if(won)P.wins++;
  P.roles[me.role]=(P.roles[me.role]||0)+1;
  mine.forEach(function(t){P.awards[t]=(P.awards[t]||0)+1});
  P.xp+=25+(won?35:0)+10*mine.length;
  var withN=[];
  s.players.forEach(function(p){
    if(p.id===me.id||p.bot)return;
    withN.push(p.name);
    if(p.pub){var f=false;P.met.forEach(function(m){if(m.pub===p.pub){f=true;m.name=p.name}});if(!f)P.met.unshift({pub:p.pub,name:p.name,av:p.av});}
  });
  P.met=P.met.slice(0,60);
  P.history.unshift({t:Date.now(),role:me.role,won:won,rounds:s.over.rounds,with:withN,awards:mine});
  P.history=P.history.slice(0,30);
  save();
  if(myLvl()>before)setTimeout(function(){toast('Niveau '+myLvl()+' atteint ! Nouveaux accessoires dans le profil.');snd('win')},2500);
}

/* ================= rendu principal ================= */
function render(){
  if(!P){show('s-boot',false);show('s-onboard',true);show('s-hub',false);show('s-room',false);show('meBtn',false);return}
  show('s-onboard',false);
  show('meBtn',true);
  var mb=$('meBtn');mb.innerHTML='';mb.appendChild(avBox(P.av,myLvl()));mb.appendChild(document.createTextNode('Niv. '+myLvl()+' · '+P.name));
  var inRoom=!!state;
  show('s-boot',!connected&&!inRoom);
  show('s-hub',connected&&!inRoom&&!!hub);
  show('s-room',inRoom);
  $('tag').textContent=inRoom?(state.label+(state.priv?' · code '+state.code:'')):'Le Carrefour';
  if(!inRoom){setScene(null);if(connected&&hub)renderHub();return}
  trackChat(state);
  setScene(state);
  phaseFx(state);
  renderRoom(state);
  fixBubbles();
}

/* ---------- Carrefour ---------- */
function setTab(t){
  tab=t;
  ['place','maquis','salle','marche','amis'].forEach(function(n){show('tab-'+n,n===t)});
  var bs=document.querySelectorAll('#nav button');
  for(var i=0;i<bs.length;i++)bs[i].classList.toggle('on',bs[i].getAttribute('data-tab')===t);
  if(hub)renderHub();
}
(function(){
  var bs=document.querySelectorAll('#nav button,.go-tab');
  for(var i=0;i<bs.length;i++)bs[i].addEventListener('click',function(){setTab(this.getAttribute('data-tab'))});
  var sel=$('minSel');[5,6,7,8].forEach(function(n){var o=el('option',null,String(n));o.value=n;sel.appendChild(o)});
  $('quickBtn').onclick=function(){ac();send({t:'quick'})};
  $('mkPub').onclick=function(){send({t:'create',priv:false,min:+$('minSel').value})};
  $('mkPriv').onclick=function(){send({t:'create',priv:true,min:+$('minSel').value})};
  $('joinCode').onclick=function(){var c=$('codeIn').value.trim();if(c)send({t:'join',code:c})};
  $('codeIn').addEventListener('keydown',function(e){if(e.key==='Enter')$('joinCode').click()});
  $('tutoOk').onclick=function(){P.seen=true;save();renderHub()};
  var hq=$('hubQuick');['Salut tout le monde !','Qui veut jouer ?','Je lance un salon !','Quelle ambiance ici 🔥'].forEach(function(t){var b=el('button',null,t);b.type='button';b.onclick=function(){send({t:'hubchat',text:t})};hq.appendChild(b)});
  $('hubForm').addEventListener('submit',function(e){e.preventDefault();var t=$('hubIn').value.trim();if(!t)return;send({t:'hubchat',text:t});$('hubIn').value=''});
})();
var hubSeen=0,hubBlockSig='';
function renderHub(){
  if(!hub)return;
  show('tuto',tab==='place'&&!P.seen);
  show('reqDot',P.reqs.length>0);
  $('onlineInfo').textContent=hub.online+' joueur'+(hub.online>1?'s':'')+' connecté'+(hub.online>1?'s':'')+' au Carrefour.';
  var hl=$('hereList');hl.innerHTML='';
  hub.here.forEach(function(p){
    if(isBlocked(p.pub))return;
    var d=el('div','pl'+(p.pub===myPub?' me':''));
    d.appendChild(avBox(p.av,p.lvl));
    d.appendChild(el('div','nm',p.name+(p.pub===myPub?' (toi)':'')));
    d.appendChild(el('span','tag','Niv. '+p.lvl));
    d.onclick=function(){if(p.pub!==myPub)openSheet({pub:p.pub,name:p.name,av:p.av,lvl:p.lvl})};
    hl.appendChild(d);
  });
  // maquis
  var last=hub.chat.length?hub.chat[hub.chat.length-1].n:0,sig=P.blocked.join(',');
  if(last!==hubSeen||sig!==hubBlockSig){
    hubSeen=last;hubBlockSig=sig;
    var cb=$('hubChat');cb.innerHTML='';
    hub.chat.forEach(function(m){
      if(isBlocked(m.pub))return;
      var d=el('div');var n=el('b','who',m.name);n.style.color=m.pub===myPub?'var(--acc)':colorOf(m.pub);
      n.onclick=function(){if(m.pub!==myPub)openSheet({pub:m.pub,name:m.name,av:null,lvl:1})};
      d.appendChild(n);d.appendChild(document.createTextNode(' : '+m.text));cb.appendChild(d);
    });
    cb.scrollTop=cb.scrollHeight;
  }
  $('hubIn').disabled=hub.me.muted;$('hubSend').disabled=hub.me.muted;
  $('hubNote').textContent=hub.me.muted?'Tu as été réduit au silence au maquis pendant quelques minutes (signalements).':'';
  // salons
  var rl=$('roomList');rl.innerHTML='';
  if(!hub.rooms.length)rl.appendChild(el('p','note','Aucun salon public pour le moment. Crée le premier !'));
  hub.rooms.forEach(function(r){
    var row=el('div','listrow');
    var inf=el('div','info');inf.appendChild(el('b',null,r.label));
    var st=r.phase==='lobby'?'En attente · '+r.n+'/'+r.max+(r.countdownEnd?' · départ dans '+Math.max(0,Math.ceil((r.countdownEnd-(Date.now()+offset))/1000))+' s':' · minimum '+r.min):(r.phase==='end'?'Terminée':'En cours · jour '+r.round);
    inf.appendChild(el('small',null,st));row.appendChild(inf);
    if(r.phase==='lobby'&&r.n<r.max){var b=el('button','pri','Rejoindre');b.onclick=function(){send({t:'join',code:r.code})};row.appendChild(b)}
    else row.appendChild(el('span','pill live',r.phase==='end'?'terminée':'en cours'));
    rl.appendChild(row);
  });
  // marché : déblocages
  var ul=$('unlocks');ul.innerHTML='';
  for(var i=0;i<6;i++){(function(i){var d=el('div',myLvl()>=ACC_LVL[i]?'':'lock');var a=el('div','av');var av=JSON.parse(JSON.stringify(P.av));av.acc=i;a.innerHTML=avatarHTML(av);d.appendChild(a);d.appendChild(el('div',null,ACC_N[i]));d.appendChild(el('small','note','Niveau '+ACC_LVL[i]));ul.appendChild(d)})(i)}
  // amis
  var rq=$('reqList');rq.innerHTML='';
  show('reqCard',P.reqs.length>0);
  P.reqs.forEach(function(r){
    var row=el('div','listrow');row.appendChild(avBox(r.av,1));
    var inf=el('div','info');inf.appendChild(el('b',null,r.name));inf.appendChild(el('small',null,'veut t\'ajouter en ami'));row.appendChild(inf);
    var a=el('button','pri','Accepter');a.onclick=function(){acceptReq(r.pub)};row.appendChild(a);
    var d=el('button',null,'Refuser');d.onclick=function(){declineReq(r.pub)};row.appendChild(d);
    rq.appendChild(row);
  });
  var pres={};hub.friends.forEach(function(f){pres[f.pub]=f});
  var fl=$('friendList');fl.innerHTML='';
  if(!P.friends.length)fl.appendChild(el('p','note','Pas encore d\'amis. Touche un joueur dans le maquis, le salon ou après une partie pour l\'ajouter.'));
  P.friends.forEach(function(f){
    var p=pres[f.pub],row=el('div','listrow');
    row.appendChild(avBox(p&&p.av,p?p.lvl:1));
    var inf=el('div','info');inf.appendChild(el('b',null,f.name));
    var s=!f.ok?'demande envoyée (en attente)':(p&&p.online?(p.where?(p.where.joinable?'dans un salon en attente':'en partie'):'au Carrefour'):'hors ligne');
    inf.appendChild(el('small',null,s));row.appendChild(inf);
    if(p&&p.online&&p.where&&p.where.joinable){var j=el('button','pri','Rejoindre');j.onclick=function(){send({t:'joinfriend',pub:f.pub})};row.appendChild(j)}
    var rm=el('button',null,'✕');rm.setAttribute('aria-label','Retirer cet ami');rm.onclick=function(){removeFriend(f.pub)};row.appendChild(rm);
    fl.appendChild(row);
  });
  var ml=$('metList');ml.innerHTML='';
  var met=P.met.filter(function(m){return !friendOf(m.pub)&&!isBlocked(m.pub)}).slice(0,12);
  if(!met.length)ml.appendChild(el('p','note','Personne pour le moment : joue une partie avec d\'autres joueurs.'));
  met.forEach(function(m){var row=el('div','listrow');row.appendChild(avBox(m.av,1));var inf=el('div','info');inf.appendChild(el('b',null,m.name));row.appendChild(inf);var b=el('button',null,'➕ Ajouter');b.onclick=function(){addFriend(m.pub,m.name)};row.appendChild(b);ml.appendChild(row)});
}

/* ---------- Salon et partie ---------- */
var DESC={
'Voleur':'Chaque nuit, la caisse perd 6 000 F. Si elle est vide ou s\'il reste 3 joueurs, tu gagnes. Si le village te démasque par son vote, tu perds. Le jour, tu peux te faire passer pour le Sage et accuser quelqu\'un.',
'Sage':'Chaque nuit tu vérifies un joueur et tu sais s\'il est le voleur. Tu peux révéler ton résultat pendant la palabre, mais le voleur peut aussi se faire passer pour toi.',
'Griot':'Chaque nuit tu apprends que deux joueurs ne sont pas le voleur. Tu peux partager l\'indice, mais tu te dévoiles.',
'Commère':'Chaque nuit tu entends une rumeur qui est vraie une fois sur deux. Tu peux la répandre anonymement.',
'Villageois':'Pas de pouvoir : ta parole, ton flair et ton vote. Démasque le voleur avant que la caisse soit vide.'
};
var ICON={'Voleur':'🕶️','Sage':'🔮','Griot':'🪘','Commère':'🗣️','Villageois':'🌾'};
var LOBBYQ=['On commence quand ?','Je vous observe.','Cette partie sera historique !','Je ne fais confiance à personne.','Que le meilleur gagne !','Vous allez voir !'];
var GAMEQ=['Je suis innocent !','Ce n\'est pas moi.','Qui a vu quelque chose ?','On vote pour qui ?','Vous faites erreur !','Je demande la parole.'];
var ENDQ=['Bien joué !','Je me suis bien fait avoir 😅','Revanche ?','GG à tous !'];
var coolUntil=0;
function sayQuick(t){var n=Date.now();if(n<coolUntil)return;coolUntil=n+900;send({t:'chat',text:t})}
var quickSig='';
function renderQuick(s,on){
  var q=$('quick');
  var set=s.phase==='lobby'||s.phase==='cotisation'?LOBBYQ:(s.phase==='end'?ENDQ:GAMEQ);
  var sig=(on?1:0)+':'+(s.phase==='lobby'||s.phase==='cotisation'?'l':s.phase==='end'?'e':'g');
  if(sig===quickSig)return;
  quickSig=sig;q.innerHTML='';
  if(!on)return;
  set.forEach(function(t){var b=el('button',null,t);b.type='button';b.onclick=function(){sayQuick(t)};q.appendChild(b)});
}
function trackChat(s){
  if(curRoom!==s.room){curRoom=s.room;lastN=0;bubbles={}}
  var first=lastN===0,max=lastN;
  s.chat.forEach(function(m){
    if(m.n>lastN&&!first&&m.from&&m.k!=='sys'&&m.k!=='rumor'&&!isBlocked(m.pub)){
      bubbles[m.from]={text:m.text,until:Date.now()+6500};
      if(m.from!==s.me.id)snd('pop');
    }
    if(m.n>max)max=m.n;
  });
  lastN=max||1;
}
function fixBubbles(){
  var list=document.querySelectorAll('.bub.on'),w=document.documentElement.clientWidth;
  for(var i=0;i<list.length;i++){var b=list[i];b.style.marginLeft='0px';var r=b.getBoundingClientRect();var sh=0;if(r.left<6)sh=6-r.left;else if(r.right>w-6)sh=w-6-r.right;if(sh)b.style.marginLeft=sh+'px'}
}
function expireBubbles(){
  var now=Date.now(),list=document.querySelectorAll('.bub.on');
  for(var i=0;i<list.length;i++){if(+list[i].getAttribute('data-until')<now)list[i].classList.remove('on')}
}
function playerCard(p,s,pick){
  var d=el('div','pl'+(p.alive?'':' dead')+(p.id===s.me.id?' me':'')+(p.spot?' spot':''));
  d.setAttribute('data-id',p.id);
  var b=el('div','bub');d.appendChild(b);
  var bb=bubbles[p.id];
  if(bb&&bb.until>Date.now()){b.textContent=bb.text;b.className='bub on';b.setAttribute('data-until',bb.until)}
  d.appendChild(avBox(p.av,p.lvl));
  d.appendChild(el('span','lv','Niv.'+p.lvl));
  if(s.phase==='lobby'&&p.ready)d.appendChild(el('span','ok','✅'));
  d.appendChild(el('div','nm',p.name+(p.id===s.me.id?' (toi)':'')));
  var tg='';
  if(s.phase==='lobby')tg=!p.online?'déconnecté':(p.ready?'prêt':'');
  else if(!p.alive||s.phase==='end'){tg=p.role?p.role+(p.alive?'':' · éliminé'):''}
  else if(s.phase==='day'&&p.ready){tg='prêt à voter'}
  else if(s.phase==='vote'&&p.voted){tg='a voté'}
  else if(!p.online){tg='déconnecté'}
  else tg='en vie';
  d.appendChild(el('span','tag',tg));
  var canPick=pick&&p.alive&&p.id!==s.me.id;
  d.setAttribute('role','button');d.setAttribute('tabindex','0');
  var act=function(){if(canPick)pick(p);else openSheet(p)};
  if(canPick){d.classList.add('pick');if(s.me.vote===p.id&&s.phase==='vote')d.classList.add('chosen')}
  d.onclick=act;
  d.onkeydown=function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();act()}};
  return d;
}

function renderRoom(s){
  var lobby=s.phase==='lobby';
  show('s-lobby',lobby);
  show('s-game',!lobby);
  var chatOn=s.phase!=='night'&&!s.me.muted;
  show('reactBar',s.phase!=='night');show('gestBar',s.phase!=='night');
  $('chatTitle').textContent=!lobby&&!s.me.alive&&s.phase!=='end'?'Espace des fantômes (réservé aux éliminés)':(s.phase==='end'?'Après-match':(lobby?'Discussion du salon':'Discussion'));
  if(lobby)renderLobby(s);else renderGame(s);
  $('chatIn').disabled=!chatOn;$('chatSend').disabled=!chatOn;
  $('chatNote').textContent=s.me.muted?'Tu as été réduit au silence par les autres joueurs.':(s.phase==='night'?'Silence : le village dort.':'');
  renderQuick(s,chatOn);
  renderChat(s);
  renderReply();
}

function renderLobby(s){
  $('lobbyTitle').textContent=s.label+(s.priv?' (privé)':'');
  var left=Math.max(0,s.min-s.players.length);
  var info=s.players.length+' / '+s.max+' joueurs · minimum '+s.min+'.';
  if(s.priv)info+=' Code du salon : '+s.code+'.';
  if(s.countdownEnd){info='Le village est au complet. Début de la partie dans '+Math.max(0,Math.ceil((s.countdownEnd-(Date.now()+offset))/1000))+' s.'}
  else if(left>0){info+=' Encore '+left+' joueur(s) pour lancer la partie.'}
  $('lobbyInfo').textContent=info;
  var box=$('lobbyList');box.innerHTML='';
  s.players.forEach(function(p){box.appendChild(playerCard(p,s,null))});
  var rb=$('readyBtn');rb.textContent=s.me.ready?'Je ne suis plus prêt':'Je suis prêt';rb.className=s.me.ready?'':'pri';
  show('startBtn',s.host&&s.host===s.me.pub&&s.players.length>=s.min);
  show('bots',s.canBots);
}

function renderGame(s){
  var me=s.me;
  $('gRound').textContent=s.round||'-';
  $('gCaisse').textContent=s.caisse==null?'???':fmt(s.caisse);
  $('gBar').style.width=s.caisse==null?'100%':Math.max(0,Math.min(100,s.caisse/300))+'%';
  $('gBar').style.background=s.caisse!=null&&s.caisse<=12000?'var(--red)':'var(--grn)';
  var rb=$('roleBox');rb.innerHTML='';
  rb.appendChild(el('div','ic',ICON[me.role]||'🎭'));
  var rt=el('div');rt.appendChild(el('div','big','Ton rôle : '+me.role));rt.appendChild(el('div','note',DESC[me.role]||''));rb.appendChild(rt);
  var eb=$('eventBox');
  if(s.event){eb.innerHTML='';var ev=EVT[s.event.k];eb.appendChild(el('b',null,ev[0]+' Événement : '+ev[1]));eb.appendChild(el('span',null,s.event.text));show(eb,true)}else show(eb,false);
  var T=$('phaseTitle'),X=$('phaseText'),A=$('actions');A.innerHTML='';
  var others=s.players.filter(function(p){return p.alive&&p.id!==me.id});
  var pick=null;
  if(s.phase==='cotisation'){
    T.textContent='Cotisation';
    X.textContent='Chaque joueur verse '+fmt(s.contrib)+' dans la caisse commune. Total : '+fmt(s.contrib*s.players.length)+'.\nUn voleur se cache parmi vous. La première nuit va tomber.';
  }else if(s.phase==='night'){
    T.textContent='Nuit '+s.round+' : le village dort';
    if(!me.alive){X.textContent='Tu es éliminé. Tu observes en silence.'}
    else if(me.role==='Sage'&&!me.sageChecked){
      X.textContent='Qui veux-tu vérifier cette nuit ? Touche un villageois.';
      pick=function(p){send({t:'sage_check',target:p.id})};
      others.forEach(function(p){var b=el('button',null,p.name);b.onclick=function(){pick(p)};A.appendChild(b)});
    }
    else if(me.role==='Sage'&&me.sageResult){X.textContent=me.sageResult.name+(me.sageResult.thief?' est LE VOLEUR.':' est innocent.')+'\nTu pourras le révéler pendant la palabre, ou le garder secret.'}
    else if(me.role==='Griot'&&me.clue){X.textContent='Les ancêtres te soufflent : le voleur n\'est ni '+me.clue[0]+' ni '+me.clue[1]+'.'}
    else if(me.role==='Commère'&&me.rumor){X.textContent='Tu entends une rumeur : on a vu '+me.rumor.name+' près de la caisse. Elle peut être vraie ou fausse.'}
    else if(me.role==='Voleur'){X.textContent='Tu prends 6 000 F dans la caisse. Reste discret.'}
    else X.textContent='Tu dors. Rien à signaler.';
  }else if(s.phase==='day'){
    T.textContent='Palabre, jour '+s.round;
    X.textContent=me.alive?'Discutez, réagissez, touchez un joueur pour le pointer du doigt. Quand tout le monde est prêt (ou quand le tambour s\'arrête), le vote commence.':'Tu es éliminé : tu peux parler avec les autres éliminés et réagir.';
    if(me.alive){
      var u=me.used||{};
      var rb2=el('button',me.ready?'pri':'',me.ready?'Je ne suis plus prêt':'Je suis prêt à voter');rb2.onclick=function(){send({t:'ready'})};A.appendChild(rb2);
      if(me.role==='Sage'&&me.sageResult&&!u.reveal){var b1=el('button',null,'Révéler mon contrôle');b1.onclick=function(){send({t:'reveal'})};A.appendChild(b1)}
      if(me.role==='Griot'&&me.clue&&!u.clue){var b2=el('button',null,'Partager l\'indice du Griot');b2.onclick=function(){send({t:'clue'})};A.appendChild(b2)}
      if(me.role==='Commère'&&me.rumor&&!u.rumor){var b3=el('button',null,'Répandre la rumeur');b3.onclick=function(){send({t:'rumor'})};A.appendChild(b3)}
      if(me.role==='Voleur'&&!u.fake){
        var b4=el('button','danger','Me faire passer pour le Sage');
        b4.onclick=function(){
          A.innerHTML='';X.textContent='Qui veux-tu faire accuser ?';
          others.forEach(function(p){var b=el('button',null,p.name);b.onclick=function(){send({t:'fake',target:p.id})};A.appendChild(b)});
        };
        A.appendChild(b4);
      }
    }
  }else if(s.phase==='vote'){
    T.textContent='Vote';
    if(!me.alive){X.textContent='Tu es éliminé. Tu regardes le vote.'}
    else{
      var mv=me.vote?playerById(me.vote):null;
      X.textContent=mv?'Tu as voté contre '+mv.name+'. Tu peux changer ton vote.':'Qui désignes-tu comme voleur ? Touche son visage ou son nom.';
      pick=function(p){send({t:'vote',target:p.id})};
      others.forEach(function(p){var b=el('button',me.vote===p.id?'pri':'',p.name);b.onclick=function(){pick(p)};A.appendChild(b)});
    }
  }else if(s.phase==='result'){
    T.textContent='Dépouillement';
    var l=s.last;
    X.textContent=l&&l.out?l.out.name+' est éliminé. C\'était : '+l.out.role+'.\nCe n\'était pas le voleur : la caisse continue de fondre.':'Personne n\'est éliminé.';
  }else if(s.phase==='end'){
    T.textContent='Fin de partie';
    X.textContent='Les rôles sont révélés. Réagis, félicite, plaisante, puis relance une partie.';
  }
  renderTally(s);
  var pb=$('players');pb.innerHTML='';
  s.players.forEach(function(p){pb.appendChild(playerCard(p,s,pick))});
  renderEnd(s);
  tick();
}

function renderTally(s){
  var box=$('tally');
  if(s.phase!=='result'||!s.last||!s.last.counts){show(box,false);tallyKey=null;return}
  var key=s.room+':'+s.round;
  if(key===tallyKey){show(box,true);return}
  tallyKey=key;box.innerHTML='';
  box.appendChild(el('h2',null,'Les votes'));
  var max=1;s.last.counts.forEach(function(c){if(c.c>max)max=c.c});
  s.last.counts.forEach(function(c,i){
    var r=el('div','vt');r.style.animationDelay=(i*0.5)+'s';
    r.appendChild(el('span',null,c.name));
    var b=el('div','b');b.style.width=(30+60*c.c/max)+'px';r.appendChild(b);
    r.appendChild(el('span',null,c.c+' vote'+(c.c>1?'s':'')));
    box.appendChild(r);
  });
  var det=el('p','note',(s.last.votes||[]).map(function(v){return v.from+' → '+v.to}).join(' · '));det.style.animation='rise .4s both';det.style.animationDelay=(s.last.counts.length*0.5)+'s';box.appendChild(det);
  show(box,true);
}

function renderEnd(s){
  var eb=$('endBox');
  if(s.phase!=='end'||!s.over){show(eb,false);return}
  var me=s.me,thief=me.role==='Voleur';
  var won=thief?s.over.winner==='voleur':s.over.winner==='village';
  recordEnd(s);
  show(eb,true);
  var t=$('endTitle');t.textContent=won?'Victoire !':'Défaite';t.className=won?'win-t':'lose-t';
  $('endText').textContent=(s.over.winner==='village'?'Le voleur '+s.over.thief+' est démasqué. Le village gagne.':'Le voleur '+s.over.thief+' l\'emporte.')+(s.over.wrong?' Le village s\'est trompé '+s.over.wrong+' fois.':'')+(s.over.events&&s.over.events.length?' Événements : '+s.over.events.map(function(k){return EVT[k][1]}).join(', ')+'.':'');
  var rl=$('endRoles');rl.innerHTML='';
  s.over.roles.forEach(function(r,i){
    var row=el('div');row.style.animationDelay=(i*0.35)+'s';
    var pl=playerById(r.id);
    var av=el('span','av');av.innerHTML=avatarHTML(pl&&pl.av);row.appendChild(av);
    row.appendChild(el('span',null,r.name+' : '+(ICON[r.role]||'')+' '+r.role+(r.alive?'':' ✕')));
    rl.appendChild(row);
  });
  var aw=$('endAwards');aw.innerHTML='';
  if(!s.over.awards.length)aw.appendChild(el('p','note','Aucune distinction cette fois : pas assez d\'actions pour en attribuer honnêtement.'));
  s.over.awards.forEach(function(a,i){
    var d=el('div','award');d.style.animationDelay=(1+i*0.4)+'s';
    d.appendChild(el('span','tr','🏆'));
    var x=el('div');x.appendChild(el('b',null,a.title+' : '+a.name));x.appendChild(el('small',null,a.detail));d.appendChild(x);aw.appendChild(d);
  });
  var tb=$('endStats');tb.innerHTML='';
  var tbl=el('table');
  var hd=el('tr');['Joueur','Msg','Pointés','Votes','Reçus','Réact.'].forEach(function(h){hd.appendChild(el('th',null,h))});tbl.appendChild(hd);
  s.over.table.forEach(function(r){var tr=el('tr');[r.name,r.msgs,r.points,r.votesCast,r.votesReceived,r.emotes].forEach(function(v){tr.appendChild(el('td',null,String(v)))});tbl.appendChild(tr)});
  tb.appendChild(tbl);
  var ab=$('again');ab.textContent=me.rematch?'En attente des autres...':'Rejouer avec le même groupe';ab.className=me.rematch?'':'pri';
  var nr=s.players.filter(function(p){return !p.bot&&p.online}).length;
  $('againNote').textContent='Touche un joueur pour l\'ajouter en ami, le signaler ou le bloquer. Rejouer : tous les joueurs présents doivent accepter ('+nr+' présent'+(nr>1?'s':'')+').';
}

function renderChat(s){
  var box=$('chat');
  box.innerHTML='';
  s.chat.forEach(function(m){
    if(isBlocked(m.pub))return;
    var d=el('div','m-'+m.k);
    if(m.k==='sys'){d.textContent=m.text}
    else if(m.k==='rumor'){d.textContent='Rumeur : '+m.text}
    else{
      var n=el('b','who',m.name+(m.k==='ghost'?' (éliminé)':''));
      n.style.color=m.from===s.me.id?'var(--acc)':colorOf(m.pub||m.name);
      n.onclick=function(){var pl=playerById(m.from);if(pl&&pl.id!==s.me.id)openSheet(pl)};
      d.appendChild(n);d.appendChild(document.createTextNode(m.k==='claim'?' '+m.text:' : '+m.text));
    }
    box.appendChild(d);
  });
  box.scrollTop=box.scrollHeight;
}

var lastTick=-1;
function tick(){
  var s=state;
  if(!s||s.phase==='lobby')return;
  var lbl={cotisation:'Cotisation',night:'La nuit tombe',day:'Le tambour',vote:'Temps de vote',result:'Prochaine nuit',end:'Terminé'}[s.phase]||'Temps';
  $('gTimerLabel').textContent=lbl;
  if(!s.deadline){$('gTimer').textContent='-';return}
  var r=Math.max(0,Math.ceil((s.deadline-(Date.now()+offset))/1000));
  $('gTimer').textContent=r+' s';
  $('drum').classList.toggle('fast',r<=15&&s.phase!=='result');
  if((s.phase==='day'||s.phase==='vote')&&r<=5&&r>0&&r!==lastTick){snd('tick')}
  lastTick=r;
}
setInterval(function(){
  expireBubbles();
  if(state&&state.phase==='lobby')renderLobby(state);
  else if(state)tick();
  else if(hub&&tab==='salle'&&connected)renderHub();
},500);

/* ---------- boutons du salon ---------- */
$('readyBtn').onclick=function(){send({t:'ready'})};
$('startBtn').onclick=function(){send({t:'start'})};
$('bots').onclick=function(){send({t:'bots'})};
$('leaveLobby').onclick=function(){send({t:'leave'})};
$('toHub').onclick=function(){send({t:'leave'})};
$('again').onclick=function(){send({t:'rematch'})};
$('copy').onclick=function(){
  if(!state)return;
  var u=location.origin+'/?salon='+state.code;
  var done=function(){$('copied').textContent='Lien copié : '+u};
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(u).then(done,function(){$('copied').textContent=u})}else{$('copied').textContent=u}
};
$('inviteBtn').onclick=function(){
  if(!state)return;
  var box=$('sheetBox');box.innerHTML='';
  box.appendChild(el('h2',null,'Inviter un ami'));
  var friends=(hub&&hub.friends||[]).filter(function(f){return f.online&&!f.where});
  if(!friends.length)box.appendChild(el('p','note','Aucun ami mutuel disponible au Carrefour. Tu peux aussi partager le lien ou le code ('+state.code+') avec n\'importe qui.'));
  friends.forEach(function(f){
    var row=el('div','listrow');row.appendChild(avBox(f.av,f.lvl));
    var inf=el('div','info');inf.appendChild(el('b',null,f.name));row.appendChild(inf);
    var b=el('button','pri','Inviter');b.onclick=function(){send({t:'invite',pub:f.pub});show('sheet',false)};row.appendChild(b);box.appendChild(row);
  });
  var c=el('button',null,'Fermer');c.style.marginTop='10px';c.onclick=function(){show('sheet',false)};box.appendChild(c);
  show('sheet',true);
};
$('chatForm').addEventListener('submit',function(e){
  e.preventDefault();var t=$('chatIn').value.trim();if(!t)return;
  send({t:'chat',text:t});$('chatIn').value='';
});

/* ---------- démarrage ---------- */
function startNet(){
  $('bootMsg').textContent='Connexion au Carrefour...';
  render();
  connect();
}
if(P){startNet()}else{show('s-boot',false);render()}
setTab('place');
})();
