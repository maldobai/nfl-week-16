'use strict';
const el=id=>document.getElementById(id);
const ic=(id,cls='')=>`<svg class="ic ${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;
const phase={scheduled:'Scheduled',pending:'Verifying',skipped:'Skipped',unfilled:'No fill',pass:'Passed',open:'Open',review:'Review',settled:'Settled'};
const why={scheduled:'No confirmed position. Games are checked 15 minutes before kickoff.',pass:'No position qualified for entry.',skipped:'The game was skipped. No purchase was recorded.',pending:'An order is awaiting confirmation. Unverified amounts are excluded.',unfilled:'No fill was confirmed. No purchase cost was recorded.',review:'The purchase is confirmed. The payout is still under review.',open:'Awaiting settlement. The entry cost includes fees and is still at risk.',settled:'The final payout and trading fees are included in realized profit.'};
let data=null,filter='all',zone='America/Chicago',featured=null,automatic=true,expanded=new Set(),seen=new Set(),notify=false,busy=false,networkIssue=false;
const confirmed=g=>!!g.quantity;
const openGame=g=>g.state==='open'||g.state==='review';
const settled=g=>g.state==='settled';
const now=()=>Date.now()/1000;
const statusClass=n=>n>0?'positive':n<0?'negative':'';
function decimal(n){return (n/1e6).toFixed(6).replace(/0{1,4}$/,'').replace(/\.$/,'')}
function dollars(n,signed=false){
 if(!Number.isFinite(n))return '—';
 const val=(Math.abs(n)/1e6).toFixed(6).split('.');
 return (n<0?'−':n&&signed?'+':'')+'$'+val[0]+'.'+val[1].replace(/0+$/,'').padEnd(2,'0')
}
function text(id,value){el(id).textContent=value}
const day=(t,full=false)=>new Date(t*1000).toLocaleDateString('en-US',{weekday:full?'long':'short',month:'short',day:'numeric',timeZone:zone});
const hour=(t,tz=false)=>new Date(t*1000).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:zone,...(tz?{timeZoneName:'short'}:{})});
function count(n,unit){return n+' '+unit+(n===1?'':'s')}
function checkedDecision(g,whenPublished){
 const d=g.decision;
 if(d===undefined){if(g.entryReason!==undefined)throw Error('Orphaned price check');return}
 const pair=g.away+' at '+g.home;
 const copy=decisionCopy(d,pair,false);
 if(!copy||g.kickoff-900>whenPublished)throw Error('Invalid decision');
 const pass=['below','liquidity'].includes(d.code),selected=d.code==='qualified';
 if(pass?g.state!=='pass':selected?g.state==='pass'||(g.team&&g.team!==d.team):g.state!=='skipped')throw Error('Decision mismatch');
 if(g.entryReason!==undefined&&(!selected||!['skipped','unfilled'].includes(g.state)||g.kickoff-840>whenPublished||!decisionCopy({...d,code:g.entryReason},pair,true)))throw Error('Unexpected recheck');
}
function decisionView(g){
 if(g.source==='Manual')g=data.games[g.game-1];
 if(!g.decision)return null;
 const pair=g.away+' at '+g.home;
 const original=decisionCopy(g.decision,pair,false);
 const failure=g.entryReason&&decisionCopy({...g.decision,code:g.entryReason},pair,true);
 const label=confirmed(g)?'Filled':g.state==='pending'?'Verifying':failure?phase[g.state]:original.label;
 const decision=g.decision.code==='qualified';
 const reason=failure?failure.reason:decision&&g.state==='pending'?'The order is awaiting confirmation.':original.reason;
 return {...original,label,reason,qualified:decision,missed:!!failure};
}
function stateName(g){return g.state==='scheduled'&&g.decision?.code==='qualified'?'Selected':phase[g.state]}
function decisionLine(g){
 if(g.source==='Manual')g=data.games[g.game-1];
 const v=decisionView(g);
 if(!v)return '';
 const tone=confirmed(g)?'bought':v.missed||g.state==='skipped'?'skipped':v.qualified?'selected':'pass';
 return '<div class="decisionLine '+tone+'"><b>Bot · '+v.label+'</b><strong>'+v.summary+'</strong><span>'+v.reason+'</span><time>'+hour(g.kickoff-900,true)+'</time></div>';
}
function decisionDetail(g){
 if(g.source==='Manual')g=data.games[g.game-1];
 const v=decisionView(g);
 if(!v)return '';
 const extra=v.qualified?(v.missed?'The bot did not open a position.':confirmed(g)?'The game log includes actual price and fees.':g.state==='pending'?'No fill has been confirmed.':'The price and risk checks are next.'):'The bot passed.';
 return '<p class="decisionDetail"><b>15-minute decision · '+v.summary+'</b> '+extra+(v.calc?'<span>'+v.calc+'</span>':'')+'</p>';
}
function latestCall(){
 const box=el('latestDecision');
 const games=data.games.filter(g=>g.decision);
 box.hidden=!games.length;
 if(!games.length)return;
 const last=games.at(-1),v=decisionView(last);
 const cohort=games.filter(g=>g.kickoff===last.kickoff),batch=cohort.length;
 const head=batch>1?batch+' decisions at '+hour(last.kickoff-900,true):'Latest decision';
 const manual=cohort.flatMap(g=>holdings(data,g)).length;
 const bot=cohort.filter(confirmed).length;
 const pending=cohort.filter(g=>g.state==='pending'||g.state==='scheduled').length;
 const passed=cohort.filter(g=>g.state==='pass').length,miss=batch-bot-passed-pending;
 text('lastHeading',head);
 text('lastTeams',batch>1?[bot&&count(bot,'bot fill'),manual&&count(manual,'manual position'),pending&&pending+' pending'].filter(Boolean).join(' · ')||'No positions':last.away+' at '+last.home+' · Bot '+v.label.toLowerCase()+(manual?' · Manual fill':''));
 text('lastReason',batch>1?[passed&&passed+' passed',miss&&miss+' skipped or unfilled',cohort.some(g=>g.entryReason==='unresolved')&&'A prior order was awaiting verification.'].filter(Boolean).join(' · ')||'See individual decisions and after-fee edges.':v.summary+' · '+v.reason);
 text('lastTime',minuteStamp(last.kickoff-900));
}
function decisionActivity(g){
 if(!g.decision)return [];
 const pair=g.away+' at '+g.home;
 const result=[];
 for(const later of g.entryReason?[false,true]:[false]){
  const d=later?{...g.decision,code:g.entryReason}:g.decision;
  const copy=decisionCopy(d,pair,later);
  const title=pair+' · '+copy.label;
  result.push({key:g.game+(later?'-outcome':'-decision'),time:g.kickoff-(later?840:900),title,msg:copy.msg.slice(title.length+2)});
 }
 return result;
}

function verify(s){
 if(!s||s.schema!==1||s.season!==2026||s.week!==16||s.unit!=='USD micros'||typeof s.final!=='boolean'||!Number.isFinite(Date.parse(s.asOf))||!Array.isArray(s.games)||s.games.length!==16)throw Error('Invalid snapshot');
 const t={fills:0,open:0,settlements:0,contracts:0,fees:0,closedFees:0,paid:0,closedCost:0,openCost:0,gross:0,net:0,payout:0};
 const used=new Set();
 for(let i=0;i<s.games.length;i++){
  const g=s.games[i];
  if(g.game!==i+1||!Object.hasOwn(phase,g.state)||!Number.isInteger(g.kickoff)||g.kickoff<1798161300||g.kickoff>1798506900||g.kickoff<(s.games[i-1]?.kickoff||0))throw Error('Invalid schedule');
  for(const c of [g.away,g.home]){if(typeof c!=='string'||used.has(c)||!Object.hasOwn(teams,c))throw Error('Unknown team');used.add(c)}
  checkedDecision(g,Date.parse(s.asOf)/1000);
  if(!(openGame(g)||settled(g))){if(['quantity','contract','team','side','fees','net','payout','paid','cost','settled'].some(k=>Object.hasOwn(g,k)))throw Error('Unexpected trade');continue}
  if(!['quantity','cost','fees','paid'].every(k=>Number.isSafeInteger(g[k])&&g[k]>=0)||g.quantity<1||g.quantity>200||g.cost+g.fees!==g.paid||g.paid>2000000||!['YES','NO'].includes(g.side)||![g.away,g.home].includes(g.team)||![g.away,g.home].includes(g.contract)||(g.team===g.contract)!==(g.side==='YES'))throw Error('Trade mismatch');
  t.fills++;t.contracts+=g.quantity;t.fees+=g.fees;t.paid+=g.paid;
  if(settled(g)){
   if(!Number.isSafeInteger(g.net)||!Number.isSafeInteger(g.payout)||g.payout<0||g.payout>g.quantity*1e6||g.net!==g.payout-g.paid||!Number.isInteger(g.settled)||g.settled<g.kickoff)throw Error('Bad payout');
   t.settlements++;t.net+=g.net;t.gross+=g.payout-g.cost;t.closedFees+=g.fees;t.closedCost+=g.paid;t.payout+=g.payout;
  }else{if(['net','payout','settled'].some(k=>Object.hasOwn(g,k)))throw Error('Open trade');t.open++;t.openCost+=g.paid}
 }
 if(!Object.keys(t).every(k=>s.totals[k]===t[k])||t.paid>20000000)throw Error('Totals do not reconcile');
 checkCapital(s);
 return s;
}
function featuredGame(){
 if(!data)return;
 const original=data.games[featured],g=allPositions(data,original)[0]||original,next=upcoming();
 text('matchtitle',data.final?'Week recap':featured===next&&g.kickoff>now()?'Up next':openGame(g)?'Open position':settled(g)?'Settled game':'Game preview');
 text('index',`${g.game} / 16`);
 el('picture').innerHTML=matchupSVG(g.away,g.home);
 el('visitor').innerHTML=`<b>${g.away}</b><span>${nick(g.away)}</span>`;
 el('host').innerHTML=`<b>${g.home}</b><span>${nick(g.home)}</span>`;
 featuredOdds(g);
 const isFuture=g.kickoff-900>now()&&!g.decision;
 text('checkLabel',isFuture?'Decision due':'Decision time');
 text('nextCheck',day(g.kickoff-900)+' · '+hour(g.kickoff-900,true));
 text('kick',day(g.kickoff,true)+' · '+hour(g.kickoff,true));
}
function upcoming(){const n=data.games.findIndex(g=>g.kickoff>now()&&g.state==='scheduled'&&!g.decision);return n<0?15:n}
function plot(){
 const tally=ledger(data).filter(settled).sort((a,b)=>a.settled-b.settled||a.game-b.game),n=tally.length;
 const chart=el('chart');
 document.querySelector('.book').classList.toggle('has-results',n>0);
 if(!n){
  const dates=[...new Set(data.games.map(g=>new Date(g.kickoff*1000).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:zone})))];
  chart.innerHTML='<div class="chart-empty"><span>Profit history starts at the first settlement</span></div><div class="axis">'+dates.map(d=>'<span>'+d+'</span>').join('')+'</div>';return;
 }
 const points=[0];
 for(const g of tally)points.push(points.at(-1)+g.net);
 const low=Math.min(0,...points),high=Math.max(0,...points),span=high-low||1;
 const X=i=>i*498/n+1,Y=v=>73-(v-low)*64/span;
 const path=points.map((v,i)=>(i?'L':'M')+X(i)+' '+Y(v)).join(' ');
 const tone=points[n]<0?'var(--red)':'var(--green)';
 let p=`<svg class="plot" viewBox="0 0 500 82" preserveAspectRatio="none" role="img" aria-label="Running settled profit by trade, ending at ${dollars(points[n])}"><defs><linearGradient id="ink" x2="0" y2="1"><stop stop-color="${tone}" stop-opacity=".16"/><stop offset="1" stop-color="${tone}" stop-opacity="0"/></linearGradient></defs>
 <path stroke="#a3b4cc" stroke-dasharray="5 5" d="M0 ${Y(0)}H500"/><path d="${path}L499 82H1Z" fill="url(#ink)"/><path d="${path}" fill="none" stroke="${tone}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 points.forEach((v,i)=>{p+=`<circle fill="${tone}" stroke="var(--panel)" stroke-width="2" cx="${X(i)}" cy="${Y(v)}" r="4" tabindex="0" data-pt="${i}" aria-label="After ${i} trades, ${dollars(v)}"/>`});
 chart.innerHTML=p+'</svg><div class="axis"><span>Start</span><span>Settled trade order</span><span>Latest</span></div><span class="hint" hidden></span>';
 const hint=chart.querySelector('.hint');
 function show(i){const g=tally[i-1];hint.hidden=false;hint.textContent=(g?g.away+' at '+g.home:'Start')+' · '+dollars(points[i],true)}
 chart.onpointermove=ev=>{const b=chart.getBoundingClientRect();show(Math.min(n,Math.max(0,Math.round((ev.clientX-b.left)*n/b.width))))};
 chart.onpointerleave=()=>hint.hidden=true;
 chart.onfocusin=e=>show(+e.target.dataset.pt);
 chart.onfocusout=()=>hint.hidden=true;
}
function log(){
 if(!data)return;
 let html='';
 const visible=ledger(data).filter(g=>displays(data.games[g.game-1])&&matchesTeam(g)&&(filter==='all'||(filter==='open'&&openGame(g))||(filter==='settled'&&settled(g))||(filter==='upcoming'&&g.state==='scheduled')||filter===g.source));
 if(archivedView)visible.sort((a,b)=>b.kickoff-a.kickoff||a.game-b.game);
 for(const g of visible){
  let fees=confirmed(g)?dollars(g.fees):'—',net=settled(g)?dollars(g.net,true):'—',pos=confirmed(g)?`${g.quantity} × ${g.contract}<small>${g.side}</small>`:'—';
  const id=g.source==='Manual'?g.game*100+(g.contract===g.home?1:2):g.game;
  const show=expanded.has(id);
  let stats=`<span>15-minute check<strong>${hour(g.kickoff-900,true)}</strong></span>`;
  if(confirmed(g)){
   stats+=`<span>Source<strong>${g.source}</strong></span>${g.filledAt?`<span>Filled<strong>${day(g.filledAt)} · ${hour(g.filledAt,true)}</strong></span>`:''}<span>Exposure<strong>${teams[g.team][0]}</strong></span><span>Contract<strong>${g.quantity} × ${g.contract} ${g.side}</strong></span><span>Avg. entry<strong>${dollars(Math.round(g.cost/g.quantity))}</strong></span><span>Cost with fees<strong>${dollars(g.paid)}</strong></span><span>Entry fees<strong>${fees}</strong></span>`;
   if(settled(g))stats+=`<span>Payout<strong>${dollars(g.payout)}</strong></span><span>Realized net<strong class="${statusClass(g.net)}">${net}</strong></span><span>Settled<strong>${day(g.settled)} · ${hour(g.settled)}</strong></span>`;
  }else if(!g.decision||g.decision.code==='qualified')stats+=`<span>Price recheck<strong>${hour(g.kickoff-840,true)}</strong></span>`;
  else stats+=`<span>Price recheck<strong>Not required</strong></span>`;
  html+=`<article class="row"><button class="line" data-game="${id}" aria-expanded="${show}" aria-controls="more-${id}" aria-label="${teams[g.away][0]} at ${teams[g.home][0]}, ${day(g.kickoff)} ${hour(g.kickoff)}, ${stateName(g)}, net ${net}. Show details">
  <span class="pair">${symbol(g.away)}<i>at</i>${symbol(g.home)}</span>
  <span>${day(g.kickoff)}<small>${hour(g.kickoff)}</small></span>
  <span class="rowstate ${g.state}">${stateName(g)}${g.source?`<small class="${g.source==='Manual'?'manualTag':'botTag'}">${g.source}</small>`:''}</span>
  <span class="${g.quantity?'':'nothing'}">${pos}</span><span class="${g.quantity?'':'nothing'}">${g.quantity?dollars(g.paid):'—'}</span><span class="${g.quantity?'':'nothing'}">${fees}</span>
  <span class="netcell ${settled(g)?statusClass(g.net):'nothing'}">${net}</span>${ic('arrow')}</button>
  ${confirmed(g)?`<div class="ledgerHolding"><b class="${g.source==='Manual'?'manualTag':'botTag'}">${g.team} · ${g.quantity} × ${g.contract} ${g.side}</b> <span>${dollars(g.paid)} incl. ${dollars(g.fees)} fees</span>${g.filledAt?`<time>${hour(g.filledAt,true)}${g.filledAt>=g.kickoff?' · After scheduled kickoff':''}</time>`:''}</div>`:''}${decisionLine(g)}
  <div class="breakdown" id="more-${id}" ${show?'':'hidden'}><p><b>${teams[g.away][0]} at ${teams[g.home][0]}.</b> ${g.state==="scheduled"&&g.decision?"Price recheck pending.":why[g.state]}</p>${decisionDetail(g)}<div>${stats}</div></div></article>`;
 }
 if(!archivedView&&data.games.every(g=>inArchive(g))){el('games').innerHTML=archiveLink;return}
 if(!html&&['Manual','Bot','upcoming'].includes(filter)){el('games').innerHTML='<div class="noitems">'+(filter==='upcoming'?'No upcoming games.':'No settled '+filter.toLowerCase()+' positions in this view.')+'</div>';return}
 if(!html&&searchTerm){el('games').innerHTML='<div class="noitems">No matching teams in this view.</div>';return}
 if(!html&&filter==='all'){el('games').innerHTML=archivedView?'<div class="noitems">Settled games and passes will appear here.</div>':'<div class="noitems">No current games. See Archive for prior results.</div>';return}
 el('games').innerHTML=html||`<div class="noitems"><b>${filter==='open'?'No open positions':filter==='settled'?'No settled trades yet':'No confirmed fills yet'}</b>${filter==='open'?'Only positions awaiting payout appear here.':filter==='settled'?'Final payouts and after-fee profit will appear here.':'Filled contracts will appear here with price, quantity and fees.'}</div>`;
}
function freshness(){
 if(paperMode&&data){paperFreshness();return}
 const warning=el('warning');
 if(!data){
  text('asof','No data');text('warning','The game report is unavailable. Refresh to try again.');warning.hidden=false;return;
 }
 const t=Date.parse(data.asOf)/1000;
 const age=now()-t;
 const saved=document.documentElement.hasAttribute('data-saved');
 const behind=!saved&&lateDecision(data,'score',now());
 const slow=!saved&&!data.final&&(behind||age>(pot(data).open?1200:4500));
 el('dot').className=(slow||networkIssue)?'old':'ok';
 text('asof',(saved?'Saved · ':data.final?'Final · ':'Updated ')+day(t)+' · '+hour(t,true));
 warning.hidden=!slow&&!networkIssue;
 if(!warning.hidden)text('warning',networkIssue?'The latest update could not be verified. Showing the last confirmed report.':behind?'Waiting for the latest decision or recheck. Cash and positions reflect the displayed update.':'This update is delayed. Recent fills or payouts may be missing.');
}
function draw(){
 const t=pot(data);
 const value=dollars(t.net,true);
 el('net').innerHTML=value.replace(/(\.\d\d)(\d+)/,'$1<span class="smallcents">$2</span>');
 el('net').className='money '+statusClass(t.net);
 text('under',count(t.settlements,'settled trade')+' · '+count(t.open,'open position'));
 text('gross',dollars(t.gross,true));text('fees',dollars(t.fees));text('exposure',dollars(t.openCost));
 for(const k of ['gross','fees','exposure'])el(k).classList.toggle('tight',el(k).textContent.length>=8);
 text('roi',t.closedCost?'Settled ROI '+(t.net>0?'+':'')+(100*t.net/t.closedCost).toFixed(1)+'%':'Settled ROI —');
 drawCapital();
 const decisions=data.games.filter(g=>g.state!=='scheduled'||g.decision).length;
 text('progresstext',decisions+' of 16 checked');
 el('progress').innerHTML=data.games.map(g=>`<i class="${allPositions(data,g).length?'fill':g.state==='scheduled'&&!g.decision?'':'done'}"></i>`).join('');
 if(automatic||featured===null)featured=upcoming();
 initialCompare();featuredGame();plot();log();modelRows();latestCall();renderPaper();freshness();
}
function activity(s){
 const list=s.games.flatMap(decisionActivity);
 for(const g of ledger(s).filter(confirmed)){
   const name=g.away+' at '+g.home+' · '+g.source;
   const key=g.game+'-'+g.source+'-'+g.contract;
   list.push({key:key+'-fill',time:g.filledAt||g.kickoff-840,title:name+' · Trade filled',msg:`${g.quantity} × ${g.contract} ${g.side} for ${dollars(g.paid)}, including ${dollars(g.fees)} in fees.`});
   if(settled(g))list.push({key:key+'-settled',time:g.settled,title:name+' · '+dollars(g.net,true)+' net',msg:`Payout ${dollars(g.payout)} on ${dollars(g.paid)} paid, including fees.`});
 }
 return list.sort((a,b)=>b.time-a.time);
}
function modal(title,body){
 text('dialogtitle',title);el('body').innerHTML=body;
 el('modal').showModal();el('dialogtitle').focus();
}
function help(){
 if(!data)return;
 const t=pot(data);
 modal('How results are counted',`<p>This read-only report covers 16 Kalshi game markets in the 2026 NFL regular season. Dollar amounts reflect confirmed purchases and payouts only.</p>
 <h3>Net profit after fees</h3><p>${dollars(t.payout)} in payouts minus ${dollars(t.closedCost-t.closedFees)} in purchases and ${dollars(t.closedFees)} in entry fees on settled trades equals <b>${dollars(t.net,true)}</b>. ROI divides this result by the amount paid for settled trades, including fees.</p>
 <h3>Open cost and fees</h3><p>${dollars(t.openCost)} is still at risk. Fees paid includes all entries. The portion on open trades is ${dollars(t.fees-t.closedFees)}. Open trades enter realized profit only after settlement.</p>
 <h3>Reading a position</h3><p>YES backs the named team. NO backs the other side. A tie can pay half. Select any matchup to see its price check and exact amounts.</p>
 <p class="note">The report checks for updates every minute while open. Published results can lag the exchange. No account connection or trading controls are available here.</p>`);
}
function news(){
 if(!data)return;
 el('new').hidden=true;
 const alerts=activity(data);
 const opts='Notification' in window&&isSecureContext;
 modal('Decisions & trade updates',`<p>Realized this week <b>${dollars(pot(data).net,true)}</b> after fees.</p>${opts?'<button id="alerts">'+(notify?'Mute this tab':'Notify me in this tab')+'</button>':''}
 <p class="note" id="notifyInfo">${notify?'Browser alerts are on for this open tab.':'Passes, selections, rechecks, fills and settlements appear below. Browser alerts require an open tab.'}</p>`+
  (alerts.length?alerts.map(a=>`<article><b>${a.title}</b><p>${a.msg}</p><time>${day(a.time)} · ${hour(a.time,true)}</time></article>`).join(''):'<div class="noitems"><b>No decisions yet</b>Decisions appear 15 minutes before kickoff.</div>'));
 if(opts)el('alerts').onclick=async()=>{
  try{notify=notify?false:(await Notification.requestPermission())==='granted'}catch{notify=false}
  text('alerts',notify?'Mute this tab':'Notify me in this tab');
  text('notifyInfo',notify?'Browser alerts are on while this tab stays open.':Notification.permission==='denied'?'Notifications are blocked in this browser. You can still check updates here.':'Browser alerts are off.');
 };
}
function exportCSV(){
 if(paperMode){paperCSV();return}
 if(!data)return;
 const lines=[['Away','Home','Kickoff UTC','State','Team','Contract','Side','Quantity','Entry USD','Fees USD','Paid USD','Payout USD','Net USD','Settlement UTC',...compareHeaders,'Decision UTC','Decision','Decision team','Decision edge pp after fees','Decision reason','Recheck reason','Source','Manual fill UTC','Bot state','Group']];
 for(const g of ledger(data)){
  lines.push([g.away,g.home,new Date(g.kickoff*1000).toISOString(),stateName(g),g.team||'',g.contract||'',g.side||'',g.quantity||0,...['cost','fees','paid','payout','net'].map(k=>Number.isFinite(g[k])?decimal(g[k]):''),settled(g)?new Date(g.settled*1000).toISOString():'',...compareFields(g),g.decision?new Date((g.kickoff-900)*1000).toISOString():'',g.decision?decisionCopy(g.decision,g.away+' at '+g.home,false).label:'',g.decision?.team||'',g.decision?.edge??'',g.decision?decisionCopy(g.decision,g.away+' at '+g.home,false).reason:'',g.entryReason?decisionView(g).reason:'',g.source||'',g.filledAt?new Date(g.filledAt*1000).toISOString():'',data.games[g.game-1].state,inArchive(data.games[g.game-1])?'Archive':'Current']);
 }
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([lines.map(r=>r.map(v=>typeof v==='string'&&/[",\n\r]/.test(v)?'"'+v.replaceAll('"','""')+'"':v).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 link.href=url;link.download='week-16-results.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function accept(s){
 if(data&&s.asOf<data.asOf)return;
 checkHistory(data,s);
 if(data&&s.asOf===data.asOf&&!!data.bankroll===!!s.bankroll&&!s.games.some((g,i)=>g.decision&&!data.games[i].decision))return;
 if(data&&data.games.some((g,i)=>g.decision&&(!s.games[i].decision||['code','team','ask','fee','edge','model'].some(k=>g.decision[k]!==s.games[i].decision[k])||g.entryReason&&g.entryReason!==s.games[i].entryReason)))throw Error('Recorded decision changed');
 const events=activity(s);
 if(data){
  for(const e of events.reverse())if(!seen.has(e.key)){
     el('new').hidden=false;
     if(notify){try{new Notification(e.title,{body:e.msg+' Week net '+dollars(pot(s).net,true),tag:'week16-'+e.key,icon:'ball.svg'})}catch{notify=false}}
  }
 }
 seen=new Set(events.map(e=>e.key));
 const changed=!data||JSON.stringify(s.games)!==JSON.stringify(data.games)||s.final!==data.final||JSON.stringify(s.bankroll)!==JSON.stringify(data.bankroll)||JSON.stringify(s.manual)!==JSON.stringify(data.manual);
 data=s;
 if(changed)draw();else freshness();
}
async function load(force=false){
 if(busy)return;
 busy=true;el('refresh').classList.add('busy');
 const secondary=loadComparisons(force);
 const remote=location.hostname==='maldobai.github.io';
 try{
  const s=await publicReport('score',verify,force);
  networkIssue=false;accept(s);
 }catch{
  networkIssue=true;
  if(!data&&remote){
    try{const r=await fetch('score.json',{cache:'no-store'});if(r.ok)accept(verify(await r.json()))}catch{}
  }
 }finally{await secondary;freshness();el('refresh').classList.remove('busy');busy=false}
}
bindDesk();
bindMarkets();
el('refresh').onclick=()=>load(true);
el('zone').onchange=()=>{zone=el('zone').value;if(data)draw()};
for(const [k,dir] of [['prev',-1],['next',1]])el(k).onclick=()=>{if(!data)return;automatic=false;featured=(featured+dir+16)%16;featuredGame()};
for(const btn of document.querySelectorAll('[data-view]'))btn.onclick=()=>{
 filter=btn.dataset.view;
 for(const b of document.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(btn===b));log();
};
el('games').onclick=e=>{
 const btn=e.target.closest('[data-game]');if(!btn)return;
 const i=+btn.dataset.game;
 if(expanded.has(i))expanded.delete(i);else expanded.add(i);
 btn.setAttribute('aria-expanded',String(expanded.has(i)));el('more-'+i).hidden=!expanded.has(i);
};
el('updates').onclick=news;el('latestDecision').onclick=news;el('download').onclick=exportCSV;el('details').onclick=help;el('method').onclick=()=>paperMode?paperHelp():help();
el('close').onclick=()=>el('modal').close();
el('modal').onclick=e=>{if(e.target===el('modal')){const r=el('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el('modal').close()}};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
load();setInterval(()=>{if((!data?.final||!comparison?.paper?.final)&&(!document.hidden||notify))load();if(data&&automatic&&featured!==upcoming()){featured=upcoming();featuredGame()}},60000);
