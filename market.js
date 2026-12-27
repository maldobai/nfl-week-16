'use strict';
// All outputs are observations. There is no order or account client on the site.
let comparison=null, marketIssue=false, comparisonView=true, onlyEdges=false;
const marketSelections=new Set();
const marketPhases={preview:'Preview',locked:'Model locked',decision:'15-min snapshot',waiting:'Awaiting lock',checking:'Checking price',unavailable:'Unavailable',missed:'No decision quote'};
const legs=['away','home'];
const probability=(m,leg)=>m&&Number.isFinite(m.homeP)?(leg==='home'?m.homeP:1-m.homeP):null;
const pct=(p,digits=2)=>Number.isFinite(p)?(100*p).toFixed(digits)+'%':'—';
const cents=q=>Number.isFinite(q)?Number((q/100).toFixed(2))+'¢':'—';
const pp=(n,d=2)=>Number.isFinite(n)?(n>0?'+':n<0?'−':'')+Math.abs(n).toFixed(d)+' pp':'—';
const minuteStamp=t=>t?day(t)+' · '+hour(t,true):'—';
const marketURL='https://raw.githubusercontent.com/maldobai/nfl-week-16/matchups/market.json';
function priceCheck(x){if(!x)throw Error('Unverified comparison')}
function verifyMarkets(doc,slate){
 priceCheck(doc?.schema===1&&doc.season===2026&&doc.week===16&&doc.minimumPp===6&&doc.scale===10000&&Number.isInteger(doc.asOf)&&doc.asOf>0&&doc.asOf<now()+180&&Array.isArray(doc.games)&&doc.games.length===16);
 const px=v=>Number.isInteger(v)&&v>0&&v<10000;
 for(const [i,m] of doc.games.entries()){
  const g=slate[i];
  priceCheck(g&&['game','away','home','kickoff'].every(k=>m[k]===g[k])&&typeof m.phase==='string'&&Object.hasOwn(marketPhases,m.phase));
  const lock=g.kickoff-3600,decision=g.kickoff-900;
  const pre=m.phase==='preview';
  const prev=comparison?.games?.[i];
  if(prev?.phase==='decision')priceCheck(m.phase==='decision'&&prev.homeP===m.homeP&&prev.quotedAt===m.quotedAt&&JSON.stringify(prev.prices)===JSON.stringify(m.prices));
  if(m.homeP===null){
   priceCheck(!m.prices&&!m.quotedAt&&['preview','waiting','unavailable'].includes(m.phase));continue;
  }
  priceCheck(Number.isFinite(m.homeP)&&m.homeP>0&&m.homeP<1&&Number.isInteger(m.modelAt)&&m.modelAt<=doc.asOf&&(pre?m.modelAt<lock:m.modelAt===lock));
  priceCheck(Number.isInteger(m.rosterAt)&&m.rosterAt<=m.modelAt&&m.modelAt-m.rosterAt<=72*3600);
  if(m.prices===null){priceCheck(m.quotedAt===null&&m.phase!=='decision');continue}
  priceCheck(['preview','locked','decision'].includes(m.phase)&&Number.isInteger(m.quotedAt)&&m.quotedAt<=doc.asOf);
  priceCheck(m.phase==='decision'?m.quotedAt>=decision&&m.quotedAt<=decision+12:m.quotedAt<decision&&doc.asOf-m.quotedAt<=1200);
  const prices=m.prices;
  for(const role of legs){
   const other=role==='home'?'away':'home';
   const v=prices[role];
   priceCheck(v&&typeof v.eligible==='boolean'&&px(v.ask)&&px(v.yesAsk)&&px(v.opposingNoAsk)&&px(v.spread));
   priceCheck(['YES','NO'].includes(v.side)&&v.contract===m[v.side==='YES'?role:other]&&v.ask===(v.side==='YES'?v.yesAsk:v.opposingNoAsk));
   const opposite=prices[other];
   const width=v.side==='YES'?v.yesAsk+opposite.opposingNoAsk-10000:v.opposingNoAsk+opposite.yesAsk-10000;
   priceCheck(width===v.spread&&v.fee===Math.ceil(7*v.ask*(10000-v.ask)/1000000));
   if(v.eligible){
    const net=probability(m,role)*100-(v.ask+v.fee)/100;
    priceCheck(v.spread<=1200&&Number.isFinite(v.edge)&&Math.abs(v.edge-net)<1e-6);
   }else priceCheck(v.edge===null);
  }
  const choices=legs.filter(k=>prices[k].eligible);
  priceCheck(choices.length?choices.includes(prices.best)&&choices.every(k=>prices[k].edge<=prices[prices.best].edge):prices.best===null);
  priceCheck(prices.qualifies===(prices.best!==null&&prices[prices.best].edge>=6));

 }
 return doc;
}
function currentMarket(g){
 const m=comparison?.games[g.game-1];if(!m)return null;
 if(m.phase==='decision'||m.phase==='missed'||m.phase==='unavailable'||document.documentElement.hasAttribute('data-saved'))return m;
 const t=now();
 if(m.phase==='preview'&&(t>=g.kickoff-3600||t-m.modelAt>10800||t-m.rosterAt>72*3600)){
   return {...m,phase:t>=g.kickoff-3600?'waiting':'preview',homeP:null,modelAt:null,prices:null,quotedAt:null,old:true};
 }
 if(t>=g.kickoff-900||m.quotedAt&&t-m.quotedAt>1200){
   return {...m,phase:t>=g.kickoff-900?'checking':m.phase,prices:null,quotedAt:null,old:true};
 }
 return m;
}
function bestPp(m){const q=m?.prices;return q?.best?q[q.best].edge:-Infinity}
function marketHelp(){
 modal('How to read the edge',`<p>Both teams are priced separately. The model can favor one team to win while the other has a larger after-fee edge.</p>
 <h3>Model win</h3><p>The roster model adjusts Elo using projected quarterbacks, passing form and offensive-line changes. Early previews use information available now. The trader locks its forecast one hour before kickoff.</p>
 <h3>Kalshi ask</h3><p>For each team we compare its YES offer with the opponent’s NO offer. The table shows the best qualifying purchase route, with at least one contract displayed and a spread no wider than 12¢. Opposing asks can add up to more than 100¢.</p>
 <h3>Net edge in percentage points</h3><p>Subtract the ask and estimated taker fee from the model win probability on a $1 contract. For example, a 55% forecast, 45¢ ask and 1.74¢ fee leave <b>+8.26 pp</b>. That is an estimate of 8.26¢ per contract, not a guaranteed return.</p>
 <h3>Decision and execution</h3><p>Green means the estimate reaches the 6 pp price threshold. The trader records the book 15 minutes before kickoff, then checks the price again one minute later. Risk limits or a changed price can prevent a fill. The game log uses actual charges on confirmed trades.</p>
 <p class="note">Prices and estimated taker fees refer to a single contract. The model treats team outcomes as complementary. Ties can settle at 50¢. Fees are estimated for one contract using the current quadratic rate, rounded up to $0.0001. Final fees may differ by size and fill.</p>`)
}
function featuredOdds(g){
 const m=currentMarket(g);
 if(!m?.homeP)return;
 text('matchtitle',m.phase==='decision'?'At decision · model win':m.phase==='preview'?'Model preview':'Locked · model win');
 for(const [leg,id] of [['home','host'],['away','visitor']]){
  const label=el(id).querySelector('span');
  label.innerHTML=`${nick(g[leg])} <strong>${pct(probability(m,leg),1)}</strong>`;
 }
}
function rowInfo(g,m){
 if(!m)return decisionDetail(g)+'<p>The comparison feed is unavailable. Check the game log for confirmed trades.</p>';
 const isPre=m.phase==='preview', isDecision=m.phase==='decision';
 let note=isPre?'Early projection. The lineup can change before the one-hour lock.':isDecision?'The two quotes below were recorded at the 15-minute decision.':m.phase==='locked'?'The model is locked. Quotes can still move until the 15-minute check.':m.phase==='waiting'?'Waiting for the recorded one-hour model lock.':m.phase==='checking'?'Waiting for the recorded 15-minute quote.':'No verified pregame comparison is available. Later prices are never substituted.';
 let body=`<p><b>${teams[g.away][0]} at ${teams[g.home][0]}</b> · ${day(g.kickoff)} at ${hour(g.kickoff,true)}</p><p>${note}</p>`;
 if(g.decision)body+=decisionDetail(g);
 if(m.prices){
   body+='<div class="routes">'+legs.map(k=>{
     const v=m.prices[k],op=g[k==='home'?'away':'home'];
     const route=`${v.contract} ${v.side}`;
     const noTrade=!v.eligible?'No eligible size or spread.':`${pct(probability(m,k))} − ${cents(v.ask)} − ${cents(v.fee)} = <strong>${pp(v.edge)}</strong>`;
     return `<section><b>${g[k]} · ${nick(g[k])}</b><div>${g[k]} YES ${cents(v.yesAsk)} <i>or</i> ${op} NO ${cents(v.opposingNoAsk)}</div><div>${v.eligible?'Using':'Displayed'} ${route} · ${cents(v.spread)} spread</div><p>${noTrade}</p></section>`;
   }).join('')+'</div>';
   if(!g.decision&&m.prices.qualifies){
     const side=m.prices[m.prices.best];
     body+=`<p>${isDecision?'At the decision':'At this quote'}, <b>${side.contract} ${side.side}</b> meets the 6 pp threshold for ${teams[g[m.prices.best]][0]}. ${confirmed(g)?'See the game log for the actual fill.':'This comparison does not confirm a trade.'}</p>`;
   }else if(!g.decision)body+='<p>Neither side clears both the liquidity and 6 pp edge requirements.</p>';
 }else if(m.old)body+='<p>The last quote is no longer current. Its edge is hidden.</p>';
 const stamps=[m.modelAt&&`${isPre?'Projected':'Locked'} ${minuteStamp(m.modelAt)}`,m.rosterAt&&`Oldest lineup used ${minuteStamp(m.rosterAt)}`,m.quotedAt&&`Book ${minuteStamp(m.quotedAt)}`];
 return body+`<div class="timing">${stamps.filter(Boolean).join(' &nbsp; / &nbsp; ')}<span>Price decision ${hour(g.kickoff-900,true)}${g.decision&&g.decision.code!=='qualified'?' · No recheck required':' · Recheck '+hour(g.kickoff-840,true)}</span></div>`
}
function edgeCell(v){
 if(!v?.eligible)return '<span class="edge inactive">—</span>';
 const edge=v.edge;
 const sign=edge>=6?'clears':edge>0?'below':edge<0?'underzero':'inactive';
 const shown=edge<6&&edge>=5.995?'<6 pp':Math.abs(edge)<.005&&edge!==0?(edge>0?'+<0.01 pp':'−<0.01 pp'):pp(edge);
 return `<span class="edge ${sign}">${shown.replaceAll('<','&lt;')}</span>`
}
function modelLine(g,m,leg){
 const team=g[leg];
 const chance=probability(m,leg);
 const rate=m?.prices?.[leg];
 const preferred=chance!==null&&chance>.5;
 return `<span class="clubline ${preferred?'predicted':''}">${symbol(team)}<span class="clubtitle">${nick(team)}</span></span>
 <span class="odds ${preferred?'fav':''}"><i style="--share:${chance===null?0:100*chance}%" aria-hidden="true"></i>${pct(chance)}</span>
 <span class="ask">${rate?cents(rate.ask):'—'}<small>${rate?rate.contract+' '+rate.side:''}</small></span>
 <span class="estFee">${rate?cents(rate.fee):'—'}</span>
 <span class="ppcell">${edgeCell(rate)}</span>`;
}
function modelRows(){
 if(!data)return;
 const all=data.games.filter(g=>displays(g)&&matchesTeam(g)).map(g=>({g,m:currentMarket(g)}));
 text('currentCount',all.length);
 const qualifying=all.filter(({m})=>m?.prices?.qualifies);
 text('edgeCount',comparison?qualifying.length:'—');
 const checked=all.map(({m})=>m?.quotedAt).filter(Boolean);
 const allPast=all.every(({m})=>['decision','missed','unavailable'].includes(m?.phase));
 const stamp=checked.length?Math.max(...checked):0;
 text('quoted',stamp?(allPast?'Final check ':'Asks · ')+minuteStamp(stamp):'No verified prices yet');
 const msg=el('marketWarning');
 const stale=all.some(({m})=>m?.old);
 const waiting=all.filter(({m})=>!m?.prices).length;
 msg.hidden=!!comparison&&!stale&&!marketIssue&&!waiting;
 msg.textContent=!comparison?(marketIssue?'Comparison feed unavailable. The trade ledger remains available.':'Checking the forecast feed…'):marketIssue?'The price update could not be verified. Quotes older than 20 minutes are hidden.':stale?'Waiting for fresh quotes or recorded decisions. Expired estimates are hidden.':waiting?`${count(waiting,'game')} without a verified price comparison.`:'';
 let listing=onlyEdges?[...qualifying]:[...all];
 if(archivedView)listing.sort((a,b)=>b.g.kickoff-a.g.kickoff||a.g.game-b.g.game);
 if(el('sortGames').value==='edge')listing.sort((a,b)=>bestPp(b.m)-bestPp(a.m)||a.g.game-b.g.game);
 const focused=el('marketRows').contains(document.activeElement)?document.activeElement.dataset.match:null;
 el('marketRows').innerHTML=listing.map(({g,m})=>{
   const opened=marketSelections.has(g.game),kind=m?.phase||'waiting',phaseLabel=m?marketPhases[kind]:'Awaiting data';
   return `<article class="matchrow"><button class="mgrid comparison" data-match="${g.game}" aria-expanded="${opened}" aria-controls="market-${g.game}">
     <span class="when"><span>${day(g.kickoff)} <small>${hour(g.kickoff)}</small></span><span class="stage ${kind}">${phaseLabel}</span></span>
     ${modelLine(g,m,'away')}${modelLine(g,m,'home')}${ic('arrow','expand')}
    </button>
    ${positionInfo(g)}${decisionLine(g)}
    <div class="moreMarket" id="market-${g.game}" ${opened?'':'hidden'}>${expandedPosition(g)}${rowInfo(g,m)}</div></article>`;
 }).join('')||'<div class="noitems"><b>No games match this filter</b>Try another team or switch views.</div>';
 if(focused)el('marketRows').querySelector('[data-match="'+focused+'"]')?.focus({preventScroll:true});
}
function compareFields(g){
 const m=currentMarket(g);
 const result=[m?marketPhases[m.phase]:'',m?.modelAt?new Date(m.modelAt*1000).toISOString():'',m?.quotedAt?new Date(m.quotedAt*1000).toISOString():''];
 for(const leg of legs){
  const b=m?.prices?.[leg],p=probability(m,leg);
  result.push(p===null?'':Number((100*p).toFixed(7)),b?.contract??'',b?.side??'',b?b.ask/100:'',b?b.fee/100:'',b?.eligible?b.edge:'',b?b.eligible?'yes':'no':'');
 }
 return result;
}
const compareHeaders=['Forecast phase','Model UTC','Ask UTC',...legs.flatMap(k=>['model win %','quoted contract','quoted side','ask cents','est fee cents','net edge pp','eligible quote'].map(h=>k+' '+h))];
function setComparison(show){
 const paper=show===null;
 archivedView=location.hash==='#archive'||location.hash==='#archive-model';
 if(archivedView&&!['all','settled','filled'].includes(filter)||!archivedView&&filter==='settled')filter='all';
 if(archivedView)text('archiveSwitch',show?'View game log':'View model prices');
 el('archiveInfo').hidden=!archivedView;
 for(const b of document.querySelectorAll('[data-view]')){
   b.hidden=(b.dataset.view==='settled'&&!archivedView)||(b.dataset.view==='open'&&archivedView);
   b.setAttribute('aria-pressed',String(filter===b.dataset.view));
 }
 el('viewArchive').setAttribute('aria-pressed',String(archivedView));
 el('weeklyReport').classList.toggle('archiveMode',archivedView);
 paperMode=paper;
 el('download').disabled=paper&&!lastPaper;
 comparisonView=show===true;
 document.body.classList.toggle('paperMode',paper);
 for(const [id,visible] of [['viewMarket',show===true],['viewLedger',show===false],['viewPaper',paper]]){
   el(id).setAttribute('aria-pressed',String(visible&&!archivedView));
 }
 el('tradeTools').hidden=el('tradeLog').hidden=el('meter').hidden=show!==false;
 el('modelLog').hidden=el('marketTools').hidden=show!==true;
 el('paperLog').hidden=el('paperTools').hidden=!paper;
 el('download').setAttribute('title',paper?'Download the paired paper test':'Download the full game log as a CSV file');
 text('footerLabel',paper?'Simulated results · USD · Fees estimated':'Kalshi game markets · USD · Real trades');
 if(data){drawCapital();log();modelRows();freshness();renderPaper()}
}
function hashView(){setComparison(location.hash==='#paper'?null:['#log','#archive'].includes(location.hash)?false:true)}
function bindMarkets(){
 bindPaper();
 el('edgeHelp').onclick=marketHelp;
 el('paperHelp').onclick=paperHelp;
 for(const [id,hash] of [['viewMarket','#model'],['viewLedger','#log'],['viewPaper','#paper'],['viewArchive','#archive']]){
    el(id).onclick=()=>{
      filter='all';onlyEdges=false;
      el('showAllGames').setAttribute('aria-pressed','true');el('showEdges').setAttribute('aria-pressed','false');
      el('teamSearch').value='';searchTerm='';
      if(location.hash!==hash)history.replaceState(null,'',hash);
      hashView();
      if(paperMode&&window.scrollY>90)window.scrollTo(0,0);
    };
 }
 window.addEventListener('hashchange',hashView);
 hashView();
 el('sortGames').onchange=modelRows;
 for(const [id,state] of [['showAllGames',false],['showEdges',true]])el(id).onclick=()=>{
   onlyEdges=state;el('showAllGames').setAttribute('aria-pressed',String(!state));el('showEdges').setAttribute('aria-pressed',String(state));modelRows()
 };
 el('marketRows').onclick=e=>{
  const btn=e.target.closest('button[data-match]');if(!btn)return;
  const num=+btn.dataset.match;
  if(marketSelections.has(num))marketSelections.delete(num);else marketSelections.add(num);
  btn.setAttribute('aria-expanded',String(marketSelections.has(num)));el('market-'+num).hidden=!marketSelections.has(num);
 };
}
async function loadComparisons(){
 const src=location.hostname==='maldobai.github.io'?marketURL:'market.json';
 try{
   const response=await fetch(src+'?t='+Math.floor(Date.now()/30000),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10500)});
   priceCheck(response.ok);
   const s=await response.json();
   if(data){
    if(!comparison||s.asOf>=comparison.asOf)comparison=verifyMarkets(s,data.games);
   }else{
    marketReady=s;
   }
   marketIssue=false;
 }catch{marketIssue=true}
 finally{if(data){modelRows();featuredGame();renderPaper()}}
}
let marketReady=null;
function initialCompare(){
 if(marketReady&&data){
   try{comparison=verifyMarkets(marketReady,data.games);marketIssue=false}catch{marketIssue=true}finally{marketReady=null}
 }
}
