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
