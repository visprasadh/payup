/* ==== ENGINE ==== */
const INK={pink:'#ff48b0',blue:'#0078bf',yellow:'#ffe800',green:'#00a95c',orange:'#ff6c2f',purple:'#765ba7',teal:'#00838a',aqua:'#5ec8e5',ink:'#2b2a33'};
const GROUPS={A:{n:'The Flats',c:INK.aqua,hc:50},B:{n:'Old Works',c:INK.orange,hc:50},C:{n:'Harbour',c:INK.teal,hc:100},D:{n:'Bazaar',c:INK.yellow,hc:100},
  E:{n:'Theatre Row',c:INK.pink,hc:150},F:{n:'Greenside',c:INK.green,hc:150},G:{n:'Uptown',c:INK.blue,hc:200},H:{n:'The Heights',c:INK.purple,hc:200}};
const SP=[
 {t:'go',n:'Payday'},{t:'prop',n:'Mill Lane',g:'A',p:60},{t:'card',n:'Gazette'},{t:'prop',n:'Soot Street',g:'A',p:60},
 {t:'prop',n:'Kiln Row',g:'B',p:100},{t:'tram',n:'Pink Line',p:200},{t:'prop',n:'Brick Court',g:'B',p:100},{t:'prop',n:'Tannery Yard',g:'B',p:120},
 {t:'jail',n:'The Cooler'},{t:'prop',n:'Ferry Steps',g:'C',p:140},{t:'prop',n:'Gull Quay',g:'C',p:140},{t:'prop',n:"Netmaker's Walk",g:'C',p:160},
 {t:'prop',n:'Fig Market',g:'D',p:180},{t:'tram',n:'Blue Line',p:200},{t:'prop',n:'Spice Arcade',g:'D',p:180},{t:'prop',n:'Lantern Alley',g:'D',p:200},
 {t:'free',n:'Lost & Found'},{t:'prop',n:'Velvet Theatre',g:'E',p:220},{t:'prop',n:'Encore Square',g:'E',p:220},{t:'prop',n:'Marquee Row',g:'E',p:240},
 {t:'card',n:'Gazette'},{t:'prop',n:'Orchard Rise',g:'F',p:260},{t:'prop',n:'Linden Park',g:'F',p:260},{t:'prop',n:'Glasshouse Hill',g:'F',p:280},
 {t:'bust',n:'Busted!'},{t:'prop',n:'Observatory Road',g:'G',p:300},{t:'prop',n:'Copper Dome',g:'G',p:300},{t:'tram',n:'Night Owl Line',p:200},
 {t:'prop',n:'Atlas Terrace',g:'G',p:320},{t:'prop',n:'Skyline Tower',g:'H',p:350},{t:'tax',n:'City Levy'},{t:'prop',n:'Penthouse Pier',g:'H',p:400}];
const NS=SP.length, TRAMS=[5,13,27], JAIL=8, PAYDAY=200, BAIL=50, LEVY=100;
const r5=x=>x<20?x:Math.round(x/5)*5;
SP.forEach(sp=>{if(sp.t==='prop'){const b=Math.max(4,Math.round(sp.p/11));sp.rent=[1,5,15,40,55,70].map((m,k)=>k?r5(b*m):b);}});
const GIDX={};SP.forEach((sp,i)=>{if(sp.g)(GIDX[sp.g]=GIDX[sp.g]||[]).push(i);});
const BUYABLE=SP.map((sp,i)=>sp.t==='prop'||sp.t==='tram'?i:-1).filter(i=>i>=0);
const MODES={classic:{n:'Classic',max:0,deal:0,d:'Play until one tycoon is left standing.'},
  quick:{n:'Quick',max:15,deal:2,d:'2 deeds dealt each. Richest after 15 rounds wins.'},
  blitz:{n:'Blitz',max:8,deal:3,d:'3 deeds dealt each. Richest after 8 rounds wins.'}};
const money=n=>(n<0?'-$':'$')+Math.abs(Math.round(n)).toLocaleString('en-US');
const nm=(s,i)=>s.seats[i].name;
const d6=()=>1+Math.floor(Math.random()*6);
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function log(s,t,c){s.log.unshift({t,c:c??-1});if(s.log.length>80)s.log.length=80;}
function gain(s,i,a){s.seats[i].cash+=a;}

const JC=8;
const CARDS=[
 {h:'Your zine goes viral',b:'Mail-order sales pour in. Collect $150.',fx:(s,i)=>gain(s,i,150)},
 {h:'Print shop refund',b:'They charged you twice. Collect $50.',fx:(s,i)=>gain(s,i,50)},
 {h:'Ink spill!',b:'The new rug is ruined. Pay $100 into Lost & Found.',fx:(s,i)=>charge(s,i,100,'pot','an ink spill')},
 {h:'Block party',b:'Every player chips in $20 for snacks. Collect it.',fx:(s,i)=>collectEach(s,i,20)},
 {h:'Night Owl special',b:'Ride to the nearest tram line. If it’s owned, pay double fare.',fx:(s,i)=>{const p=s.seats[i].pos;const t=TRAMS.find(x=>x>p)??TRAMS[0];moveTo(s,i,t,{double:true});}},
 {h:'Scenic route home',b:'Advance to Payday and collect $200.',fx:(s,i)=>moveTo(s,i,0)},
 {h:'Forgot your keys',b:'Head back 3 spaces.',fx:(s,i)=>{const P=s.seats[i];P.pos=(P.pos+NS-3)%NS;land(s,i);}},
 {h:'Caught jaywalking',b:'Go directly to the Cooler. Do not pass Payday.',fx:(s,i)=>sendCooler(s,i)},
 {h:'A friend at City Hall',b:'Get out of the Cooler free. Keep this pass until you need it.',fx:(s,i)=>{s.seats[i].jc++;}},
 {h:'Building inspection',b:'Pay $25 per house and $100 per tower you own.',fx:(s,i)=>{let a=0;for(const k in s.own){const o=s.own[k];if(o.o===i)a+=o.h===5?100:o.h*25;}if(a)charge(s,i,a,'pot','a building inspection');else log(s,`${nm(s,i)} has nothing to inspect.`,i);}},
 {h:'Opening night',b:'Advance to Velvet Theatre. Collect $200 if you pass Payday.',fx:(s,i)=>moveTo(s,i,17)},
 {h:'Tax rebate',b:'City Hall admits a mistake. Collect $100.',fx:(s,i)=>gain(s,i,100)},
 {h:'Flat tyre',b:'Bike repairs cost $50. Into Lost & Found it goes.',fx:(s,i)=>charge(s,i,50,'pot','a bike repair')},
 {h:'Penthouse viewing',b:'Advance to Penthouse Pier.',fx:(s,i)=>moveTo(s,i,31)},
 {h:'Coat-pocket treasure',b:'You find $20 in last winter’s coat.',fx:(s,i)=>gain(s,i,20)},
 {h:'Library fines',b:'Overdue since spring. Pay $15.',fx:(s,i)=>charge(s,i,15,'pot','library fines')},
 {h:'Happy birthday!',b:'Every player sends you $10.',fx:(s,i)=>collectEach(s,i,10)},
 {h:'Rooftop party',b:'You’re hosting. Pay $50 into Lost & Found.',fx:(s,i)=>charge(s,i,50,'pot','a rooftop party')},
];
function collectEach(s,i,a){let t=0;s.seats.forEach((q,k)=>{if(k!==i&&!q.out){const x=Math.min(a,Math.max(0,q.cash));q.cash-=x;t+=x;}});s.seats[i].cash+=t;}

function rentOf(s,k){const sp=SP[k],o=s.own[k];if(!o||o.m)return 0;
  if(sp.t==='tram'){const n=TRAMS.filter(x=>s.own[x]&&s.own[x].o===o.o).length;return 25*2**(n-1);}
  if(o.h)return sp.rent[o.h];return ownsSet(s,o.o,sp.g)?sp.rent[0]*2:sp.rent[0];}
const ownsSet=(s,i,g)=>GIDX[g].every(x=>s.own[x]&&s.own[x].o===i);
function worth(s,i){const P=s.seats[i];if(P.out)return 0;let v=P.cash;for(const k in s.own){const o=s.own[k];if(o.o===i)v+=SP[k].p*(o.m?.5:1)+(o.h?o.h*GROUPS[SP[k].g].hc:0);}return v;}

function credit(s,to,a){if(to==='pot')s.pot+=a;else if(typeof to==='number')s.seats[to].cash+=a;}
function charge(s,i,a,to,why){if(a<=0)return;const P=s.seats[i];
  if(!s.debts.length&&P.cash>=a){P.cash-=a;credit(s,to,a);}
  else{s.debts.push({to,a,why});log(s,`${nm(s,i)} is ${money(a)} short for ${why}.`,i);}}
function sendCooler(s,i){const P=s.seats[i];P.pos=JAIL;P.jail=1;s.extra=false;s.dbl=0;log(s,`${nm(s,i)} is sent to the Cooler.`,i);}
function moveBy(s,i,n){const P=s.seats[i],np=P.pos+n;if(np>=NS){P.cash+=PAYDAY;log(s,`${nm(s,i)} passes Payday: +${money(PAYDAY)}.`,i);}P.pos=np%NS;land(s,i);}
function moveTo(s,i,t,o){const P=s.seats[i];if(t<P.pos){P.cash+=PAYDAY;log(s,`${nm(s,i)} passes Payday: +${money(PAYDAY)}.`,i);}P.pos=t;land(s,i,o);}
function land(s,i,o={}){const P=s.seats[i],k=P.pos,sp=SP[k];
  if(sp.t==='prop'||sp.t==='tram'){const ow=s.own[k];
    if(!ow){s.offer=k;s.phase='buy';return;}
    if(ow.o===i)return;
    if(ow.m){log(s,`${sp.n} is mortgaged, so no rent is due.`,i);return;}
    let r=rentOf(s,k);if(o.double)r*=2;
    log(s,`${nm(s,i)} owes ${nm(s,ow.o)} ${money(r)} rent for ${sp.n}.`,i);charge(s,i,r,ow.o,`rent on ${sp.n}`);}
  else if(sp.t==='card')draw(s,i);
  else if(sp.t==='tax'){log(s,`${nm(s,i)} pays the ${money(LEVY)} City Levy.`,i);charge(s,i,LEVY,'pot','the City Levy');}
  else if(sp.t==='free'){if(s.pot>0){log(s,`${nm(s,i)} scoops ${money(s.pot)} from Lost & Found!`,i);P.cash+=s.pot;s.pot=0;}else log(s,`Lost & Found is empty. Nothing but a single glove.`,i);}
  else if(sp.t==='bust'){log(s,`Busted! ${nm(s,i)} heads to the Cooler.`,i);sendCooler(s,i);}}
function draw(s,i){if(!s.deck.length)s.deck=shuffle(CARDS.map((_,k)=>k).filter(k=>k!==JC||!s.seats.some(p=>p.jc>0)));
  const id=s.deck.shift();if(id!==JC)s.deck.push(id);s.card={id,seat:i,r:s.rollId};
  log(s,`${nm(s,i)} reads the Gazette: “${CARDS[id].h}”`,i);CARDS[id].fx(s,i);}
function settle(s){if(s.over||s.phase==='buy')return;const P=s.seats[s.turn];
  s.phase=s.debts.length?'debt':(s.extra&&!P.jail?'roll':'end');}

function doRoll(s,i,a,b){const P=s.seats[i];s.dice=[a,b];s.rollId=(s.rollId||0)+1;s.card=null;const dbl=a===b,sum=a+b;
  if(P.jail){
    if(dbl){P.jail=0;s.extra=false;log(s,`${nm(s,i)} rolls double ${a}s and walks out of the Cooler.`,i);moveBy(s,i,sum);}
    else if(P.jail>=3){P.jail=0;s.extra=false;log(s,`${nm(s,i)} rolls ${a} + ${b}, third miss, and pays ${money(BAIL)} bail.`,i);charge(s,i,BAIL,'pot','bail');moveBy(s,i,sum);}
    else{P.jail++;s.extra=false;log(s,`${nm(s,i)} rolls ${a} + ${b} and stays in the Cooler.`,i);}
  }else{
    if(dbl){s.dbl=(s.dbl||0)+1;if(s.dbl>=3){log(s,`${nm(s,i)} rolls a third double. Speeding!`,i);sendCooler(s,i);settle(s);return;}s.extra=true;}
    else{s.dbl=0;s.extra=false;}
    log(s,`${nm(s,i)} rolls ${a} + ${b}${dbl?' (doubles!)':''}.`,i);moveBy(s,i,sum);}
  settle(s);}
function buy(s,i,yes){const k=s.offer;if(k==null||s.phase!=='buy')return false;const sp=SP[k];
  if(yes){if(s.seats[i].cash<sp.p)return false;s.seats[i].cash-=sp.p;s.own[k]={o:i,h:0,m:false};log(s,`${nm(s,i)} buys ${sp.n} for ${money(sp.p)}.`,i);}
  else log(s,`${nm(s,i)} passes on ${sp.n}.`,i);
  s.offer=null;s.phase=null;settle(s);return true;}
const debtTotal=s=>s.debts.reduce((a,d)=>a+d.a,0);
function payDebts(s,i){const t=debtTotal(s);if(s.seats[i].cash<t)return false;for(const d of s.debts){s.seats[i].cash-=d.a;credit(s,d.to,d.a);}
  log(s,`${nm(s,i)} pays up: ${money(t)}.`,i);s.debts=[];s.phase=null;settle(s);return true;}
function payBail(s,i){const P=s.seats[i];if(!P.jail||P.cash<BAIL||s.phase!=='roll')return false;P.cash-=BAIL;s.pot+=BAIL;P.jail=0;log(s,`${nm(s,i)} pays ${money(BAIL)} and leaves the Cooler.`,i);return true;}
function usePass(s,i){const P=s.seats[i];if(!P.jail||P.jc<1||s.phase!=='roll')return false;P.jc--;P.jail=0;s.deck.push(JC);log(s,`${nm(s,i)} uses a City Hall pass to leave the Cooler.`,i);return true;}

function canBuild(s,i,k){const o=s.own[k];if(!o||o.o!==i||SP[k].t!=='prop'||o.h>=5)return false;const g=SP[k].g,G=GIDX[g];
  if(!G.every(x=>s.own[x]&&s.own[x].o===i&&!s.own[x].m))return false;return o.h===Math.min(...G.map(x=>s.own[x].h))&&s.seats[i].cash>=GROUPS[g].hc;}
function canSell(s,i,k){const o=s.own[k];if(!o||o.o!==i||!o.h)return false;return o.h===Math.max(...GIDX[SP[k].g].map(x=>s.own[x]?s.own[x].h:0));}
const groupBuilt=(s,k)=>SP[k].t==='prop'&&GIDX[SP[k].g].some(x=>s.own[x]&&s.own[x].h>0);
function canMort(s,i,k){const o=s.own[k];return !!o&&o.o===i&&!o.m&&!groupBuilt(s,k);}
const mortVal=k=>SP[k].p/2, unmCost=k=>Math.ceil(SP[k].p*.55);
function canUnmort(s,i,k){const o=s.own[k];return !!o&&o.o===i&&o.m&&s.seats[i].cash>=unmCost(k);}
function build(s,i,k){if(!canBuild(s,i,k))return false;const o=s.own[k];s.seats[i].cash-=GROUPS[SP[k].g].hc;o.h++;log(s,`${nm(s,i)} builds ${o.h===5?'a tower':'a house'} on ${SP[k].n}.`,i);return true;}
function sell(s,i,k){if(!canSell(s,i,k))return false;const o=s.own[k];o.h--;s.seats[i].cash+=GROUPS[SP[k].g].hc/2;log(s,`${nm(s,i)} sells a building on ${SP[k].n}.`,i);return true;}
function mortgage(s,i,k){if(!canMort(s,i,k))return false;s.own[k].m=true;s.seats[i].cash+=mortVal(k);log(s,`${nm(s,i)} mortgages ${SP[k].n} for ${money(mortVal(k))}.`,i);return true;}
function unmortgage(s,i,k){if(!canUnmort(s,i,k))return false;s.own[k].m=false;s.seats[i].cash-=unmCost(k);log(s,`${nm(s,i)} pays off the mortgage on ${SP[k].n}.`,i);return true;}

function bankrupt(s,i,resign){const P=s.seats[i];if(P.out)return false;
  const cd=s.turn===i?s.debts.find(d=>typeof d.to==='number'&&!s.seats[d.to].out):null,cred=cd?cd.to:null;
  for(const k in s.own){const o=s.own[k];if(o.o!==i)continue;if(o.h){P.cash+=o.h*GROUPS[SP[k].g].hc/2;o.h=0;}if(cred!=null)o.o=cred;else delete s.own[k];}
  if(cred!=null){s.seats[cred].cash+=Math.max(0,P.cash);s.seats[cred].jc+=P.jc;}else for(let n=0;n<P.jc;n++)s.deck.push(JC);
  P.cash=0;P.jc=0;P.out=true;P.jail=0;if(s.turn===i){s.debts=[];s.offer=null;}
  s.trades=s.trades.filter(t=>t.from!==i&&t.to!==i);
  log(s,resign?`${nm(s,i)} resigns from the table.`:`${nm(s,i)} goes bankrupt${cred!=null?`. ${nm(s,cred)} takes everything`:''}.`,i);
  if(s.seats.filter(p=>!p.out).length<=1){finish(s);return true;}
  if(s.turn===i)endTurn(s);return true;}
function endTurn(s){const n=s.seats.length;let j=s.turn;do{j=(j+1)%n;}while(s.seats[j].out&&j!==s.turn);
  if(j<=s.turn)s.round++;s.dbl=0;s.extra=false;s.card=null;s.offer=null;s.debts=[];
  if(s.max&&s.round>s.max){s.round=s.max;finish(s);return;}
  s.turn=j;s.phase='roll';}
function finish(s){s.over=true;s.phase='over';s.trades=[];s.debts=[];s.offer=null;const alive=s.seats.map((_,k)=>k).filter(k=>!s.seats[k].out);let w=alive[0];
  for(const k of alive)if(worth(s,k)>worth(s,w))w=k;s.winner=w;s.final=s.seats.map((p,k)=>worth(s,k));
  log(s,`${nm(s,w)} wins with a net worth of ${money(worth(s,w))}!`,w);}

/* trades: {id,from,to,give:{p,c,j},get:{p,c,j}} */
function tradeErr(s,t){const A=s.seats[t.from],B=s.seats[t.to];if(!A||!B||A.out||B.out)return 'A player has left the table.';
  const chk=(side,w)=>{for(const k of side.p){const o=s.own[k];if(!o||o.o!==w)return `${SP[k].n} has changed hands.`;if(groupBuilt(s,k))return `Buildings on ${GROUPS[SP[k].g].n} must be sold first.`;}
    if(side.c<0||s.seats[w].cash<side.c)return `${nm(s,w)} can’t cover ${money(side.c)}.`;if(s.seats[w].jc<side.j)return 'That City Hall pass is gone.';return null;};
  if(!t.give.p.length&&!t.get.p.length&&!t.give.c&&!t.get.c&&!t.give.j&&!t.get.j)return 'The offer is empty.';
  return chk(t.give,t.from)||chk(t.get,t.to);}
function applyTrade(s,t){const mv=(side,a,b)=>{for(const k of side.p)s.own[k].o=b;s.seats[a].cash-=side.c;s.seats[b].cash+=side.c;s.seats[a].jc-=side.j;s.seats[b].jc+=side.j;};
  mv(t.give,t.from,t.to);mv(t.get,t.to,t.from);s.trades=s.trades.filter(x=>x.id!==t.id);}
function tradeText(s,side){const a=side.p.map(k=>SP[k].n);if(side.c)a.push(money(side.c));if(side.j)a.push(side.j>1?side.j+' City Hall passes':'a City Hall pass');return a.length?a.join(', '):'nothing';}

/* game setup */
function startGame(s){s.seats=shuffle(s.seats).map(p=>({...p,cash:1500,pos:0,jail:0,jc:0,out:false}));
  const M=MODES[s.mode];Object.assign(s,{status:'playing',max:M.max,round:1,turn:0,phase:'roll',own:{},pot:0,deck:shuffle(CARDS.map((_,k)=>k)),
    debts:[],trades:[],log:[],dice:[3,4],rollId:0,dbl:0,extra:false,offer:null,card:null,over:false,winner:null,tid:1});
  log(s,`The table is set. ${nm(s,0)} rolls first.`,0);
  if(M.deal){const pool=shuffle(BUYABLE);s.seats.forEach((_,i)=>{for(let n=0;n<M.deal;n++)s.own[pool.pop()]={o:i,h:0,m:false};});
    log(s,`${M.n} game: each player is dealt ${M.deal} deeds.`);}}

/* ==== BOTS ==== */
function botWants(s,i,k){const P=s.seats[i],sp=SP[k],L=P.bot;
  const completes=sp.g&&GIDX[sp.g].every(x=>x===k||(s.own[x]&&s.own[x].o===i));
  const blocks=sp.g&&GIDX[sp.g].filter(x=>x!==k).every(x=>s.own[x]&&s.own[x].o===s.own[GIDX[sp.g].find(y=>y!==k)]?.o&&s.own[x].o!==i);
  if(L==='easy')return P.cash-sp.p>=150&&Math.random()<.75;
  const reserve=s.round<=4?40:130;
  return P.cash-sp.p>=reserve||((completes||blocks)&&P.cash>=sp.p);}
function botRaise(s,i){const need=()=>debtTotal(s)-s.seats[i].cash;let guard=60;
  while(need()>0&&guard--){const sel=Object.keys(s.own).map(Number).filter(k=>canSell(s,i,k)).sort((a,b)=>GROUPS[SP[a].g].hc-GROUPS[SP[b].g].hc);if(!sel.length)break;sell(s,i,sel[0]);}
  while(need()>0&&guard--){const ms=Object.keys(s.own).map(Number).filter(k=>canMort(s,i,k)).sort((a,b)=>((SP[a].g&&ownsSet(s,i,SP[a].g))?1000:0)+SP[a].p-((SP[b].g&&ownsSet(s,i,SP[b].g))?1000:0)-SP[b].p);if(!ms.length)break;mortgage(s,i,ms[0]);}}
function botManage(s,i){const P=s.seats[i],L=P.bot;if(L==='easy'&&Math.random()<.5)return;const reserve=L==='easy'?320:(s.round<6?160:120);
  for(const k of Object.keys(s.own).map(Number))if(s.own[k].o===i&&s.own[k].m&&P.cash-unmCost(k)>=reserve+60&&SP[k].g&&ownsSet(s,i,SP[k].g))unmortgage(s,i,k);
  for(let n=0;n<10;n++){const c=Object.keys(s.own).map(Number).filter(k=>canBuild(s,i,k)&&P.cash-GROUPS[SP[k].g].hc>=reserve).sort((a,b)=>s.own[a].h-s.own[b].h||SP[b].p-SP[a].p);if(!c.length)break;build(s,i,c[0]);}
  for(const k of Object.keys(s.own).map(Number))if(s.own[k].o===i&&s.own[k].m&&P.cash-unmCost(k)>=reserve+200)unmortgage(s,i,k);}
function botValue(s,i,other){let v=s.seats[i].cash+s.seats[i].jc*40;
  for(const k in s.own){const o=s.own[k];if(o.o===i)v+=SP[k].p*(o.m?.5:1)+(o.h?o.h*GROUPS[SP[k].g].hc:0);}
  for(const g in GIDX){const sum=GIDX[g].reduce((a,x)=>a+SP[x].p,0);if(ownsSet(s,i,g))v+=.9*sum;if(ownsSet(s,other,g))v-=.7*sum;}
  const tr=n=>TRAMS.filter(x=>s.own[x]&&s.own[x].o===n).length;v+=[0,0,60,160][tr(i)]-[0,0,40,120][tr(other)];return v;}
function botTrade(s,t){const i=t.to,L=s.seats[i].bot;const err=tradeErr(s,t);
  if(err){s.trades=s.trades.filter(x=>x.id!==t.id);log(s,`${nm(s,i)} turns down ${nm(s,t.from)}’s offer: ${err}`,i);return;}
  const after=JSON.parse(JSON.stringify(s));applyTrade(after,t);const gain=botValue(after,i,t.from)-botValue(s,i,t.from);
  if(gain>=(L==='easy'?-25:35)){applyTrade(s,t);log(s,`${nm(s,i)} accepts ${nm(s,t.from)}’s trade.`,i);}
  else{s.trades=s.trades.filter(x=>x.id!==t.id);log(s,`${nm(s,i)} declines ${nm(s,t.from)}’s trade. “${L==='easy'?'Hmm, not today.':'Sweeten the deal.'}”`,i);}}
function botAct(s){const i=s.turn,P=s.seats[i];
  if(s.phase==='roll'){if(P.jail){if(P.jc>0){usePass(s,i);return;}const unowned=BUYABLE.filter(k=>!s.own[k]).length;
      if(P.cash>=BAIL&&(P.bot==='easy'?Math.random()<.5:(unowned>6||P.cash>700))){payBail(s,i);return;}}
    doRoll(s,i,d6(),d6());return;}
  if(s.phase==='buy'){buy(s,i,botWants(s,i,s.offer));return;}
  if(s.phase==='debt'){botRaise(s,i);if(!payDebts(s,i))bankrupt(s,i);return;}
  if(s.phase==='end'){botManage(s,i);botPropose(s,i);endTurn(s);}}
function botPropose(s,i){const P=s.seats[i];if(s.trades.some(t=>t.from===i))return;if(Math.random()<(P.bot==='easy'?.7:.35))return;
  for(const g of shuffle(Object.keys(GIDX))){const G=GIDX[g],miss=G.filter(x=>!(s.own[x]&&s.own[x].o===i));if(miss.length!==1||!s.own[miss[0]])continue;
    const k=miss[0],to=s.own[k].o;if(groupBuilt(s,k)||s.seats[to].out)continue;
    // offer a swap that also helps them, else cash
    const mine=Object.keys(s.own).map(Number).filter(x=>s.own[x].o===i&&!groupBuilt(s,x)&&!(SP[x].g&&GIDX[SP[x].g].length&&ownsSet(s,i,SP[x].g))&&SP[x].g!==g);
    const helps=mine.find(x=>SP[x].g&&GIDX[SP[x].g].filter(y=>!(s.own[y]&&s.own[y].o===to)).length===1);
    const base=Math.round(SP[k].p*(P.bot==='easy'?1.3:1.6)/10)*10;
    let t={id:s.tid++,from:i,to,give:{p:[],c:0,j:0},get:{p:[k],c:0,j:0}};
    if(helps!=null){t.give.p=[helps];const d=SP[k].p-SP[helps].p;if(d>0)t.give.c=Math.min(Math.max(0,P.cash-150),Math.round(d*1.3/10)*10);}
    else{if(P.cash-base<150)continue;t.give.c=base;}
    if(tradeErr(s,t))continue;s.trades.push(t);log(s,`${nm(s,i)} offers ${nm(s,to)} a trade for ${SP[k].n}.`,i);return;}}
/* ==== UI ==== */
const TOK=[{c:INK.pink,s:'circle'},{c:INK.blue,s:'tri'},{c:INK.orange,s:'square'},{c:INK.green,s:'star'}];
const BOTN={easy:['Penny','Nickel','Dime'],hard:['Ledger','Margin','Audit']};
const TRAMC='#a7a3b5';
function tokSVG(k,size){const t=TOK[k%4];const sh={circle:'<circle cx="12" cy="12" r="8.6"/>',tri:'<path d="M12 3.2 21.4 20H2.6Z"/>',square:'<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="1.5"/>',
  star:'<path d="m12 2.6 2.8 5.9 6.5.8-4.8 4.5 1.2 6.4L12 17l-5.7 3.2 1.2-6.4-4.8-4.5 6.5-.8z"/>'}[t.s];
  return `<svg viewBox="0 0 24 24" width="${size||'100%'}" height="${size||'100%'}" aria-hidden="true"><g fill="${t.c}" style="mix-blend-mode:multiply" stroke="${INK.ink}" stroke-width="1.5" stroke-linejoin="round">${sh}</g></svg>`;}
const IC={
 go:`<svg class="ico" viewBox="0 0 60 60"><g style="mix-blend-mode:multiply"><circle cx="31" cy="29" r="20" fill="${INK.yellow}"/><circle cx="34" cy="32" r="20" fill="none" stroke="${INK.pink}" stroke-width="2.5"/></g><path d="M47 30H12m11-11L12 30l11 11" fill="none" stroke="${INK.ink}" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
 jail:`<svg class="ico" viewBox="0 0 60 60"><g style="mix-blend-mode:multiply"><rect x="11" y="12" width="38" height="38" rx="6" fill="${INK.aqua}"/><rect x="14" y="9" width="38" height="38" rx="6" fill="none" stroke="${INK.blue}" stroke-width="2.5"/></g><path d="M21 13v36M30 13v36M39 13v36" stroke="${INK.ink}" stroke-width="3.2" stroke-linecap="round"/><path d="M15 21h30" stroke="${INK.ink}" stroke-width="2.4"/></svg>`,
 free:`<svg class="ico" viewBox="0 0 60 60"><g style="mix-blend-mode:multiply"><path d="M10 24h40v24H10z" fill="${INK.green}"/><path d="M14 20l6-8h20l6 8" fill="none" stroke="${INK.pink}" stroke-width="3"/></g><path d="M10 24h40v24H10zM10 24l6-9h28l6 9" fill="none" stroke="${INK.ink}" stroke-width="3" stroke-linejoin="round"/><path d="M26 33a4 4 0 1 1 5 4v3" fill="none" stroke="${INK.ink}" stroke-width="3" stroke-linecap="round"/><circle cx="31" cy="44" r="1.8" fill="${INK.ink}"/></svg>`,
 bust:`<svg class="ico" viewBox="0 0 60 60"><g style="mix-blend-mode:multiply"><path d="M17 44V32a13 13 0 0 1 26 0v12z" fill="${INK.pink}"/><circle cx="33" cy="32" r="9" fill="${INK.blue}" opacity=".8"/></g><path d="M17 44V32a13 13 0 0 1 26 0v12M12 44h36v5H12z" fill="none" stroke="${INK.ink}" stroke-width="3" stroke-linejoin="round"/><path d="M30 6v6M11 13l4 4M49 13l-4 4M5 29h5M50 29h5" stroke="${INK.ink}" stroke-width="3" stroke-linecap="round"/></svg>`,
 card:`<svg class="ico" viewBox="0 0 60 60"><g style="mix-blend-mode:multiply"><rect x="13" y="13" width="36" height="36" fill="${INK.yellow}"/></g><path d="M9 12h36v36H13a4 4 0 0 1-4-4z" fill="#fffbef" stroke="${INK.ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="M45 20h6v24a4 4 0 0 1-4 4" fill="none" stroke="${INK.ink}" stroke-width="2.6"/><path d="M15 19h24" stroke="${INK.ink}" stroke-width="4"/><path d="M15 27h11M15 32h11M15 37h11M15 42h11" stroke="${INK.ink}" stroke-width="2"/><rect x="29" y="26" width="10" height="17" fill="${INK.pink}" style="mix-blend-mode:multiply"/></svg>`,
 tram:`<svg class="ico" viewBox="0 0 60 60"><path d="M22 8h16M30 8v7" stroke="${INK.ink}" stroke-width="2.6" stroke-linecap="round"/><g style="mix-blend-mode:multiply"><rect x="14" y="15" width="32" height="32" rx="7" fill="${INK.blue}"/><rect x="17" y="18" width="32" height="32" rx="7" fill="none" stroke="${INK.pink}" stroke-width="2.4"/></g><rect x="19" y="20" width="22" height="11" rx="2" fill="#fffbef" stroke="${INK.ink}" stroke-width="2"/><circle cx="21" cy="39" r="2.6" fill="${INK.yellow}" stroke="${INK.ink}" stroke-width="1.6"/><circle cx="39" cy="39" r="2.6" fill="${INK.yellow}" stroke="${INK.ink}" stroke-width="1.6"/><path d="M19 47l-3 6M41 47l3 6M12 53h36" stroke="${INK.ink}" stroke-width="2.6" stroke-linecap="round"/></svg>`,
 tax:`<svg class="ico" viewBox="0 0 60 60"><g style="mix-blend-mode:multiply"><path d="M17 9h30v42l-5-3-5 3-5-3-5 3-5-3-5 3z" fill="${INK.orange}"/></g><path d="M14 7h30v42l-5-3-5 3-5-3-5 3-5-3-5 3z" fill="none" stroke="${INK.ink}" stroke-width="2.6" stroke-linejoin="round"/><path d="M33 18c-2-2-9-2-9 2.5S34 24 34 29s-8 5-10 2M29 14v4M29 32v4" fill="none" stroke="${INK.ink}" stroke-width="2.6" stroke-linecap="round"/></svg>`};
const SKYLINE=`<svg class="skyline" viewBox="0 0 540 380" aria-hidden="true"><defs><pattern id="win" width="12" height="14" patternUnits="userSpaceOnUse"><rect x="3" y="3" width="5" height="6" fill="#fffbef"/></pattern>
<pattern id="hp" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="2.3" fill="${INK.pink}"/></pattern><pattern id="hb" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.7" fill="${INK.blue}"/></pattern></defs>
<g style="mix-blend-mode:multiply"><circle cx="392" cy="112" r="74" fill="${INK.yellow}"/><circle cx="404" cy="122" r="74" fill="url(#hp)"/>
<rect x="24" y="168" width="96" height="190" fill="${INK.blue}"/><rect x="96" y="98" width="84" height="260" fill="${INK.pink}"/><rect x="160" y="204" width="76" height="154" fill="${INK.blue}"/>
<rect x="222" y="70" width="66" height="288" fill="${INK.pink}"/><path d="M222 70l33-38 33 38z" fill="${INK.pink}"/><rect x="268" y="178" width="118" height="180" fill="${INK.blue}"/>
<rect x="362" y="128" width="74" height="230" fill="${INK.pink}"/><rect x="420" y="222" width="92" height="136" fill="url(#hb)"/><rect x="430" y="214" width="92" height="144" fill="none" stroke="${INK.blue}" stroke-width="3"/></g>
<g opacity=".75"><rect x="38" y="186" width="66" height="150" fill="url(#win)"/><rect x="110" y="118" width="56" height="200" fill="url(#win)"/><rect x="234" y="96" width="42" height="230" fill="url(#win)"/><rect x="284" y="196" width="86" height="120" fill="url(#win)"/><rect x="374" y="148" width="50" height="170" fill="url(#win)"/></g>
<path d="M0 358h540" stroke="${INK.ink}" stroke-width="3"/><path d="M60 330h170" stroke="${INK.ink}" stroke-width="2"/>
<g transform="translate(70 318)"><rect width="120" height="34" rx="8" fill="${INK.yellow}" stroke="${INK.ink}" stroke-width="2.5"/><rect x="10" y="7" width="18" height="12" fill="#fffbef" stroke="${INK.ink}" stroke-width="2"/><rect x="36" y="7" width="18" height="12" fill="#fffbef" stroke="${INK.ink}" stroke-width="2"/><rect x="62" y="7" width="18" height="12" fill="#fffbef" stroke="${INK.ink}" stroke-width="2"/><rect x="88" y="7" width="22" height="20" fill="#fffbef" stroke="${INK.ink}" stroke-width="2"/><path d="M40 0l12-12M64 0l-12-12" stroke="${INK.ink}" stroke-width="2"/><circle cx="24" cy="36" r="5" fill="${INK.ink}"/><circle cx="96" cy="36" r="5" fill="${INK.ink}"/></g></svg>`;

const S={view:'home',me:null,people:[],rows:[],loaded:false,gameId:null,setup:null,modal:null,disp:{},target:{},walking:false,rolling:false,lastRoll:null,bt:null,busy:false,builtFor:null,confettiFor:null,confirm:null,sound:true};
const $=id=>document.getElementById(id);const $app=$('app');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pcache=new Map();
function stateOf(r){if(!r||!r.State)return null;const key=r.id+':'+r.version;if(pcache.has(key))return pcache.get(key);let s=null;try{s=JSON.parse(r.State);}catch(e){}pcache.set(key,s);if(pcache.size>400)pcache.delete(pcache.keys().next().value);return s;}
const curRow=()=>S.rows.find(r=>r.id===S.gameId);
const mySeat=s=>!S.me||!s?-1:s.seats.findIndex(p=>p.id===S.me.id);
const nameOf=id=>{const p=S.people.find(p=>p.id===id);return p?p.name:'Someone';};
function toast(t){const d=document.createElement('div');d.className='toast';d.textContent=t;document.body.appendChild(d);setTimeout(()=>d.remove(),2800);}
let AC;function tone(f,d,type='sine',v=.05,w=0){if(!S.sound)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime+w;o.type=type;o.frequency.setValueAtTime(f,t);g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d+.02);}catch(e){}}
const SFX={rattle:()=>{for(let i=0;i<6;i++)tone(180+Math.random()*260,.04,'triangle',.05,i*.06);},coin:()=>{tone(988,.09,'square',.03);tone(1319,.18,'square',.03,.08);},
  card:()=>{tone(520,.08,'triangle',.05);tone(780,.12,'triangle',.05,.07);},win:()=>[523,659,784,1047].forEach((f,i)=>tone(f,.25,'triangle',.06,i*.12))};

function cols(s){const done=s.over||s.status==='finished';const T=s.status==='playing'&&!s.over?s.seats[s.turn]:null;
  return{Status:s.status==='lobby'?'lobby':s.status==='cancelled'?'cancelled':done?'finished':'playing',
    Players:s.seats.filter(p=>p.id).map(p=>p.id),Round:s.round||0,Turn:T&&T.id?[T.id]:[],
    'Trade For':[...new Set((s.trades||[]).map(t=>s.seats[t.to]&&s.seats[t.to].id).filter(Boolean))],
    Winner:done&&s.winner!=null&&s.seats[s.winner].id?[s.seats[s.winner].id]:[],
    Invited:s.status==='lobby'?s.seats.filter(p=>p.invite&&!p.id).map(p=>p.invite):[]};}
async function mutate(fn,opt={}){const bot=!!opt.bot;if(!bot){if(S.busy)return;S.busy=true;}
  try{for(let k=0;k<(bot?1:4);k++){const row=await zoink.get('Games',S.gameId);const s=JSON.parse(row.State);const r=fn(s);
      if(r===false)return false;if(typeof r==='string'){if(!bot)toast(r);return false;}
      try{await zoink.update('Games',row.id,{State:JSON.stringify(s),...cols(s)},row.version);return true;}catch(e){if(e.code!=='stale')throw e;}}
    if(!bot)toast('The table moved. Try that again.');}
  catch(e){if(!bot)toast(e.message||'Something went wrong.');console.warn(e);}
  finally{if(!bot){S.busy=false;}}}

/* ---------- views ---------- */
function render(){closeStaleModal();const v=S.view;
  if(v==='game'){renderGame();return;}S.builtFor=null;
  $app.innerHTML=({home:homeV,setup:setupV,lobby:lobbyV,fame:fameV,rules:rulesV}[v]||homeV)();}
function topbar(){return `<div class="topbar"><button class="brand riso" data-t="PAY UP!" data-act="home">PAY UP!</button><div class="navs">
  <button class="btn sm ghost" data-act="go" data-v="rules">How to play</button><button class="btn sm ghost" data-act="go" data-v="fame">Hall of fame</button></div></div>`;}
function seatToks(s){return `<span class="toks">${s.seats.map(p=>tokSVG(p.tok,16)).join('')}</span>`;}
function homeV(){const me=S.me&&S.me.id;const G=S.rows.map(r=>({r,s:stateOf(r)})).filter(x=>x.s);
  const mine=G.filter(x=>(x.s.status==='lobby'||(x.s.status==='playing'&&!x.s.over))&&x.s.seats.some(p=>p.id===me||(p.invite===me&&!p.id)));
  const open=G.filter(x=>x.s.status==='lobby'&&!x.s.seats.some(p=>p.id===me)&&x.s.seats.some(p=>p.open&&!p.id));
  const watch=G.filter(x=>x.s.status==='playing'&&!x.s.over&&!x.s.seats.some(p=>p.id===me)).slice(0,4);
  const done=G.filter(x=>x.s.over).slice(0,5);
  const li=(x,btn,extra='')=>{const s=x.s;const turn=s.status==='playing'&&s.seats[s.turn].id===me;const inv=s.status==='lobby'&&s.seats.some(p=>p.invite===me&&!p.id);
    return `<li><div><div class="t">${esc(x.r.Game)} ${seatToks(s)}</div><div class="s">${MODES[s.mode].n}${s.status==='lobby'?' · waiting for players':` · round ${s.round}${s.max?' of '+s.max:''}`}
    ${turn?'<span class="chip hot">your turn</span>':''}${inv?'<span class="chip pk">invited</span>':''}${s.trades&&s.trades.some(t=>s.seats[t.to].id===me)?'<span class="chip pk">trade offer</span>':''}${extra}</div></div>${btn}</li>`;};
  return `<div class="wrap">${topbar()}<section class="hero"><div><h1><span class="riso" data-t="Pay Up!">Pay Up!</span></h1>
  <p class="tag">A cut-throat little property game. <b>Buy the block, build it up</b>, and make your friends pay rent. Two to four players, real or robotic.</p>
  <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:22px"><button class="btn big pink" id="btn-new" data-act="go" data-v="setup">Set up a table</button>
  <button class="btn big ghost" id="btn-quick" data-act="quickbots">Quick game vs bots</button></div></div><div>${SKYLINE}</div></section>
  <div class="cols"><div class="card"><div class="label">Your tables</div><ul class="list">${mine.length?mine.map(x=>li(x,`<button class="btn sm" data-act="open" data-id="${x.r.id}">Open</button>`)).join(''):'<li class="empty">No games on the go. Set one up!</li>'}</ul></div>
  <div class="card pinkshadow"><div class="label">Open seats</div><ul class="list">${open.length?open.map(x=>li(x,`<button class="btn sm pink" data-act="open" data-id="${x.r.id}">Join</button>`)).join(''):'<li class="empty">Nobody is waiting for players right now.</li>'}</ul>
  ${watch.length?`<div class="label" style="margin-top:14px">Watch a game</div><ul class="list">${watch.map(x=>li(x,`<button class="btn sm ghost" data-act="open" data-id="${x.r.id}">Watch</button>`)).join('')}</ul>`:''}</div></div>
  ${done.length?`<div class="card" style="margin-top:26px"><div class="label">Recent results</div><ul class="list">${done.map(x=>{const s=x.s;return `<li><div><div class="t">${tokSVG(s.seats[s.winner].tok,16)} ${esc(nm(s,s.winner))} won ${esc(x.r.Game)}</div><div class="s">${MODES[s.mode].n} · ${s.round} rounds · net worth ${money(s.final[s.winner])}</div></div><button class="btn sm ghost" data-act="open" data-id="${x.r.id}">View</button></li>`;}).join('')}</ul></div>`:''}</div>`;}
function setupV(){const st=S.setup;const ppl=S.people.filter(p=>!p.bot&&(!S.me||p.id!==S.me.id));
  const opt=(v,l,cur)=>`<option value="${esc(v)}" ${cur===v?'selected':''}>${esc(l)}</option>`;
  return `<div class="wrap">${topbar()}<div class="card" style="max-width:720px;margin:0 auto"><h2 style="font-size:34px"><span class="riso" data-t="New table">New table</span></h2>
  <div class="label" style="margin-top:18px">Game length</div><div class="modes">${Object.entries(MODES).map(([k,m])=>`<button class="mode ${st.mode===k?'on':''}" data-act="mode" data-v="${k}" id="mode-${k}"><div class="mn">${m.n}</div><div class="md">${m.d}</div></button>`).join('')}</div>
  <div class="label">Seats</div><div>
  <div class="seat">${tokSVG(0,28)}<div class="who">${esc(S.me?S.me.name:'You')} <span class="chip">you</span></div></div>
  ${[0,1,2].map(n=>`<div class="seat">${tokSVG(n+1,28)}<div class="who">Seat ${n+2}</div><select id="seat-${n}" data-seat="${n}">
    ${opt('none','— empty —',st.seats[n])}${opt('open','Open seat (anyone in the space)',st.seats[n])}${ppl.map(p=>opt('inv:'+p.id,'Invite '+p.name,st.seats[n])).join('')}
    ${opt('easy','Bot · easy-going',st.seats[n])}${opt('hard','Bot · sharp',st.seats[n])}</select></div>`).join('')}</div>
  <p class="s" style="color:var(--ink2);font-size:14px;margin:14px 0 0">Invited players get a notification. The game starts once every human seat is filled. You can also fill empty seats with bots from the table.</p>
  <div style="display:flex;gap:12px;margin-top:20px"><button class="btn big pink" id="btn-create" data-act="create">Open the table</button><button class="btn ghost" data-act="home">Cancel</button></div></div></div>`;}
function lobbyV(){const r=curRow(),s=stateOf(r);if(!s)return `<div class="wrap">${topbar()}<p class="empty">${S.loaded?'This table is gone.':'Loading…'}</p></div>`;
  const me=S.me&&S.me.id,host=s.host===me,seated=s.seats.some(p=>p.id===me),unfilled=s.seats.filter(p=>!p.id&&!p.bot).length;
  return `<div class="wrap">${topbar()}<div class="card" style="max-width:640px;margin:0 auto"><div class="label">${MODES[s.mode].n} · ${esc(MODES[s.mode].d)}</div>
  <h2 style="font-size:34px;margin:6px 0 12px">${esc(r.Game)}</h2>${s.status==='cancelled'?'<p class="empty">This table was closed.</p>':''}
  ${s.seats.map((p,k)=>{let who,act='';
    if(p.id)who=`<b>${esc(p.name)}</b>${p.id===me?' <span class="chip">you</span>':''}${p.id===s.host?' <span class="chip">host</span>':''}`;
    else if(p.bot)who=`<b>${esc(p.name)}</b> <span class="chip">${p.bot==='easy'?'easy bot':'sharp bot'}</span>`;
    else if(p.invite)who=`<span style="color:var(--ink2)">Waiting for <b>${esc(nameOf(p.invite))}</b>…</span>`;
    else who=`<span style="color:var(--ink2)">Open seat</span>`;
    if(!p.id&&!p.bot&&!seated&&(p.open||p.invite===me)&&s.status==='lobby')act=`<button class="btn sm pink" id="take-${k}" data-act="take" data-k="${k}">Take this seat</button>`;
    if(p.id===me&&!host&&s.status==='lobby')act=`<button class="btn sm ghost" data-act="leave">Leave</button>`;
    return `<div class="seat">${tokSVG(p.tok,28)}<div class="who">${who}</div>${act}</div>`;}).join('')}
  ${s.status==='lobby'&&host?`<div style="display:flex;gap:12px;flex-wrap:wrap;margin-top:18px"><button class="btn pink" id="btn-start" data-act="start" ${unfilled?'disabled':''}>Start game</button>
    ${unfilled?`<button class="btn yellow" data-act="startbots">Fill ${unfilled} empty seat${unfilled>1?'s':''} with bots &amp; start</button>`:''}<button class="btn ghost" data-act="cancel">Close table</button></div>`:''}
  ${s.status==='lobby'&&!host?`<p style="color:var(--ink2);margin-top:16px">The host starts the game once everyone is seated.</p>`:''}
  <div style="margin-top:16px"><button class="link" data-act="home">← All tables</button></div></div></div>`;}
function fameV(){const T={};for(const r of S.rows){const s=stateOf(r);if(!s||!s.over)continue;
    s.seats.forEach((p,k)=>{const key=p.id||'bot:'+p.name;const e=T[key]=T[key]||{n:p.id?nameOf(p.id):p.name,bot:!!p.bot,tok:p.tok,w:0,g:0,best:0};e.g++;if(k===s.winner)e.w++;e.best=Math.max(e.best,s.final[k]||0);});}
  const L=Object.values(T).sort((a,b)=>b.w-a.w||b.best-a.best);
  return `<div class="wrap">${topbar()}<div class="card" style="max-width:760px;margin:0 auto"><h2 style="font-size:38px;margin-bottom:12px"><span class="riso" data-t="Hall of fame">Hall of fame</span></h2>
  ${L.length?`<table class="fame" style="width:100%;border-collapse:collapse"><tr><th>#</th><th>Tycoon</th><th class="n">Wins</th><th class="n">Games</th><th class="n">Win rate</th><th class="n">Best net worth</th></tr>
  ${L.map((e,i)=>`<tr><td>${i+1}</td><td>${tokSVG(e.tok,16)} ${esc(e.n)}${e.bot?' <span class="chip">bot</span>':''}</td><td class="n">${e.w}</td><td class="n">${e.g}</td><td class="n">${Math.round(100*e.w/e.g)}%</td><td class="n">${money(e.best)}</td></tr>`).join('')}</table>`
  :'<p class="empty">No finished games yet. Someone has to be first.</p>'}</div></div>`;}
function rulesV(){return `<div class="wrap">${topbar()}<div class="card rules" style="max-width:900px;margin:0 auto"><h2 style="font-size:38px"><span class="riso" data-t="How to play">How to play</span></h2>
 <div class="grid"><div><h3>The basics</h3><p>Everyone starts with <b>$1,500</b>. On your turn, roll two dice and move. Land on an unowned street or tram line and you can buy it. Land on someone else's and you <b>pay up</b>.</p>
 <p>Every time you pass <b>Payday</b> you collect $200. Roll doubles and you go again, but three doubles in a row sends you to the Cooler for speeding.</p>
 <h3>Building</h3><p>Own every street in a neighbourhood to double its base rent and unlock building. Houses cost $50–$200 depending on the area and must be built evenly. The fifth build is a <b>tower</b>. Rent climbs fast.</p>
 <h3>Mortgages</h3><p>Short on cash? Mortgage a property for half its price. It earns no rent until you pay it off (half price + 10%). Sell buildings back at half what they cost.</p></div>
 <div><h3>Special spaces</h3><p><b>Gazette:</b> draw a news card: windfalls, fines, detours.<br><b>City Levy:</b> pay $100.<br><b>Lost &amp; Found:</b> every fee, fine and levy lands here. Stop on it to scoop the lot.<br><b>Busted!:</b> straight to the Cooler.</p>
 <p><b>The Cooler:</b> leave by rolling doubles, paying $50, or using a City Hall pass. After three misses you pay $50 and walk.</p>
 <h3>Trading</h3><p>Trade anytime during a game: properties, cash and City Hall passes, in any combination. Properties must have no buildings on their neighbourhood. Mortgaged properties keep their mortgage.</p>
 <h3>Going broke</h3><p>If you can't pay, raise cash by selling, mortgaging or trading. If you still can't, you're bankrupt and your creditor takes everything. The last tycoon standing wins. In Quick and Blitz games, the richest net worth (cash + property + buildings) wins when time is up.</p></div></div>
 <div style="margin-top:12px"><button class="btn" data-act="home">Got it, let's play</button></div></div></div>`;}

/* ---------- game view ---------- */
function cellRC(i){if(i===0)return[9,9];if(i<8)return[9,9-i];if(i===8)return[9,1];if(i<16)return[9-(i-8),1];if(i===16)return[1,1];if(i<24)return[1,1+(i-16)];if(i===24)return[1,9];return[1+(i-24),9];}
const sideOf=i=>i%8===0?'corner':i<8?'side-b':i<16?'side-l':i<24?'side-t':'side-r';
function buildGame(){const tiles=SP.map((sp,i)=>{const[r,c]=cellRC(i);const side=sideOf(i);return `<div class="sp ${side==='corner'?'corner':side}${sp.t!=='prop'&&side!=='corner'?' notband':''}" id="sp-${i}" data-act="space" data-k="${i}" style="grid-area:${r}/${c}" role="button" tabindex="0"></div>`;}).join('');
  $app.innerHTML=`<div class="tablewrap"><div class="board" id="board">${tiles}<div class="center"><div class="logo riso" data-t="PAY UP!">PAY UP!</div><div class="meta" id="c-meta"></div>
  <div class="dice"><div class="die" id="d0"></div><div class="die" id="d1"></div></div><div class="prompt" id="c-prompt"></div><div id="c-card"></div></div><div class="tokens" id="tokens"></div></div><div class="panel" id="panel"></div></div>`;
  S.builtFor=S.gameId;S.disp={};S.target={};S.lastRoll=null;}
const PIPS={1:[[50,50]],2:[[28,28],[72,72]],3:[[27,27],[50,50],[73,73]],4:[[28,28],[72,28],[28,72],[72,72]],5:[[27,27],[73,27],[50,50],[27,73],[73,73]],6:[[28,24],[72,24],[28,50],[72,50],[28,76],[72,76]]};
function setDie(el,n){el.innerHTML=PIPS[n].map(([x,y])=>`<i style="left:${x}%;top:${y}%"></i>`).join('');}
function tileHTML(s,i){const sp=SP[i],o=s.own&&s.own[i];let h='';
  if(sp.t==='prop'){h+=`<div class="band" style="--c:${GROUPS[sp.g].c}"></div>`;if(o&&o.h)h+=`<div class="bld">${o.h===5?'<i class="tw"></i>':'<i></i>'.repeat(o.h)}</div>`;h+=`<div class="nm">${esc(sp.n)}</div><div class="pr">${money(sp.p)}</div>`;}
  else if(sp.t==='tram')h+=`<div class="nm">${sp.n}</div>${IC.tram}<div class="pr">$200</div>`;
  else if(sp.t==='card')h+=`<div class="nm">Gazette</div>${IC.card}<div class="pr">draw</div>`;
  else if(sp.t==='tax')h+=`<div class="nm">City Levy</div>${IC.tax}<div class="pr">pay $100</div>`;
  else{const sub={go:'collect $200',jail:'just visiting',free:s.pot?`pot ${money(s.pot)}`:'pot is empty',bust:'go to the Cooler'}[sp.t];h+=`${IC[sp.t]}<div class="nm">${sp.n}</div><div class="sub">${sub}</div>`;}
  if(o)h+=`<div class="own" title="${esc(nm(s,o.o))}">${tokSVG(s.seats[o.o].tok)}</div>`;return h;}
function miniDeed(k){const sp=SP[k];const c=sp.t==='prop'?GROUPS[sp.g].c:TRAMC;return `<div class="mini-deed"><div class="sw" style="--c:${c}"></div><div class="in"><div class="n">${esc(sp.n)}</div>
  <div class="r">${sp.t==='prop'?`${GROUPS[sp.g].n} · rent ${money(sp.rent[0])}, ${money(sp.rent[0]*2)} with the set`:'Tram line · fare $25–$100'}</div></div></div>`;}
function promptHTML(s,me){
  if(s.over){const w=s.winner;const order=s.seats.map((p,k)=>k).sort((a,b)=>s.final[b]-s.final[a]);
    return `<div class="who">${tokSVG(s.seats[w].tok,26)} ${esc(nm(s,w))} wins!</div><div class="sub">${order.map((k,n)=>`${n+1}. ${esc(nm(s,k))} · ${s.seats[k].out?'bankrupt':money(s.final[k])}`).join('<br>')}</div>
    <div class="row">${me>=0?'<button class="btn pink" id="btn-rematch" data-act="rematch">Rematch</button>':''}<button class="btn ghost" data-act="home">All tables</button></div>`;}
  const P=s.seats[s.turn],mine=s.turn===me;
  if(!mine){const verb={roll:P.jail?'is stuck in the Cooler':s.extra?'rolled doubles, going again':'is about to roll',buy:`is thinking about ${SP[s.offer]?SP[s.offer].n:'a deed'}`,debt:'is scrambling for cash',end:'is wrapping up the turn'}[s.phase]||'';
    return `<div class="who">${tokSVG(P.tok,24)} ${esc(P.name)}</div><div class="sub">${P.bot?'<span class="chip">bot</span> ':''}${verb}${P.bot?'…':'.'}</div>${s.phase==='buy'&&s.offer!=null?miniDeed(s.offer):''}`;}
  if(s.phase==='roll'){if(P.jail)return `<div class="who">You're in the Cooler</div><div class="sub">Attempt ${P.jail} of 3. Roll doubles to walk free, or pay your way out.</div>
      <div class="row"><button class="btn big" id="btn-roll" data-act="roll">Roll for doubles</button><button class="btn pink" data-act="bail" ${P.cash<BAIL?'disabled':''}>Pay $50</button>${P.jc?'<button class="btn yellow" data-act="usepass">Use City Hall pass</button>':''}</div>`;
    return `<div class="who">${s.extra?'Doubles! Roll again':'Your roll'}</div><div class="row"><button class="btn big" id="btn-roll" data-act="roll">Roll the dice</button></div><div class="sub">Tap your properties to build or mortgage · press R to roll</div>`;}
  if(s.phase==='buy'){const sp=SP[s.offer];return `${miniDeed(s.offer)}<div class="row"><button class="btn big pink" id="btn-buy" data-act="buy" ${P.cash<sp.p?'disabled':''}>Buy for ${money(sp.p)}</button><button class="btn ghost" id="btn-pass" data-act="nobuy">Pass</button></div>
      ${P.cash<sp.p?'<div class="sub">Not enough cash. Mortgage or trade something first.</div>':''}`;}
  if(s.phase==='debt'){const t=debtTotal(s);return `<div class="who">You owe ${money(t)}</div><div class="sub">${s.debts.map(d=>`${money(d.a)} for ${esc(d.why)}`).join(' · ')}<br>You have ${money(P.cash)}. Sell buildings, mortgage, or trade to raise the rest.</div>
      <div class="row"><button class="btn big" id="btn-paydebt" data-act="paydebt" ${P.cash<t?'disabled':''}>Pay ${money(t)}</button><button class="btn ghost" data-act="bankrupt">${S.confirm==='bk'?'Tap again to confirm':'Declare bankruptcy'}</button></div>`;}
  return `<div class="who">Your move is done</div><div class="sub">Build, mortgage or trade, then pass the dice.</div><div class="row"><button class="btn big" id="btn-end" data-act="end">End turn</button></div><div class="sub">Press E to end turn</div>`;}
function panelHTML(s,me){const playing=!s.over;
  const sw=k=>{const o=s.own[k];const c=SP[k].t==='prop'?GROUPS[SP[k].g].c:TRAMC;return `<i class="${o.m?'m':''}" style="--c:${c}" title="${esc(SP[k].n)}${o.m?' (mortgaged)':''}${o.h?` · ${o.h===5?'tower':o.h+' house'+(o.h>1?'s':'')}`:''}"></i>`;};
  const players=s.seats.map((p,k)=>{const owned=BUYABLE.filter(x=>s.own[x]&&s.own[x].o===k);let last=null;
    const props=owned.map(x=>{const g=SP[x].g||'T';const gap=last!==null&&g!==last;last=g;return sw(x).replace('<i class="',`<i class="${gap?'gap ':''}`);}).join('');
    const st=p.out?'bankrupt':p.jail?'in the Cooler':`on ${SP[p.pos].n}`;
    return `<div class="pl ${k===s.turn&&playing?'turn':''} ${p.out?'out':''}"><div>${tokSVG(p.tok,28)}</div><div style="min-width:0"><div class="pn">${esc(p.name)}${k===me?' <span class="chip">you</span>':''}${p.bot?` <span class="chip">${p.bot==='easy'?'easy':'sharp'} bot</span>`:''}</div>
      <div class="st">${st}${p.jc?' · 🎟 pass':''}</div></div><div><div class="pc">${money(p.cash)}</div><div class="pw">worth ${money(worth(s,k))}</div></div>${props?`<div class="props">${props}</div>`:''}</div>`;}).join('');
  const canAct=me>=0&&playing&&!s.seats[me].out;
  const trades=(s.trades||[]).map(t=>{const mineFrom=t.from===me,mineTo=t.to===me;
    return `<div class="tr"><b>${esc(nm(s,t.from))}</b> offers <b>${esc(nm(s,t.to))}</b>: <b>${esc(tradeText(s,t.give))}</b> in exchange for <b>${esc(tradeText(s,t.get))}</b>.
    ${mineTo?`<div class="row"><button class="btn xs" data-act="t-accept" data-id="${t.id}" id="t-accept-${t.id}">Accept</button><button class="btn xs ghost" data-act="t-decline" data-id="${t.id}">Decline</button></div>`:''}
    ${mineFrom?`<div class="row"><button class="btn xs ghost" data-act="t-cancel" data-id="${t.id}">Withdraw offer</button></div>`:''}${!mineTo&&!mineFrom?'<div class="st" style="margin-top:4px;color:var(--ink2);font-size:12px">waiting for a reply…</div>':''}</div>`;}).join('');
  return `<div class="card"><div class="hdr"><button class="link" data-act="home">← All tables</button><span class="label">${MODES[s.mode].n}${s.max?` · ${s.max} rounds`:''}</span></div>${players}
   ${canAct?`<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm" id="btn-trade" data-act="trade">Propose a trade</button><button class="btn sm ghost" data-act="resign">${S.confirm==='rs'?'Tap again to resign':'Resign'}</button><button class="btn sm ghost" data-act="sound">${S.sound?'Sound on':'Sound off'}</button></div>`:''}</div>
   ${trades?`<div class="card pinkshadow"><div class="label">Trade offers</div>${trades}</div>`:''}
   <div class="card"><div class="label" style="margin-bottom:6px">Ticker</div><div class="logbox">${s.log.slice(0,40).map(l=>`<div style="--c:${l.c>=0&&s.seats[l.c]?TOK[s.seats[l.c].tok].c:'#9a96a6'}">${esc(l.t)}</div>`).join('')}</div></div>`;}
function renderGame(){const r=curRow(),s=stateOf(r);
  if(!s){$app.innerHTML=`<div class="wrap">${topbar()}<p class="empty">${S.loaded?'This table is gone.':'Loading…'}</p></div>`;S.builtFor=null;return;}
  if(s.status==='lobby'||s.status==='cancelled'){S.view='lobby';render();return;}
  if(S.builtFor!==S.gameId)buildGame();const me=mySeat(s);
  SP.forEach((_,i)=>{const el=$('sp-'+i);el.innerHTML=tileHTML(s,i);el.classList.toggle('mort',!!(s.own[i]&&s.own[i].m));el.classList.toggle('hi',!s.over&&s.phase==='buy'&&s.offer===i);});
  $('c-meta').textContent=`${MODES[s.mode].n} · round ${s.round}${s.max?' of '+s.max:''} · Lost & Found ${money(s.pot)}`;
  const newRoll=S.lastRoll!==null&&s.rollId!==S.lastRoll;
  if(newRoll){S.rolling=true;SFX.rattle();const d0=$('d0'),d1=$('d1');d0.classList.remove('tumble');d1.classList.remove('tumble');void d0.offsetWidth;d0.classList.add('tumble');d1.classList.add('tumble');
    let n=0;const spin=setInterval(()=>{setDie(d0,d6());setDie(d1,d6());if(++n>5){clearInterval(spin);setDie(d0,s.dice[0]);setDie(d1,s.dice[1]);S.rolling=false;moveTokens(s);if(s.card&&s.card.r===s.rollId)SFX.card();}},80);}
  else{setDie($('d0'),s.dice[0]);setDie($('d1'),s.dice[1]);}
  S.lastRoll=s.rollId;
  $('c-prompt').innerHTML=promptHTML(s,me);
  const showCard=s.card&&!s.over;$('c-card').innerHTML=showCard?`<div class="gz"><div class="mast">The Gazette <span>for ${esc(nm(s,s.card.seat))}</span></div><div class="hl">${esc(CARDS[s.card.id].h)}</div><div class="bd">${esc(CARDS[s.card.id].b)}</div></div>`:'';
  $('panel').innerHTML=panelHTML(s,me);
  if(!S.rolling)moveTokens(s);
  if(S.modal&&S.modal.type==='deed')openDeed(S.modal.k,true);
  if(s.over&&S.confettiFor!==S.gameId){S.confettiFor=S.gameId;if(S.lastRoll!==null)confetti();}
  botTick(s);}
function tilePt(k,slot,n){const el=$('sp-'+k);if(!el)return[0,0];const w=el.offsetWidth,h=el.offsetHeight;const x=el.offsetLeft+w/2,y=el.offsetTop+h/2;
  if(n<2)return[x,y];const o=[[-.2,-.17],[.2,-.17],[-.2,.19],[.2,.19]][slot%4];return[x+o[0]*w,y+o[1]*h];}
function placeTokens(s){const L=$('tokens');if(!L)return;s.seats.forEach((p,k)=>{let t=$('tk-'+k);if(!t){t=document.createElement('div');t.id='tk-'+k;t.className='tok';t.innerHTML=tokSVG(p.tok);L.appendChild(t);}
    t.classList.toggle('out',!!p.out);t.classList.toggle('active',!s.over&&s.turn===k);});
  const at={};s.seats.forEach((p,k)=>{if(p.out)return;const d=S.disp[k];(at[d]=at[d]||[]).push(k);});
  for(const d in at)at[d].forEach((k,slot)=>{const[x,y]=tilePt(+d,slot,at[d].length);const t=$('tk-'+k);t.style.left=x+'px';t.style.top=y+'px';});}
function moveTokens(s){S.cur=s;s.seats.forEach((p,k)=>{S.target[k]=p.pos;if(S.disp[k]==null)S.disp[k]=p.pos;});if(!S.walking)walk();}
function walk(){const s=S.cur;let moving=false;s.seats.forEach((p,k)=>{const c=S.disp[k],t=S.target[k];if(c===t)return;const d=(t-c+NS)%NS;
    if(d<=14){S.disp[k]=(c+1)%NS;moving=true;if(S.disp[k]===0)tone(1046,.08,'triangle',.03);else tone(330+S.disp[k]*12,.03,'triangle',.025);}else S.disp[k]=t;});
  placeTokens(s);S.walking=moving;if(moving)setTimeout(walk,125);}
function confetti(){SFX.win();const c=document.createElement('div');c.className='confetti';const inks=[INK.pink,INK.blue,INK.yellow,INK.green,INK.orange];
  for(let i=0;i<90;i++){const p=document.createElement('i');p.style.left=Math.random()*100+'%';p.style.background=inks[i%5];p.style.animationDuration=(2.2+Math.random()*2.4)+'s';p.style.animationDelay=Math.random()*.8+'s';
    p.style.width=(6+Math.random()*8)+'px';p.style.height=(8+Math.random()*10)+'px';p.style.borderRadius=i%3?'0':'50%';c.appendChild(p);}document.body.appendChild(c);setTimeout(()=>c.remove(),6000);}
function botTick(s){clearTimeout(S.bt);if(!s||s.status!=='playing'||s.over)return;const tradeBot=(s.trades||[]).some(t=>s.seats[t.to].bot);if(!s.seats[s.turn].bot&&!tradeBot)return;
  const wait=(S.walking||S.rolling?1500:0)+(s.phase==='roll'?950:750)+Math.random()*450;
  S.bt=setTimeout(()=>{if(S.view!=='game')return;mutate(st=>{if(st.status!=='playing'||st.over)return false;const t=(st.trades||[]).find(x=>st.seats[x.to].bot);if(t){botTrade(st,t);return;}
    if(!st.seats[st.turn].bot)return false;botAct(st);},{bot:true});},wait);}

/* ---------- modals ---------- */
function closeStaleModal(){if(S.view!=='game'&&S.modal){S.modal=null;$('modal').innerHTML='';}}
function closeModal(){S.modal=null;$('modal').innerHTML='';}
function openDeed(k,refresh){const s=stateOf(curRow());if(!s)return;const me=mySeat(s),sp=SP[k],o=s.own[k];S.modal={type:'deed',k};
  let body='';const mine=o&&o.o===me&&me>=0;const myTurn=!s.over&&s.turn===me&&s.phase!=='over';
  if(sp.t==='prop'||sp.t==='tram'){const c=sp.t==='prop'?GROUPS[sp.g].c:TRAMC;let rows,cur=-1;
    if(sp.t==='prop'){rows=[['Rent',sp.rent[0]],['Rent with the full set',sp.rent[0]*2],['With 1 house',sp.rent[1]],['With 2 houses',sp.rent[2]],['With 3 houses',sp.rent[3]],['With 4 houses',sp.rent[4]],['With a tower',sp.rent[5]]];
      if(o&&!o.m)cur=o.h?o.h+1:(ownsSet(s,o.o,sp.g)?1:0);}
    else{rows=[['1 line owned',25],['2 lines owned',50],['All 3 lines',100]];if(o&&!o.m)cur=TRAMS.filter(x=>s.own[x]&&s.own[x].o===o.o).length-1;}
    let acts='',hint='';
    if(mine&&!s.over){const b=[];
      if(sp.t==='prop')b.push(`<button class="btn sm" id="b-build" data-act="d-build" data-k="${k}" ${canBuild(s,me,k)&&myTurn?'':'disabled'}>Build ${o.h===4?'a tower':'a house'} · ${money(GROUPS[sp.g].hc)}</button>`);
      if(o.h)b.push(`<button class="btn sm ghost" data-act="d-sell" data-k="${k}" ${canSell(s,me,k)&&myTurn?'':'disabled'}>Sell a building · +${money(GROUPS[sp.g].hc/2)}</button>`);
      if(!o.m)b.push(`<button class="btn sm pink" data-act="d-mort" data-k="${k}" ${canMort(s,me,k)&&myTurn?'':'disabled'}>Mortgage · +${money(mortVal(k))}</button>`);
      else b.push(`<button class="btn sm yellow" data-act="d-unmort" data-k="${k}" ${canUnmort(s,me,k)&&myTurn?'':'disabled'}>Pay off mortgage · ${money(unmCost(k))}</button>`);
      acts=b.join('');
      if(!myTurn)hint='You can build and mortgage on your own turn.';
      else if(sp.t==='prop'&&!ownsSet(s,me,sp.g))hint=`Own all of ${GROUPS[sp.g].n} to start building.`;
      else if(sp.t==='prop'&&GIDX[sp.g].some(x=>s.own[x].m))hint='Pay off every mortgage in this neighbourhood before building.';
      else if(sp.t==='prop'&&o.h<5&&!canBuild(s,me,k)&&s.seats[me].cash>=GROUPS[sp.g].hc)hint='Build evenly: add to the other streets first.';
      else if(groupBuilt(s,k)&&!o.m)hint='Sell this neighbourhood’s buildings before mortgaging.';}
    body=`<div class="deed"><div class="top ${[INK.teal,INK.blue,INK.purple].includes(c)?'dark':''}"><div class="bg" style="--c:${c}"></div><div class="bg2" style="--c:${c}"></div><div class="grp">${sp.t==='prop'?GROUPS[sp.g].n:'Tram line'}</div><div class="dn">${esc(sp.n)}</div></div>
    <div class="body"><table>${rows.map((r,n)=>`<tr class="${n===cur?'cur':''}"><td>${r[0]}</td><td>${money(r[1])}</td></tr>`).join('')}</table>
    <p style="font-size:14px;color:var(--ink2);margin:12px 0 0;line-height:1.45">Price ${money(sp.p)}${sp.t==='prop'?` · each house ${money(GROUPS[sp.g].hc)}, 5th build is a tower`:''}<br>Mortgage value ${money(mortVal(k))} · pay off for ${money(unmCost(k))}</p>
    <div class="own">${o?`${tokSVG(s.seats[o.o].tok,20)} Owned by <b>${esc(nm(s,o.o))}</b>${o.m?' · <span class="chip pk">mortgaged</span>':''}${o.h?` · ${o.h===5?'a tower':o.h+' house'+(o.h>1?'s':'')}`:''}`:'<span style="color:var(--ink2)">For sale. Land here to buy it.</span>'}</div>
    ${acts?`<div class="acts">${acts}</div>`:''}${hint?`<p style="font-size:13px;color:var(--ink2);margin:10px 0 0">${hint}</p>`:''}</div></div>`;}
  else{const info={go:'Collect $200 every time you pass or land here.',jail:'Just visiting, unless you are doing time. Leave by rolling doubles, paying $50, or using a City Hall pass. After three misses you pay $50 and walk.',
      free:`Every fee, fine and levy is dropped here. Stop on it to scoop the lot. Right now: <b>${money(s.pot)}</b>.`,bust:'Go straight to the Cooler. Do not pass Payday, do not collect $200.',
      card:'Draw from the Gazette: windfalls, fines, block parties and detours.',tax:'Pay $100 into Lost & Found.'}[sp.t];
    const c={go:INK.yellow,jail:INK.aqua,free:INK.green,bust:INK.pink,card:INK.yellow,tax:INK.orange}[sp.t];
    body=`<div class="deed"><div class="top"><div class="bg" style="--c:${c}"></div><div class="bg2" style="--c:${c}"></div><div class="grp">Special space</div><div class="dn">${esc(sp.n)}</div></div><div class="body"><p style="margin:0;line-height:1.5;font-size:16px">${info}</p></div></div>`;}
  $('modal').innerHTML=`<div class="overlay" data-act="close-bg"><div class="modal" role="dialog"><button class="x" data-act="close" aria-label="Close">×</button>${body}</div></div>`;}
function openTrade(to){const s=stateOf(curRow());const me=mySeat(s);if(me<0||s.over)return;const others=s.seats.map((p,k)=>k).filter(k=>k!==me&&!s.seats[k].out);if(!others.length)return;
  if(to==null||!others.includes(to))to=others[0];S.modal={type:'trade',to};
  const list=(who,side)=>{const ks=BUYABLE.filter(k=>s.own[k]&&s.own[k].o===who);if(!ks.length)return '<div class="empty" style="font-size:14px">No properties.</div>';
    return ks.map(k=>{const dis=groupBuilt(s,k);const c=SP[k].t==='prop'?GROUPS[SP[k].g].c:TRAMC;return `<label class="${dis?'dis':''}" title="${dis?'Sell buildings first':''}"><input type="checkbox" data-side="${side}" value="${k}" ${dis?'disabled':''}><i style="--c:${c}"></i>${esc(SP[k].n)}${s.own[k].m?' <span class="chip">mortgaged</span>':''}</label>`;}).join('');};
  const T=s.seats[to],M=s.seats[me];
  $('modal').innerHTML=`<div class="overlay" data-act="close-bg"><div class="modal trade" role="dialog" style="max-width:640px"><button class="x" data-act="close" aria-label="Close">×</button>
  <h2><span class="riso" data-t="Make a deal">Make a deal</span></h2>
  <div style="display:flex;align-items:center;gap:10px;margin-top:12px">Trade with <select id="t-to">${others.map(k=>`<option value="${k}" ${k===to?'selected':''}>${esc(nm(s,k))}${s.seats[k].bot?' (bot)':''}</option>`).join('')}</select></div>
  <div class="tcols"><div class="tcol"><h4>You give</h4>${list(me,'give')}<div class="cash">Cash <input type="number" id="t-gc" min="0" max="${M.cash}" step="10" value="0"> <span style="color:var(--ink2)">of ${money(M.cash)}</span></div>
   ${M.jc?`<label><input type="checkbox" id="t-gj"> A City Hall pass</label>`:''}</div>
   <div class="tcol"><h4>${esc(T.name)} gives</h4>${list(to,'get')}<div class="cash">Cash <input type="number" id="t-tc" min="0" max="${T.cash}" step="10" value="0"> <span style="color:var(--ink2)">of ${money(T.cash)}</span></div>
   ${T.jc?`<label><input type="checkbox" id="t-tj"> A City Hall pass</label>`:''}</div></div>
  <div class="err" id="t-err"></div><div style="display:flex;gap:12px;margin-top:16px"><button class="btn pink" id="t-send" data-act="t-send">Send offer</button><button class="btn ghost" data-act="close">Cancel</button></div>
  <p style="font-size:13px;color:var(--ink2);margin:12px 0 0">Properties change hands as they are, mortgages included. ${T.bot?'Bots answer within a few seconds.':'They’ll get a notification and can accept any time.'}</p></div></div>`;}
async function sendTrade(){const s=stateOf(curRow());const me=mySeat(s),to=S.modal.to;const pick=side=>[...document.querySelectorAll(`input[data-side="${side}"]:checked`)].map(x=>+x.value);
  const t={from:me,to,give:{p:pick('give'),c:Math.max(0,Math.floor(+($('t-gc').value)||0)),j:$('t-gj')&&$('t-gj').checked?1:0},get:{p:pick('get'),c:Math.max(0,Math.floor(+($('t-tc').value)||0)),j:$('t-tj')&&$('t-tj').checked?1:0}};
  const err=tradeErr(s,{...t,id:0});if(err){$('t-err').textContent=err;return;}
  closeModal();await mutate(st=>{const e=tradeErr(st,{...t,id:0});if(e)return e;st.trades=st.trades.filter(x=>!(x.from===me&&x.to===to));st.tid=(st.tid||1);t.id=st.tid++;st.trades.push(t);
    log(st,`${nm(st,me)} offers ${nm(st,to)} a trade.`,me);});toast(`Offer sent to ${nm(s,to)}.`);}

/* ---------- actions ---------- */
function defaultSetup(){return{mode:'quick',seats:['hard','none','none']};}
async function createTable(st,title){const me=S.me;const seats=[{id:me.id,name:me.name,tok:0}];const used={easy:0,hard:0};
  st.seats.forEach(v=>{if(v==='none')return;const tok=seats.length;if(v==='open')seats.push({id:null,name:'Open seat',open:true,tok});
    else if(v==='easy'||v==='hard')seats.push({id:null,bot:v,name:BOTN[v][used[v]++],tok});else if(v.startsWith('inv:'))seats.push({id:null,invite:v.slice(4),name:nameOf(v.slice(4)),tok});});
  if(seats.length<2){toast('Add at least one opponent.');return;}
  const s={v:1,status:'lobby',mode:st.mode,host:me.id,seats,log:[],trades:[]};if(!seats.some(p=>!p.id&&!p.bot))startGame(s);
  try{const row=await zoink.add('Games',{Game:title||`${me.name.split(' ')[0]}’s table`,Mode:st.mode,Host:me.id,State:JSON.stringify(s),...cols(s)});openTable(row.id);}catch(e){toast(e.message||'Could not open the table.');}}
function openTable(id){S.gameId=id;S.builtFor=null;S.confirm=null;closeModal();const s=stateOf(curRow());S.confettiFor=s&&s.over?id:null;S.view=s&&s.status==='playing'?'game':'lobby';render();window.scrollTo(0,0);}
async function rematch(){const r=curRow(),s=stateOf(r);const me=mySeat(s);if(me<0)return;
  const seats=s.seats.filter((_,k)=>k!==me).sort((a,b)=>a.tok-b.tok).map(p=>p.bot?p.bot:p.id?'inv:'+p.id:'open');await createTable({mode:s.mode,seats},`${r.Game.replace(/ \(rematch.*\)$/,'')} (rematch)`);}
function act(a,el){const k=+el.dataset.k,id=el.dataset.id;const s=S.view==='game'?stateOf(curRow()):null;const me=s?mySeat(s):-1;if(a!=='bankrupt'&&a!=='resign')S.confirm=null;
  switch(a){
  case 'home':S.view='home';S.gameId=null;closeModal();render();window.scrollTo(0,0);break;
  case 'go':if(el.dataset.v==='setup')S.setup=defaultSetup();S.view=el.dataset.v;render();window.scrollTo(0,0);break;
  case 'mode':S.setup.mode=el.dataset.v;render();break;
  case 'create':createTable(S.setup);break;
  case 'quickbots':createTable({mode:'quick',seats:['hard','easy','none']});break;
  case 'open':openTable(id);break;
  case 'take':mutate(st=>{if(st.status!=='lobby')return 'The game has already started.';const p=st.seats[k];if(!p||p.id||p.bot)return 'That seat is taken.';if(st.seats.some(q=>q.id===S.me.id))return 'You already have a seat.';
    if(!p.open&&p.invite!==S.me.id)return 'That seat is reserved.';p.id=S.me.id;p.name=S.me.name;p.open=false;p.invite=null;});break;
  case 'leave':mutate(st=>{if(st.status!=='lobby')return false;const p=st.seats.find(q=>q.id===S.me.id);if(!p)return false;p.id=null;p.name='Open seat';p.open=true;});break;
  case 'start':case 'startbots':mutate(st=>{if(st.status!=='lobby'||st.host!==S.me.id)return false;const used={easy:st.seats.filter(p=>p.bot==='easy').length,hard:0};
    if(a==='startbots')st.seats.forEach(p=>{if(!p.id&&!p.bot){p.bot='easy';p.name=BOTN.easy[used.easy++%3];p.open=false;p.invite=null;}});
    if(st.seats.some(p=>!p.id&&!p.bot))return 'Some seats are still empty.';startGame(st);});break;
  case 'cancel':mutate(st=>{if(st.host!==S.me.id)return false;st.status='cancelled';}).then(()=>{S.view='home';render();});break;
  case 'space':openDeed(k);break;
  case 'close':closeModal();break;
  case 'roll':if(s&&s.turn===me&&s.phase==='roll')mutate(st=>{if(st.turn!==me||st.phase!=='roll'||st.over)return false;doRoll(st,me,d6(),d6());});break;
  case 'bail':mutate(st=>st.turn===me&&payBail(st,me)?undefined:'You can’t pay bail right now.');break;
  case 'usepass':mutate(st=>st.turn===me&&usePass(st,me)?undefined:false);break;
  case 'buy':case 'nobuy':mutate(st=>st.turn===me&&buy(st,me,a==='buy')?(a==='buy'&&SFX.coin(),undefined):'Not enough cash.');break;
  case 'paydebt':mutate(st=>st.turn===me&&payDebts(st,me)?undefined:'Still short. Raise more cash first.');break;
  case 'bankrupt':if(S.confirm!=='bk'){S.confirm='bk';render();break;}S.confirm=null;mutate(st=>{if(st.turn!==me||st.phase!=='debt')return false;bankrupt(st,me);});break;
  case 'resign':if(S.confirm!=='rs'){S.confirm='rs';render();break;}S.confirm=null;mutate(st=>{if(st.over||st.seats[me].out)return false;bankrupt(st,me,true);});break;
  case 'end':mutate(st=>{if(st.turn!==me||st.phase!=='end')return false;endTurn(st);});break;
  case 'd-build':mutate(st=>st.turn===me&&build(st,me,k)?undefined:'You can’t build there right now.');break;
  case 'd-sell':mutate(st=>st.turn===me&&sell(st,me,k)?undefined:'Sell evenly across the set.');break;
  case 'd-mort':mutate(st=>st.turn===me&&mortgage(st,me,k)?undefined:'You can’t mortgage that right now.');break;
  case 'd-unmort':mutate(st=>st.turn===me&&unmortgage(st,me,k)?undefined:'Not enough cash to pay it off.');break;
  case 'trade':openTrade();break;
  case 't-send':sendTrade();break;
  case 't-accept':mutate(st=>{const t=st.trades.find(x=>x.id===+id);if(!t||t.to!==me)return 'That offer is gone.';const e=tradeErr(st,t);if(e){st.trades=st.trades.filter(x=>x!==t);log(st,`A trade fell through: ${e}`,me);return;}
    applyTrade(st,t);log(st,`${nm(st,me)} accepts ${nm(st,t.from)}’s trade.`,me);});break;
  case 't-decline':case 't-cancel':mutate(st=>{const t=st.trades.find(x=>x.id===+id);if(!t)return false;st.trades=st.trades.filter(x=>x!==t);log(st,a==='t-decline'?`${nm(st,me)} declines ${nm(st,t.from)}’s trade.`:`${nm(st,me)} withdraws an offer.`,me);});break;
  case 'rematch':rematch();break;
  case 'sound':S.sound=!S.sound;render();break;}}
document.addEventListener('click',e=>{const el=e.target.closest('[data-act]');if(!el)return;const a=el.dataset.act;
  if(a==='close-bg'){if(e.target===el)closeModal();return;}act(a,el);});
document.addEventListener('change',e=>{if(e.target.dataset.seat!=null){S.setup.seats[+e.target.dataset.seat]=e.target.value;}if(e.target.id==='t-to')openTrade(+e.target.value);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.modal){closeModal();return;}if(/input|select|textarea/i.test(e.target.tagName)||S.modal||S.view!=='game')return;
  const b=e.key==='r'||e.key==='R'?$('btn-roll'):e.key==='e'||e.key==='E'?$('btn-end'):null;if(b&&!b.disabled)b.click();
  if(e.key==='Enter'&&e.target.classList.contains('sp'))e.target.click();});
window.addEventListener('resize',()=>{if(S.view==='game'&&S.cur)placeTokens(S.cur);});

function onRows(rows){S.rows=rows||[];S.loaded=true;
  if(S.view==='lobby'){const s=stateOf(curRow());if(s&&s.status==='playing'){S.view='game';}}
  if(S.view==='setup')return;render();}
(async()=>{render();try{S.me=await zoink.me();S.people=await zoink.people();}catch(e){toast('Could not reach Zoink.');}render();
  try{zoink.subscribe('Games',{sort:'-created',limit:150},({rows})=>onRows(rows));}catch(e){S.loaded=true;render();}})();
