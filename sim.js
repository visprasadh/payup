const fs=require('fs');eval(fs.readFileSync('engine.js','utf8')+`
let firstBuild=[];let stats={games:0,rounds:0,steps:0,maxSteps:0,timeouts:0,modes:{}};
for(let g=0;g<600;g++){
 const mode=['classic','quick','blitz'][g%3];
 const n=2+g%3;const s={status:'lobby',mode,seats:Array.from({length:n},(_,k)=>({id:null,name:'B'+k,bot:k%2?'easy':'hard',tok:k}))};
 startGame(s);let steps=0;
 while(!s.over&&steps<20000){
   // random trade proposals
   if(Math.random()<.02){const a=Math.floor(Math.random()*n),b=(a+1)%n;if(!s.seats[a].out&&!s.seats[b].out){
     const mine=Object.keys(s.own).map(Number).filter(k=>s.own[k].o===a&&!groupBuilt(s,k));const theirs=Object.keys(s.own).map(Number).filter(k=>s.own[k].o===b&&!groupBuilt(s,k));
     const t={id:s.tid++,from:a,to:b,give:{p:mine.slice(0,1),c:Math.min(50,Math.max(0,s.seats[a].cash)),j:0},get:{p:theirs.slice(0,1),c:0,j:0}};
     if(!tradeErr(s,t)){s.trades.push(t);botTrade(s,t);}}}
   for(const t of s.trades.slice())if(s.seats[t.to].bot)botTrade(s,t);
   botAct(s);steps++;
   // invariants
   for(const p of s.seats){if(p.cash<0)throw new Error('neg cash '+JSON.stringify(p)+' phase '+s.phase);if(p.pos<0||p.pos>=NS)throw new Error('pos');}
   for(const k in s.own){const o=s.own[k];if(s.seats[o.o].out)throw new Error('owner out');if(o.h<0||o.h>5)throw new Error('h');if(o.h&&o.m)throw new Error('h+m');}
   if(!['roll','buy','debt','end','over'].includes(s.phase))throw new Error('phase '+s.phase);
   if(s.seats[s.turn].out&&!s.over)throw new Error('turn on out');
 }
 if(!s.over)stats.timeouts++;stats.games++;stats.rounds+=s.round;stats.steps+=steps;stats.maxSteps=Math.max(stats.maxSteps,steps);
 const m=stats.modes[mode]=stats.modes[mode]||{n:0,r:0,json:0};m.n++;m.r+=s.round;m.json=Math.max(m.json,JSON.stringify(s).length);
}
for(const k in stats.modes){stats.modes[k].r=(stats.modes[k].r/stats.modes[k].n).toFixed(1)}
console.log(JSON.stringify(stats));`);
