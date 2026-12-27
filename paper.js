'use strict';
// This view is a verified projection of public, simulated outcomes. No live totals enter these balances.
let paperMode=false, lastPaper=null, lastPaperAt=0, paperFault=false;
const openPaper=new Set(), paperArms=['fast','control'];
const paperLabels={fast:'5 seconds',control:'60 seconds'};
const paperGaps={
 lateStart:'Enrollment was too late for this game.',
 noSignal:'The original signal was unavailable.',
 signalTiming:'The recorded model or decision could not be verified in time.',
 fastMissing:'The five-second quote was not captured on time.',
 fastInvalid:'The five-second quote did not pass validation.',
 controlMissing:'No recorded 60-second comparison was available.',
 controlInvalid:'The 60-second quote did not pass validation.'
};
const paperStates={price:'Price rose',liquidity:'Thin book',risk:'Risk limit',open:'Open',settled:'Settled'};
const paperMoney=(v,sign=false)=>dollars(v*100,sign);
const paperPct=t=>t.closedCost?((t.net>0?'+':'')+(100*t.net/t.closedCost).toFixed(1)+'%'):'—';
const paperTime=t=>new Date(t*1000).toISOString();
const paperMs=n=>'+'+Number((n/1000).toFixed(3))+'s';
function proof(b){if(!b)throw Error('Invalid paper comparison')}
function verifyPaper(doc,slate){
 const t=doc.paper;
 proof(t?.schema===1&&t.first===4&&t.scale===10000&&t.minimum===6&&t.cap===200000&&typeof t.final==='boolean'&&t.games?.length===13);
 proof(Number.isInteger(t.start)&&t.start<=doc.asOf&&t.start<slate[3].kickoff-900&&t.start>slate[2].kickoff-900);
 if(t.limits)proof(Object.entries({firstGame:13,kickoff:1798405500,openPct:70,loss:150000,initialOpenPct:30,initialLoss:50000,gamePct:10}).every(([k,v])=>t.limits[k]===v));
 const counts={waiting:0,checking:0,paired:0,pass:0,missing:0};
 const add=()=>({fills:0,units:0,open:0,settled:0,paid:0,openCost:0,closedCost:0,fees:0,closedFees:0,payout:0,net:0,priceMiss:0,riskPass:0,thin:0});
 const calc={fast:add(),control:add()};
 for(let i=0;i<13;i++){
  const g=t.games[i],s=slate[i+3],m=doc.games[i+3];
  proof(g.game===i+4&&g.kickoff===s.kickoff&&Object.hasOwn(counts,g.state));
  counts[g.state]++;
  if(g.state!=='waiting')proof(g.kickoff-900<=doc.asOf);
  if(g.state==='missing')proof(typeof g.reason==='string'&&Object.hasOwn(paperGaps,g.reason));
  if(g.state==='pass')proof(m.phase==='decision'&&!m.prices.qualifies);
  if(g.team!==undefined){
    proof([s.away,s.home].includes(g.team)&&[s.away,s.home].includes(g.contract)&&['YES','NO'].includes(g.side));
    proof((g.team===g.contract)===(g.side==='YES')&&Number.isFinite(g.edge)&&Number.isInteger(g.ceiling)&&g.ceiling>0&&g.ceiling<10000);
    const chosen=m.prices?.[m.prices.best];
    proof(m.phase==='decision'&&chosen&&g.team===m[m.prices.best]&&g.side===chosen.side&&g.contract===chosen.contract&&g.ceiling===chosen.ask&&Math.abs(g.edge-chosen.edge)<.000001);
  }
  if(g.fastAtMs!==undefined)proof(g.state==='checking'&&Number.isInteger(g.fastAtMs)&&g.fastAtMs>=5000&&g.fastAtMs<=8000);
  if(g.state!=='paired'){proof(!g.fast&&!g.control);continue}
  proof(m.phase==='decision'&&m.prices?.qualifies&&g.team&&g.edge>=6&&doc.asOf>=g.kickoff-840);
  let winningRate=null;
  for(const key of paperArms){
    const a=g[key],state=a.state,p=calc[key],base=key==='fast'?5000:60000;
    proof(Object.hasOwn(paperStates,state)&&Number.isInteger(a.ask)&&a.ask>0&&a.ask<10000&&Number.isInteger(a.observedMs)&&a.observedMs>=base&&a.observedMs<=base+3000);
    proof((state==='price')===(a.ask>g.ceiling));
    if(!['open','settled'].includes(state)){
      proof(!['qty','paid','fees','payout','net'].some(k=>Object.hasOwn(a,k)));
      p[state==='price'?'priceMiss':state==='risk'?'riskPass':'thin']++;continue;
    }
    proof(Number.isSafeInteger(a.qty)&&a.qty>0&&a.qty<=200&&a.ask%100===0);
    proof(a.fees===Math.ceil(7*a.qty*a.ask*(10000-a.ask)/1000000)&&a.paid===a.qty*a.ask+a.fees&&a.paid<=20000);
    p.fills++;p.units+=a.qty;p.paid+=a.paid;p.fees+=a.fees;p[state]++;
    if(state==='open'){
      proof(a.net===undefined&&a.payout===undefined&&g.settledAt===undefined);
      p.openCost+=a.paid;
    }else{
      proof(Number.isInteger(g.settledAt)&&g.settledAt>=g.kickoff&&g.settledAt<=doc.asOf+10);
      const per=a.payout/a.qty;
      proof([0,5000,10000].includes(per)&&Number.isInteger(a.payout)&&a.net===a.payout-a.paid&&(winningRate===null||per===winningRate));
      winningRate=per;p.closedCost+=a.paid;p.closedFees+=a.fees;p.payout+=a.payout;p.net+=a.net;
    }
  }
 }
 for(const key of paperArms){
  const computed=calc[key];
  proof(Object.entries(computed).every(([k,n])=>t.totals[key][k]===n));
  const cap=t.limits&&t.games.some(g=>g.game>=13&&g[key]?.qty)?150000:50000;
  const previous=t.games.filter(g=>g.game<13&&g[key]?.qty).reduce((n,g)=>n+(g[key].net??-g[key].paid),0);
  proof(computed.paid<=t.cap&&computed.net-computed.openCost>=-cap&&previous>=-50000);
 }
 proof(Object.entries(counts).every(([k,n])=>t.counts[k]===n));
 proof(t.final===!(counts.waiting||counts.checking||calc.fast.open||calc.control.open));
 if(lastPaper){
  proof((!lastPaper.limits||!!t.limits)&&lastPaper.start===t.start&&(!lastPaper.final||t.final));
  for(const [i,a] of lastPaper.games.entries()){
   const b=t.games[i];if(a.state==='waiting'||a.state==='checking')continue;
   proof(a.state===b.state&&a.team===b.team&&a.edge===b.edge&&a.ceiling===b.ceiling&&a.reason===b.reason);
   if(a.state==='paired')for(const k of paperArms){
     const x=a[k],y=b[k];
     proof(x.state===y.state||(x.state==='open'&&y.state==='settled'));
     proof(['ask','observedMs','qty','paid','fees'].every(v=>x[v]===y[v]));
     if(x.state==='settled')proof(x.payout===y.payout&&x.net===y.net);
   }
  }
 }
 return t;
}
function paperFreshness(){
 const saved=document.documentElement.hasAttribute('data-saved');
 const old=!saved&&lastPaper&&!lastPaper.final&&(now()-lastPaperAt>1200||lateDecision(comparison,'market',now()));
 const issue=paperFault||marketIssue||!!comparison?.paperIssue||old;
 const banner=el('paperAlert');
 el('warning').hidden=true;
 banner.hidden=!!lastPaper&&!issue;
 banner.textContent=!lastPaper?'Waiting for the verified paper comparison. No result is assumed.':old?'The paper feed is delayed. Showing the last verified results.':'A paper update could not be verified. The last confirmed comparison is shown.';
 el('dot').className=issue||!lastPaper?'old':'ok';
 text('asof',lastPaper?(saved?'Saved · ':lastPaper.final?'Final · ':'Paper · ')+minuteStamp(lastPaperAt):'Checking paper results…');
}
function paperCard(key,v){
 const tradeInfo=v.fills?count(v.fills,'fill')+' · '+v.open+' open · '+v.settled+' settled':'No paper fills';
 const missCount=(n,label)=>n+' '+label+(n===1?'':'es');
 const roi=paperPct(v);
 const pairs=[['Paid incl. fees',paperMoney(v.paid)],['Est. fees',paperMoney(v.fees)],['Open cost',paperMoney(v.openCost)]];
 return `<article class="clockCard ${key}" aria-label="${paperLabels[key]} paper results">
  <div class="clockHead"><strong><i></i>${paperLabels[key]}</strong><span>${key==='fast'?'Short wait':'Current wait'}</span></div>
  <div class="clockMoney ${statusClass(v.net)}" data-paper-net="${key}">${paperMoney(v.net,true).replace(/(\.\d\d)(\d+)/,'$1<small>$2</small>')}</div>
  <div class="clockROI">Settled ROI <b>${roi}</b></div><p>${tradeInfo}</p>
  <dl>${pairs.map(([k,n])=>`<div><dt>${k}</dt><dd>${n}</dd></div>`).join('')}</dl>
  <p class="clockMiss">${missCount(v.priceMiss,'price miss')} · ${missCount(v.thin,'liquidity miss')} · ${missCount(v.riskPass,'risk pass')}</p>
 </article>`;
}
function pnlGraph(t){
 const box=el('paperCurve');
 const done=t.games.filter(g=>g.settledAt).sort((a,b)=>a.settledAt-b.settledAt||a.game-b.game);
 box.hidden=done.length<1;
 if(!done.length){box.innerHTML='';return}
 const series=paperArms.map(k=>{const line=[0];for(const g of done)line.push(line.at(-1)+(g[k].net??0));return line});
 const lo=Math.min(...series.flat()),hi=Math.max(...series.flat()),span=Math.max(hi-lo,100);
 const X=i=>97+544*i/done.length,Y=y=>18+91*(hi-y)/span;
 let html=`<svg role="img" aria-label="Cumulative simulated profit after fees in game settlement order" viewBox="0 0 667 140">
 <line x1="97" y1="${Y(0)}" x2="641" y2="${Y(0)}" stroke="#c2cede" stroke-dasharray="4 4"/>`;
 for(const y of [...new Set([hi,lo])])html+=`<text x="87" y="${Y(y)+4}" text-anchor="end">${(y<0?"−":"")+"$"+(Math.abs(y)/10000).toFixed(2)}</text>`;
 series.forEach((line,i)=>{
   const col=i?'var(--manual)':'var(--green)';
   html+=`<polyline fill="none" points="${line.map((v,k)=>X(k)+','+Y(v)).join(' ')}" stroke="${col}" stroke-width="${i?2.6:3.2}" ${i?'stroke-dasharray="6 5"':''}/>`;
   line.slice(1).forEach((v,j)=>{
     const g=data.games[done[j].game-1];const label=`${g.away} at ${g.home} · ${paperLabels[paperArms[i]]} · ${paperMoney(v,true)}`;
     html+=`<circle cx="${X(j+1)}" cy="${Y(v)}" r="${i?3:4.8}" fill="${col}"><title>${label}</title></circle>`;
   })
 });
 box.innerHTML=`<div><b>Cumulative net</b><span>After ${count(done.length,'settled game')}</span></div>`+html+`<text x="97" y="133">Start</text><text x="640" y="133" text-anchor="end">Latest</text></svg>`;
}
function statusOf(r){
 if(r.state==='pass')return r.team?'Below 6 pp':'No eligible quote';
 if(r.state==='waiting')return now()>=r.kickoff-900?'Awaiting snapshot':'Scheduled';
 if(r.state==='checking')return r.fastAtMs?'Awaiting 60s':'Checking';
 if(r.state==='missing')return 'Incomplete';
 return r.team+' '+pp(r.edge);
}
function showArm(r,k){
 if(r.state!=='paired'){
   const label=r.state==='pass'?'Passed':r.state==='missing'?'Excluded':r.fastAtMs&&k==='fast'?'Recorded':'—';
   return `<span class="pcell silent">${label}</span>`;
 }
 const x=r[k],details=x.qty?`${x.qty} × ${cents(x.ask)}`:cents(x.ask);
 return `<span class="pcell"><b class="${x.state==='settled'?statusClass(x.net):x.state==='open'?'activePaper':'silent'}">${x.state==='settled'?paperMoney(x.net,true):paperStates[x.state]}</b><small>${details}</small></span>`;
}
function paperWhy(r,k){
 const a=r[k];
 const why={price:'The ask exceeded the original ceiling.',liquidity:'Spread or displayed size failed the check.',risk:'No whole contract fit the remaining risk limits.',open:'Waiting for a verified final payout.',settled:'Settlement verified on both contracts.'};
 return `<div><b>${paperLabels[k]}</b> · received ${paperMs(a.observedMs)}<p>${cents(a.ask)} ask. ${why[a.state]}</p>`+
 (a.qty?`<p>${a.qty} × ${cents(a.ask)} + ${paperMoney(a.fees)} fees = ${paperMoney(a.paid)} cost</p>`:'')+
 (a.state==='settled'?`<p>${paperMoney(a.payout)} payout · <strong class="${statusClass(a.net)}">${paperMoney(a.net,true)} net</strong></p>`:'')+'</div>';
}
function paperDetail(r,g){
 let summary=`<p><b>${teams[g.away][0]} at ${teams[g.home][0]}</b> · Kickoff ${minuteStamp(r.kickoff)}</p>`;
 summary+=`<p>Limits for game ${r.game} · 10% per game · ${r.game>=13&&lastPaper?.limits?'70% open · $15 loss cap':'30% open · $5 loss cap'}</p>`;
 if(r.team)summary+=`<p>${r.team} via ${r.contract} ${r.side} · ${pp(r.edge)} estimated edge after fees · ${cents(r.ceiling)} initial ask</p>`;
 switch(r.state){
  case 'waiting':return summary+`<p>Decision due ${minuteStamp(r.kickoff-900)}. Both portfolios use the same recorded signal.</p>`;
  case 'checking':return summary+`<p>${r.fastAtMs?'First quote recorded at '+paperMs(r.fastAtMs)+'. Waiting for the original recheck.':'Checking both observations.'} Prices and sizes are posted together.</p>`;
  case 'pass':return summary+`<p>${r.team?'The best eligible edge was below the 6 pp minimum.':'Neither route met the size and spread checks.'} Both simulations passed with no fees or exposure.</p>`;
  case 'missing':return summary+`<p>${paperGaps[r.reason]} Excluded from both portfolios.</p>`;
  default:return summary+`<div class="paperChecks">${paperArms.map(k=>paperWhy(r,k)).join('')}</div>`;
 }
}
function paperRow(r){
 const g=data.games[r.game-1],title=g.away+' at '+g.home;
 const delta=r.settledAt?(r.fast.net||0)-(r.control.net||0):null;
 const desc=statusOf(r),open=openPaper.has(r.game);
 return `<article class="paperRow"><button class="paperGrid" data-paper-game="${r.game}" aria-expanded="${open}" aria-controls="paper-info-${r.game}">
 <span class="pMatch">${symbol(g.away)}<i>at</i>${symbol(g.home)}</span>
 <span class="pWhen">${desc}<small>${day(r.kickoff-900)} · ${hour(r.kickoff-900)}</small></span>
 ${showArm(r,'fast')}${showArm(r,'control')}
 <span class="pGap ${delta===null?'silent':statusClass(delta)}">${delta===null?'—':paperMoney(delta,true)}</span>${ic('arrow')}</button>
 <section class="paperDetails" id="paper-info-${r.game}" ${open?'':'hidden'}>${paperDetail(r,g)}</section></article>`;
}
function renderPaper(){
 if(!data)return;
 if(comparison?.paper&&comparison.asOf>=lastPaperAt){
   try{const checked=verifyPaper(comparison,data.games);lastPaper=checked;lastPaperAt=comparison.asOf;paperFault=false}
   catch{paperFault=true}
 }else if(comparison&&!comparison.paper&&lastPaper)paperFault=true;
 if(!paperMode)return;
 paperFreshness();
 el('download').disabled=!lastPaper;
 if(!lastPaper)return;
 const t=lastPaper,c=t.counts,v=t.totals,net=v.fast.net-v.control.net;
 const done=t.games.filter(r=>r.settledAt).length;
 const up=t.games.find(g=>g.state==='waiting'||g.state==='checking');
 text('paperProgress',`${13-c.waiting-c.checking} of 13 checked`);
 text('paperScope',`${c.paired} paired · ${c.pass} passed · ${c.missing} incomplete`);
 el('paperCards').innerHTML=paperArms.map(k=>paperCard(k,v[k])).join('');
 const band=el('paperSpread');band.hidden=false;
 const label=!done?t.final?'No settled paper trades':'No settlements yet':net===0?'Even after fees':(net>0?'5 seconds':'60 seconds')+' ahead by '+paperMoney(Math.abs(net));
 const detail=done?`${count(done,'settled game')} · 5s minus 60s ${paperMoney(net,true)}`:up?`${data.games[up.game-1].away} at ${data.games[up.game-1].home} · ${up.state==='checking'?'Checking':minuteStamp(up.kickoff-900)}`:'Only verified payouts affect profit.';
 band.innerHTML=`<b>${label}</b><span>${detail}</span>`;
 pnlGraph(t);
 const focus=el('paperRows').contains(document.activeElement)?document.activeElement.dataset.paperGame:null;
 const same=t.games.filter(g=>g.state==='paired'&&g.fast.ask===g.control.ask).length;
 text('paperParity',c.paired?`${same} of ${c.paired} paired games had the same ask at both checks. Positions here are simulated. Manual fills and live order holds are excluded.`:'Paired quotes will appear after both checks.');
 text('paperPolicy',t.limits?'Games 4–12 used 30% open and a $5 loss cap. Games 13–16 use 70% and $15. Each clock keeps its own $20 allocation.':'Both clocks have a $20 allocation with a 30% open cap and a $5 loss cap.');
 const past=r=>['pass','missing'].includes(r.state)||(r.state==='paired'&&!paperArms.some(k=>r[k].state==='open'));
 const current=t.games.filter(r=>!past(r)),archive=t.games.filter(past);
 const wasOpen=document.getElementById('paperHistory')?.open??false;
 el('paperRows').innerHTML=current.map(paperRow).join('')+(archive.length?`<details id="paperHistory" ${wasOpen||!current.length?'open':''}><summary>Paper archive <span>${archive.length}</span></summary>${archive.map(paperRow).join('')}</details>`:'');
 if(focus)el('paperRows').querySelector('[data-paper-game="'+focus+'"]')?.focus({preventScroll:true});
}
function paperHelp(){
 modal('Paper comparison',`<p>We’re comparing fresh quotes 5 and 60 seconds after the scheduled 15-minute decision. Both start with the same locked model and initial offer. This view contains simulations only. The first three games predate the test.</p>
 <h3>Same rules for both</h3><p>Each simulated portfolio has its own $20 budget including fees. Each uses quarter-Kelly sizing and at most 10% per game. Through game 12 the limits were 30% open and $5 in losses. From game 13 they are 70% open and $15 in losses. Manual activity and unresolved live orders do not affect either paper book. Only observed settlements replenish available cash. The total spending cap never resets.</p>
 <h3>What counts as a fill?</h3><p>We keep the same side and original price limit. The simulated size must fit the displayed depth and the spread cannot exceed 12¢. The 60-second observation comes from the existing price check. A late or invalid pair is excluded. No orders are sent by this comparison.</p>
 <h3>Net profit</h3><p>Final payout minus cost and estimated taker fees on settled positions. A tie can pay 50¢ per contract. Fees use 7% × quantity × price × (1 − price), rounded up to $0.0001. ROI uses settled cost including fees. Open cost includes fees and stays separate from realized profit.</p>
 <p class="note">A visible quote does not guarantee a fill. Results can lag the venue. Thirteen games are a limited comparison.</p>`);
}
function paperCSV(){
 if(!lastPaper)return;
 const cols=['Wait outcome','Observed ms from signal','Ask cents','Paper quantity','Estimated fees USD','Paid USD','Payout USD','Realized net USD'];
 const all=[['Paper only','Away','Home','Kickoff UTC','Decision UTC','Status','Reason','Team','Contract','Side','Original limit cents','After-fee edge pp',...paperArms.flatMap(k=>cols.map(c=>paperLabels[k]+' '+c)),'Difference USD']];
 for(const r of lastPaper.games){
   const g=data.games[r.game-1];
   all.push(['Simulation',g.away,g.home,paperTime(r.kickoff),paperTime(r.kickoff-900),r.state,r.reason||'',r.team||'',r.contract||'',r.side||'',r.ceiling?r.ceiling/100:'',r.edge??'',
   ...paperArms.flatMap(k=>{const a=r[k];return !a?Array(cols.length).fill(''):[a.state,a.observedMs,a.ask/100,a.qty||0,...['fees','paid','payout','net'].map(n=>Number.isFinite(a[n])?(a[n]/10000).toFixed(4):'')]}),
   r.settledAt?(((r.fast.net||0)-(r.control.net||0))/10000).toFixed(4):'']);
 }
 const u=URL.createObjectURL(new Blob([all.map(r=>r.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=u;a.download='gamebook-week16-paper.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)
}
function bindPaper(){
 el('paperRows').onclick=e=>{
  const b=e.target.closest('[data-paper-game]');if(!b)return;
  const n=+b.dataset.paperGame;
  if(openPaper.has(n))openPaper.delete(n);else openPaper.add(n);
  b.setAttribute('aria-expanded',String(openPaper.has(n)));el('paper-info-'+n).hidden=!openPaper.has(n);
 };
}
