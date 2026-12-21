(function(){
'use strict';
let bonusPlay=false;
const NAME='Wordle Masters';             // rename the game here (and in index.html <title>/<h1>)
const EPOCH=Date.UTC(2026,10,14);   // puzzle #1 = 14 Nov 2026 (local date)
const ANSWERS=window.DF_ANSWERS, VALID=new Set(window.DF_VALID);
ANSWERS.forEach(w=>VALID.add(w));
const LS='wordlemasters:';
const qs=new URLSearchParams(location.search);
const isLocal=/^(localhost|127\.0\.0\.1)$/.test(location.hostname);

// ---------- daily word ----------
function dayIndex(d){return Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-EPOCH)/864e5);}
let today=new Date();
if(isLocal&&qs.get('date')){const p=qs.get('date').split('-').map(Number);today=new Date(p[0],p[1]-1,p[2]);}
const puzzleNo=dayIndex(today)+1;
const answer=ANSWERS[((puzzleNo-1)%ANSWERS.length+ANSWERS.length)%ANSWERS.length];
if(isLocal&&qs.has('debug')){window.__wb={answer,puzzleNo};console.log('[debug] answer:',answer);}

// ---------- storage ----------
const load=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(LS+k));return v==null?d:v;}catch(e){return d;}};
const save=(k,v)=>{try{if(k==='state'&&bonusPlay){localStorage.setItem(LS+(typeof bonusKey==='function'?bonusKey():'bonus'),JSON.stringify(v));return;}localStorage.setItem(LS+k,JSON.stringify(v));}catch(e){}};
const settings=Object.assign({hard:false,dark:true,contrast:false},load('settings',{}));
let stats=Object.assign({played:0,wins:0,cur:0,max:0,dist:[0,0,0,0,0,0],lastWon:null,lastPlayed:null},load('stats',{}));
let state=load('state',null);
if(!state||state.puzzle!==puzzleNo) state={puzzle:puzzleNo,guesses:[],status:'playing',hard:settings.hard};

// ---------- leaderboard backend (Supabase RPCs; publishable key is safe client-side) ----------
const SB_URL='https://jhhjfgydktndtlhsjzvo.supabase.co',SB_KEY='sb_publishable_bdds9iFlNTu6ZpyobwADuA_dJ5s6wnP';
let deviceId=load('device',null);
if(!deviceId){deviceId=(crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16)));save('device',deviceId);}
async function rpc(fn,body){const ac=new AbortController(),t=setTimeout(()=>ac.abort(),8000);
  try{const r=await fetch(SB_URL+'/rest/v1/rpc/wm_'+fn,{method:'POST',signal:ac.signal,headers:{'apikey':SB_KEY,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
    if(!r.ok)throw new Error('HTTP '+r.status);return await r.json();}finally{clearTimeout(t);}}

// ---------- scoring with duplicate handling ----------
function score(guess,ans){
  const res=Array(5).fill('absent'),counts={};
  for(let i=0;i<5;i++){if(guess[i]===ans[i])res[i]='correct';else counts[ans[i]]=(counts[ans[i]]||0)+1;}
  for(let i=0;i<5;i++){if(res[i]!=='correct'&&counts[guess[i]]>0){res[i]='present';counts[guess[i]]--;}}
  return res;
}
const ORD=['1st','2nd','3rd','4th','5th'];
function hardModeError(guess){
  for(const g of state.guesses){
    const r=score(g,answer);
    for(let i=0;i<5;i++) if(r[i]==='correct'&&guess[i]!==g[i]) return ORD[i]+' letter must be '+g[i].toUpperCase();
    const need={};for(let i=0;i<5;i++) if(r[i]!=='absent') need[g[i]]=(need[g[i]]||0)+1;
    for(const ch in need){const have=guess.split('').filter(c=>c===ch).length;if(have<need[ch])return 'Guess must contain '+ch.toUpperCase();}
  }
  return null;
}

// ---------- DOM ----------
const $=s=>document.querySelector(s);

function xmasOn(){const q=(qs.get('xmas')||'').toLowerCase();if(q==='1'||q==='true'||q==='yes')return true;if(q==='0'||q==='false'||q==='no')return false;
  const t=(qs.get('tourney')||'').toLowerCase();if(t==='1'||t==='true'||t==='yes')return true;
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const g=t=>+p.find(x=>x.type===t).value;return g('month')===12&&g('day')>=1&&g('day')<=25;}
function applyXmas(){
  const on=xmasOn();document.body.classList.toggle('xmas',on);
  const title=$('.title-wrap .title')||$('header .title');
  if(title){const wrap=title.querySelector('.xmas-letter');
    if(on&&!wrap){const node=[...title.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());
      if(node){const t=node.textContent,i=t.search(/\S/);if(i>=0){const s=document.createElement('span');s.className='xmas-letter';s.innerHTML='<svg class="xmas-hat" viewBox="0 0 32 28" aria-hidden="true"><ellipse cx="13" cy="25.5" rx="11" ry="2.2" fill="rgba(0,0,0,.25)"/><path d="M7 20.5 L15 21.5 C17 11 23 5.5 28.5 3.5 C21 8.5 18 14.5 17 21.5 Z" fill="#e22733"/><path d="M16.5 21.5 C21 12 25 6 28.5 3.5 C24 8 20 15 18 21.5 Z" fill="#c41e2e"/><circle cx="28.2" cy="4.8" r="4.2" fill="#fff" stroke="#d0d0d0" stroke-width=".7"/><ellipse cx="13" cy="22.4" rx="11.2" ry="4.4" fill="#fff" stroke="#d8d8d8" stroke-width=".55"/></svg>';s.appendChild(document.createTextNode(t.charAt(i)));node.textContent=t.slice(0,i)+t.slice(i+1);title.insertBefore(s,node);}}}
    if(!on&&wrap){title.insertBefore(document.createTextNode(wrap.textContent),wrap);wrap.remove();}}
  if(on){const cols=['#e23d3d','#f0d24c','#3fa86a','#f4f4f4','#d45b2a'];
    document.querySelectorAll('.xmas-bar').forEach(el=>{if(el.dataset.ready)return;el.dataset.ready='1';
      let h='<span class="xmas-wire"></span><span class="xmas-holly xmas-holly-l"></span><span class="xmas-holly xmas-holly-c"></span><span class="xmas-holly xmas-holly-r"></span>';
      for(let i=0;i<20;i++)h+=`<span class="xmas-bulb" style="--i:${i};--c:${cols[i%cols.length]}"></span>`;el.innerHTML=h;});
    if(!window.matchMedia||!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
      document.querySelectorAll('.xmas-snow').forEach(snow=>{if(snow.dataset.ready)return;snow.dataset.ready='1';let h='';
        for(let i=0;i<48;i++){const size=2.5+(i%5);
          h+=`<span class="xmas-flake" style="left:${(i*7.3+(i*13)%17)+.5}%;--dur:${8+(i*5)%10}s;--delay:${-((i*1.07)%12)}s;width:${size}px;height:${size}px;opacity:${.22+.1*(i%5)}"></span>`;}
        snow.innerHTML=h;});}}
}
applyXmas();

function bonusPreview(){const b=(qs.get('bonus')||'').toLowerCase();if(b==='1'||b==='true'||b==='yes')return true;const t=(qs.get('tourney')||'').toLowerCase();return t==='1'||t==='true'||t==='yes';}
function bonusForcedOff(){const b=(qs.get('bonus')||'').toLowerCase();return b==='0'||b==='false'||b==='no';}
function inXmasWindow(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const g=t=>+p.find(x=>x.type===t).value;return g('month')===12&&g('day')>=1&&g('day')<=25;}
function bonusSeason(){if(bonusForcedOff()||!xmasOn())return false;return inXmasWindow()||bonusPreview();}
let bonusAnswer=null,bonusMeta=null,bonusBusy=false;
function bonusKey(){const y=bonusMeta&&bonusMeta.year,d=bonusMeta&&bonusMeta.day;return y&&d?'bonus:'+y+'-'+d:'bonus';}

function tourneyPreview(){const q=(qs.get('tourney')||'').toLowerCase();return q==='1'||q==='true'||q==='yes';}
function tourneyAnnounceWindow(){return tourneyPreview()||inXmasWindow();}
function fillTourneySnow(){const box=document.querySelector('#modal-tourney .tourney-snow');if(!box||box.dataset.ready)return;box.dataset.ready='1';
  const cols=['#ffffff','#ffe9e9','#f5d76e','#e8f8ee'];let h='';
  for(let i=0;i<28;i++)h+=`<i style="left:${Math.random()*100}%;animation-duration:${3.2+Math.random()*3.2}s;animation-delay:${-Math.random()*5}s;width:${3+Math.random()*5}px;height:${3+Math.random()*5}px;background:${cols[i%cols.length]};opacity:${.45+Math.random()*.5}"></i>`;
  box.innerHTML=h;}
function offerTourneyAnnounce(){
  if(!tourneyAnnounceWindow())return false;
  if(state.puzzle!==puzzleNo)return false;
  if(!tourneyPreview()&&load('tourneyAnnounceSeen',false))return false;
  fillTourneySnow();openModal('tourney');
  if(!tourneyPreview())save('tourneyAnnounceSeen',true);
  return true;}
async function continueAfterDaily(){
  if(state.status==='playing')return;
  if(offerTourneyAnnounce())return;
  if(await maybeOfferBonus())return;
  if(!maybeShowPoke())openModal('end');
}
function laterTourneyAnnounce(){closeModals();if(!maybeShowPoke())openModal('end');}

function setBonusUI(on){
  document.body.classList.toggle('xmas-bonus',on);
  const b=$('#bonus-banner');
  if(b){
    if(on){b.hidden=false;b.classList.remove('bonus-entry');}
    else if(!b.classList.contains('bonus-entry'))b.hidden=true;
  }
}
function bonusOverlayOpen(){return [...document.querySelectorAll('.overlay')].some(o=>!o.hidden);}
function setBonusEntry(available){
  const b=$('#bonus-banner');
  if(!b)return;
  if(bonusPlay){b.classList.remove('bonus-entry');b.hidden=false;return;}
  b.classList.toggle('bonus-entry',!!available);
  b.hidden=!available;
}

async function fetchBonusStatus(){
  if(!bonusSeason())return {status:'inactive'};
  try{return await rpc('get_bonus_status',{p_device:deviceId,p_preview:bonusPreview()})||{status:'inactive'};}
  catch(e){return {status:'error'};}
}

function clearBoardUI(){
  rows.forEach(r=>r.tiles.forEach(t=>{t.textContent='';t.dataset.state='empty';t.classList.remove('bounce','flip-in','flip-out');}));
  Object.values(keyEls).forEach(k=>{delete k.dataset.state;});
  current='';updateEnter();
}

function paintGuess(ri,guess,res,animate){
  const r=rows[ri];if(!r)return;
  r.tiles.forEach((t,i)=>{t.textContent=guess[i];
    if(!animate){t.dataset.state=res[i];return;}
    setTimeout(()=>{t.classList.add('flip-in');
      setTimeout(()=>{t.classList.remove('flip-in');t.dataset.state=res[i];t.classList.add('flip-out');
        setTimeout(()=>t.classList.remove('flip-out'),250);},250);},i*300);});
  if(res)colorKeys(guess,res);
}

function regularSnapshot(){return {puzzle:state.puzzle,guesses:state.guesses.slice(),status:state.status,hard:state.hard,startWord:state.startWord,startBy:state.startBy,startSkipped:state.startSkipped,pendingSubmit:state.pendingSubmit};}

async function enterBonus(resume){
  if(bonusPlay)return;
  const st=await fetchBonusStatus();
  if(!st||st.status!=='ok'){toast('Bonus round isn’t available right now',1800);return false;}
  bonusMeta={year:st.year,day:st.day};
  if(st.played){bonusAnswer=st.answer||null;return 'played';}
  closeModals();
  const saved=load(bonusKey(),null);
  let guesses=[],scores=[];
  if(resume&&saved&&saved.status==='playing'&&Array.isArray(saved.guesses)){guesses=saved.guesses.slice();scores=saved.scores||[];}
  else if(st.in_progress&&Array.isArray(st.words)){guesses=st.words.slice();scores=st.scores||[];}
  // Keep the regular result on disk; switch in-memory state to a fresh bonus board.
  save('state',state);
  save('regularHold',regularSnapshot());
  bonusPlay=true;bonusAnswer=null;leaveEntered=true;
  state={puzzle:state.puzzle,guesses:[],status:'playing',hard:!!settings.hard,startWord:state.startWord,startBy:state.startBy,startSkipped:state.startSkipped,pendingSubmit:false};
  setBonusUI(true);clearBoardUI();
  if(guesses.length){
    state.guesses=guesses.slice();
    state.scores=scores.slice();
    guesses.forEach((g,i)=>paintGuess(i,g,scores[i]||score(g,bonusAnswer||g),false));
    save(bonusKey(),{status:'playing',guesses:state.guesses,scores:state.scores,startWord:state.startWord,year:bonusMeta.year,day:bonusMeta.day});
    return true;
  }
  const start=state.startWord||null;
  save(bonusKey(),{status:'playing',guesses:[],scores:[],startWord:start,year:bonusMeta.year,day:bonusMeta.day});
  if(start){const r=await applyBonusGuess(start,true);if(r&&(r.won||r.lost)){setTimeout(afterBonusFinish, r.won?1600:1800);} }
  return true;
}

async function applyBonusGuess(guess,silent){
  const res=await rpc('play_bonus_guess',{p_device:deviceId,p_guess:guess,p_preview:bonusPreview()});
  if(!res||res.status==='inactive')throw new Error('inactive');
  if(res.status==='invalid')throw new Error('invalid');
  if(res.status==='already'&&res.won!=null){
    bonusAnswer=res.answer||null;
    return res;
  }
  if(res.status!=='ok')throw new Error(res.status||'error');
  const scores=res.scores||[];
  const ri=state.guesses.length;
  if(state.guesses[state.guesses.length-1]!==guess)state.guesses.push(guess);
  state.scores=(state.scores||[]).concat([scores]);
  if(res.won){state.status='won';bonusAnswer=res.answer||guess;}
  else if(res.lost){state.status='lost';bonusAnswer=res.answer||null;}
  if(state.status!=='playing')leaveRoundFinished(leaveRound());
  save(bonusKey(),{status:state.status,guesses:state.guesses,scores:state.scores,startWord:state.startWord,year:bonusMeta&&bonusMeta.year,day:bonusMeta&&bonusMeta.day,won:res.won,answer:bonusAnswer});
  paintGuess(ri,guess,scores,!silent);
  return res;
}

async function submitBonus(){
  if(current.length<5){shake();return toast('Not enough letters');}
  if(!VALID.has(current)){shake();return toast('Not a real word');}
  if(state.hard){const e=hardModeError(current);if(e){shake();return toast(e);}}
  if(state.guesses.includes(current)){shake();return toast('Already tried');}
  const guess=current;busy=true;current='';updateEnter();
  try{
    const res=await applyBonusGuess(guess,false);
    const won=!!res.won,lost=!!res.lost;
    const wait=4*300+500;
    setTimeout(()=>{busy=false;
      if(won){const msgs=['Genius','Magnificent','Impressive','Splendid','Great','Phew'];
        toast(msgs[Math.min(state.guesses.length,6)-1],2000);
        const r=rows[state.guesses.length-1];
        if(r)r.tiles.forEach((t,i)=>setTimeout(()=>{t.classList.add('bounce');setTimeout(()=>t.classList.remove('bounce'),1000);},i*100));
        setTimeout(afterBonusFinish,2400);}
      else if(lost){toast((bonusAnswer||'????').toUpperCase(),-1);setTimeout(afterBonusFinish,2400);}
    },wait);
  }catch(e){
    busy=false;current=guess;renderCurrent();
    toast(e.message==='inactive'?'Bonus round isn’t available':'No connection, try again',1800);
  }
}

async function afterBonusFinish(){
  setBonusUI(true);
  closeModals();
  await refreshTodayUnlock();
  openModal('end');
  renderBonusEnd();
}

function leaveBonusToRegular(){
  const hold=load('regularHold',null);
  if(hold){state=Object.assign({},hold);save('state',state);}
  bonusPlay=false;bonusAnswer=null;
  setBonusUI(false);
}

function clearStaleBonusLocal(st){
  if(!st||st.status!=='ok'||st.played||st.in_progress)return;
  const local=load(bonusKey(),null);
  if(local){
    try{localStorage.removeItem(LS+bonusKey());}catch(e){}
  }
}
async function maybeOfferBonus(){
  if(!bonusSeason())return false;
  const st=await fetchBonusStatus();
  if(!st||st.status!=='ok'){setBonusEntry(false);return false;}
  bonusMeta={year:st.year,day:st.day};
  clearStaleBonusLocal(st);
  setBonusEntry(!st.played && state.status!=='playing');
  if(st.played){renderBonusEnd();return false;}
  if(st.in_progress){await enterBonus(true);return true;}
  const local=load(bonusKey(),null);
  if(local&&local.status==='playing'){await enterBonus(true);return true;}
  openModal('bonus');return true;
}

function renderBonusEnd(){
  const box=$('#end-bonus'),boardEl=$('#end-bonus-board'),btn=$('#end-bonus-play');
  if(!box)return;
  if(!bonusSeason()){box.hidden=true;return;}
  box.hidden=false;
  const local=load(bonusKey(),null);
  const done=local&&local.status&&local.status!=='playing';
  if(btn){btn.hidden=!!done;btn.textContent='Christmas Bonus Round !!';}
  const hint=$('#end-bonus-hint');if(hint)hint.hidden=!!done;
  if(boardEl){
    if(done){
      boardEl.hidden=false;
      const n=local.won?local.guesses.length:'X';
      boardEl.innerHTML=`<div class="bonus-lb-h">Your bonus: ${n}/6</div><div id="bonus-lb-list" class="board-list"></div>`;
      loadBonusBoard();
    }else boardEl.hidden=true;
  }
}

async function loadBonusBoard(){
  const list=$('#bonus-lb-list');if(!list)return;
  try{
    const rows=await rpc('get_bonus_board',{p_preview:bonusPreview(),p_limit:20,p_device:deviceId})||[];
    const me=(username||'').toLowerCase();
    list.innerHTML=rows.length?rows.map(r=>{
      const mine=r.username&&r.username.toLowerCase()===me;
      return `<div class="brow${mine?' me':''}"><div class="rk">${r.rank}</div><div class="nm">${avatarHTML(r.username,r.avatar_url,26,leaveTitle(r,true))}${nameHTML(r.username,false)}</div><div class="vl">${r.won?r.guesses:'X'}/6</div></div>`;
    }).join(''):'<div class="rot-s" style="text-align:center">Be the first on today’s bonus board</div>';
  }catch(e){list.innerHTML='';}
}

async function resumeBonusIfNeeded(){
  if(!bonusSeason()||state.status==='playing'){setBonusEntry(false);return;}
  const st=await fetchBonusStatus();
  if(!st||st.status!=='ok'){setBonusEntry(false);return;}
  bonusMeta={year:st.year,day:st.day};
  clearStaleBonusLocal(st);
  setBonusEntry(!st.played);
  if(st.in_progress){await enterBonus(true);return;}
  const local=load(bonusKey(),null);
  if(local&&local.status==='playing'){await enterBonus(true);return;}
  if(!st.played && !bonusOverlayOpen())await maybeOfferBonus();
}
let todayUnlocked=true;
async function refreshTodayUnlock(){
  if(!bonusSeason()){todayUnlocked=true;paintResultsLocks();return true;}
  try{const r=await rpc('get_results_unlock',{p_device:deviceId});todayUnlocked=!!(r&&r.unlocked);}
  catch(e){todayUnlocked=false;}
  paintResultsLocks();
  return todayUnlocked;
}
function lockCopy(){return state.status==='playing'?'Finish today’s puzzle to unlock today’s results 🎄':'Finish the Christmas Bonus Round to unlock today’s results 🎄';}
function lockBtnLabel(){return state.status==='playing'?'Play today’s puzzle':'Play the Bonus Round';}
function playToUnlock(){closeModals();if(state.status==='playing'){openGame();return;}enterBonus(false);}
function paintResultsLocks(){
  const locked=bonusSeason()&&!todayUnlocked;
  document.querySelectorAll('[data-lock-copy]').forEach(el=>{el.textContent=lockCopy();});
  document.querySelectorAll('.results-lock-play').forEach(el=>{el.textContent=lockBtnLabel();});
  const endLock=$('#end-lock'),endBoard=$('#end-board'),endTabs=document.querySelector('#end-panel .end-tabs');
  if(endLock)endLock.hidden=!locked;
  if(endBoard){endBoard.hidden=!!locked;endBoard.classList.toggle('locked-hide',!!locked);}
  if(endTabs)endTabs.hidden=!!locked;
  const share=document.querySelector('#stats-footer .share-wrap');if(share)share.classList.toggle('locked-share',!!locked);
  const hideToday=locked&&boardTab==='today';
  const boardLock=$('#board-lock'),boardBox=document.querySelector('#modal-board .board-box');
  if(boardLock)boardLock.hidden=!hideToday;
  if(boardBox)boardBox.classList.toggle('locked-hide',!!hideToday);
}



function tourneyOn(){if(xmasOn()||(typeof bonusSeason==='function'&&bonusSeason()))return true;
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Brisbane',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const g=t=>+p.find(x=>x.type===t).value;return g('month')===12&&g('day')>=1&&g('day')<=28;}
function champPreview(){const q=(qs.get('champion')||'').toLowerCase();return q==='1'||q==='true'||q==='yes';}
function showTourneyTabs(){const on=tourneyOn();
  document.querySelectorAll('#tab-tourney,#end-tab-tourney').forEach(el=>{if(!el)return;el.hidden=!on;el.classList.add('tab-tourney');});}
function bonusMark(pts){pts=+pts||0;if(pts<=0)return '';
  return `<span class="bonus-tag" title="Includes Christmas bonus points"><span class="cane" aria-hidden="true">🍭</span>+${pts} bonus</span>`;}
function tournamentHTML(rows){const me=(username||'').toLowerCase();
  if(!rows.length)return '<div class="board-empty">No tournament points yet. Win a Christmas bonus round to get on the board.</div>';
  return rows.map(r=>{const mine=r.username&&r.username.toLowerCase()===me;
    return `<div class="brow${mine?' me':''}"><div class="rk">${r.rank}</div><div class="nm">${avatarHTML(r.username,r.avatar_url,20)}${nameHTML(r.username,false)}</div><div class="vl">${r.points} pts<span class="bonus-tag"><span class="cane" aria-hidden="true">🍭</span>bonus</span><small>${r.wins} bonus ${r.wins===1?'win':'wins'} · ${r.played} played</small></div></div>`;}).join('');}

async function maybeChampion(){
  if(!champPreview()&&!tourneyOn())return;
  try{
    const r=await rpc('get_tournament_champion',{p_preview:champPreview()});
    if(!r||r.status!=='show'||!Array.isArray(r.champions)||!r.champions.length)return;
    const tied=!!r.tied||r.champions.length>1;
    $('#champ-title').textContent=tied?'Christmas Tournament Champions':'Christmas Tournament Champion';
    $('#champ-for').textContent=tied?'Joint winners of the 1–25 December bonus tournament':'Winner of the 1–25 December bonus tournament';
    $('#champ-score').textContent=r.points+' pt'+(r.points===1?'':'s');
    const av=$('#champ-avs');av.innerHTML='';
    const names=$('#champ-names');names.innerHTML='';
    r.champions.forEach(c=>{
      av.innerHTML+=`<span class="win-av">${avatarHTML(c.username,c.avatar_url,tied?72:120)}</span>`;
      const d=document.createElement('div');d.className='champ-one';d.textContent='@'+c.username;names.appendChild(d);
    });
    const cf=$('#champ-confetti');if(cf){cf.innerHTML='';const cols=['#c4232c','#1f7a3a','#f5d76e','#ffffff','#c9a227','#e23d3d'];
      for(let i=0;i<80;i++){const p=document.createElement('i');p.style.left=Math.random()*100+'%';p.style.background=cols[i%cols.length];
        p.style.animationDuration=(2.2+Math.random()*1.8)+'s';p.style.animationDelay=(Math.random()*1.2)+'s';p.style.transform=`rotate(${Math.random()*360}deg)`;cf.appendChild(p);}}
    const s=$('#screen-champ');if(!s)return;
    s.classList.remove('leaving');s.hidden=false;
    await new Promise(res=>{let done=false;const fin=()=>{if(done)return;done=true;s.onclick=null;res();};s.onclick=fin;setTimeout(fin,4500);});
    s.classList.add('leaving');setTimeout(()=>{s.hidden=true;s.classList.remove('leaving');},350);
  }catch(e){}
}

const board=$('#board'),kb=$('#keyboard');
const rows=[];
for(let r=0;r<6;r++){const row=document.createElement('div');row.className='row';const tiles=[];
  for(let c=0;c<5;c++){const t=document.createElement('div');t.className='tile';t.dataset.state='empty';row.appendChild(t);tiles.push(t);}
  board.appendChild(row);rows.push({el:row,tiles});}
const KEYS=['qwertyuiop','-asdfghjkl-','>zxcvbnm<'];
const keyEls={};
KEYS.forEach(line=>{const kr=document.createElement('div');kr.className='krow';
  for(const ch of line){
    if(ch==='-'){const s=document.createElement('div');s.className='half';kr.appendChild(s);continue;}
    const b=document.createElement('button');b.className='key';b.type='button';
    if(ch==='>'){b.textContent='enter';b.dataset.key='enter';b.classList.add('wide');}
    else if(ch==='<'){b.dataset.key='back';b.classList.add('wide');b.setAttribute('aria-label','backspace');
      b.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M22 3H7c-.69 0-1.23.35-1.59.88L0 12l5.41 8.11c.36.53.9.89 1.59.89h15c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H7.07L2.4 12l4.66-7H22v14zm-11.59-2L14 13.41 17.59 17 19 15.59 15.41 12 19 8.41 17.59 7 14 10.59 10.41 7 9 8.41 12.59 12 9 15.59z"/></svg>';}
    else {b.textContent=ch;b.dataset.key=ch;keyEls[ch]=b;}
    kr.appendChild(b);}
  kb.appendChild(kr);});

function sizeBoard(){const c=$('#board-container');const h=Math.min(420,c.clientHeight),w=Math.min(350,c.clientWidth,Math.floor(h*5/6));
  board.style.width=w+'px';board.style.height=Math.floor(w*6/5)+'px';
  const fs=Math.max(16,Math.floor(w/11));rows.forEach(r=>r.tiles.forEach(t=>t.style.fontSize=fs+'px'));}
window.addEventListener('resize',sizeBoard);

function toast(msg,ms=1000){const t=document.createElement('div');t.className='toast';t.textContent=msg;$('#toaster').prepend(t);
  if(ms>0)setTimeout(()=>{t.classList.add('fade');setTimeout(()=>t.remove(),300);},ms);}

const RANK={absent:1,present:2,correct:3};
function colorKeys(guess,res){for(let i=0;i<5;i++){const k=keyEls[guess[i]];if(!k)continue;const cur=k.dataset.state;
  if(!cur||RANK[res[i]]>RANK[cur])k.dataset.state=res[i];}}

// ---------- game ----------
let current='',busy=false;
const rowIdx=()=>state.guesses.length;
function updateEnter(){const k=kb.querySelector('.key[data-key=enter]');if(k)k.classList.toggle('ready',state.status==='playing'&&current.length===5&&VALID.has(current));}
let liveBusy=false,liveDirty=false;
async function pushLive(){if(bonusPlay||!username||!load('userSynced',false)||state.status!=='playing')return;
  if(liveBusy){liveDirty=true;return;}liveBusy=true;
  try{await rpc('save_progress',{p_device:deviceId,p_puzzle:state.puzzle,p_words:state.guesses.slice(0,5),p_typing:current});}catch(e){}
  liveBusy=false;if(liveDirty){liveDirty=false;pushLive();}}
if(!pushLive._beat){pushLive._beat=setInterval(()=>{if(document.hidden||state.status!=='playing')return;if(document.querySelector('.screen:not([hidden])'))return;pushLive();},20000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&state.status==='playing')pushLive();});}
function renderCurrent(){updateEnter();pushLive();const r=rows[rowIdx()];if(!r)return;
  r.tiles.forEach((t,i)=>{const ch=current[i]||'';if(t.textContent!==ch){t.textContent=ch;t.dataset.state=ch?'tbd':'empty';}});}

function restore(){state.guesses.forEach((g,ri)=>{const res=score(g,answer);rows[ri].tiles.forEach((t,i)=>{t.textContent=g[i];t.dataset.state=res[i];});colorKeys(g,res);});}

function shake(){const el=rows[rowIdx()].el;el.classList.remove('shake');void el.offsetWidth;el.classList.add('shake');setTimeout(()=>el.classList.remove('shake'),600);}

function press(k){
  if(busy||state.status!=='playing'||anyModalOpen())return;
  if(startPending())return toast('Loading today’s starting word…',1200);
  if(k==='enter')return submit();
  if(k==='back'){current=current.slice(0,-1);return renderCurrent();}
  if(/^[a-z]$/.test(k)&&current.length<5){current+=k;renderCurrent();}
}

function submit(){
  if(bonusPlay)return submitBonus();
  if(current.length<5){shake();return toast('Not enough letters');}
  if(!VALID.has(current)){shake();return toast('Not a real word');}
  if(state.hard){const e=hardModeError(current);if(e){shake();return toast(e);}}
  const guess=current,res=score(guess,answer),r=rows[rowIdx()];
  busy=true;current='';updateEnter();
  state.guesses.push(guess);
  if(state.guesses.length<6&&guess!==answer)pushLive();
  const won=guess===answer,lost=!won&&state.guesses.length===6;
  if(won||lost){state.status=won?'won':'lost';updateStats(won);state.pendingSubmit=true;}
  if(won||lost)leaveRoundFinished(leaveRound());
  save('state',state);if(state.pendingSubmit)submitResult();
  r.tiles.forEach((t,i)=>{setTimeout(()=>{t.classList.add('flip-in');
    setTimeout(()=>{t.classList.remove('flip-in');t.dataset.state=res[i];t.classList.add('flip-out');
      setTimeout(()=>t.classList.remove('flip-out'),250);},250);},i*300);});
  setTimeout(()=>{colorKeys(guess,res);busy=false;
    if(won){const msgs=['Genius','Magnificent','Impressive','Splendid','Great','Phew'];
      toast(msgs[state.guesses.length-1],2000);
      r.tiles.forEach((t,i)=>setTimeout(()=>{t.classList.add('bounce');setTimeout(()=>t.classList.remove('bounce'),1000);},i*100));
      setTimeout(afterFinish,2400);}
    else if(lost){toast(answer.toUpperCase(),-1);setTimeout(afterFinish,2400);}
  },4*300+500);
}

function updateStats(won){
  if(bonusPlay)return;
  const hist=load('history',{});hist[puzzleNo]={won,guesses:state.guesses.length};save('history',hist);
  if(stats.lastPlayed===puzzleNo)return;
  stats.played++;stats.lastPlayed=puzzleNo;
  if(won){stats.wins++;stats.dist[state.guesses.length-1]++;stats.cur=(stats.lastWon===puzzleNo-1)?stats.cur+1:1;stats.lastWon=puzzleNo;stats.max=Math.max(stats.max,stats.cur);}
  else stats.cur=0;
  save('stats',stats);
}
// streak breaks if a day was missed
if(stats.lastWon!=null&&stats.lastWon<puzzleNo-1&&stats.cur){stats.cur=0;save('stats',stats);}

// ---------- modals ----------
const anyModalOpen=()=>!!document.querySelector('.overlay:not([hidden]),.screen:not([hidden])');
function openModal(n){closeModals();if(n==='stats')renderStats();if(n==='end'){renderEndPanel();n='stats';}if(n==='poke')renderPokeModal();$('#modal-'+n).hidden=false;}
function closeModals(){document.querySelectorAll('.overlay').forEach(o=>o.hidden=true);const s=$('#modal-stats');if(s)s.classList.remove('end-open');}
document.querySelectorAll('.overlay').forEach(o=>{o.addEventListener('click',e=>{if(o.dataset.required)return;if(e.target===o||e.target.closest('.close'))closeModals();});});
$('#btn-help').onclick=()=>openModal('help');
$('#btn-stats').onclick=()=>openModal('stats');
$('#btn-settings').onclick=()=>{openModal('settings');renderCode();};

function renderStats(){
  $('#stats-h').hidden=false;$('#stats-h').textContent='Your Statistics';
  $('#stats-personal').hidden=false;$('#end-panel').hidden=true;
  $('#modal-stats').classList.remove('end-open');
  $('#rot-box').hidden=true;$('#rem-box').hidden=true;$('#stats-footer').hidden=true;
  $('#st-played').textContent=stats.played;
  $('#st-win').textContent=stats.played?Math.round(stats.wins/stats.played*100):0;
  $('#st-cur').textContent=stats.cur;$('#st-max').textContent=stats.max;
  const max=Math.max(1,...stats.dist),d=$('#dist');d.innerHTML='';
  stats.dist.forEach((n,i)=>{const row=document.createElement('div');row.className='drow';
    const hl=state.status==='won'&&state.guesses.length===i+1;
    row.innerHTML=`<div class="g">${i+1}</div><div class="barw"><div class="bar${hl?' hl':''}" style="width:${Math.max(7,Math.round(n/max*100))}%">${n}</div></div>`;d.appendChild(row);});
}
function alltimeHTML(rows,compact){const me=(username||'').toLowerCase();
  if(!rows.length)return '<div class="board-empty">No results yet.</div>';
  const av=compact?20:26;
  return rows.map(r=>{const mine=r.username.toLowerCase()===me;
    return `<div class="brow${mine?' me':''}"><div class="rk">${r.rank}</div><div class="nm">${avatarHTML(r.username,r.avatar_url,av)}${nameHTML(r.username,false)}</div><div class="vl">${r.wins} wins${bonusMark(r.bonus_pts)}<small>${r.win_pct}% · ${r.avg_guesses??'–'} avg · 🔥${r.current_streak}</small></div></div>`;}).join('');}
function dailyEndHTML(rows,live){const me=(username||'').toLowerCase();
  const av=20;
  const liveH=(live||[]).map(r=>`<div class="brow"><div class="rk">•</div><div class="nm">${avatarHTML(r.username,r.avatar_url,av)}${nameHTML(r.username,false)}</div><div class="vl">…</div></div>`).join('');
  const fin=rows.map(r=>{const mine=r.username.toLowerCase()===me;
    return `<div class="brow${mine?' me':''}"><div class="rk">${r.rank}</div><div class="nm">${avatarHTML(r.username,r.avatar_url,av,leaveTitle(r))}${nameHTML(r.username,false)}</div><div class="vl">${r.won?r.guesses:'X'}/6${bonusMark(r.bonus_pts)}<small>${new Date(r.finished_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small></div></div>`;}).join('');
  return liveH+fin||'<div class="board-empty">No results yet.</div>';}
let endTab='all';
async function loadEndBoard(){const list=$('#end-board-list');if(!list)return;
  list.innerHTML='<div class="board-empty">Loading…</div>';
  const tab=endTab;
  try{if(!rotTried)await loadRot();await refreshOnline();
    if(tab!==endTab)return;
    if(tab==='tourney'){
      list.classList.add('tourney-list');
      list.innerHTML=tournamentHTML(await rpc('get_tournament_board',{p_limit:50,p_device:deviceId})||[]);
    }else if(tab==='today'){
      list.classList.remove('tourney-list');
      const rows=await rpc('get_today_board',{p_puzzle:puzzleNo,p_limit:50,p_device:deviceId})||[];
      if(tab!==endTab)return;
      const names=new Set(rows.map(r=>String(r.username).toLowerCase()));
      const live=(onlineRows||[]).filter(r=>!names.has(String(r.username).toLowerCase()));
      list.innerHTML=dailyEndHTML(rows,live);
    }else{list.classList.remove('tourney-list');list.innerHTML=alltimeHTML(await rpc('get_alltime_board',{p_limit:50,p_device:deviceId}),true);}
  }catch(e){if(tab===endTab)list.innerHTML='<div class="board-empty">Leaderboard unavailable right now. Check your connection.</div>';}}
async function renderEndPanel(){
  endTab='all';
  $('#stats-h').hidden=true;$('#stats-personal').hidden=true;$('#end-panel').hidden=false;$('#stats-footer').hidden=false;
  $('#modal-stats').classList.add('end-open');
  const nm=$('#end-game-name');if(nm)nm.textContent=NAME;
  document.querySelectorAll('.end-tab').forEach(t=>{const on=t.dataset.endtab==='all';t.classList.toggle('active',on);t.setAttribute('aria-selected',on?'true':'false');});
  await refreshTodayUnlock();
  renderRot();renderPickUI();renderRem();
  if(todayUnlocked)loadEndBoard();
  renderBonusEnd();
}
document.querySelectorAll('.end-tab').forEach(t=>t.onclick=()=>{
  endTab=t.dataset.endtab;
  document.querySelectorAll('.end-tab').forEach(x=>{const on=x.dataset.endtab===endTab;x.classList.toggle('active',on);x.setAttribute('aria-selected',on?'true':'false');});
  loadEndBoard();
});
function tick(){const now=new Date(),next=new Date(today.getFullYear(),today.getMonth(),today.getDate()+1);
  let s=Math.max(0,Math.floor((next-now)/1000));if(qs.get('date'))s=Math.max(0,Math.floor((new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)-now)/1000));
  const p=n=>String(n).padStart(2,'0');$('#timer').textContent=`${p(Math.floor(s/3600))}:${p(Math.floor(s/60)%60)}:${p(s%60)}`;
  if(s===0&&!qs.get('date'))setTimeout(()=>location.reload(),1500);}
setInterval(tick,1000);tick();

// ---------- share ----------
function shareText(){const sq={correct:settings.contrast?'🟧':'🟩',present:settings.contrast?'🟦':'🟨',absent:settings.dark?'⬛':'⬜'};
  const n=state.status==='won'?state.guesses.length:'X';
  if(bonusPlay){const ans=bonusAnswer;const row=g=>((state.scores&&state.scores[state.guesses.indexOf(g)])||(ans?score(g,ans):[])).map(s=>sq[s]||'⬜').join('');
    return `${NAME} Christmas Bonus ${n}/6${state.hard?'*':''}${username?' — @'+username:''}\n\n`+state.guesses.map(row).join('\n');}
  return `${NAME} ${puzzleNo.toLocaleString()} ${n}/6${state.hard?'*':''}${username?' — @'+username:''}\n\n`+state.guesses.map(g=>score(g,answer).map(s=>sq[s]).join('')).join('\n');}
async function copy(text){
  try{await navigator.clipboard.writeText(text);return true;}catch(e){}
  try{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();const ok=document.execCommand('copy');ta.remove();return ok;}catch(e){return false;}
}
$('#btn-share').onclick=async()=>{if(bonusSeason()&&!todayUnlocked)return toast('Finish the Christmas Bonus Round to share today’s results',2000);const t=shareText();window.__lastShare=t;
  if(await copy(t))toast('Copied results to clipboard',2000);
  else if(navigator.share){try{await navigator.share({text:t});}catch(e){}}
  else toast('Share failed',2000);};

// ---------- settings ----------
function applySettings(){
  document.body.classList.toggle('dark',settings.dark);document.body.classList.toggle('contrast',settings.contrast);
  document.querySelector('meta[name=theme-color]').content=settings.dark?'#121213':'#ffffff';
  $('#sw-hard').setAttribute('aria-checked',state.status==='playing'&&state.guesses.length?state.hard:settings.hard);$('#sw-dark').setAttribute('aria-checked',settings.dark);$('#sw-contrast').setAttribute('aria-checked',settings.contrast);
  $('#sw-hard').classList.toggle('disabled',state.guesses.length>0&&state.status==='playing');
  save('settings',settings);}
$('#sw-hard').onclick=()=>{
  if(state.guesses.length>0&&state.status==='playing'&&!state.hard)return toast('Hard mode can only be enabled at the start of a round',1500);
  settings.hard=!state.hard;if(state.status==='playing'&&state.guesses.length===0){state.hard=settings.hard;save('state',state);}
  applySettings();$('#sw-hard').setAttribute('aria-checked',settings.hard);};
$('#sw-dark').onclick=()=>{settings.dark=!settings.dark;applySettings();};
$('#sw-contrast').onclick=()=>{settings.contrast=!settings.contrast;applySettings();};
$('#puzzle-no').textContent='#'+puzzleNo;

// help examples
document.querySelectorAll('.ex-row').forEach(r=>{const w=r.dataset.word,[pos,st]=r.dataset.state.split(':');
  [...w].forEach((ch,i)=>{const t=document.createElement('div');t.className='tile';t.textContent=ch;t.dataset.state=i==+pos?st:'tbd';t.style.animation='none';r.appendChild(t);});});

// ---------- username ----------
let afterUserSaved=()=>{};
let username=load('username',null);
const AV_COLORS=['#538d4e','#b59f3b','#3a7ca5','#a0522d','#7b5ea7','#c0504d','#2a9d8f'];
function avatarHTML(name,url,size=26,leftTitle){const s=`width:${size}px;height:${size}px`;
  const cls=leftTitle?'av left-ring':'av';
  const tip=leftTitle?` title="${leftTitle}"`:'';
  if(url)return `<img class="${cls}"${tip} style="${s}" src="${String(url).replace(/"/g,'&quot;')}" alt="" loading="lazy">`;
  let h=0;for(const ch of String(name||'?').toLowerCase())h=(h*31+ch.charCodeAt(0))>>>0;
  return `<span class="${cls}"${tip} style="${s};background:${AV_COLORS[h%AV_COLORS.length]};font-size:${Math.round(size*.46)}px">${String(name||'?').charAt(0).toUpperCase().replace(/[<>&"]/g,'')}</span>`;}
function leaveTitle(r,bonusOnly){
  const daily=!bonusOnly && (+(r&&r.leave_count)||0)>0;
  const bonus=(+(r&&(bonusOnly?r.leave_count:r.bonus_leave_count))||0)>0;
  if(daily&&bonus)return 'Left mid-game';
  if(bonus)return 'Left the Christmas Bonus Round mid-game';
  if(daily)return 'Left mid-game';
  return '';
}
let myAvatar=load('avatar',null);
const USER_RE=/^[A-Za-z0-9_]{2,20}$/;
function renderUser(){const u=username?'@'+username:'';
  $('#hdr-user').textContent=u;$('#hdr-user').hidden=!username;$('#stats-user').textContent=u;$('#set-user').textContent=u;
  $('#set-av').innerHTML=username?avatarHTML(username,myAvatar,44):'';
  const me=$('#wl-me');if(username){me.innerHTML=avatarHTML(username,myAvatar,30)+'<span>@'+username.replace(/[<>&"]/g,'')+'</span>';me.hidden=false;}else me.hidden=true;
  $('#ph-add').textContent=myAvatar?'Change photo':'Add photo';$('#ph-remove').hidden=!myAvatar;}
let signupsOpen=false,knownPlayer=!!(username&&load('userSynced',false));
async function refreshSignupStatus(){
  try{
    const r=await rpc('get_signup_status',{p_device:deviceId});
    signupsOpen=!!(r&&r.signups_open);
    knownPlayer=!!(r&&r.known_player);
    if(r&&r.known_player&&r.username){
      if(username!==r.username){username=r.username;save('username',username);renderUser();}
      save('userSynced',true);save('nameTaken',false);
    }else if(!(username&&load('userSynced',false))){
      knownPlayer=false;
    }
    return r;
  }catch(e){
    if(username&&load('userSynced',false)){knownPlayer=true;return null;}
    signupsOpen=false;knownPlayer=false;return null;
  }
}
function signupsBlocked(){return !knownPlayer&&!signupsOpen;}
function paintClosedScreen(){const el=$('#screen-closed');if(el)el.hidden=!signupsBlocked();}
paintClosedScreen();
function openSignInOnly(){closeModals();const m=$('#modal-user');m.hidden=false;$('#user-form').hidden=true;$('#si-form').hidden=false;$('#user-close').hidden=false;m.dataset.required='';$('#si-err').textContent='';setTimeout(()=>$('#si-user').focus(),50);}
function openUser(changing){if(!changing&&signupsBlocked()){paintClosedScreen();return;}
  closeModals();const m=$('#modal-user');m.hidden=false;$('#si-form').hidden=true;$('#user-form').hidden=false;$('#si-err').textContent='';
  $('#user-close').hidden=!changing;m.dataset.required=changing?'':'1';
  const i=$('#user-input');i.value=username||'';i.classList.remove('bad');$('#user-err').textContent='';
  $('#user-save').textContent=changing?'Save':'Play';setTimeout(()=>i.focus(),50);}
// ---------- sign in with code (move to Home Screen app / new phone) ----------
let myCode=null;
async function fetchCode(){if(!username||!load('userSynced',false))return null;
  if(myCode&&new Date(myCode.expires_at)>new Date(Date.now()+60000))return myCode;
  try{const r=await rpc('get_my_code',{p_device:deviceId});if(r&&r.status==='ok')myCode=r;}catch(e){}return myCode;}
const fmtExp=c=>new Date(c.expires_at).toLocaleString([],{weekday:'short',hour:'numeric',minute:'2-digit'});
async function renderCode(){const v=$('#set-code-val'),d=$('#set-code');const c=await fetchCode();
  if(!c){v.textContent='—';d.textContent='Available once you’re online with a username.';return;}
  v.textContent=c.code;d.textContent=`Use it once to sign in on the Home Screen app or another phone. Valid for 24 hours (until ${fmtExp(c)}).`;}
$('#si-toggle').onclick=()=>{const f=$('#si-form');f.hidden=!f.hidden;$('#user-form').hidden=!f.hidden;if(!f.hidden)setTimeout(()=>$('#si-user').focus(),50);};
function rebuildFromHistory(rows){
  const st={played:0,wins:0,cur:0,max:0,dist:[0,0,0,0,0,0],lastWon:null,lastPlayed:null},hist={};let run=0,prev=null;
  rows.forEach(r=>{st.played++;st.lastPlayed=r.puzzle;hist[r.puzzle]={won:r.won,guesses:r.guesses};
    if(r.won){st.wins++;st.dist[r.guesses-1]++;run=(prev!==null&&r.puzzle===prev+1&&run>0)?run+1:1;st.lastWon=r.puzzle;st.max=Math.max(st.max,run);}else run=0;
    prev=r.puzzle;});
  st.cur=(st.lastWon!==null&&st.lastWon===st.lastPlayed&&st.lastWon>=puzzleNo-1)?run:0;
  return {st,hist};}
$('#si-form').addEventListener('submit',async e=>{e.preventDefault();
  const u=$('#si-user').value.trim(),c=$('#si-code').value.trim().toUpperCase(),err=t=>{$('#si-err').textContent=t;};
  if(!USER_RE.test(u))return err('Enter your username');if(!/^[A-Z0-9]{6}$/.test(c))return err('The code is 6 letters and numbers');
  const btn=$('#si-save');btn.disabled=true;btn.textContent='Signing in…';
  try{const r=await rpc('sign_in',{p_username:u,p_code:c});
    if(r.status!=='ok'){btn.disabled=false;btn.textContent='Sign in';
      return err(r.status==='locked'?'Too many tries. Please wait an hour and try again.':r.status==='expired'?'That code has expired. Get a fresh one from Settings in your other game.':'Username or code is wrong');}
    const rows=await rpc('get_my_history',{p_device:r.device_id});
    const {st,hist}=rebuildFromHistory(rows);const mine=rows.find(x=>x.puzzle===puzzleNo);
    let ns;
    if(mine)ns={puzzle:puzzleNo,guesses:(mine.words||[]).slice(0,6),status:mine.won?'won':'lost',hard:mine.hard_mode,pendingSubmit:false};
    else{ns=Object.assign({},state);if(ns.status!=='playing'){ns.pendingSubmit=true;hist[puzzleNo]={won:ns.status==='won',guesses:ns.guesses.length};}}
    save('device',r.device_id);save('username',r.username);save('userSynced',true);save('nameTaken',false);save('pushSaved',null);
    save('stats',st);save('history',hist);save('state',ns);save('seenHelp',true);
    sessionStorage.setItem('wm-signed-in',r.username);location.reload();
  }catch(x){btn.disabled=false;btn.textContent='Sign in';err('No connection, try again');}
});
if(sessionStorage.getItem('wm-signed-in')){const n=sessionStorage.getItem('wm-signed-in');sessionStorage.removeItem('wm-signed-in');setTimeout(()=>toast('Welcome back, @'+n+'!',2200),300);}

$('#user-form').addEventListener('submit',async e=>{e.preventDefault();
  const v=$('#user-input').value.trim();
  const bad=m=>{$('#user-input').classList.add('bad');$('#user-err').textContent=m;};
  if(!USER_RE.test(v))return bad(v.length<2?'Username must be at least 2 characters':v.length>20?'Username must be 20 characters or fewer':'Use only letters, numbers or _');
  const btn=$('#user-save'),label=btn.textContent;btn.disabled=true;btn.textContent='Checking…';
  let synced=false;
  try{const r=await rpc('claim_username',{p_device:deviceId,p_name:v});
    if(r==='closed'){btn.disabled=false;btn.textContent=label;signupsOpen=false;knownPlayer=false;paintClosedScreen();closeModals();return;}
    if(r==='taken'){btn.disabled=false;btn.textContent=label;return bad('That username is taken');}
    if(r==='invalid'){btn.disabled=false;btn.textContent=label;return bad('Use only letters, numbers or _');}
    if(r==='locked'){btn.disabled=false;btn.textContent=label;return bad('Usernames can’t be changed once set');}
    synced=r==='ok';
  }catch(err){/* offline: keep it locally, sync later */}
  btn.disabled=false;btn.textContent=label;
  const first=!username;username=v;save('username',v);save('userSynced',synced);renderUser();closeModals();
  if(synced)submitResult();
  if(synced){save('nameTaken',false);syncPush();}
  if(first)afterUserSaved(true);
  else{afterUserSaved(false);afterUserSaved=f=>{if(f)openCalendar();};toast(synced?'Username saved':'Saved on this phone (offline)',1400);}});
$('#user-input').addEventListener('input',()=>{$('#user-input').classList.remove('bad');$('#user-err').textContent='';});

// ---------- starting word rotation ----------
let rot=null,rotTried=false;
const answerFor=n=>ANSWERS[((n-1)%ANSWERS.length+ANSWERS.length)%ANSWERS.length];
function seeded(n){let x=(Math.imul(n,2654435761)^0x5bd1e995)>>>0||1;return()=>{x^=x<<13;x>>>=0;x^=x>>>17;x^=x<<5;x>>>=0;return x/4294967296;};}
function fallbackWord(n,avoid){const r=seeded(n);for(let i=0;i<100;i++){const w=ANSWERS[Math.floor(r()*ANSWERS.length)];if(w!==answerFor(n)&&w!==avoid)return w;}return answerFor(n+1)===avoid?'about':answerFor(n+1);}
function prevEffective(n){if(n-1<2)return null;return rot&&rot.prev_word?rot.prev_word:fallbackWord(n-1,null);}
function effectiveStart(){if(!rot||rot.status!=='ok'||puzzleNo<2)return null;
  if(rot.start_status==='chosen')return rot.start_word;
  if(rot.start_status==='skipped')return fallbackWord(puzzleNo,prevEffective(puzzleNo));return null;}
const startPending=()=>puzzleNo>=2&&!rotTried&&state.guesses.length===0;
function applyStart(){
  const w=effectiveStart();
  if(w&&state.status==='playing'&&state.guesses.length===0&&!current){
    state.guesses.push(w);state.startWord=w;state.startBy=rot.start_by;state.startSkipped=rot.start_status==='skipped';save('state',state);pushLive();
    const res=score(w,answer);rows[0].tiles.forEach((t,i)=>{t.textContent=w[i];setTimeout(()=>{t.classList.add('flip-in');
      setTimeout(()=>{t.classList.remove('flip-in');t.dataset.state=res[i];t.classList.add('flip-out');setTimeout(()=>t.classList.remove('flip-out'),250);},250);},i*200);});
    setTimeout(()=>colorKeys(w,res),1300);}
  renderStartLabel();}
function isMyPendingPick(){return !!(rot&&rot.status==='ok'&&rot.next_by&&!rot.next_chosen&&(rot.can_nominate||rot.my_turn||(username&&String(rot.next_by).toLowerCase()===String(username).toLowerCase())));}
function renderPickUI(){const b=$('#end-pick');if(b)b.hidden=!isMyPendingPick();renderStartLabel();renderCalPoke();
  if(!$('#modal-stats').hidden&&!$('#end-panel').hidden)renderRot();}
function openNominate(){if(!isMyPendingPick())return;openModal('nominate');const err=$('#nom-err');if(err)err.textContent='';const i=$('#nom-input');if(i){i.value='';i.classList.remove('bad');setTimeout(()=>i.focus(),50);}updateNomReady();}
function updateNomReady(){const i=$('#nom-input'),b=$('#nom-save'),hint=$('#nom-hint');if(!b)return;
  const w=((i&&i.value)||'').trim().toLowerCase();
  const ok=/^[a-z]{5}$/.test(w)&&VALID.has(w);
  b.disabled=!ok;b.classList.toggle('is-ready',ok);
  if(i)i.classList.toggle('bad',w.length===5&&!ok);
  if(hint){if(w.length===5&&!ok){hint.textContent='Not in word list';hint.hidden=false;}else{hint.textContent='';hint.hidden=true;}}}
function renderStartLabel(){const el=$('#start-label');
  let today='';
  if(state.startWord&&state.startBy)today=state.startSkipped?`@${esc(state.startBy)} skipped their turn, so today’s starting word is random 🎲`:`Starting word chosen by <b>@${esc(state.startBy)}</b>`;
  let next='';
  if(rot&&rot.status==='ok'&&rot.next_by){const mine=!!(rot.my_turn||rot.can_nominate||(username&&String(rot.next_by).toLowerCase()===String(username).toLowerCase()));
    if(mine&&!rot.next_chosen)next=`<button type="button" class="next-pick next-pick-btn" data-pick>Your pick tomorrow — Tap to choose</button>`;
    else next=mine?'You’ve locked in tomorrow’s word':`Tomorrow’s word: <b>@${esc(rot.next_by)}</b>’s pick`;}
  if(!today&&!next){el.hidden=true;el.innerHTML='';return;}
  el.innerHTML=today+(next?`<div class="next-pick">${next}</div>`:'');el.hidden=false;}
async function loadRot(){
  try{rot=await rpc('get_rotation_state',{p_puzzle:puzzleNo,p_device:deviceId});}catch(e){rot=null;}
  rotTried=true;applyStart();renderPickUI();
  if(pickFromLink()&&isMyPendingPick()){document.querySelectorAll('.screen').forEach(sc=>sc.hidden=true);try{history.replaceState({},'',location.pathname+(location.hash||''));}catch(e){}openNominate();}
  else if(pokeFromLink())maybeShowPoke();}
function renderTurnNotes(){if(!$('#modal-stats').hidden&&!$('#end-panel').hidden)renderRot();}
function renderRot(){const box=$('#rot-box');
  if(!rot||rot.status!=='ok'||!rot.next_by){box.hidden=true;return;}
  if(isMyPendingPick()){box.hidden=true;return;}
  box.hidden=false;
  if(rot.my_turn)box.innerHTML='<div class="rot-s">✓ You’ve locked in tomorrow’s starting word. No peeking!</div>';
  else{box.innerHTML=`<div class="rot-s">Tomorrow’s starting word: <b>@${esc(rot.next_by)}</b>’s pick ${rot.next_chosen?'✓':'(not chosen yet)'}</div>`+pokeBtnHTML();bindPokeBtn(box);}}
async function nominate(e){e.preventDefault();
  const input=$('#nom-input')||$('#rot-input'),errEl=$('#nom-err')||$('#rot-err'),saveBtn=$('#nom-save')||$('#rot-save');
  const w=(input?input.value:'').trim().toLowerCase(),err=t=>{if(errEl)errEl.textContent=t;if(input)input.classList.add('bad');updateNomReady();};
  if(!/^[a-z]{5}$/.test(w)||!VALID.has(w)){updateNomReady();return;}
  if(w===answerFor(puzzleNo+1))return err('Sneaky! That word can’t be used. Try another');
  if(w===(state.startWord||null))return err('That was today’s starting word. Pick a different one');
  if(saveBtn)saveBtn.disabled=true;
  try{const r=await rpc('submit_start_word',{p_device:deviceId,p_puzzle:puzzleNo+1,p_word:w});
    const m={ok:null,already_set:'Already chosen',not_your_turn:'It’s not your turn',not_finished:'Finish today’s puzzle first',too_late:'Too late, the day has ended',same_as_yesterday:'That was today’s starting word. Pick a different one',invalid:'Not a real word'};
    if(r==='ok'){toast('Locked in! Tomorrow starts with '+w.toUpperCase(),2500);closeModals();if(state.status!=='playing')setTimeout(()=>continueAfterDaily(),0);}
    else err(m[r]||'Something went wrong');
  }catch(x){err('No connection, try again');}
  if(saveBtn)saveBtn.disabled=false;
  if(rot)await loadRot();}


function brisbaneHour(){return Number(new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Brisbane',hour:'numeric',hourCycle:'h23'}).format(new Date()));}
function pokeOn(){return !!(rot&&rot.status==='ok'&&rot.next_by&&!rot.next_chosen&&!rot.my_turn&&(rot.poke_open||brisbaneHour()>=19));}
function pokeBtnHTML(){if(!pokeOn())return '';return rot.poked?'<div class="poke-done">Poked ✓</div>':`<button type="button" class="poke-btn" data-poke>👉 Poke @${esc(rot.next_by)} to pick tomorrow’s word</button>`;}
function bindPokeBtn(root){const b=root&&root.querySelector('[data-poke]');if(b)b.onclick=()=>doPoke();}
function renderCalPoke(){const el=$('#cal-poke');if(!el)return;
  if(isMyPendingPick()){el.hidden=false;el.innerHTML='<button type="button" class="btn-primary" id="cal-pick-btn" style="height:48px;font-size:16px">Pick tomorrow’s word</button>';$('#cal-pick-btn').onclick=()=>openNominate();return;}
  if(!pokeOn()){el.hidden=true;el.innerHTML='';return;}el.hidden=false;el.innerHTML=pokeBtnHTML();bindPokeBtn(el);}
function renderPokeModal(){if(!rot||!rot.next_by)return;$('#poke-h').textContent='Poke @'+rot.next_by+'?';$('#poke-copy').textContent='They haven’t picked tomorrow’s starting word yet. Send them a notification.';$('#poke-send').textContent='👉 Poke @'+rot.next_by;$('#poke-send').disabled=!!rot.poked;}
function maybeShowPoke(){if(!pokeOn()||rot.poked)return false;
  const fromLink=pokeFromLink();
  if(!fromLink&&(state.status==='playing'||load('pokeDismissed',null)===dayKey()))return false;
  if(!$('#modal-user').hidden&&$('#modal-user').dataset.required)return false;
  if(fromLink){document.querySelectorAll('.screen').forEach(sc=>sc.hidden=true);try{history.replaceState({},'',location.pathname+(location.hash||''));}catch(e){}pokeFromMsg=false;}
  openModal('poke');renderPokeModal();return true;}
async function afterFinish(){if(bonusPlay){afterBonusFinish();return;}if(!rotTried)await loadRot();if(isMyPendingPick()){openNominate();return;}await continueAfterDaily();}
function dismissPoke(){save('pokeDismissed',dayKey());closeModals();if(state.status!=='playing')openModal('end');}
async function doPoke(){if(!deviceId||!pokeOn()||rot.poked)return;
  document.querySelectorAll('[data-poke],#poke-send').forEach(b=>b.disabled=true);
  try{const r=await fetch(POKE_FN,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({device_id:deviceId})});
    const d=await r.json();
    if(d.status==='ok'||d.status==='already_poked'){if(rot)rot.poked=true;toast('Poked @'+rot.next_by+'!',1600);renderCalPoke();renderRot();if(!$('#modal-poke').hidden)dismissPoke();}
    else if(d.status==='already_chosen'||d.status==='too_early'||d.status==='too_late'||d.status==='no_nominator'){toast(d.status==='already_chosen'?'They already picked a word':'Poke isn’t available right now',1800);await loadRot();}
    else{toast('Couldn’t send the poke',1600);document.querySelectorAll('[data-poke],#poke-send').forEach(b=>b.disabled=false);}
  }catch(e){toast('No connection, try again',1600);document.querySelectorAll('[data-poke],#poke-send').forEach(b=>b.disabled=false);}
}

// ---------- reminders (web push) ----------
const VAPID_PUBLIC='BO6krdLS-R2FiMEn2uLsonpef2YWIjdgEqq25qRz1aFVhRzYvY3k1Hsu4hkMcBstAyraC0DraAItqEmeF7_0Qds';
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isStandalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
const pushSupported='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
let swReg=null;
const dayKey=()=>{const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();};
function keyBytes(s){const b=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(b,c=>c.charCodeAt(0));}
async function getSub(){const reg=swReg||await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription())||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(VAPID_PUBLIC)});}
async function saveSub(sub){if(!username||!load('userSynced',false))return;const j=sub.toJSON();
  try{const r=await rpc('save_push_subscription',{p_device:deviceId,p_endpoint:j.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth});if(r==='ok')save('pushSaved',j.endpoint);}catch(e){}}
async function syncPush(){if(!pushSupported||Notification.permission!=='granted')return;try{const s=await getSub();if(load('pushSaved',null)!==s.endpoint)await saveSub(s);}catch(e){}renderRem();}
async function enablePush(){if(!pushSupported)return 'unsupported';
  const p=await Notification.requestPermission();if(p!=='granted'){renderRem();return p;}
  try{await saveSub(await getSub());}catch(e){}renderRem();return 'granted';}
function renderRem(){const box=$('#rem-box');if(!box)return;
  if(state.status==='playing'){box.hidden=true;return;}
  if(isIOS&&!isStandalone){box.innerHTML='🔔 Want daily reminders? Tap <b>Share</b> then <b>Add to Home Screen</b>, open Wordle Masters from your Home Screen and turn them on there.<div class="code-line" id="hint-code" hidden></div>';box.hidden=false;
    fetchCode().then(c=>{const el=$('#hint-code');if(c&&el){el.innerHTML=`Your code: <b>${c.code}</b>. You’ll need it once in the Home Screen app, with your username @${esc(username)}. Valid for 24 hours.`;el.hidden=false;}});return;}
  if(!pushSupported||Notification.permission==='denied'){box.hidden=true;return;}
  if(Notification.permission==='granted'&&load('pushSaved',null)){box.innerHTML='🔔 Reminders are on';box.hidden=false;return;}
  box.innerHTML='<button class="btn-small" id="rem-btn">🔔 Turn on reminders</button>';box.hidden=false;
  $('#rem-btn').onclick=async()=>{const r=await enablePush();toast(r==='granted'?'Reminders on! See you at 6pm 😉':'Reminders not turned on',2000);};}
$('#rem-allow').onclick=async()=>{$('#modal-rem').hidden=true;const r=await enablePush();if(r==='granted')toast('Reminders on! See you at 6pm 😉',2000);};
$('#rem-later').onclick=()=>{save('remDismissed',dayKey());$('#modal-rem').hidden=true;};
$('#poke-later').onclick=dismissPoke;$('#poke-send').onclick=()=>doPoke();
$('#end-pick-btn')&&($('#end-pick-btn').onclick=()=>openNominate());
$('#nom-form')&&$('#nom-form').addEventListener('submit',nominate);
$('#nom-input')&&$('#nom-input').addEventListener('input',updateNomReady);
$('#photo-upload')&&($('#photo-upload').onclick=()=>$('#ph-input').click());
$('#photo-later')&&($('#photo-later').onclick=dismissPhotoPrompt);
$('#modal-photo')&&$('#modal-photo').addEventListener('click',e=>{if(e.target===$('#modal-photo')||e.target.closest('.close'))save('photoPromptSeen',true);});

$('#start-label')&&$('#start-label').addEventListener('click',e=>{if(e.target.closest('[data-pick]'))openNominate();});
$('#modal-nominate')&&$('#modal-nominate').addEventListener('click',e=>{if(e.target===$('#modal-nominate')||e.target.closest('.close')){if(state.status!=='playing')setTimeout(()=>continueAfterDaily(),0);}});

$('#modal-poke').addEventListener('click',e=>{if(e.target===$('#modal-poke')||e.target.closest('.close'))dismissPoke();});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js',{scope:'./'}).then(r=>{swReg=r;syncPush();}).catch(()=>{});
if(isStandalone&&pushSupported&&Notification.permission==='default'&&load('remDismissed',null)!==dayKey())$('#modal-rem').hidden=false;

// ---------- mid-game leave penalty (red ring around the avatar) ----------
// 10-second grace period, decided by timestamps (not timers): iOS can freeze background timers,
// and a brief auto-lock or Notification/Control Center swipe should not count as leaving.
const LEAVE_GRACE_MS=10000;
let leaveEntered=false,leaveGraceTimer=null;
const leaveId=()=>((crypto.randomUUID?crypto.randomUUID():String(Date.now())+Math.random().toString(16).slice(2))).replace(/-/g,'').slice(0,32);
function leavePlayerGuesses(){const g=state.guesses||[];return (state.startWord&&g[0]===state.startWord)?Math.max(0,g.length-1):g.length;}
function leaveRound(){
  if(bonusPlay){const y=bonusMeta&&bonusMeta.year,d=bonusMeta&&bonusMeta.day;return y&&d?{mode:'bonus',round:y*100+d}:null;}
  return {mode:'daily',round:puzzleNo};
}
function leaveBoardVisible(){
  if(document.querySelector('.screen:not([hidden])'))return false;
  const um=$('#modal-user');if(um&&!um.hidden&&um.dataset.required)return false;
  return true;
}
function leaveArmed(){
  if(!username||!load('userSynced',false))return false;
  if(typeof signupsBlocked==='function'&&signupsBlocked())return false;
  if(state.status!=='playing')return false;
  if(!leaveRound())return false;
  if(leavePlayerGuesses()>=1)return true;      // resumed unfinished round with a guess: armed on load
  return leaveEntered&&leaveBoardVisible();    // otherwise only once they've clicked into the live board
}
function leaveLog(){const v=load('leaveLog',{});return v&&typeof v==='object'?v:{};}
function leaveKey(r){return r.mode+':'+r.round;}
function leaveCountLocal(r){const e=leaveLog()[leaveKey(r)];return e&&Array.isArray(e.events)?e.events.length:0;}
const leaveInFlight=new Set();
function leaveSend(r,id){
  if(leaveInFlight.has(id))return;
  leaveInFlight.add(id);
  try{
    fetch(SB_URL+'/rest/v1/rpc/'+(LS==='wordlemasters:'?'wm_':'')+'record_mid_game_leave',{method:'POST',keepalive:true,
      headers:{'apikey':SB_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({p_device:deviceId,p_mode:r.mode,p_round:r.round,p_event:id})})
    .then(res=>res.ok?res.json():null).then(j=>{
      if(!j||(j.status!=='ok'&&j.status!=='finished'))return;
      const log=leaveLog(),k=leaveKey(r);if(!log[k])return;
      (log[k].events||[]).forEach(ev=>{if(ev.id===id)ev.synced=true;});
      log[k].server=Math.max(log[k].server||0,+j.leave_count||0);
      save('leaveLog',log);
    }).catch(()=>{}).finally(()=>leaveInFlight.delete(id));
  }catch(e){leaveInFlight.delete(id);}
}
function leaveSyncPending(){
  const log=leaveLog();
  Object.keys(log).forEach(k=>{
    const [mode,round]=k.split(':');
    (log[k].events||[]).forEach(ev=>{if(!ev.synced)leaveSend({mode,round:+round},ev.id);});
  });
}
// pending hidden period: {mode, round, hiddenAt, id, recorded}
function leavePendingGet(){const p=load('leavePending',null);return p&&typeof p==='object'&&p.mode&&p.round&&p.hiddenAt&&p.id?p:null;}
function leavePendingClear(){if(leaveGraceTimer){clearTimeout(leaveGraceTimer);leaveGraceTimer=null;}try{localStorage.removeItem(LS+'leavePending');}catch(e){}}
function leavePendingMatches(p,r){return !!(p&&r&&p.mode===r.mode&&+p.round===+r.round);}
function leaveToast(){
  const t=document.createElement('div');t.className='toast leave-toast';
  t.textContent='⚠️ You left mid-game — your photo will show a red ring today';
  $('#toaster').prepend(t);setTimeout(()=>{t.classList.add('fade');setTimeout(()=>t.remove(),300);},4200);
}
// Record the pending leave once, keyed by its id (local log + server are both idempotent on the id).
function leaveFinalize(p){
  const r={mode:p.mode,round:+p.round},log=leaveLog(),k=leaveKey(r);
  if(!log[k]||!Array.isArray(log[k].events))log[k]={events:[]};
  if(!log[k].events.some(ev=>ev.id===p.id)){log[k].events.push({id:p.id,synced:false});save('leaveLog',log);}
  leaveSend(r,p.id);
}
function leaveCancelGraceTimer(){if(leaveGraceTimer){clearTimeout(leaveGraceTimer);leaveGraceTimer=null;}}
// Round finished (win or loss): drop any pending hidden period for it so no late leave can be recorded.
function leaveRoundFinished(r){
  const p=leavePendingGet();
  if(p&&(!r||leavePendingMatches(p,r)))leavePendingClear();
}
function leaveHidden(){
  if(!leaveArmed())return;
  const r=leaveRound();if(!r)return;
  let p=leavePendingGet();
  if(p&&!leavePendingMatches(p,r)){leavePendingClear();p=null;}
  if(!p){p={mode:r.mode,round:r.round,hiddenAt:Date.now(),id:leaveId(),recorded:false};save('leavePending',p);}
  // best-effort background trigger (desktop timers keep running); the timestamp decides on return either way
  leaveCancelGraceTimer();
  if(p.recorded)return;
  const wait=Math.max(0,LEAVE_GRACE_MS-(Date.now()-p.hiddenAt));
  leaveGraceTimer=setTimeout(()=>{
    leaveGraceTimer=null;
    if(document.visibilityState!=='hidden')return;
    const cur=leavePendingGet();
    if(!cur||cur.id!==p.id||cur.recorded)return;
    if(Date.now()-cur.hiddenAt<LEAVE_GRACE_MS)return;
    if(!leaveArmed()||!leavePendingMatches(cur,leaveRound())){leavePendingClear();return;}
    leaveFinalize(cur);cur.recorded=true;save('leavePending',cur);
  },wait+50);
}
// Player is back (visible / pageshow / fresh load). Returns true if a leave was confirmed now.
function leaveCheckReturn(){
  if(document.visibilityState==='hidden')return false;
  leaveCancelGraceTimer();
  const p=leavePendingGet();
  if(!p)return false;
  const r=leaveRound();
  if(!r||!leavePendingMatches(p,r))return false;          // other round (e.g. bonus not opened yet): decide later
  if(state.status!=='playing'){leavePendingClear();return false;}   // round finished: never a late leave
  const long=Date.now()-(+p.hiddenAt)>=LEAVE_GRACE_MS;
  leavePendingClear();
  if(!long&&!p.recorded)return false;                     // forgiven: under 10 seconds
  if(!p.recorded)leaveFinalize(p);
  leaveToast();
  return true;
}
function leaveReturned(){leaveCheckReturn();leaveSyncPending();}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')leaveHidden();else leaveReturned();});
window.addEventListener('pagehide',()=>leaveHidden());
window.addEventListener('pageshow',()=>{leaveReturned();});
document.addEventListener('pointerdown',()=>{if(leaveBoardVisible()&&state.status==='playing')leaveEntered=true;},true);
document.addEventListener('keydown',()=>{if(leaveBoardVisible()&&state.status==='playing')leaveEntered=true;},true);
setTimeout(()=>{
  const shown=leaveCheckReturn();
  leaveSyncPending();
  const r=leaveRound();
  if(!shown&&r&&state.status==='playing'&&leavePlayerGuesses()>=1&&leaveCountLocal(r)>0&&!sessionStorage.getItem(LS+'leaveNotice:'+leaveKey(r))){
    try{sessionStorage.setItem(LS+'leaveNotice:'+leaveKey(r),'1');}catch(e){}
    leaveToast();
  }
},1500);

// ---------- result submission ----------
async function submitResult(){
  leaveSyncPending();
  if(!state.pendingSubmit||!username||!load('userSynced',false))return;
  try{const res=await rpc('submit_result',{p_device:deviceId,p_puzzle:state.puzzle,p_won:state.status==='won',p_guesses:state.status==='won'?state.guesses.length:6,p_hard:!!state.hard,p_words:state.guesses.slice(0,6)});
    if(res==='ok'||res==='duplicate'||res==='invalid'){state.pendingSubmit=false;save('state',state);loadRot();}
    else if(res==='no_player'){save('userSynced',false);syncUser();}
  }catch(e){/* offline: retry on next load */}
}
async function syncUser(){
  if(!username||load('userSynced',false))return submitResult();
  try{const r=await rpc('claim_username',{p_device:deviceId,p_name:username});
    if(r==='ok'){save('userSynced',true);save('nameTaken',false);knownPlayer=true;submitResult();syncPush();}
    else if(r==='taken')save('nameTaken',true);
    else if(r==='closed'){signupsOpen=false;knownPlayer=false;clearLocalIdentity();paintClosedScreen();}
  }catch(e){}
}

// ---------- leaderboard modal ----------
let boardTab='today';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pokeFromLink=()=>qs.get('poke')==='1'||!!pokeFromMsg;
const pickFromLink=()=>qs.get('pick')==='1';
let pokeFromMsg=false,onlineRows=[],onlineMap=new Map();
const presenceOf=n=>onlineMap.get(String(n||'').toLowerCase())||'';
const isPicker=n=>!!(rot&&rot.next_by&&String(n||'').toLowerCase()===String(rot.next_by).toLowerCase());
const presenceSig=()=>[...onlineMap.entries()].map(([n,s])=>n+':'+s).sort().join();
function dotHTML(st){return st==='live'?'<span class="on-dot" title="Live now"></span>':st==='idle'?'<span class="on-dot idle" title="Started, not finished"></span>':'';}
function nameHTML(name,btn){const st=presenceOf(name),pick=isPicker(name);
  const inner=dotHTML(st)+'@'+esc(name);
  const cls=(btn?'pname':'uname')+(st?' '+st:'')+(pick?' picker':'');
  return btn?`<button type="button" class="${cls}" data-user="${esc(name)}">${inner}</button>`:`<span class="${cls}">${inner}</span>`;}
async function refreshOnline(){try{onlineRows=await rpc('get_online',{p_puzzle:puzzleNo,p_device:deviceId})||[];
  onlineMap=new Map(onlineRows.map(r=>[String(r.username).toLowerCase(),r.status==='idle'?'idle':'live']));}catch(e){onlineRows=[];onlineMap=new Map();}}
function paintPresence(){document.querySelectorAll('.pname,.uname,#pb-title').forEach(el=>{
  const name=(el.dataset.user||el.textContent.replace(/^@/,'')).trim();if(!name)return;el.dataset.user=name;
  const st=presenceOf(name);el.classList.toggle('live',st==='live');el.classList.toggle('idle',st==='idle');el.classList.toggle('picker',isPicker(name));
  let d=el.querySelector('.on-dot');
  if(!st){if(d)d.remove();return;}
  if(!d){d=document.createElement('span');el.insertBefore(d,el.firstChild);}
  d.className='on-dot'+(st==='idle'?' idle':'');d.title=st==='idle'?'Started, not finished':'Live now';});}
if(!paintPresence._t)paintPresence._t=setInterval(async()=>{
  if(document.hidden)return;
  const board=!$('#modal-board').hidden,day=!$('#modal-day').hidden,pb=!$('#modal-pboard').hidden,end=!$('#modal-stats').hidden&&!$('#end-panel').hidden;
  if(!board&&!day&&!pb&&!end)return;
  const prev=presenceSig();await refreshOnline();
  if(presenceSig()===prev){paintPresence();return;}
  if(board)loadBoard();
  if(day){const n=Number(($('#day-h').textContent.match(/\d+/)||[0])[0]);if(n)openDay(n);}
  if(pb||end)paintPresence();
},8000);
async function loadBoard(){
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.dataset.tab===boardTab));
  await refreshTodayUnlock();
  const list=$('#board-list'),sub=$('#board-sub');list.innerHTML='<div class="board-empty">Loading…</div>';
  sub.textContent=boardTab==='tourney'?'Christmas Tournament · bonus points, 1–25 December':boardTab==='today'?`Puzzle #${puzzleNo} · fewest guesses, then earliest finish`:'Most wins, then bonus points, then win %, then avg guesses';
  const tab=boardTab;
  try{if(!rotTried)await loadRot();if(tab==='today')await refreshOnline();
    const rows=tab==='tourney'?await rpc('get_tournament_board',{p_limit:50,p_device:deviceId}):tab==='today'?await rpc('get_today_board',{p_puzzle:puzzleNo,p_limit:50,p_device:deviceId}):await rpc('get_alltime_board',{p_limit:50,p_device:deviceId});
    if(tab!==boardTab)return;
    list.classList.toggle('tourney-list',tab==='tourney');
    const me=(username||'').toLowerCase();
    const fin=new Set(rows.map(r=>r.username.toLowerCase()));
    const pending=tab==='today'?onlineRows.filter(r=>!fin.has(String(r.username).toLowerCase())):[];
    const liveNow=pending.filter(r=>r.status!=='idle'), idle=pending.filter(r=>r.status==='idle');
    if(!rows.length&&!pending.length){list.innerHTML='<div class="board-empty">'+(tab==='tourney'?'No tournament points yet. Win a Christmas bonus round to get on the board.':tab==='today'?'No results yet today. Be the first!':'No results yet.')+'</div>';return;}
    const pendRow=r=>`<div class="brow"><div class="rk">•</div><div class="nm">${avatarHTML(r.username,r.avatar_url)}${nameHTML(r.username,true)}</div><div class="vl">…</div></div>`;
    const liveHtml=(liveNow.length?'<div class="live-h"><span class="on-dot"></span>Playing now</div>'+liveNow.map(pendRow).join(''):'')+(idle.length?'<div class="live-h"><span class="on-dot idle"></span>Started, not finished</div>'+idle.map(pendRow).join(''):'')+((liveNow.length||idle.length)&&rows.length?'<div class="live-h">Finished</div>':'');
    list.innerHTML=liveHtml+(tab==='today'?rows.map(r=>{const mine=r.username.toLowerCase()===me;
      return `<div class="brow${mine?' me':''}"><div class="rk">${r.rank}</div><div class="nm">${avatarHTML(r.username,r.avatar_url,26,leaveTitle(r))}${nameHTML(r.username,true)}${r.hard_mode?'<span class="hm">★ hard</span>':''}</div><div class="vl">${r.won?r.guesses:'X'}/6${bonusMark(r.bonus_pts)}<small>${new Date(r.finished_at).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}</small></div></div>`;}).join(''):tab==='tourney'?tournamentHTML(rows):alltimeHTML(rows));
  }catch(e){if(tab===boardTab)list.innerHTML='<div class="board-empty">Leaderboard unavailable right now. Check your connection.</div>';}
}
$('#btn-board').onclick=()=>{openModal('board');loadBoard();};
// ---------- view another player's board (today only, after you finish) ----------
$('#board-list').addEventListener('click',e=>{const b=e.target.closest('.pname');if(b&&boardTab==='today')viewPlayer(b.dataset.user);});
let pbFrom='board',pbPuzzle=0;
async function viewPlayer(name,p=puzzleNo,from='board'){pbFrom=from;pbPuzzle=p;const tok=++pbTok;
  openModal('pboard');$('#pb-title').dataset.user=name;$('#pb-title').textContent='@'+name;paintPresence();$('#pb-result').textContent='';$('#pb-av').innerHTML='';const grid=$('#pb-grid');
  $('#pb-back').innerHTML=from==='day'?'&#8249; Puzzle #'+p:'&#8249; Leaderboard';
  const msg=t=>{grid.innerHTML=`<div class="board-empty">${t}</div>`;};
  if(p>=puzzleNo&&state.status==='playing')return msg("Finish today's puzzle to see everyone's guesses");
  msg('Loading…');
  try{if(p===puzzleNo)await refreshOnline();paintPresence();
    const r=await rpc('get_player_board',{p_viewer:deviceId,p_username:name,p_puzzle:p});
    if(r.status==='locked')return msg("Finish today's puzzle to see everyone's guesses");
    if(r.status==='ok')$('#pb-av').innerHTML=avatarHTML(r.username,r.avatar_url,56);
    if(r.status!=='ok'||!r.words)return msg(r.status==='ok'?`${r.won?r.guesses:'X'}/6. This board wasn’t saved.`:'Board not available.');
    renderPB(r,p);
    if(r.in_progress)livePoll(name,p,tok);
  }catch(e){msg('Couldn’t load this board. Check your connection.');}
}
let pbTok=0;
function renderPB(r,p){const ans=answerFor(p),words=r.words||[];
  $('#pb-result').innerHTML=r.in_progress?'<span class="live-dot"></span>LIVE · '+words.length+'/6':(r.won?r.guesses:'X')+'/6'+(r.hard_mode?' ★ hard':'');
  let html='';for(let i=0;i<6;i++){const w=words[i];const res=w?score(w,ans):null;const ty=(r.in_progress&&i===words.length)?(r.typing||''):'';
    html+='<div class="pb-row">'+[0,1,2,3,4].map(j=>w?`<div class="tile" data-state="${res[j]}">${w[j]}</div>`:`<div class="tile" data-state="${ty[j]?'tbd':'empty'}">${ty[j]||''}</div>`).join('')+'</div>';}
  $('#pb-grid').innerHTML=html;}
async function livePoll(name,p,tok){
  while(tok===pbTok&&!$('#modal-pboard').hidden){await new Promise(r=>setTimeout(r,800));
    if(tok!==pbTok||$('#modal-pboard').hidden||document.hidden)continue;
    try{const r=await rpc('get_player_board',{p_viewer:deviceId,p_username:name,p_puzzle:p});
      if(tok!==pbTok)return;if(r.status==='ok'){renderPB(r,p);if(!r.in_progress)return;}}catch(e){}}}
$('#pb-back').onclick=()=>{if(pbFrom==='day')openDay(pbPuzzle);else{openModal('board');loadBoard();}};

// ---------- past days (read-only) ----------
const dayDate=n=>new Date(2026,10,14+n-1).toLocaleDateString('en-AU',{weekday:'short',day:'numeric',month:'short'}).replace(',','');
async function openDay(n){openModal('day');
  await refreshTodayUnlock();
  $('#day-h').textContent='Puzzle #'+n;$('#day-date').textContent=dayDate(n)+' · fewest guesses, then earliest finish';
  const st=$('#day-start'),list=$('#day-list'),dayBonus=$('#day-bonus');st.textContent='';list.innerHTML='<div class="board-empty">Loading…</div>';
  if(dayBonus)dayBonus.hidden=true;
  const dayLock=$('#day-lock'),dayLabel=document.querySelector('#modal-day .day-label'),dayAns=$('#day-ans'),dayStart=$('#day-start');
  const lockToday=n===puzzleNo&&bonusSeason()&&!todayUnlocked;
  if(dayLock)dayLock.hidden=!lockToday;
  [dayLabel,dayAns,dayStart,list].forEach(el=>{if(el)el.classList.toggle('locked-hide',!!lockToday);});
  if(lockToday){if(dayAns)dayAns.innerHTML='';return;}
  const ans=answerFor(n);if(dayAns)dayAns.innerHTML=[...ans].map(ch=>`<div class="tile" data-state="correct">${ch}</div>`).join('');
  const offerBonusCta=(async()=>{
    if(n!==puzzleNo||state.status==='playing'||!bonusSeason()||!dayBonus)return;
    try{const b=await fetchBonusStatus();
      if(b&&b.status==='ok'&&!b.played){bonusMeta={year:b.year,day:b.day};dayBonus.hidden=false;setBonusEntry(true);}
    }catch(e){}
  })();
  try{const [d,rows]=await Promise.all([rpc('get_day_start',{p_puzzle:n}),rpc('get_today_board',{p_puzzle:n,p_limit:100,p_device:deviceId})]);
    if(d.start_status==='chosen')st.innerHTML=`Starting word <b>${esc(d.start_word.toUpperCase())}</b> chosen by <b>@${esc(d.start_by)}</b>`;
    else if(d.start_status==='skipped'){const prev=d.prev_word||(n-1>=2?fallbackWord(n-1,null):null);st.innerHTML=`Random starting word <b>${fallbackWord(n,prev).toUpperCase()}</b> (@${esc(d.start_by)} skipped)`;}
    else st.textContent=n<2?'No starting word this day':'';
    let live=[];if(n>=puzzleNo&&state.status!=='playing'){try{live=await rpc('get_live_board',{p_viewer:deviceId,p_puzzle:n});}catch(e){}}
    if(n===puzzleNo){if(!rotTried)await loadRot();await refreshOnline();}
    if(!rows.length&&!live.length){list.innerHTML='<div class="board-empty">Nobody played this day</div>';await offerBonusCta;return;}
    const me=(username||'').toLowerCase();
    list.innerHTML=(live.length?'<div class="live-h"><span class="live-dot"></span>Playing now · tap to watch</div>'+live.map(r=>`<div class="brow"><div class="rk">•</div><div class="nm">${avatarHTML(r.username,r.avatar_url)}${nameHTML(r.username,true)}</div><div class="vl">${r.guesses}/6…</div></div>`).join('')+(rows.length?'<div class="live-h">Finished</div>':''):'')+rows.map(r=>`<div class="brow${r.username.toLowerCase()===me?' me':''}"><div class="rk">${r.rank}</div><div class="nm">${avatarHTML(r.username,r.avatar_url,26,leaveTitle(r))}${nameHTML(r.username,true)}${r.hard_mode?'<span class="hm">★</span>':''}</div><div class="vl">${r.won?r.guesses:'X'}/6${bonusMark(r.bonus_pts)}</div></div>`).join('');
  }catch(e){list.innerHTML='<div class="board-empty">Couldn’t load this day. Check your connection.</div>';}
  await offerBonusCta;
}
$('#day-list').addEventListener('click',e=>{const b=e.target.closest('.pname');const n=Number(($('#day-h').textContent.match(/\d+/)||[0])[0]);if(b&&n)viewPlayer(b.dataset.user,n,'day');});

// ---------- profile photo ----------
const POKE_FN=SB_URL+'/functions/v1/wm-poke';
const AVATAR_FN=SB_URL+'/functions/v1/wm-avatar';
function loadImg(file){return new Promise((res,rej)=>{const u=URL.createObjectURL(file),i=new Image();i.onload=()=>{res(i);};i.onerror=()=>{URL.revokeObjectURL(u);rej(new Error('img'));};i.src=u;});}
async function squareJpeg(file){const img=await loadImg(file);const side=Math.min(img.naturalWidth,img.naturalHeight);
  const cv=document.createElement('canvas');cv.width=cv.height=256;const cx=cv.getContext('2d');
  cx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,256,256);URL.revokeObjectURL(img.src);
  for(const q of [0.85,0.75,0.6,0.45]){const d=cv.toDataURL('image/jpeg',q);if(d.length*0.75<=200*1024)return d;}
  throw new Error('too_big');}
async function avatarCall(body){const r=await fetch(AVATAR_FN,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.assign({device_id:deviceId},body))});return r.json();}
$('#ph-input').addEventListener('change',async e=>{const f=e.target.files&&e.target.files[0];e.target.value='';if(!f)return;
  if(!username||!load('userSynced',false))return toast('Go online with your username first',1800);
  $('#ph-desc').textContent='Uploading…';
  try{const d=await squareJpeg(f);const r=await avatarCall({image:d});
    if(r.status!=='ok')throw new Error(r.status);myAvatar=r.avatar_url;save('avatar',myAvatar);renderUser();toast('Photo updated',1400);if($('#modal-photo')&&!$('#modal-photo').hidden){save('photoPromptSeen',true);closeModals();}}
  catch(x){toast(x.message==='too_big'?'That photo is too big':'Couldn’t upload the photo',1800);}
  $('#ph-desc').textContent='Shown next to your name';});
$('#ph-remove').onclick=async()=>{try{const r=await avatarCall({remove:true});if(r.status==='ok'){myAvatar=null;save('avatar',null);renderUser();toast('Photo removed',1400);}}catch(x){toast('Couldn’t remove the photo',1600);}};
async function syncAvatar(){if(!username||!load('userSynced',false))return;try{const u=await rpc('get_my_avatar',{p_device:deviceId});if((u||null)!==myAvatar){myAvatar=u||null;save('avatar',myAvatar);renderUser();}}catch(e){}}
function isTestUser(n){const s=String(n||'').toLowerCase();return s.startsWith('zz_')||s.startsWith('tmp_')||s.startsWith('localtest')||s.startsWith('wbtest')||s.startsWith('wmtest');}
function shouldPhotoPrompt(){return !!(username&&load('userSynced',false)&&!myAvatar&&!isTestUser(username)&&!load('photoPromptSeen',false));}
function maybePhotoPrompt(){if(!shouldPhotoPrompt())return;if($('#modal-nominate')&&!$('#modal-nominate').hidden)return;if($('#modal-tourney')&&!$('#modal-tourney').hidden)return;if($('#modal-bonus')&&!$('#modal-bonus').hidden)return;openModal('photo');}
function dismissPhotoPrompt(){save('photoPromptSeen',true);closeModals();}


// ---------- yesterday's winner splash (once per day per device) ----------
async function maybeSplash(){
  const y=puzzleNo-1;if(y<1||load('splashDay',null)===puzzleNo)return;
  let w=null;try{const rows=await Promise.race([rpc('get_today_board',{p_puzzle:y,p_limit:1,p_device:deviceId}),new Promise((_,rj)=>setTimeout(()=>rj(),2500))]);w=rows&&rows[0];}catch(e){return;}
  save('splashDay',puzzleNo);if(!w||!w.won)return;
  $('#win-av').innerHTML=avatarHTML(w.username,w.avatar_url,120);$('#win-name').textContent='@'+w.username;
  $('#win-for').textContent='for '+dayDate(y);$('#win-score').textContent=w.guesses+'/6';
  const cf=$('#confetti');cf.innerHTML='';const cols=['#538d4e','#b59f3b','#c9b458','#6aaa64','#ffffff','#3a3a3c'];
  for(let i=0;i<70;i++){const p=document.createElement('i');p.style.left=Math.random()*100+'%';p.style.background=cols[i%cols.length];
    p.style.animationDuration=(2.2+Math.random()*1.8)+'s';p.style.animationDelay=(Math.random()*1.2)+'s';p.style.transform=`rotate(${Math.random()*360}deg)`;cf.appendChild(p);}
  const s=$('#screen-win');s.classList.remove('leaving');s.hidden=false;
  await new Promise(res=>{let done=false;const fin=()=>{if(done)return;done=true;s.onclick=null;res();};s.onclick=fin;setTimeout(fin,4000);});
}
let calFromGame=false;
async function goCalendar(){calFromGame=false;await maybeSplash();await maybeChampion();openCalendar();}

document.querySelectorAll('.tab').forEach(t=>t.onclick=()=>{boardTab=t.dataset.tab;loadBoard();});

// ---------- input ----------
kb.addEventListener('click',e=>{const b=e.target.closest('.key');if(b){press(b.dataset.key);b.blur();}});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Escape'){if(!$('#modal-user').hidden&&$('#modal-user').dataset.required)return;return closeModals();}
  if(!$('#modal-user').hidden)return;
  if(e.key==='Enter'){e.preventDefault();press('enter');}
  else if(e.key==='Backspace')press('back');
  else if(/^[a-zA-Z]$/.test(e.key))press(e.key.toLowerCase());
});

// ---------- init ----------
applySettings();restore();renderUser();sizeBoard();showTourneyTabs();
(function bindBonus(){const play=$('#bonus-play'),later=$('#bonus-later'),endBtn=$('#end-bonus-play');
  if(play)play.onclick=()=>enterBonus(false);
  if(later)later.onclick=()=>{closeModals();if(isMyPendingPick())openNominate();else if(!maybeShowPoke())openModal('end');};
  if(endBtn)endBtn.onclick=()=>enterBonus(false);
  const dayPlay=$('#day-bonus-play');if(dayPlay)dayPlay.onclick=()=>{closeModals();enterBonus(false);};
  const banner=$('#bonus-banner');
  if(banner){const go=()=>{if(bonusPlay||state.status==='playing')return;if(banner.classList.contains('bonus-entry'))enterBonus(false);};
    banner.addEventListener('click',go);banner.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}});}
  const mb=$('#modal-bonus');if(mb)mb.addEventListener('click',e=>{if(e.target===mb||e.target.closest('.close')){if(later)later.click();}});
  const tp=$('#tourney-play'),tl=$('#tourney-later'),mt=$('#modal-tourney');
  if(tp)tp.onclick=()=>enterBonus(false);
  if(tl)tl.onclick=laterTourneyAnnounce;
  if(mt)mt.addEventListener('click',e=>{if(e.target===mt||e.target.closest('.close'))laterTourneyAnnounce();});
  document.querySelectorAll('.results-lock-play').forEach(btn=>{btn.onclick=playToUnlock;});
})();
resumeBonusIfNeeded();
refreshTodayUnlock();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)resumeBonusIfNeeded();});
window.addEventListener('focus',()=>resumeBonusIfNeeded());
// ---------- welcome + calendar ----------
(function(){const words=['WORDLE','MASTERS'],cols=[['g','a','y','g','a','g'],['y','g','a','g','y','a','g']];let k=0;
  words.forEach((w,ri)=>{const row=document.createElement('div');row.className='wl-row';
    [...w].forEach((ch,i)=>{const t=document.createElement('div');t.className='wl-tile '+cols[ri][i];t.textContent=ch;t.style.setProperty('--d',(0.15+k++*0.18)+'s');row.appendChild(t);});
    $('#wl-tiles').appendChild(row);});})();
const FIRST=new Date(2026,10,14);
let calMonth=new Date(today.getFullYear(),today.getMonth(),1);
function showScreen(id){document.querySelectorAll('.screen').forEach(s=>{if(s.id!==id&&!s.hidden){s.classList.add('leaving');setTimeout(()=>{s.hidden=true;s.classList.remove('leaving');},350);}});
  if(id){const s=$('#'+id);s.hidden=false;}}
function renderCal(){
  const hist=load('history',{});if(state.status!=='playing')hist[puzzleNo]={won:state.status==='won',guesses:state.guesses.length};
  $('#cal-user').textContent=username?'@'+username:'';
  $('#cal-month').textContent=calMonth.toLocaleDateString([],{month:'long',year:'numeric'});
  $('#cal-prev').disabled=calMonth<=new Date(FIRST.getFullYear(),FIRST.getMonth(),1);
  $('#cal-next').disabled=calMonth>=new Date(today.getFullYear(),today.getMonth(),1);
  const g=$('#cal-days');g.innerHTML='';
  for(let i=0;i<calMonth.getDay();i++)g.appendChild(document.createElement('span'));
  const days=new Date(calMonth.getFullYear(),calMonth.getMonth()+1,0).getDate();
  for(let d=1;d<=days;d++){const dt=new Date(calMonth.getFullYear(),calMonth.getMonth(),d),n=dayIndex(dt)+1;
    const b=document.createElement('button');b.className='cday';b.type='button';b.innerHTML=`<span>${d}</span>`;b.disabled=true;
    const h=hist[n];
    if(n===puzzleNo){b.classList.add('today');b.disabled=false;b.setAttribute('aria-label','Play today’s challenge');
      if(h&&todayUnlocked){b.classList.add(h.won?'won':'lost');b.innerHTML+=`<span class="r">${h.won?'✓ '+h.guesses+'/6':'✗ X/6'}</span>`;}
      else if(h){b.innerHTML+='<span class="r">🎄</span>';}
      else{b.classList.add('open');b.innerHTML+='<span class="r">PLAY</span>';}
      b.onclick=state.status!=='playing'?()=>openDay(puzzleNo):openGame;}
    else if(n>=1&&n<puzzleNo){b.classList.add('past');b.disabled=false;b.setAttribute('aria-label','View puzzle #'+n);b.onclick=()=>openDay(n);if(h){b.classList.add(h.won?'won':'lost');b.innerHTML+=`<span class="r">${h.won?'✓ '+h.guesses+'/6':'✗'}</span>`;}}
    g.appendChild(b);}
  renderCalPoke();
}
$('#cal-prev').onclick=()=>{calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()-1,1);renderCal();};
$('#cal-next').onclick=()=>{calMonth=new Date(calMonth.getFullYear(),calMonth.getMonth()+1,1);renderCal();};
$('#btn-cal').onclick=()=>{calFromGame=true;openCalendar();};
$('#cal-back').onclick=()=>{if(calFromGame)openGame();else showScreen('screen-welcome');};
function openCalendar(){refreshTodayUnlock().then(()=>{renderCal();showScreen('screen-cal');});}
function openGame(){leaveEntered=true;showScreen(null);
  if(!load('seenHelp',false)){save('seenHelp',true);setTimeout(()=>openModal('help'),360);}
  else if(state.status!=='playing')setTimeout(()=>afterFinish(),500);}
afterUserSaved=first=>{if(pokeFromLink()&&maybeShowPoke())return;if(first)goCalendar();};
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.poke){pokeFromMsg=true;maybeShowPoke();}});
$('#btn-closed-signin').onclick=()=>openSignInOnly();
$('#btn-start').onclick=()=>{if(signupsBlocked()){paintClosedScreen();return;}if(!username)openUser(false);
  else if(load('nameTaken',false)){openUser(true);$('#user-err').textContent='That username is taken – please choose another';$('#user-input').classList.add('bad');afterUserSaved=()=>openCalendar();}
  else goCalendar();};
function clearLocalIdentity(){username=null;save('username',null);save('userSynced',false);save('nameTaken',false);myAvatar=null;save('avatar',null);myCode=null;renderUser();}
async function refreshProfile(){
  if(!deviceId||(!username&&!load('userSynced',false)))return;
  try{const r=await rpc('get_my_username',{p_device:deviceId});
    if(r&&r.status==='no_player'){if(load('userSynced',false))clearLocalIdentity();return;}
    if(r&&r.status==='ok'&&r.username){if(username!==r.username){username=r.username;save('username',username);renderUser();}save('userSynced',true);save('nameTaken',false);}
  }catch(e){/* keep cached name on network/RPC errors */}
}
refreshSignupStatus().then(async()=>{paintClosedScreen();if(signupsBlocked())return;await refreshProfile();if(username){syncUser();await syncAvatar();}maybePhotoPrompt();});
renderStartLabel();loadRot();
// ---------- sign-in code on the welcome page: off in Wordle Masters (code is in Settings) ----------
const WL_CODE_UNTIL=0;
async function renderWelcomeCode(){const el=$('#wl-code');
  if(!username||isStandalone||Date.now()>=WL_CODE_UNTIL){el.hidden=true;return;}
  const c=await fetchCode();if(!c||Date.now()>=WL_CODE_UNTIL){el.hidden=true;return;}
  el.innerHTML=`Moving to your Home Screen? Your sign-in code: <b>${esc(c.code)}</b> (valid 24 hrs) · tap to copy`;el.hidden=false;
  el.onclick=async()=>{toast((await copy(c.code))?'Code copied':'Your code: '+c.code,1600);};}
renderWelcomeCode();setTimeout(()=>{if(Date.now()>=WL_CODE_UNTIL)$('#wl-code').hidden=true;},Math.max(0,Math.min(WL_CODE_UNTIL-Date.now(),2147483000)));
})();
