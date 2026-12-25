'use strict';
// Only fixed phrases and checked numbers from a pregame observation can reach the user.
function decisionCopy(d,pair,outcome){
  const reasons={
    below:'The best edge was below the 6 pp minimum.',
    qualified:'The edge met the 6 pp minimum and the quote passed liquidity checks.',
    liquidity:'Neither side had enough size within the 12¢ spread limit.',
    risk:'No whole contract fit the risk limits.',
    price:'The ask rose above the original price limit.',
    volume:'There was not enough liquidity for a full fill at the limit.',
    fee:'The fee check changed or could not be verified.',
    window:'The time or quote freshness check failed.',
    roster:'The pregame lineup or forecast could not be verified.',
    verification:'A required eligibility check did not pass.',
    unresolved:'A previous order still needed verification.',
    paused:'Trading was unavailable on the exchange.',
    rejected:'The exchange rejected the order.',
    halt:'Entries were stopped.',
    check:'A required pregame check did not pass.'
  };
  const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  if(!d||typeof d.code!=='string'||!has(reasons,d.code))return null;
  const code=d.code,selected=code==='qualified',poor=code==='below';
  if(outcome&&['qualified','below','liquidity'].includes(code))return null;
  const reason=reasons[code];
  const label=outcome?'No fill':selected?'Selected for recheck':poor||code==='liquidity'?'Passed':'Skipped';
  let edge='Unavailable',calc='',team='';
  if(outcome||selected||poor){
    const a=d.ask,f=d.fee,p=d.model,x=d.edge;
    if(!pair.split(' at ').includes(d.team)||!Number.isFinite(p)||p<=0||p>=1||
       !Number.isInteger(a)||a<=0||a>=10000||!Number.isInteger(f)||f!==Math.ceil(7*a*(10000-a)/1000000)||
       !Number.isFinite(x)||Math.abs(100*p-(a+f)/100-x)>0.00000001||poor!==(x<6))return null;
    team=d.team;
    const small=x!==0&&Math.abs(x)<0.005;
    edge=(x<0?'−':x>0?'+':'')+(small?'<0.01':Math.abs(x).toFixed(poor&&x>=5.995?7:2))+' pp';
    calc='Model '+(p*100).toFixed(2)+'% − '+Number((a/100).toFixed(2))+'¢ ask − '+(f/100).toFixed(2)+'¢ estimated fee per contract.';
  }else if(Object.keys(d).length!==1)return null;
  const summary=team?team+' '+edge+' after fees':'After-fee edge unavailable';
  const note=selected?' The price and risk checks are next. No fill is confirmed.':outcome?' No position was opened.':' No order was placed.';
  const msg=pair+' · '+label+'. '+summary+'. '+reason+(calc?' '+calc:'')+note;
  return {label:label,team:team,reason:reason,edge:edge,summary:summary,calc:calc,msg:msg};
}
