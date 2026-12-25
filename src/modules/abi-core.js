// Automatisch aus xaver-b/abi-rechner übernommen (Rechenlogik unverändert).
// Änderungen: Speicherung über das Dashboard (Sync), Elemente auf das Modul begrenzt, eigenes Design-Menü entfernt.
/* eslint-disable */
export const ABI_KEY = 'abiG9.v1';
export const ABI_SKELETON = `<div class="abi"><header><div class="ring" data-a="stats" role="button" tabindex="0" aria-label="Statistik öffnen"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tk" cx="60" cy="60" r="53"/><circle class="ar" id="abi-arc" cx="60" cy="60" r="53" stroke-dasharray="333" stroke-dashoffset="333"/></svg><div class="rv"><b id="abi-note">–</b><small id="abi-sub">Noch keine Noten</small></div></div><button class="stbtn" data-a="stats" aria-label="Statistik öffnen"><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M3 15V9M7 15V4M11 15V7M15 15V11" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg></button></header>
<nav><div id="abi-tabs"></div></nav>
<div class="abi-main" id="abi-main"></div>
<div id="abi-sheet" aria-hidden="true"><div class="bd" data-a="stx"></div><div class="pn" role="dialog" aria-modal="true" aria-label="Statistik" id="abi-pn" tabindex="-1"></div></div></div>`;
export function mountAbiCore(root, api) {
root.innerHTML = ABI_SKELETON;
const $id = id => root.querySelector('#abi-' + id);

const KEY='abiG9.v1';
const SEMS=['12/1','12/2','13/1','13/2'];
const TYPES=[['de','Deutsch','SLK'],['ma','Mathematik','MINT'],['fs','Fremdsprache','SLK'],['nw','Naturwissenschaft','MINT'],['inf','Informatik','MINT'],['ge','Geschichte','GPR'],['pug','Politik und Gesellschaft','GPR'],['geo','Geographie','GPR'],['wr','Wirtschaft und Recht','GPR'],['gw','Anderes Gesellschaftsfach','GPR'],['rel','Religion / Ethik','GPR'],['ku','Kunst','SLK'],['mu','Musik','SLK'],['sp','Sport',''],['vkd','Vertiefungskurs Deutsch','SLK'],['vkm','Vertiefungskurs Mathe','MINT'],['zus','Zusatzkurs','']];
const T=Object.fromEntries(TYPES.map(t=>[t[0],{n:t[1],f:t[2]}]));
let cnt=Date.now();
const uid=()=>'s'+(cnt++).toString(36);
const es=()=>({sa:null,kl:[],pr:[],ex:null,tsa:null,tkl:[]});
const mk=(name,type,o)=>Object.assign({id:uid(),name,type,abi:false,lf:false,exam:'s',bel:[1,1,1,1],strike:[0,0,0,0],minO:null,sem:[es(),es(),es(),es()],ex:{s:null,m:null,p:null}},o||{});
const defState=()=>({v:1,subs:[mk('Deutsch','de',{abi:true}),mk('Mathematik','ma',{abi:true}),mk('Englisch','fs'),mk('Biologie','nw'),mk('Geschichte','ge'),mk('Politik und Gesellschaft','pug',{bel:[1,1,0,0]}),mk('Geographie','geo'),mk('Religion','rel'),mk('Kunst','ku'),mk('Sport','sp')],w:{kl:[[],[]],s:null,p:null},opt:{option:'auto'},zul:{bel:false,fs2:false},ui:{tab:'0'}});
let S=null;
try{S=api.load()}catch(e){}
if(!S||S.v!==1||!Array.isArray(S.subs))S=defState();
// Eingefügte oder geladene Daten: nur echte Noten und harmlose Kennungen durchlassen, sie landen ungefiltert im HTML
const pt=v=>{const n=v===''||v==null?null:Number(v);return Number.isInteger(n)&&n>=0&&n<=15?n:null};
const chipsOk=a=>(Array.isArray(a)?a:[]).filter(c=>c&&pt(c.v)!=null).map(c=>c.v===pt(c.v)?c:{...c,v:pt(c.v)});
const clean=d=>{
  d.subs=d.subs.filter(s=>s&&typeof s==='object'&&Array.isArray(s.sem));
  d.subs.forEach(s=>{if(!/^[\w-]+$/.test(s.id))s.id=uid();s.sem.forEach(m=>{if(!m)return;['kl','pr','tkl'].forEach(f=>{m[f]=chipsOk(m[f])});['sa','ex','tsa'].forEach(f=>{m[f]=pt(m[f])})});if(s.ex)['s','m','p'].forEach(f=>{s.ex[f]=pt(s.ex[f])})});
  if(d.w){d.w.kl=[0,1].map(i=>chipsOk(d.w.kl&&d.w.kl[i]))}
};
const migr=d=>{clean(d);d.subs.forEach(s=>{if(s.type!=='gw')return;const n=String(s.name).toLowerCase();s.type=/gesch/.test(n)?'ge':/politik|pug|sozialkunde/.test(n)?'pug':/geo/.test(n)?'geo':/wirtschaft|^wr\b/.test(n)?'wr':'gw'})};
migr(S);S.zul=S.zul||{bel:false,fs2:false};S.ui=S.ui||{};S.opt=S.opt||{option:'auto'};
if(!['0','1','2','3','abi','fach'].includes(S.ui.tab))S.ui.tab='0';
const save=()=>{api.save(S,M)};
try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist()}catch(e){}

const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const avg=a=>a&&a.length?a.reduce((s,x)=>s+x.v,0)/a.length:null;
// GSO §29: gerundet, Aufrundung auf 1 Punkt nicht zulässig
const rd=x=>{if(x==null)return null;let r=Math.floor(x+0.5+1e-9);if(r===1&&x<1-1e-9)r=0;return Math.max(0,Math.min(15,r))};
const sub=id=>S.subs.find(s=>s.id===id);
const isFree=s=>(s.type==='sp'&&!s.lf)||s.type==='zus';
const isVK=s=>s.type==='vkd'||s.type==='vkm';
const belN=s=>s.bel.filter(Boolean).length;
const hasSA=(s,i)=>i<3||s.type==='de'||s.type==='ma'||s.lf;
const noteOf=P=>Math.max(10,Math.floor((1020-P)/18))/10;
const nf=n=>n.toFixed(1).replace('.',',');

function hjl(s,i){
  const m=s.sem[i],kl=avg(m.kl);let raw=null;
  if(s.type==='sp'){
    const pr=avg(m.pr);let sp=pr!=null&&kl!=null?(2*pr+kl)/3:(pr!=null?pr:kl);
    if(s.lf){const tk=avg(m.tkl);const th=m.tsa!=null&&tk!=null?(m.tsa+tk)/2:(m.tsa!=null?m.tsa:tk);raw=sp!=null&&th!=null?(sp+th)/2:(sp!=null?sp:th)}else raw=sp;
  }else if((s.type==='ku'||s.type==='mu')&&s.lf){
    const p=[m.sa,m.ex,kl].filter(x=>x!=null);if(p.length)raw=p.reduce((a,b)=>a+b)/p.length;
  }else{
    raw=m.sa!=null&&kl!=null?(m.sa+kl)/2:(kl!=null?kl:m.sa);
  }
  return rd(raw);
}
function examPts(s){
  const e=s.ex,two=s.lf&&(s.type==='sp'||s.type==='mu'),z=s.exam==='s'&&e.m!=null;
  if(two){if(e.s==null||e.p==null)return null;return z?Math.round(((e.s+e.p)*4+e.m*4)/3):(e.s+e.p)*2}
  if(e.s==null)return null;return z?Math.round((2*e.s+e.m)*4/3):e.s*4;
}

function compute(){
  S.zul=S.zul||{bel:false,fs2:false};
  const subs=S.subs;
  const fsL=subs.filter(s=>s.type==='fs'),nwL=subs.filter(s=>s.type==='nw');
  const nFS=fsL.length,nNW=nwL.length;
  const full=s=>s.abi||s.type==='de'||s.type==='ma'||(s.type==='fs'&&nFS===1)||(s.type==='nw'&&nNW===1);
  const maxOf=s=>isFree(s)?Math.min(3,belN(s)):belN(s);
  const V={};subs.forEach(s=>{V[s.id]=[0,1,2,3].map(i=>s.bel[i]?hjl(s,i):undefined)});
  // GSO Anlage 10: je 3 aus der ersten FS (Z.3) und NW (Z.9), dem Wahlpflichtfach (Z.10: weitere FS/NW, Informatik
  // oder Vertiefungskurs), Kunst ODER Musik (Z.8), Religion/Ethik (Z.4); weitere solche Fächer = Profilbereich (freiwillig).
  // PuG/Geo/WR (Fn 3, § 19 Abs. 1 S. 6): PuG und Geo ODER WR je mind. 1 aus der 12.; im Fach, das in der 13. weiterläuft, 2 weitere.
  // Vertiefungskurs D/M als Wahlpflichtfach (Fn 6): mit weiterer FS bzw. weiterer NW/Informatik zusammen 3, davon mind. 1 im Kurs.
  const baseMin=(s,a)=>{const b=belN(s);
    if(s.minO!=null)return Math.min(s.minO,b);
    if(full(s))return b;
    if(isFree(s))return 0;
    if(isVK(s))return s===a.wp?Math.min(1,b):0;
    if(s.type==='fs'||s.type==='nw'||s.type==='inf')return s===a.f1||s===a.n1||s===a.wp?Math.max(0,b-1):0;
    if(s.type==='ku'||s.type==='mu')return s===a.km?Math.max(0,b-1):0;
    if(s.type==='rel')return s===a.r?Math.max(0,b-1):0;
    if(s.type==='pug'||s.type==='geo'||s.type==='wr')return Math.min(b,(s.type==='pug'||s===a.pg?1:0)+(s===a.c?2:0));
    return Math.max(0,b-1)};
  const one=l=>l.length?l:[null];
  const slot=l=>l.some(full)?[]:l;// ist schon ein Fach der Gruppe Abiturfach, sind die anderen freiwillig
  const kumu=slot(subs.filter(s=>s.type==='ku'||s.type==='mu')),relL=slot(subs.filter(s=>s.type==='rel'));
  const in12=s=>s.bel[0]&&s.bel[1],in13=s=>s.bel[2]&&s.bel[3];
  const pgL=subs.filter(s=>(s.type==='geo'||s.type==='wr')&&in12(s)),cL=subs.filter(s=>(s.type==='pug'||s.type==='geo'||s.type==='wr')&&in13(s));
  const ASG=[],seen=new Set();
  for(const pg of one(pgL))for(const cc of one(cL))for(const f1 of one(fsL))for(const n1 of one(nwL)){
    // Ein belegter Vertiefungskurs ist das Wahlpflichtfach (Belegung mit Vertiefungskurs im Wahlpflichtbereich)
    const vks=subs.filter(isVK),ex=vks.length?vks:subs.filter(s=>(s.type==='fs'||s.type==='nw'||s.type==='inf')&&s!==f1&&s!==n1);
    for(const wp of one(ex))for(const km of one(kumu))for(const r of one(relL)){
      const a={f1,n1,wp,km,r,pg,c:cc,grp:null};
      a.min=new Map(subs.map(s=>[s.id,baseMin(s,a)]));
      // Pflicht-Halbjahr muss aus der 12. kommen, wenn das Fach zusätzlich (freiwillig) in der 13. belegt ist
      a.split=new Set(subs.filter(s=>!full(s)&&(s.type==='pug'||s===pg)&&s!==cc&&in13(s)&&a.min.get(s.id)===1).map(s=>s.id));
      if(wp&&isVK(wp))a.grp={vk:wp,set:new Set([wp.id,...(wp.type==='vkd'?fsL.filter(s=>s!==f1):[...nwL.filter(s=>s!==n1),...subs.filter(s=>s.type==='inf')]).map(s=>s.id)])};
      const sig=subs.map(s=>a.min.get(s.id)).join()+'|'+(a.grp?[...a.grp.set].join():'')+'|'+[...a.split].join();
      if(!seen.has(sig)){seen.add(sig);ASG.push(a)}
    }
  }
  const optOK=(s,a)=>!full(s)&&!isFree(s)&&!isVK(s)&&!a.split.has(s.id)&&belN(s)===4&&a.min.get(s.id)>=1;
  // Exakte Auswahl der 36 Halbjahre (+4 W-Seminar): dynamische Programmierung über die Fächer
  // Zustand: Anzahl t, Optionsregel o (0/1), FS f (bis 4), NW n (bis 4), Vertiefungskurs-Gruppe g (bis 3); Fehler = Strafpunkte
  const PEN=1e4;
  function choose(a,mode){
    const errs=[],P=[];
    subs.forEach(s=>{
      const vs=V[s.id],blk=[0,0,0,0];
      vs.forEach((v,i)=>{if(v===0){blk[i]=1;blk[i^1]=1}});
      const all=[];vs.forEach((v,i)=>{if(v!==undefined&&!blk[i]&&!s.strike[i])all.push({s,i,v,k:v==null?-1:v})});
      all.sort((x,y)=>y.k-x.k||x.i-y.i);
      // Fach mit Pflicht-Halbjahr aus der 12. und freiwilligen 13.: in zwei Teile zerlegen
      const parts=a.split.has(s.id)?[[all.filter(x=>x.i<2),a.min.get(s.id)],[all.filter(x=>x.i>=2),0]]:[[all,a.min.get(s.id)]];
      parts.forEach(([c,m0])=>{
      const mn=Math.min(m0,c.length);
      const err=c.length<m0?(blk.some(Boolean)?`${s.name}: 0 Punkte – dadurch fehlen Pflicht-Halbjahre (das ganze Schuljahr zählt nicht)`:`${s.name}: zu viele Halbjahre gestrichen`):null;
      const oe=mode!=='off'&&(mode==='auto'||mode===s.id)&&optOK(s,a)&&c.length>=m0-1;
      const mx=Math.max(mn,Math.min(maxOf(s),c.length)),pre=[0];c.forEach(x=>pre.push(pre[pre.length-1]+x.k));
      P.push({s,c,m0,mn,mx,pre,err,oe,f:s.type==='fs',n:s.type==='nw',g:!!(a.grp&&a.grp.set.has(s.id))});
      });
    });
    const cap=(fl,need,msg)=>{const m=P.filter(p=>p[fl]).reduce((t,p)=>t+p.mx,0);if(m<need){errs.push(msg);return m}return need};
    const nF=nFS?cap('f',4,'Aus den Fremdsprachen müssen mind. 4 Halbjahre eingebracht werden – zu viel gestrichen'):0;
    const nN=nNW?cap('n',4,'Aus den Naturwissenschaften müssen mind. 4 Halbjahre eingebracht werden – zu viel gestrichen'):0;
    const nG=a.grp?cap('g',3,`${a.grp.vk.name}: zusammen mit ${a.grp.vk.type==='vkd'?'der weiteren Fremdsprache':'der weiteren Naturwiss./Informatik'} müssen 3 Halbjahre eingebracht werden`):0;
    const TM=Math.max(36,P.reduce((t,p)=>t+p.mn,0)+11),W=200,NS=(TM+1)*W;
    let dp=new Float64Array(NS).fill(-Infinity);dp[0]=0;let act=[0];const back=[];
    const enc=(t,o,f,n,g)=>t*W+o*100+f*20+n*4+g;
    for(const p of P){
      const nd=new Float64Array(NS).fill(-Infinity),pv=new Int32Array(NS),na=[];
      const put=(s2,v2,st)=>{if(nd[s2]===-Infinity)na.push(s2);if(v2>nd[s2]){nd[s2]=v2;pv[s2]=st}};
      for(const st of act){const val=dp[st];
        const t=(st/W)|0,r=st%W,o=(r/100)|0,f=((r%100)/20)|0,n=((r%20)/4)|0,g=r%4;
        const go=(q,o2,pen)=>{if(t+q<=TM)put(enc(t+q,o2,Math.min(4,f+(p.f?q:0)),Math.min(4,n+(p.n?q:0)),Math.min(3,g+(p.g?q:0))),val+p.pre[q]-pen,st)};
        for(let q=p.mn;q<=p.mx;q++)go(q,o,p.err?PEN:0);
        if(p.oe&&!o)go(p.m0-1,1,0);
      }
      back.push(pv);dp=nd;act=na;
    }
    const okSt=(st,o)=>{const r=st%W;return dp[st]>-Infinity&&((r/100)|0)===o&&(((r%100)/20)|0)>=nF&&(((r%20)/4)|0)>=nN&&r%4>=nG};
    const res=o=>{
      const e=errs.slice();let fin=-1,forced=-1;
      for(let t=0;t<=TM&&forced<0;t++)for(let r=0;r<W;r++)if(okSt(t*W+r,o)){forced=t;break}
      if(forced<0)return null;
      for(let t=Math.min(36,TM);t>=0&&fin<0;t--)for(let r=0;r<W;r++){const st=t*W+r;if(okSt(st,o)&&(fin<0||dp[st]>dp[fin]))fin=st}
      if(fin>=0&&((fin/W)|0)<36)e.push(`Nur ${((fin/W)|0)+4} von 40 Halbjahren möglich – es fehlen belegte Fächer oder Halbjahre (Tab „Fächer“)`);
      if(fin<0){e.push(`Zu viele Pflicht-Halbjahre (${forced+4} statt 40) – Fächerwahl prüfen`);for(let r=0;r<W;r++){const st=forced*W+r;if(okSt(st,o)&&(fin<0||dp[st]>dp[fin]))fin=st}}
      const pick=[],mins={};let opt=null,pen=0,st=fin;
      for(let j=P.length-1;j>=0;j--){const p=P[j],pr=back[j][st],q=((st/W)|0)-((pr/W)|0),used=((st%W)/100|0)!==((pr%W)/100|0);
        if(used)opt=p.s.id;else if(p.err){e.push(p.err);pen++}
        mins[p.s.id]=(mins[p.s.id]||0)+(used?p.m0-1:p.mn);p.c.slice(0,q).forEach(x=>pick.push(x));st=pr}
      const kn=pick.filter(x=>x.v!=null);
      return {pick,errs:e,forced,sum:kn.reduce((t,x)=>t+x.v,0),ks:dp[fin]+pen*PEN,nk:kn.length,mins,grp:a.grp,opt};
    };
    return [res(0),mode==='off'?null:res(1)];
  }
  const better=(r,b)=>!!r&&(!b||r.errs.length<b.errs.length||(r.errs.length===b.errs.length&&(r.ks>b.ks||(r.ks===b.ks&&r.sum>b.sum))));
  const optCands=subs.filter(s=>ASG.some(a=>optOK(s,a)));
  const mode=S.opt.option==='auto'||S.opt.option==='off'?S.opt.option:(optCands.some(s=>s.id===S.opt.option)?S.opt.option:'off');
  let R=null,R1=null,optUsed=null;
  ASG.forEach(a=>{const [r0,r1]=choose(a,mode);if(better(r0,R))R=r0;if(better(r1,R1))R1=r1});
  if(!R)R={pick:[],errs:['Fächerwahl prüfen'],forced:0,sum:0,ks:0,nk:0,mins:{},grp:null};
  if(R1&&(mode!=='auto'||better(R1,R))){R=R1;optUsed=R1.opt}
  const sel=new Set(R.pick.map(x=>x.s.id+':'+x.i));
  const w=S.w,w1=rd(avg(w.kl[0])),w2=rd(avg(w.kl[1])),G=w.s!=null&&w.p!=null?Math.round((2*w.s+w.p)*2/3):null;
  const abis=subs.filter(s=>s.abi);
  const E=abis.map(s=>({s,v:examPts(s)}));
  const eK=E.filter(e=>e.v!=null);
  const b1=R.sum+(w1||0)+(w2||0)+(G||0);
  const b2=eK.reduce((a,e)=>a+e.v,0);
  const units=R.nk+(w1!=null)+(w2!=null)+(G!=null?2:0)+4*eK.length;
  const complete=R.pick.length===36&&R.nk===36&&w1!=null&&w2!=null&&G!=null&&abis.length===5&&eK.length===5;
  const P=complete?b1+b2:(units?Math.round((b1+b2)/units*60):null);

  // Was noch fehlt / was nicht passt – nur Probleme
  const todo=[];
  const lf=subs.find(s=>s.lf);
  if(abis.length<5)todo.push(`Noch ${5-abis.length} ${5-abis.length>1?'Abiturfächer':'Abiturfach'} markieren (Tab „Fächer“)`);
  if(abis.length>5)todo.push(`${abis.length} Abiturfächer markiert – es dürfen nur 5 sein`);
  if(!lf)todo.push('Leistungsfach festlegen (Tab „Fächer“)');
  // Substitution (GSO § 48 Abs. 1 S. 5/6): Deutsch durch zwei fortgeführte Fremdsprachen, Mathe durch zwei Naturwiss.
  // (oder Naturwiss. + Informatik), jeweils eine davon Leistungsfach; bei Substitution von Mathe ist eine Fremdsprache Pflicht
  const sb=S.opt.subst==='de'||S.opt.subst==='ma'?S.opt.subst:'';
  const hasA=t=>abis.some(s=>s.type===t),subE=[];
  if(!sb){if(!hasA('de')||!hasA('ma'))subE.push('Deutsch und Mathe müssen Abiturfächer sein (außer bei Substitution, Tab „Fächer“)')}
  else{const [o,x]=sb==='de'?['ma','de']:['de','ma'],N=sb==='de'?'Deutsch':'Mathe';
    if(!hasA(o))subE.push(`Bei Substitution von ${N} muss ${o==='de'?'Deutsch':'Mathe'} Abiturfach sein`);
    if(hasA(x))subE.push(`Substitution von ${N} gewählt – dann ist ${N} kein Abiturfach (Haken entfernen)`);
    if(abis.length>=5||lf){
      if(sb==='de'&&(abis.filter(s=>s.type==='fs').length<2||!(lf&&lf.type==='fs')))subE.push('Bei Substitution von Deutsch: zwei fortgeführte Fremdsprachen als Abiturfächer, eine davon als Leistungsfach');
      if(sb==='ma'&&(abis.filter(s=>s.type==='nw'||s.type==='inf').length<2||!hasA('nw')||!(lf&&(lf.type==='nw'||lf.type==='inf'))))subE.push('Bei Substitution von Mathe: zwei Naturwissenschaften (oder Naturwiss. + Informatik) als Abiturfächer, eine davon als Leistungsfach');
      if(sb==='ma'&&!hasA('fs'))subE.push('Bei Substitution von Mathe muss eine Fremdsprache Abiturfach sein');
    }}
  todo.push(...subE);
  // Belegung PuG / Geo / WR (§ 19 Abs. 1 S. 6): PuG und Geo oder WR in der 12., genau eines davon läuft in der 13. weiter
  const gpr=subs.filter(s=>s.type==='pug'||s.type==='geo'||s.type==='wr');
  if(gpr.length){
    const b12=s=>s.bel[0]&&s.bel[1],b13=s=>s.bel[2]&&s.bel[3];
    if(!gpr.some(s=>s.type==='pug'&&b12(s)))todo.push('Politik und Gesellschaft muss in 12/1 und 12/2 belegt sein (Tab „Fächer“)');
    if(!gpr.some(s=>s.type!=='pug'&&b12(s)))todo.push('In der 12. muss Geographie oder Wirtschaft und Recht belegt sein (Tab „Fächer“)');
    const w13=gpr.filter(s=>b13(s)&&b12(s));
    if(!w13.length)todo.push('In der 13. muss PuG, Geographie oder WR weiterlaufen – eines davon bei „Belegt“ auch 13/1 und 13/2 ankreuzen');
    if(w13.length>1)todo.push(`${w13.map(s=>s.name).join(' und ')} laufen beide in der 13. weiter – normal ist nur eines davon (geht nur, wenn deine Schule es anbietet). Sonst bei „Belegt“ 13/1 und 13/2 abwählen`);
    if(gpr.some(s=>s.bel.filter(Boolean).length%2))todo.push('PuG, Geographie und WR werden immer für ganze Schuljahre belegt (12/1+12/2, 13/1+13/2)');
  }
  abis.forEach(s=>{if((s.type==='ku'||s.type==='mu')&&!s.lf&&s.exam==='s')todo.push(`${s.name} kann nur als Leistungsfach schriftlich geprüft werden – sonst mündlich`)});
  abis.forEach(s=>{if(isFree(s)||isVK(s))todo.push(s.type==='sp'?`${s.name} kann nur als Leistungsfach Abiturfach sein`:`${s.name} kann kein Abiturfach sein`)});
  if(abis.length===5){
    if(!abis.some(s=>s.type==='fs'||s.type==='nw'))todo.push('Unter den Abiturfächern fehlt eine Fremdsprache oder Naturwissenschaft');
    const fe=new Set(abis.map(s=>T[s.type].f));
    if(!fe.has('GPR'))todo.push('Unter den Abiturfächern fehlt ein Fach wie Geschichte, PuG, Geo, WR oder Religion');
    if(!fe.has('SLK'))todo.push('Unter den Abiturfächern fehlt ein sprachliches/künstlerisches Fach');
    if(!fe.has('MINT'))todo.push('Unter den Abiturfächern fehlt Mathe/Naturwissenschaft');
    const nS=abis.filter(s=>s.exam==='s').length;if(nS!==3)todo.push(`Es müssen genau 3 Fächer schriftlich und 2 mündlich geprüft werden – gerade ${nS} schriftlich`);
    if(!sb&&abis.filter(s=>(s.type==='de'||s.type==='ma'||s.lf)&&s.exam==='s').length<2)todo.push('Von Deutsch, Mathe und Leistungsfach müssen mindestens zwei schriftlich geprüft werden');
    if(sb&&abis.some(s=>(s.lf||s.type===(sb==='de'?'ma':'de'))&&s.exam!=='s'))todo.push(`Bei Substitution von ${sb==='de'?'Deutsch':'Mathe'} müssen ${sb==='de'?'Mathe':'Deutsch'} und das Leistungsfach schriftlich geprüft werden`);
  }
  todo.push(...R.errs);
  // ===== Zulassung (GSO § 44 Abs. 2) und Bestehen (GSO § 54 Abs. 1) =====
  // Status: g = erfüllt, y = gefährdet / noch nicht vollständig prüfbar, r = nicht erfüllt
  const sum=l=>l.reduce((x,y)=>x+y,0),it=(t,st,d,q)=>({t,st,d,q});
  const allV=list=>list.flatMap(s=>V[s.id].filter(v=>v!==undefined));
  const wv=[w1,w2].filter(v=>v!=null);
  const done=R.nk+wv.length+(G!=null?2:0),all40=done===40&&R.pick.length===36;
  const ge5=R.pick.filter(x=>x.v!=null&&x.v>=5).length+wv.filter(v=>v>=5).length+(G!=null&&G>=9?2:0);
  const under=R.pick.filter(x=>x.v!=null&&x.v<5).length+wv.filter(v=>v<5).length+(G!=null&&G<9?2:0);
  const need5=Math.max(0,32-ge5);
  const warn=[];// reine Warnungen, keine Zulassungsverweigerung
  subs.forEach(s=>V[s.id].forEach((v,i)=>{if(v===0)warn.push(`${s.name} ${['12/1','12/2','13/1','13/2'][i]}: 0 Punkte – diese Halbjahresleistung und die andere des Schuljahres können nicht eingebracht werden`)}));
  if(w1===0||w2===0)warn.push('W-Seminar mit 0 Punkten – jede eingebrachte Halbjahresleistung braucht mind. 1 Punkt');
  R.pick.forEach(x=>{if(x.v!=null&&x.v<5&&x.v>0)warn.push(`${x.s.name} ${['12/1','12/2','13/1','13/2'][x.i]}: ${x.v} ${x.v===1?'Punkt':'Punkte'} eingebracht (Unterpunktung)`)});
  [[w1,'W-Seminar 12/1'],[w2,'W-Seminar 12/2']].forEach(([v,n])=>{if(v!=null&&v>0&&v<5)warn.push(`${n}: ${v} Punkte (Unterpunktung)`)});
  if(G!=null&&G<9)warn.push(`Seminararbeit: ${G} von 30 Punkten – unter 9 zählt sie als 2 Unterpunktungen`);
  const Z=[];
  // Nr. 1 Aufgabenfelder (§ 18 Abs. 1)
  {const fe=new Set(abis.map(s=>T[s.type].f));
   const bad=abis.length===5&&(!fe.has('SLK')||!fe.has('GPR')||!fe.has('MINT')||subE.length>0||!abis.some(s=>s.type==='fs'||s.type==='nw')||abis.some(s=>isFree(s)||isVK(s)));
   Z.push(it('Drei Aufgabenfelder durch die Abiturfächer abgedeckt',abis.length!==5?'y':bad?'r':'g',abis.length!==5?`${abis.length} von 5 Abiturfächern markiert`:bad?'Abiturfächer passen nicht – siehe „Noch zu tun“':'sprachlich-literarisch-künstlerisch, gesellschaftswissenschaftlich, mathematisch-naturwissenschaftlich','Nr. 1'))}
  // Nr. 2 Deutsch + Mathematik + Leistungsfach >= 48; fünf Abiturfächer >= 100 (Halbjahresleistungen der Qualifikationsphase)
  const dmlL=allV(subs.filter(s=>s.type==='de'||s.type==='ma'||s.lf)),dml=sum(dmlL.filter(v=>v!=null));
  const abL=allV(abis),abP=sum(abL.filter(v=>v!=null));
  const thr=(have,min,full)=>have>=min?'g':full?'r':'y';
  Z.push(it('Deutsch, Mathe und Leistungsfach: mind. 48 Punkte',!lf?'y':thr(dml,48,dmlL.every(v=>v!=null)),!lf?'Leistungsfach festlegen':`${dml} Punkte${dmlL.every(v=>v!=null)?'':' bisher'}${sb?' · bei Substitution mit der Schule klären':''}`,'Nr. 2'));
  Z.push(it('Fünf Abiturfächer: mind. 100 Punkte in den Halbjahren',abis.length!==5?'y':thr(abP,100,abL.every(v=>v!=null)),abis.length!==5?'erst 5 Abiturfächer markieren':`${abP} Punkte${abL.every(v=>v!=null)?'':' bisher'}`,'Nr. 2'));
  // Nr. 3 Punktsumme der 40 Halbjahresleistungen >= 200, davon 32 mit je mind. 5 Punkten (Seminararbeit: mind. 9 von 30 = zwei HJL)
  Z.push(it('Mind. 200 Punkte aus den 40 Halbjahresleistungen',thr(b1,200,all40),`${b1} Punkte${all40?'':' bisher ('+done+' von 40 bekannt)'}`,'Nr. 3'));
  Z.push(it('Mind. 32 von 40 Halbjahresleistungen mit je mind. 5 Punkten',ge5>=32?'g':all40||under>8?(all40?'r':'y'):'y',
    `${ge5} mit mind. 5 · ${under} Unterpunktung${under===1?'':'en'} (erlaubt: 8)${ge5<32?` · noch ${need5} mit mind. 5 nötig${all40?'':', '+(40-done)+' noch offen'}`:''}`,'Nr. 3'));
  // Nr. 4 jede eingebrachte HJL mind. 1 Punkt
  {const z0=R.errs.some(t=>/0 Punkte/.test(t))||w1===0||w2===0||G===0;
   Z.push(it('Jede eingebrachte Halbjahresleistung mind. 1 Punkt',z0?'r':all40?'g':'y',z0?'eine Pflicht-Halbjahresleistung hat 0 Punkte':all40?'keine 0 Punkte':'bisher keine 0 Punkte','Nr. 4'))}
  // Nr. 5 Belegung (Anlage 5: 124/126 Halbjahreswochenstunden, Pflichtfächer, W-Seminar) – nur teilweise prüfbar
  {const belErr=todo.some(t=>/belegt sein|weiterlaufen|ganze Schuljahre/.test(t))||R.errs.some(t=>/Halbjahren möglich|Zu viele Pflicht-Halbjahre/.test(t));
   Z.push(it('Pflichtfächer, W-Seminar und 124/126 Wochenstunden belegt',belErr?'r':S.zul.bel?'g':'y',belErr?'Belegung passt nicht – siehe „Noch zu tun“':S.zul.bel?'von dir bestätigt':'kann die App nicht ganz prüfen – unten abhaken, wenn deine Schule es bestätigt','Nr. 5'))}
  // Einbringung nach Anlage 10 (Pflichteinbringungen, Optionsregel)
  {const ee=R.errs.filter(t=>!/0 Punkte|Halbjahren möglich|Zu viele Pflicht-Halbjahre/.test(t));
   Z.push(it('Pflichteinbringungen (Anlage 10) eingehalten',ee.length?'r':'g',ee.length?ee[0]:'die App wählt die 40 bestmöglichen zulässigen Halbjahre','Anl. 10'))}
  // Nr. 6 Seminararbeit abgeliefert, Arbeit und Prüfungsgespräch nicht 0 Punkte
  Z.push(it('Seminararbeit abgegeben, Arbeit und Prüfungsgespräch nicht 0 Punkte',w.s===0||w.p===0?'r':w.s!=null&&w.p!=null?'g':'y',w.s===0?'Seminararbeit mit 0 Punkten':w.p===0?'Prüfungsgespräch mit 0 Punkten':w.s!=null&&w.p!=null?`Gesamt ${G} von 30`:'noch nicht eingetragen','Nr. 6'));
  // Nr. 7 zweite Fremdsprache (§ 19 Abs. 4)
  Z.push(it('Zweite Fremdsprache im vorgeschriebenen Umfang besucht',S.zul.fs2?'g':'y',S.zul.fs2?'von dir bestätigt':'unten abhaken, wenn erfüllt (§ 19 Abs. 4)','Nr. 7'));
  const verdict=l=>l.some(x=>x.st==='r')?'r':l.some(x=>x.st==='y')?'y':'g';
  const zv=verdict(Z);
  // ----- Bestehen § 54 Abs. 1 -----
  const B=[],E5=abis.length===5&&eK.length===5;
  B.push(it('Zulassung nach § 44 erfüllt',zv,zv==='g'?'ja':zv==='r'?'nein – siehe Zulassung':'noch nicht vollständig prüfbar','Nr. 1'));
  B.push(it('Alle 5 Abiturprüfungen abgelegt',E5?'g':'y',`${eK.length} von 5 eingetragen`,'Nr. 2'));
  {const lo=eK.filter(e=>e.v<4);B.push(it('Keine Prüfung unter 4 Punkten (vierfach)',lo.length?'r':E5?'g':'y',lo.length?lo.map(e=>e.s.name).join(', ')+' unter 4':'bisher keine','Nr. 3'))}
  B.push(it('Abiturprüfungen zusammen mind. 100 Punkte',thr(b2,100,E5),`${b2} von 300${E5?'':' bisher'}`,'Nr. 4'));
  {const g20=eK.filter(e=>e.v>=20),ok=g20.length>=3&&g20.some(e=>e.s.type==='de'||e.s.type==='ma'||e.s.lf);
   B.push(it('Mind. 3 Prüfungen mit je 20 Punkten, darunter Deutsch, Mathe oder Leistungsfach',ok?'g':E5?'r':'y',`${g20.length} Prüfung${g20.length===1?'':'en'} mit mind. 20`,'Nr. 5'))}
  // a) Deutsch + Mathe + FS/NW; b) Subst. Deutsch: Mathe + LF + FS (nicht LF) oder NW; c) Subst. Mathe: Deutsch + LF + FS oder NW (nicht LF)
  {const d=E.find(e=>e.s.type==='de'),m=E.find(e=>e.s.type==='ma'),L=E.find(e=>e.s.lf);
   const base=sb==='de'?[m,L]:sb==='ma'?[d,L]:[d,m],fn=E.filter(e=>(e.s.type==='fs'||e.s.type==='nw')&&(!sb||!e.s.lf));
   const okT=f=>[...base,f].every(e=>e&&e.v!=null)&&sum([...base,f].map(e=>e.v))>=40&&[...base,f].filter(e=>e.v<16).length<=1;
   const have=base.every(Boolean)&&fn.length>0,ok=have&&fn.some(okT),known=have&&[...base,...fn].every(e=>e.v!=null);
   const lbl=sb==='de'?'Mathe + Leistungsfach + Fremdsprache/Naturwiss.':sb==='ma'?'Deutsch + Leistungsfach + Fremdsprache/Naturwiss.':'Deutsch + Mathe + Fremdsprache/Naturwiss.';
   B.push(it(lbl+': mind. 40 Punkte, nur eine unter 16',ok?'g':known?'r':'y',!have?lbl.replace(/ \+ /g,', ')+(sb?' (nicht das Leistungsfach)':'')+' müssen Abiturfächer sein':ok?'erfüllt':known?'nicht erreicht':'noch nicht alle Prüfungen eingetragen','Nr. 6'))}
  {const bad=['SLK','GPR','MINT'].filter(f=>eK.filter(e=>T[e.s.type].f===f&&e.v<16).length>1);
   B.push(it('Pro Aufgabenfeld höchstens eine Prüfung unter 16 Punkten',bad.length?'r':E5?'g':'y',bad.length?'in einem Aufgabenfeld zwei Prüfungen unter 16':E5?'erfüllt':'bisher erfüllt','Nr. 7'))}
  B.push(it('Gesamtqualifikation mind. 300 Punkte',b1+b2>=300?'g':complete?'r':'y',`${b1+b2} von 900${complete?'':' bisher'}`,'Nr. 8'));
  const bv=verdict(B);
  const zul={Z,B,zv,bv,warn,ge5,under,need5,done,dml,abP,b1,b2};
  return {V,sel,R,optUsed,optCands,w1,w2,G,E,b1,b2,P,complete,units,todo:[...new Set(todo)],full,zul};
}

let M=null,delArm=null;
const standalone=(()=>{try{return navigator.standalone===true||matchMedia('(display-mode: standalone)').matches||location.protocol==='file:'}catch(e){return false}})();
const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const TABS=[['0','12/1'],['1','12/2'],['2','13/1'],['3','13/2'],['abi','Abi'],['fach','Fächer']];
const pts=(attrs,v,blank)=>`<select ${attrs} class="${v!=null?'v':''}"><option value="">${blank}</option>${Array.from({length:16},(_,n)=>`<option value="${n}" ${v===n?'selected':''}>${n}</option>`).join('')}</select>`;
const plus=(sid,i,f)=>`<select class="p" data-c="add" data-s="${sid}" data-i="${i}" data-f="${f}" aria-label="Note hinzufügen"><option value="">+</option>${Array.from({length:16},(_,n)=>`<option value="${n}">${n}</option>`).join('')}</select>`;
const chips=(sid,i,f,a)=>a.map((c,j)=>`<button class="c" data-a="rm" data-s="${sid}" data-i="${i}" data-f="${f}" data-j="${j}" aria-label="Note ${c.v} löschen">${c.v}</button>`).join('');
const one=(sid,i,f,v,lab)=>pts(`data-c="set" data-s="${sid}" data-i="${i}" data-f="${f}" aria-label="${lab}"`,v,'–');
const tg=(sid,i)=>sid==='w'?(i<2?{kl:S.w.kl[i]}:S.w):sub(sid).sem[i];

function row(s,i){
  const v=M.V[s.id][i];if(v===undefined)return '';
  const m=s.sem[i],id=s.id,inn=M.sel.has(id+':'+i);
  let f='';
  if(s.type==='sp'){
    f=`<span class="l">Praxis ×2</span>${chips(id,i,'pr',m.pr)}${plus(id,i,'pr')}<span class="gap"></span><span class="l">Klein</span>${chips(id,i,'kl',m.kl)}${plus(id,i,'kl')}`;
    if(s.lf)f+=`<span class="gap"></span><span class="l">Theorie groß</span>${one(id,i,'tsa',m.tsa,'Theorie Schulaufgabe')}<span class="l">Theorie klein</span>${chips(id,i,'tkl',m.tkl)}${plus(id,i,'tkl')}`;
  }else{
    f=(hasSA(s,i)||m.sa!=null?`<span class="l">Groß</span>${one(id,i,'sa',m.sa,'Große Note')}<span class="gap"></span>`:'');
    if((s.type==='ku'||s.type==='mu')&&s.lf)f+=`<span class="l">${s.type==='ku'?'Projekt':'Praxis'}</span>${one(id,i,'ex',m.ex,'Projekt')}<span class="gap"></span>`;
    f+=`<span class="l">Klein</span>${chips(id,i,'kl',m.kl)}${plus(id,i,'kl')}`;
  }
  const out=v!=null&&!inn;
  const cls=v==null?'e':out?'x':(v<5?'lo':'');
  return `<div class="r"><h3>${esc(s.name)}${s.lf?'<span class="t">LF</span>':s.abi?'<span class="t">Abi</span>':''}</h3><div class="f">${f}</div><button class="res ${cls}" data-a="st" data-s="${id}" data-i="${i}" aria-label="${esc(s.name)} ${SEMS[i]}: ${v==null?'keine Note':v+' Punkte'}${out?', gestrichen':''}"><span>${v==null?'–':v}</span>${out?'<small>gestrichen</small>':''}</button></div>`;
}
function wrow(i){
  if(i===3)return '';
  if(i<2){const v=i?M.w2:M.w1;return `<div class="r"><h3>W-Seminar</h3><div class="f"><span class="l">Klein</span>${chips('w',i,'kl',S.w.kl[i])}${plus('w',i,'kl')}</div><div class="res ${v==null?'e':v<5?'lo':''}"><span>${v==null?'–':v}</span></div></div>`}
  const G=M.G;return `<div class="r"><h3>Seminararbeit</h3><div class="f"><span class="l">Arbeit ×2</span>${one('w',2,'s',S.w.s,'Seminararbeit')}<span class="gap"></span><span class="l">Gespräch</span>${one('w',2,'p',S.w.p,'Prüfungsgespräch')}</div><div class="res ${G==null?'e':G<9?'lo':''}"><span>${G==null?'–':G}</span><small>von 30</small></div></div>`;
}
function todoBox(){return M.todo.length?`<div class="todo"><b>Noch zu tun</b><ul>${M.todo.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>`:''}
function vSem(i){
  return `<p class="hint">Groß = Schulaufgabe · Klein = Ex, Test, mündlich, Referat (zählen alle gleich). Tippe rechts auf die Halbjahresnote, um sie zu streichen.${i===3?' In 13/2 gibt es nur in Deutsch, Mathe und dem Leistungsfach eine große Note.':''}</p>
  ${S.subs.map(s=>row(s,i)).join('')}${wrow(i)}`;
}
const STX={g:'erfüllt',y:'offen',r:'nicht erfüllt'};
function ckList(l){return l.map(x=>`<div class="ck"><span class="dot ${x.st}" aria-label="${STX[x.st]}"></span><div><div>${esc(x.t)} <span class="m">(${x.q})</span></div><div class="m">${esc(x.d)}</div></div></div>`).join('')}
function vZul(){const z=M.zul,V0={g:'Voraussichtlich zugelassen',y:'Noch nicht vollständig prüfbar',r:'Nicht zugelassen'};
  const tile=(n,l,st)=>`<div><b class="${st||''}">${n}</b><span class="m">${l}</span></div>`;
  return `<h2>Zulassung zum Abitur</h2><div class="fc"><div class="vd ${z.zv}">${V0[z.zv]}</div>
  <div class="kp">${tile(z.b1+' / 600','Punkte aus den 40 Halbjahren',z.b1>=200?'':'lo')}${tile(z.ge5+' / 32','Halbjahre mit mind. 5 Punkten',z.ge5>=32?'':'lo')}${tile(z.under+' / 8','Unterpunktungen (max. 8)',z.under>8?'lo':'')}${tile(z.need5,'noch mit mind. 5 nötig',z.need5?'lo':'')}${tile(z.dml+' / 48','Deutsch + Mathe + LF',z.dml>=48?'':'lo')}${tile(z.abP+' / 100','5 Abiturfächer (Halbjahre)',z.abP>=100?'':'lo')}</div>
  ${ckList(z.Z)}
  <label class="cb"><input type="checkbox" data-c="zul" data-f="bel" ${S.zul.bel?'checked':''}> Belegung ist laut Schule vollständig (Pflichtfächer, W-Seminar, 124/126 Wochenstunden)</label>
  <label class="cb"><input type="checkbox" data-c="zul" data-f="fs2" ${S.zul.fs2?'checked':''}> Zweite Fremdsprache im nötigen Umfang besucht</label>
  ${z.warn.length?`<details class="wn"><summary>${z.warn.length} Warnung${z.warn.length===1?'':'en'} (Unterpunktungen, 0 Punkte)</summary><ul>${z.warn.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></details>`:''}</div>`}
function vBest(){const z=M.zul,V0={g:'Voraussichtlich bestanden',y:'Noch nicht vollständig prüfbar',r:'Nicht bestanden'};
  return `<h2>Bestehen des Abiturs</h2><div class="fc"><div class="vd ${z.bv}">${V0[z.bv]}</div>${ckList(z.B)}</div>
  <p class="hint">Orientierung nach GSO §§ 44 und 54 (Fassung ab 01.08.2026). Verbindlich entscheidet deine Schule.</p>`}
function vAbi(){
  const ab=S.subs.filter(s=>s.abi).sort((a,b)=>a.exam===b.exam?0:a.exam==='s'?-1:1);
  let h=todoBox();
  if(!M.todo.length)h+=`<div class="ok">Alles in Ordnung – keine Probleme.</div>`;
  if(M.optUsed)h+=`<p class="hint">Optionsregel genutzt in ${esc(sub(M.optUsed).name)} – Details im Tab „Fächer“.</p>`;
  h+=vZul();
  h+=`<h2>Abiturprüfungen</h2><p class="hint">Zählt jeweils ×4. Zusatzprüfung (mündlich, freiwillig) zählt 1 : 2 zur schriftlichen.</p>`;
  h+=ab.map(s=>{const two=s.lf&&(s.type==='sp'||s.type==='mu'),v=examPts(s);
    return `<div class="r"><h3>${esc(s.name)}<span class="t">${s.exam==='s'?'schriftlich':'mündlich'}</span></h3><div class="f"><span class="l">${two?'Theorie':'Note'}</span>${pts(`data-c="ex" data-s="${s.id}" data-f="s" aria-label="Prüfung"`,s.ex.s,'–')}${two?`<span class="gap"></span><span class="l">Praxis</span>${pts(`data-c="ex" data-s="${s.id}" data-f="p" aria-label="Praxis"`,s.ex.p,'–')}`:''}${s.exam==='s'?`<span class="gap"></span><span class="l">Zusatz</span>${pts(`data-c="ex" data-s="${s.id}" data-f="m" aria-label="Zusatzprüfung"`,s.ex.m,'–')}`:''}</div><div class="res ${v==null?'e':''}"><span>${v==null?'–':v}</span><small>von 60</small></div></div>`}).join('');
  h+=vBest();
  h+=`<h2>Punkte</h2><div class="r" style="display:block"><div class="row" style="justify-content:space-between"><span>Halbjahre (Block I)</span><b>${M.b1} / 600</b></div><div class="row" style="justify-content:space-between"><span>Prüfungen (Block II)</span><b>${M.b2} / 300</b></div><div class="row" style="justify-content:space-between"><span>Gesamt</span><b>${M.b1+M.b2} / 900</b></div></div>`;
  return h;
}
function vEin(){
  const R=M.R,wk=(M.w1!=null)+(M.w2!=null)+(M.G!=null?2:0);
  const done=R.nk+wk,open=40-done;
  const known=S.subs.reduce((a,s)=>a+M.V[s.id].filter(v=>v!=null&&v!==undefined).length,0);
  const struck=known-R.nk;
  const sq=Array.from({length:40},(_,k)=>`<span class="${k<done?'on':''}"></span>`).join('');
  const per=S.subs.map(s=>{
    const ch=R.pick.filter(x=>x.s===s).length,b=belN(s);if(!b)return '';
    const mn=R.mins[s.id],g=R.grp,inG=g&&g.set.has(s.id);
    const rule=M.full(s)?'Pflicht':isFree(s)?'freiwillig, max. 3':g&&g.vk===s?(g.set.size>1?'mind. 1, mit Partnerfach 3':'mind. 3'):inG?`mit ${esc(g.vk.name)} 3`:mn?`mind. ${mn}`+(M.optUsed===s.id?' (Optionsregel)':''):'freiwillig';
    return `<div class="er"><span>${esc(s.name)}</span><span class="m">${rule}</span><b>${ch} / ${b}</b></div>`}).join('');
  return `<h2 style="margin-top:4px">Einbringung</h2>
  <div class="fc"><div class="row" style="justify-content:space-between"><b>${done} von 40 eingebracht</b><span class="m">${open} noch offen</span></div>
  <div class="sq" aria-hidden="true">${sq}</div>
  <div class="m">Pflicht ${R.forced+4} (inkl. 4× W-Seminar) · frei gewählt ${R.pick.length-R.forced} · gestrichen ${struck}</div></div>
  <div class="fc"><b>Optionsregel</b><span class="m">Einmal erlaubt: in einem Nicht-Abiturfach eine Pflicht-Halbjahresleistung zusätzlich streichen und durch eine bessere aus einem anderen Fach ersetzen. Nicht in Deutsch, Mathe, Abiturfächern und der einzigen Fremdsprache oder Naturwissenschaft. Antrag in 13/2 vor dem schriftlichen Abi.</span>
  <select data-c="opt" aria-label="Optionsregel"><option value="auto" ${S.opt.option==='auto'?'selected':''}>Automatisch, wenn es Punkte bringt</option><option value="off" ${S.opt.option==='off'?'selected':''}>Nicht nutzen</option>${M.optCands.map(s=>`<option value="${s.id}" ${S.opt.option===s.id?'selected':''}>In ${esc(s.name)} nutzen</option>`).join('')}</select>
  <b style="font-size:15px">${M.optUsed?`Genutzt in ${esc(sub(M.optUsed).name)}`:'Gerade nicht genutzt'}</b></div>
  <div class="fc">${per}<div class="er"><span>W-Seminar</span><span class="m">Pflicht</span><b>4 / 4</b></div></div>
  <h2>Fächer</h2>
  <div class="fc"><b>Substitution</b><span class="m">Deutsch oder Mathe als Abiturfach ersetzen (GSO § 48). Deutsch: durch zwei fortgeführte Fremdsprachen, eine davon Leistungsfach. Mathe: durch zwei Naturwissenschaften oder Naturwiss. + Informatik, eine davon Leistungsfach – dann ist eine Fremdsprache als Abiturfach Pflicht. Deutsch und Mathe werden trotzdem alle 4 Halbjahre eingebracht.</span>
  <select data-c="subst" aria-label="Substitution"><option value="">Keine Substitution</option><option value="de" ${S.opt.subst==='de'?'selected':''}>Deutsch ersetzen</option><option value="ma" ${S.opt.subst==='ma'?'selected':''}>Mathe ersetzen</option></select></div>`;
}
function vFach(){
  return vEin()+S.subs.map(s=>`<div class="fc"><div class="row"><input type="text" data-c="name" data-s="${s.id}" value="${esc(s.name)}" aria-label="Fachname"><select data-c="type" data-s="${s.id}" aria-label="Fachart">${TYPES.map(t=>`<option value="${t[0]}" ${s.type===t[0]?'selected':''}>${t[1]}</option>`).join('')}</select></div>
  <div class="row"><label class="k"><input type="checkbox" data-c="abi" data-s="${s.id}" ${s.abi?'checked':''}> Abiturfach</label><label class="k"><input type="checkbox" data-c="lf" data-s="${s.id}" ${s.lf?'checked':''} ${s.type==='de'||s.type==='ma'?'disabled':''}> Leistungsfach</label>${s.abi&&!(s.lf&&(s.type==='ku'||s.type==='mu'))?`<select data-c="exam" data-s="${s.id}" aria-label="Prüfungsart"><option value="s" ${s.exam==='s'?'selected':''}>schriftlich</option><option value="m" ${s.exam==='m'?'selected':''}>mündlich</option></select>`:''}</div>
  <div class="row"><span class="m">Belegt:</span>${SEMS.map((x,k)=>`<label class="k"><input type="checkbox" data-c="bel" data-s="${s.id}" data-k="${k}" ${s.bel[k]?'checked':''}> ${x}</label>`).join('')}<button class="btn g" data-a="del" data-s="${s.id}" style="margin-left:auto;min-height:36px;padding:4px 10px">${delArm===s.id?'Wirklich löschen?':'Löschen'}</button></div></div>`).join('')+
  `<button class="btn" data-a="add">+ Fach hinzufügen</button>
  <h2>Sichern</h2><p class="hint">Import aus dem alten Abi-Rechner: dort im Tab „Fächer“ auf „Daten kopieren“ tippen und hier einfügen. Deine Noten werden automatisch zwischen deinen Geräten synchronisiert.</p>
  <div class="row"><button class="btn g" data-a="copy">Daten kopieren</button><button class="btn g" data-a="paste">Daten einfügen</button><button class="btn r" data-a="reset">${delArm==='reset'?'Wirklich alles löschen?':'Alles löschen'}</button></div>
  <textarea id="abi-io" placeholder="Hier kopierte Daten einfügen und dann „Daten einfügen“ tippen" style="margin-top:8px"></textarea>
  <p class="m" style="margin-top:14px">Deine Noten liegen in deinem eigenen Dashboard-Konto, niemand sonst sieht sie. Gerechnet wird nach der Gymnasialschulordnung Bayern (G9, Stand 2026) – ohne Gewähr, maßgeblich ist deine Schule.</p>`;
}
function render(){
  M=compute();
  $id('arc').style.strokeDashoffset=String(333*(1-(M.P==null?0:Math.min(1,M.P/900))));
  const nt=$id('note'),sb=$id('sub');
  if(M.P==null){nt.textContent='–';sb.textContent='Noch keine Noten'}
  else if(M.P<300){nt.textContent='4,0+';sb.textContent=M.complete?'unter 300 Punkten':'aktuell unter 4,0'}
  else if(M.complete&&M.zul.bv==='r'){nt.textContent='–';sb.textContent='nicht bestanden · '+M.P+' P'}
  else{const x=Math.floor(Math.max(100,(1020-M.P)/1.8)+1e-6)/100;nt.textContent=x.toFixed(2).replace('.',',');sb.textContent=(M.complete?'Abi-Note ':'offiziell ')+nf(noteOf(M.P))+' · '+M.P+' P'}
  $id('tabs').innerHTML=TABS.map(([k,n])=>`<button data-a="tab" data-k="${k}" class="${S.ui.tab===k?'on':''}">${n}${k==='abi'&&M.todo.length+(M.zul.zv==='r')+(M.zul.bv==='r')?`<i>${M.todo.length+(M.zul.zv==='r')+(M.zul.bv==='r')}</i>`:''}</button>`).join('');
  const t=S.ui.tab;
  const inst='';
  $id('main').innerHTML=inst+(/^[0-3]$/.test(t)?vSem(+t):t==='abi'?vAbi():vFach());
}
// ---- Statistik (Blatt über dem Notenkreis) ----
function grades(){
  const L=[];let k=0;
  const put=(v,t,s)=>{if(typeof v==='number'&&v>=0&&v<=15)L.push({v,t:typeof t==='number'?t:null,s,k:k++})};
  S.subs.forEach(s=>s.sem.forEach(m=>{const ts=m.ts||{};
    ['sa','ex','tsa'].forEach(f=>put(m[f],ts[f],s.id));
    ['kl','pr','tkl'].forEach(f=>(m[f]||[]).forEach(c=>put(c.v,c.t,s.id)))}));
  (S.w.kl||[]).forEach(a=>(a||[]).forEach(c=>put(c.v,c.t,'w')));
  return L;
}
const dnf=(x,d)=>x.toFixed(d==null?1:d).replace('.',',');
const MON=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'];
const fdate=t=>{const d=new Date(t);return d.getDate()+'. '+MON[d.getMonth()]+'.'};
function stDist(L){
  const c=Array(16).fill(0);L.forEach(g=>c[g.v]++);const mx=Math.max(1,...c);
  const W=330,H=170,b=H-26,top=22,bw=14,step=(W-20)/16;let o='';
  for(let n=0;n<16;n++){const x=10+n*step+(step-bw)/2,cx=x+bw/2,h=c[n]?Math.max(4,(b-top)*c[n]/mx):0;
    o+=c[n]?`<rect x="${x.toFixed(1)}" y="${(b-h).toFixed(1)}" width="${bw}" height="${h.toFixed(1)}" rx="3" fill="${n<5?'var(--red)':'var(--ink)'}"/><text x="${cx.toFixed(1)}" y="${(b-h-6).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--ink)">${c[n]}</text>`
      :`<rect x="${x.toFixed(1)}" y="${b-2}" width="${bw}" height="2" rx="1" fill="var(--line)"/>`;
    o+=`<text x="${cx.toFixed(1)}" y="${H-8}" text-anchor="middle" font-size="11" font-weight="${c[n]?700:400}" fill="${c[n]?'var(--ink)':'var(--mut)'}">${n}</text>`}
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notenverteilung: ${c.map((x,n)=>x?n+' Punkte '+x+'-mal':'').filter(Boolean).join(', ')}">${o}</svg>`;
}
function stTop(){
  const A=S.subs.map(s=>{const v=(M.V[s.id]||[]).filter(x=>x!=null);return v.length?{s,a:v.reduce((p,q)=>p+q,0)/v.length}:null}).filter(Boolean);
  if(!A.length)return '<div class="sc sm">Noch keine Halbjahresnoten.</div>';
  const top=A.reduce((p,q)=>q.a>p.a?q:p),flop=A.filter(x=>x!==top).reduce((p,q)=>q.a<p.a?q:p,A.find(x=>x!==top)||top);
  const card=(lab,x,lo)=>`<div class="sc"><span class="lab">${lab}</span><span class="fn">${esc(x.s.name)}</span><span class="pt${lo&&x.a<5?' lo':''}">${dnf(x.a)}<small>Ø P</small></span><div class="sbar"><i style="width:${(x.a/15*100).toFixed(1)}%"></i></div></div>`;
  if(A.length<2)return `<div class="duo">${card('Top-Fach',top)}</div>`;
  return `<div class="duo">${card('Top-Fach',top)}${card('Flop-Fach',flop,1)}</div>`;
}
function stDev(L){
  const old=L.filter(g=>g.t==null),neu=L.filter(g=>g.t!=null).sort((a,b)=>a.t-b.t||a.k-b.k);
  if(!neu.length)return `<div class="sc sm">Ab jetzt merkt sich die App, wann du eine Note einträgst. Sobald du neue Noten einträgst, siehst du hier deine Entwicklung.${old.length?' Deine bisherigen '+old.length+' Noten bilden dann den Startpunkt.':''}</div>`;
  const seq=old.concat(neu),N=5,ma=i=>{const a=seq.slice(Math.max(0,i-N+1),i+1);return a.reduce((p,q)=>p+q.v,0)/a.length};
  const P=[];
  if(old.length)P.push({v:old.reduce((p,q)=>p+q.v,0)/old.length,m:ma(old.length-1),t:null,st:1});
  neu.forEach((g,j)=>P.push({v:g.v,m:ma(old.length+j),t:g.t,st:!old.length&&j===0}));
  const W=330,H=190,l=26,r=10,tp=10,bt=H-28,n=P.length;
  const X=i=>n===1?(l+W-r)/2:l+i*(W-l-r)/(n-1),Y=v=>bt-(bt-tp)*v/15;
  let o='';[0,5,10,15].forEach(v=>{o+=`<line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" ${v?'stroke-dasharray="2 4"':''}/><text x="${l-6}" y="${Y(v)+4}" text-anchor="end" font-size="11" fill="var(--mut)">${v}</text>`});
  let lm=-1;P.forEach((p,i)=>{if(p.t==null)return;const m=new Date(p.t).getMonth();if(m!==lm){lm=m;o+=`<text x="${X(i)}" y="${H-8}" text-anchor="middle" font-size="11" fill="var(--mut)">${MON[m]}</text>`}});
  const path=f=>P.map((p,i)=>(i?'L':'M')+X(i).toFixed(1)+' '+Y(f(p)).toFixed(1)).join(' ');
  if(n>1){if(n<=30)o+=`<path d="${path(p=>p.v)}" fill="none" stroke="var(--mut)" stroke-width="1.5" stroke-linejoin="round"/>`;o+=`<path d="${path(p=>p.m)}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`}
  P.forEach((p,i)=>{if(!p.st)o+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(p.v).toFixed(1)}" r="${n>30?1.8:3}" fill="var(--mut)"${n>30?' opacity=".6"':''}/>`});
  const s0=P[0];if(s0.st){o+=`<circle cx="${X(0).toFixed(1)}" cy="${Y(s0.v).toFixed(1)}" r="5" fill="var(--card)" stroke="var(--ink)" stroke-width="2"/><text x="${X(0).toFixed(1)}" y="${(Y(s0.v)-10).toFixed(1)}" text-anchor="${n===1?'middle':'start'}" font-size="12" font-weight="700" fill="var(--ink)">Start</text>`}
  const last=P[n-1];
  return `<div class="sc"><div class="skv"><span class="sm">Ø der letzten ${Math.min(N,seq.length)} Noten</span><span><b>${dnf(last.m)}</b> <span class="sm">(am Anfang ${dnf(P[0].m)})</span></span></div><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notenentwicklung, aktuell Durchschnitt ${dnf(last.m)} Punkte">${o}</svg><div class="leg"><span><svg viewBox="0 0 22 10"><line x1="1" x2="21" y1="5" y2="5" stroke="var(--mut)" stroke-width="1.5"/><circle cx="11" cy="5" r="2.5" fill="var(--mut)"/></svg>Einzelnote</span><span><svg viewBox="0 0 22 10"><line x1="1" x2="21" y1="5" y2="5" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/></svg>Ø gleitend (5 Noten)</span><span><svg viewBox="0 0 22 10"><circle cx="11" cy="5" r="4" fill="none" stroke="var(--ink)" stroke-width="2"/></svg>Start</span></div><p class="sm" style="margin:8px 0 0">Reihenfolge = wann du die Note eingetragen hast.${old.length?' „Start“ ist der Schnitt deiner '+old.length+' Noten, die schon vorher eingetragen waren.':''}</p></div>`;
}
function stHTML(){
  M=compute();const L=grades(),T=L.filter(g=>g.t!=null).map(g=>g.t);
  const head=`<div class="grab"></div><div class="sh"><div><h2>Statistik</h2><span class="sm">${L.length} Einzelnote${L.length===1?'':'n'}${T.length?' · neue seit '+fdate(Math.min(...T)):''}</span></div><button class="sx" data-a="stx" aria-label="Schließen"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>`;
  if(!L.length)return head+'<div class="sc sm" style="margin-top:14px">Trag erst ein paar Noten ein, dann siehst du hier deine Statistik.</div>';
  return head+`<h3>Notenverteilung</h3><div class="sc"><div class="skv"><span class="sm">Wie oft jede Punktzahl vorkam</span><b>Ø ${dnf(L.reduce((p,q)=>p+q.v,0)/L.length)}</b></div>${stDist(L)}</div><h3>Top &amp; Flop</h3>${stTop()}<h3>Notenentwicklung</h3>${stDev(L)}<p class="sm" style="margin:16px 2px 0">Nur auf diesem Gerät berechnet. Keine Prognose.</p>`;
}
let stOpen=false,stFocus=null;
function openSt(){
  if(stOpen)return;stOpen=true;stFocus=document.activeElement;
  const sh=$id('sheet'),pn=$id('pn');
  pn.innerHTML=stHTML();pn.scrollTop=0;sh.classList.add('on');sh.setAttribute('aria-hidden','false');document.body.style.overflow='hidden';
  requestAnimationFrame(()=>requestAnimationFrame(()=>sh.classList.add('in')));
  try{history.pushState({abiSt:1},'')}catch(e){}
  setTimeout(()=>{try{pn.focus({preventScroll:true})}catch(e){}},60);
}
function hideSt(){
  if(!stOpen)return;stOpen=false;const sh=$id('sheet');
  sh.classList.remove('in');sh.setAttribute('aria-hidden','true');document.body.style.overflow='';
  setTimeout(()=>{if(!stOpen)sh.classList.remove('on')},300);
  try{stFocus&&stFocus.focus&&stFocus.focus({preventScroll:true})}catch(e){}
}
function closeSt(){if(!stOpen)return;if(history.state&&history.state.abiSt){history.back()}else hideSt()}
const onPop=()=>hideSt();window.addEventListener('popstate',onPop);
const onKey=ev=>{if(ev.key==='Escape'&&stOpen)closeSt();else if((ev.key==='Enter'||ev.key===' ')&&ev.target.classList&&ev.target.classList.contains('ring')){ev.preventDefault();openSt()}};document.addEventListener('keydown',onKey);
const toast=api.toast;
const upd=()=>{render();save()};
root.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-a]');if(!b)return;const a=b.dataset.a;
  if(a!=='del'&&a!=='reset')delArm=null;
  switch(a){
    case 'tab':S.ui.tab=b.dataset.k;upd();window.scrollTo(0,0);break;
    case 'rm':{const o=tg(b.dataset.s,+b.dataset.i);o[b.dataset.f].splice(+b.dataset.j,1);upd();break}
    case 'st':{const s=sub(b.dataset.s),i=+b.dataset.i,v=M.V[s.id][i];
      if(s.strike[i]){s.strike[i]=0;upd();toast('Zählt wieder');break}
      if(v==null){toast('Erst Noten eintragen');break}
      if(!M.sel.has(s.id+':'+i)){toast('Ist schon automatisch gestrichen');break}
      if(M.full(s)){toast(s.abi?'Abiturfach – kann nicht gestrichen werden':'Pflichtfach – kann nicht gestrichen werden');break}
      s.strike[i]=1;const M2=compute();
      if(M2.R.errs.length>M.R.errs.length||M2.R.pick.length<M.R.pick.length){s.strike[i]=0;toast(M.optCands.includes(s)&&!M.optUsed?'Mehr geht hier nur mit der Optionsregel (Tab „Fächer“)':'Hier darf nicht mehr gestrichen werden');break}
      upd();toast(`${s.name} ${SEMS[i]} gestrichen`);break}
    case 'stats':openSt();break;
    case 'stx':closeSt();break;
    case 'noinst':S.ui.noInst=1;upd();break;
    case 'theme':S.ui.theme=b.dataset.k;upd();break;
    case 'add':S.subs.push(mk('Neues Fach','gw'));upd();break;
    case 'del':{if(delArm===b.dataset.s){S.subs=S.subs.filter(x=>x.id!==b.dataset.s);delArm=null;upd()}else{delArm=b.dataset.s;render()}break}
    case 'reset':if(delArm==='reset'){S=defState();S.ui.tab='fach';delArm=null;upd();toast('Alles gelöscht')}else{delArm='reset';render()}break;
    case 'copy':{const t=JSON.stringify(S),io=$id('io');
      const fb=()=>{io.value=t;io.select();toast('Text markiert – jetzt kopieren')};
      try{navigator.clipboard.writeText(t).then(()=>toast('Kopiert'),fb)}catch(e){fb()}break}
    case 'paste':{try{const d=JSON.parse($id('io').value);if(d&&d.v===1&&Array.isArray(d.subs)){migr(d);d.zul=d.zul||{bel:false,fs2:false};S=d;S.ui={tab:'0'};S.opt=S.opt||{option:'auto'};upd();toast('Daten übernommen')}else toast('Keine gültigen Daten')}catch(e){toast('Keine gültigen Daten')}break}
  }
});
root.addEventListener('change',ev=>{
  const el=ev.target,c=el.dataset.c;if(!c)return;
  const val=el.value===''?null:+el.value;
  if(c==='opt'){S.opt.option=el.value;return upd()}
  if(c==='zul'){S.zul[el.dataset.f]=el.checked;return upd()}
  if(c==='subst'){const t=el.value;S.opt.subst=t;S.subs.forEach(s=>{if(s.type==='de'||s.type==='ma'){s.abi=s.type!==t;if(!s.abi)s.lf=false}});return upd()}
  if(c==='set'){const o=tg(el.dataset.s,+el.dataset.i),f=el.dataset.f;o[f]=val;o.ts=o.ts||{};if(val==null)delete o.ts[f];else o.ts[f]=Date.now();return upd()}
  if(c==='add'){if(val!=null)tg(el.dataset.s,+el.dataset.i)[el.dataset.f].push({v:val,t:Date.now()});return upd()}
  const s=sub(el.dataset.s);if(!s)return;
  if(c==='ex'){s.ex[el.dataset.f]=val;return upd()}
  if(c==='name')s.name=el.value.trim()||s.name;
  if(c==='type'){s.type=el.value;if(s.type==='de'||s.type==='ma')s.lf=false}
  if(c==='abi'){s.abi=el.checked;if(!s.abi)s.lf=false;else s.strike=[0,0,0,0]}
  if(c==='lf'){if(el.checked){S.subs.forEach(x=>{x.lf=false});s.lf=true;s.abi=true;s.exam='s';s.strike=[0,0,0,0]}else s.lf=false}
  if(c==='exam')s.exam=el.value;
  if(c==='bel'){const k=+el.dataset.k;s.bel[k]=el.checked?1:0;if(!el.checked)s.strike[k]=0}
  upd();
});
render();
return {
  compute:()=>M,
  isBusy:()=>stOpen||!!(document.activeElement&&root.contains(document.activeElement)&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)),
  reload(){let d=null;try{d=api.load()}catch(e){}if(d&&d.v===1&&Array.isArray(d.subs)){migr(d);d.zul=d.zul||{bel:false,fs2:false};d.ui=d.ui||{};d.opt=d.opt||{option:'auto'};if(!['0','1','2','3','abi','fach'].includes(d.ui.tab))d.ui.tab=S.ui.tab||'0';S=d;render()}},
  importData(d){if(!(d&&d.v===1&&Array.isArray(d.subs)))return false;migr(d);d.zul=d.zul||{bel:false,fs2:false};S=d;S.ui={tab:'0'};S.opt=S.opt||{option:'auto'};upd();return true},
  destroy(){window.removeEventListener('popstate',onPop);document.removeEventListener('keydown',onKey);document.body.style.overflow=''}
};
}
