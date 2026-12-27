'use strict';
// The only saved preference is the color scheme. The site has no brokerage access.
function chooseTheme(theme){
 const dark=theme!=='light';
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#090c0e':'#f4f6f7');
 const button=document.getElementById('theme');
 if(button){
  const label=dark?'Switch to light mode':'Switch to dark mode';
  button.title=label;button.setAttribute('aria-label',label);
 }
}
let deskTheme='dark';
try{deskTheme=localStorage.getItem('gamebook-theme')||'dark'}catch{}
chooseTheme(deskTheme);
let archivedView=false, searchTerm='';
const pot=s=>s.bankroll?.totals??s.totals;
const holdings=(s,g)=>s.manual?.filter(p=>p.game===g.game)||[];
const allPositions=(s,g)=>[...(g.quantity?[{...g,source:'Bot'}]:[]),
   ...holdings(s,g).map(p=>({...g,...p,source:'Manual'}))];
function ledger(s){
 return s.games.flatMap(g=>{
  const positions=allPositions(s,g);
  return positions.length?positions:[g];
 });
}
function inArchive(g,s=data){
 const positions=allPositions(s,g);
 if(g.state==='pending'||positions.some(openGame))return false;
 if(positions.length)return positions.every(settled);
 return ['skipped','pass','unfilled'].includes(g.state);
}
const displays=g=>inArchive(g)===archivedView;
const matchesTeam=g=>!searchTerm||[g.away,g.home,...[g.away,g.home].map(k=>teams[k][0])].join(' ').toLowerCase().includes(searchTerm);
function checkCapital(s){
 if(!s.bankroll&&!s.manual)return;
 const b=s.bankroll,t={...s.totals},used=new Set(s.games.filter(confirmed).map(g=>g.game+'-'+g.contract));
 const ok=v=>{if(!v)throw Error('Unverified Week 16 bankroll')};
 ok(b?.start===20000000&&Array.isArray(s.manual)&&s.manual.length<=32&&typeof b.review==='boolean'&&Number.isInteger(b.checked)&&b.checked<=Date.parse(s.asOf)/1000+5&&b.checked>=1798394400);
 const caps={firstGame:13,openPct:70,loss:15000000,gamePct:10,initialOpenPct:30,initialLoss:5000000};
 ok(Object.entries(caps).every(([k,n])=>b.limits?.[k]===n));
 let units=t.contracts*100;
 for(const p of s.manual){
  const g=s.games[p.game-1],key=p.game+'-'+p.contract;
  ok(Number.isInteger(p.game)&&g&&!used.has(key)&&['open','settled'].includes(p.state));
  used.add(key);
  ok([g.away,g.home].includes(p.team)&&[g.away,g.home].includes(p.contract)&&['YES','NO'].includes(p.side)&&(p.side==='YES')===(p.team===p.contract));
  ok(Number.isFinite(p.quantity)&&p.quantity>0&&p.quantity<=2000&&Math.round(p.quantity*100)/100===p.quantity);
  ok(['cost','fees','paid','filledAt'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)&&p.paid===p.cost+p.fees&&p.cost>0&&p.cost<p.quantity*1e6&&p.fees<=p.quantity*1e6&&p.filledAt>=1797292800&&p.filledAt<=b.checked+5);
  // Only allow well-defined fields when merging an outside lot with a game.
  const keys=['game','team','contract','side','quantity','cost','fees','paid','filledAt','state'];
  t.paid+=p.paid;t.fees+=p.fees;t.fills++;units+=Math.round(p.quantity*100);
  if(settled(p)){
    keys.push('net','payout','settled');
    ok(Number.isSafeInteger(p.payout)&&p.payout>=0&&p.payout<=p.quantity*1e6&&p.net===p.payout-p.paid&&Number.isSafeInteger(p.settled)&&p.settled>=Math.max(g.kickoff,p.filledAt)&&p.settled<=b.checked+5);
    t.net+=p.net;t.gross+=p.payout-p.cost;t.closedFees+=p.fees;t.payout+=p.payout;t.closedCost+=p.paid;t.settlements++;
  }else{t.open++;t.openCost+=p.paid}
  ok(Object.keys(p).every(k=>keys.includes(k)));
 }
 t.contracts=units/100;
 ok(Object.keys(t).every(k=>b.totals[k]===t[k])&&b.cash===b.start-t.paid+t.payout&&b.room===Math.max(0,b.start-t.paid)&&b.cash+t.openCost===b.start+t.net);
}
function checkHistory(last,s){
 if(!last?.bankroll)return;
 if(!s.bankroll||last.bankroll.checked>s.bankroll.checked)throw Error('Earlier reconciliation');
 for(const r of last.manual){
  const next=s.manual.find(p=>p.game===r.game&&p.contract===r.contract);
  if(!next||['side','team','filledAt'].some(k=>next[k]!==r[k])||['quantity','cost','fees'].some(k=>next[k]<r[k])||(r.quantity===next.quantity&&r.paid!==next.paid)||(settled(r)&&Object.keys(r).some(k=>r[k]!==next[k])))throw Error('Changed manual history');
 }
}
function drawCapital(){
 const t=pot(data),b=data.bankroll;
 text('weekCash',b?dollars(b.cash):'—');
 text('starting',b?dollars(b.start):'$20.00');
 text('spend',b?dollars(t.paid):'—');
 text('room',b?dollars(b.room):'—');
 text('returned',b?dollars(t.payout):'—');
 text('manualSum',b?dollars(data.manual.reduce((s,p)=>s+p.paid,0)):'—');
 text('botSum',dollars(data.totals.paid));
 text('manualLabel',b?'Manual · '+data.manual.length:'Manual');
 text('botLabel','Bot · '+data.totals.fills);
 el('usedManual').style.width=b?Math.min(100,(t.paid-data.totals.paid)*100/b.start)+'%':'0%';
 el('usedBot').style.width=b?Math.min(100,data.totals.paid*100/b.start)+'%':'0%';
 el('capNote').hidden=!!b&&!b.review;
 text('capNote',b?'Manual positions need verification. Showing the last confirmed holdings.':'Waiting for verified manual positions. Only automated trades are included.');
 text('riskLine',b?'10% per game   ·   70% open   ·   $15 loss cap':'Awaiting current limits');
 text('archiveCount',data.games.filter(g=>inArchive(g)).length);
 const current=data.games.filter(displays);
 text('currentCount',current.length);
 text('allCount',current.length);
 text('currentLabel',archivedView?'All':'Current games');
 const lots=current.flatMap(g=>allPositions(data,g));
 text('scheduledCount',current.filter(g=>g.state==='scheduled'&&!allPositions(data,g).length).length);
 drawArchive();text('openCount',lots.filter(openGame).length);
 text('settledCount',lots.filter(settled).length);
}
function settledBreakdown(s){
 const closed=ledger(s).filter(settled);
 return ['Combined','Bot','Manual'].map(source=>{
   const lots=closed.filter(p=>source==='Combined'||source===p.source);
   const sum=k=>lots.reduce((total,row)=>total+row[k],0);
   return {source,count:lots.length,net:sum('net'),fees:sum('fees'),paid:sum('paid'),wins:lots.filter(r=>r.net>0).length,losses:lots.filter(r=>r.net<0).length};
 });
}
function drawArchive(){
 const box=el('closedBook');
 box.hidden=!archivedView;
 if(!archivedView)return;
 const groups=settledBreakdown(data);
 text('botsClosed',groups[1].count);text('manualsClosed',groups[2].count);
 box.innerHTML=`<div class="closedTitle">Settled net after fees <span>Week 16 · All settled positions</span></div>`+groups.map(t=>{
  const flat=t.count-t.wins-t.losses;
  const record=t.count?`${t.wins}W · ${t.losses}L${flat?' · '+flat+' flat':''}`:'None settled';
  return `<article><div><b class="${t.source==='Manual'?'manualTag':t.source==='Bot'?'botTag':''}">${t.source}</b><span>${record}</span></div><strong class="${statusClass(t.net)}">${t.count?dollars(t.net,true):'—'}</strong><small>${t.count?dollars(t.fees)+' fees':'No fees'}</small></article>`;
 }).join('');
}
const archiveLink='<div class="noitems"><b>All 16 games are in the archive</b><a href="#archive">See the final results and the breakdown by source</a></div>';
function positionInfo(g){
 const trades=allPositions(data,data.games[g.game-1]);
 if(!trades.length)return '';
 return trades.map(p=>`<div class="holding"><b class="${p.source==='Manual'?'manualTag':'botTag'}">${p.source} · ${stateName(p)}</b><strong>${p.team} · ${p.quantity} × ${p.contract} ${p.side}</strong><span>${dollars(p.paid)} with fees</span>${settled(p)?`<span class="${statusClass(p.net)}">${dollars(p.net,true)} net</span>`:''}${p.filledAt?`<time>${hour(p.filledAt,true)}${p.filledAt>=g.kickoff?' · After scheduled kickoff':''}</time>`:''}</div>`).join('');
}
function expandedPosition(g){
 const rows=allPositions(data,data.games[g.game-1]);
 if(!rows.length)return '';
 return rows.map(p=>`<p><b>${p.source} · ${p.team}</b> · ${p.quantity} × ${p.contract} ${p.side} at ${dollars(Math.round(p.cost/p.quantity))} average, plus ${dollars(p.fees)} in fees. ${p.filledAt?'Filled '+day(p.filledAt)+' at '+hour(p.filledAt,true)+'. ':''}${settled(p)?'Paid out '+dollars(p.payout)+' for '+dollars(p.net,true)+' net.':'Awaiting settlement.'}</p>`).join('');
}
function showLimits(){
 const b=data?.bankroll;
 if(!b)return;
 modal('Week 16 bankroll',`<p>Week cash is ${dollars(b.start)} minus ${dollars(b.totals.paid)} in purchases and fees plus ${dollars(b.totals.payout)} in payouts. That leaves <b>${dollars(b.cash)}</b> in this allocation. The full Kalshi account balance stays private.</p>
 <h3>Purchase room</h3><p>${dollars(b.room)} remains under the $20 weekly ceiling. A payout restores cash, but the purchase ceiling never resets. The figures include confirmed fills only.</p>
 <h3>Risk limits for games 13–16</h3><p>Up to 10% per game and 70% open at once. The base is limited by available funds, Week 16 cash and the $20 allocation. The $15 loss cap includes open costs and realized losses. These checks can block new automated purchases. They do not sell positions or restrict what you do on Kalshi.</p>
 <p>Games 1–12 keep their original $5 loss and 30% open limits. Both paper portfolios use this same cutoff with independent simulated cash.</p>
 <h3>Manual entries</h3><p>Only the 16 Week 16 winner markets count. Confirmed outside fills use recorded costs and fees. Manual fills stay separate from automated decisions and paper returns.</p><p class="note">Manual holdings checked ${day(b.checked)} at ${hour(b.checked,true)}.</p>`);
}
function bindDesk(){
 chooseTheme(document.documentElement.dataset.theme);
 el('theme').onclick=()=>{
  const t=document.documentElement.dataset.theme==='dark'?'light':'dark';
  chooseTheme(t);try{localStorage.setItem('gamebook-theme',t)}catch{}
 };
 el('limits').onclick=showLimits;
 el('teamSearch').oninput=e=>{searchTerm=e.target.value.trim().toLowerCase();modelRows();log()};
 el('archiveSwitch').onclick=()=>{history.replaceState(null,'',comparisonView?'#archive':'#archive-model');hashView()};
}

// Public GitHub requests. Only these two public branches may supply a snapshot.
const feedPaths=Object.freeze({score:['results','score.json'],market:['matchups','market.json']});
const recheckedAt=new Map();
function feedStamp(type,doc){return type==='score'?Date.parse(doc.asOf)/1000:doc.asOf}
function lateDecision(doc,type,t){
 if(!doc||!Array.isArray(doc.games))return true;
 const stamp=feedStamp(type,doc);
 return doc.games.some(g=>{
  const due=g.kickoff-900;
  if(t<due+35||t>g.kickoff+3600)return false;
  if(stamp<due)return true;
  if(type==='score')return g.state==='scheduled'&&(!g.decision||t>=due+100);
  const p=doc.paper?.games?.find(r=>r.game===g.game);
  return !!p&&(p.state==='waiting'||(t>=due+100&&p.state==='checking'));
 });
}
function needsSecondRead(type,s,t){
 if(!s)return true;
 if(type==='score'?s.final:s.paper?.final)return false;
 if(lateDecision(s,type,t))return true;
 const age=t-feedStamp(type,s);
 if(type==='score'&&s.bankroll?.review&&age>70)return true;
 const nearSettlement=s.games.some(g=>t>=g.kickoff+7200&&t<g.kickoff+21600);
 return age>(nearSettlement?240:type==='market'?780:4500);
}
async function publicReport(type,validate,force=false){
 const [branch,file]=feedPaths[type],remote=location.hostname==='maldobai.github.io';
 const raw=remote?'https://raw.githubusercontent.com/maldobai/nfl-week-16/'+branch+'/'+file:file;
 const read=async(url,backup)=>{
   const r=await fetch(url,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
     headers:backup?{Accept:'application/vnd.github.raw+json'}:{},signal:AbortSignal.timeout(backup?5500:9000)});
   if(!r.ok)throw Error('Unavailable');
   const doc=validate(await r.json());
   const stamp=feedStamp(type,doc);
   if(!Number.isFinite(stamp)||stamp>now()+180)throw Error('Invalid report time');
   return doc;
 };
 let first=null;
 try{first=await read(raw+'?t='+Math.floor(now()/30),false)}catch{}
 // GitHub's raw cache can retain a pre-decision snapshot. Limit the second
 // public read to one per feed per three minutes in this tab. No credentials.
 const t=now();
 if(remote&&(force||needsSecondRead(type,first,t))&&t-(recheckedAt.get(type)||0)>=180){
   recheckedAt.set(type,t);
   try{
     const second=await read('https://api.github.com/repos/maldobai/nfl-week-16/contents/'+file+'?ref='+branch,true);
     if(!first||feedStamp(type,second)>feedStamp(type,first))return second;
   }catch{}
 }
 if(!first)throw Error('Verified feed unavailable');
 return first;
}
