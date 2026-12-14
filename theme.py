import re,sys
src=open('index.v1.html').read()
css_start=src.index('<style>')+7; css_end=src.index('</style>')
css=src[css_start:css_end]; rest_head=src[:css_start]; rest=src[css_end:]
# --- CSS ---
old_root=css[:css.index('*{box-sizing')]
new_root=""":root{--paper:#ebe4d5;--card:#f5efe2;--sheet:#fbf7ee;--ink:#2b2a33;--inkrgb:43,42,51;--ink2:rgba(43,42,51,.64);--onc:#1d1c23;--onb:#f8f3e8;
  --pink:#d4418a;--blue:#1d629f;--yellow:#eec23d;--green:#2e875a;--orange:#d66434;--purple:#6a5296;--teal:#1a7277;--aqua:#4f9fb9;--tram:#a39eb1;
  --hl:rgba(238,194,61,.42);--hlsoft:rgba(238,194,61,.24);--veil:rgba(235,228,213,.8);--err:#b3123f;--win:#fbf7ee;--blend:multiply;--grain:.32;--glow:.22;
  --fd:'Bricolage Grotesque',system-ui,sans-serif;--fm:'DM Mono',ui-monospace,monospace;color-scheme:light}
:root[data-theme=dark]{--paper:#16151b;--card:#201f26;--sheet:#29272f;--ink:#e9e3d4;--inkrgb:233,227,212;--ink2:rgba(233,227,212,.6);--onb:#f5efe2;
  --pink:#c4457f;--blue:#3a77b1;--yellow:#cfa93c;--green:#3b9466;--orange:#c86a3c;--purple:#8a72b5;--teal:#2c8b90;--aqua:#4d9ab2;--tram:#77728a;
  --hl:rgba(207,169,60,.2);--hlsoft:rgba(207,169,60,.12);--veil:rgba(14,13,18,.78);--err:#ff8aa6;--win:#efcf7a;--blend:screen;--grain:.55;--glow:.5;color-scheme:dark}
:root[data-theme=dark] [style*="multiply"]{mix-blend-mode:screen!important}
"""
css=new_root+css[len(old_root):]
rep=[('rgba(43,42,51,','rgba(var(--inkrgb),'),('mix-blend-mode:multiply','mix-blend-mode:var(--blend)'),
 ('#fffbef','var(--sheet)'),('#fffaf0','var(--sheet)'),
 ('rgba(255,232,0,.9)','var(--hl)'),('rgba(255,232,0,.55)','var(--hl)'),('rgba(255,232,0,.5)','var(--hl)'),('rgba(255,232,0,.45)','var(--hl)'),('rgba(255,232,0,.28)','var(--hlsoft)'),
 ('rgba(243,237,224,.78)','var(--veil)'),('#c4003b','var(--err)'),
 ('box-shadow:5px 5px 0 rgba(0,120,191,.85)','box-shadow:5px 5px 0 var(--blue)'),('box-shadow:5px 5px 0 rgba(255,72,176,.9)','box-shadow:5px 5px 0 var(--pink)'),
 ('rgba(255,72,176,.09)','color-mix(in srgb,var(--pink) 9%,transparent)'),('rgba(0,120,191,.09)','color-mix(in srgb,var(--blue) 9%,transparent)'),
 ('z-index:200;opacity:.5;','z-index:200;opacity:var(--grain);'),('z-index:199;opacity:.35;','z-index:199;opacity:var(--glow);'),
 ('background:var(--blue);color:var(--card);','background:var(--blue);color:var(--onb);'),
 ('.btn.pink{background:var(--pink);color:var(--ink);','.btn.pink{background:var(--pink);color:var(--onc);'),
 ('.btn.yellow{background:var(--yellow);color:var(--ink);','.btn.yellow{background:var(--yellow);color:var(--onc);'),
 ('.chip.hot{background:var(--yellow)}','.chip.hot{background:var(--yellow);color:var(--onc);border-color:var(--onc)}'),
 ('.chip.pk{background:var(--pink)}','.chip.pk{background:var(--pink);color:var(--onc);border-color:var(--onc)}'),
 ('.mode.on{background:var(--yellow);','.mode.on{background:var(--yellow);color:var(--onc);'),
 ('.deed .top.dark{color:var(--card)}','.deed .top{color:var(--onc)}.deed .top.dark{color:var(--onb)}'),
 ('background:var(--yellow);border:1.5px solid var(--ink);padding:10px 16px;font-weight:700;','background:var(--yellow);color:var(--onc);border:1.5px solid var(--onc);padding:10px 16px;font-weight:700;'),
 ('background-image:radial-gradient(circle,rgba(255,255,255,.35) 0 30%','background-image:radial-gradient(circle,rgba(255,255,255,.28) 0 30%'),
]
for a,b in rep:
  n=css.count(a)
  if not n: sys.exit('css miss: '+a)
  css=css.replace(a,b)
# the [style*=multiply] override must survive replacement
css=css.replace('[style*="mix-blend-mode:var(--blend)"]','[style*="multiply"]')
css+="""body{transition:background-color .25s,color .25s}
.mode .md{color:inherit;opacity:.72}
.theme{display:inline-flex;align-items:center;gap:7px}
.theme svg{width:15px;height:15px;display:block}
.mode.on .md{opacity:.8}
.sp.mort::before{background:repeating-linear-gradient(-45deg,rgba(var(--inkrgb),.16) 0 2px,transparent 2px 7px)}
:root[data-theme=dark] .board{box-shadow:8px 8px 0 color-mix(in srgb,var(--pink) 80%,transparent)}
:root[data-theme=dark] .die i{background:var(--ink)}
"""
# --- JS ---
js=rest
jrep=[("const INK={pink:'#ff48b0',blue:'#0078bf',yellow:'#ffe800',green:'#00a95c',orange:'#ff6c2f',purple:'#765ba7',teal:'#00838a',aqua:'#5ec8e5',ink:'#2b2a33'};",
 "const INK={pink:'var(--pink)',blue:'var(--blue)',yellow:'var(--yellow)',green:'var(--green)',orange:'var(--orange)',purple:'var(--purple)',teal:'var(--teal)',aqua:'var(--aqua)',ink:'var(--ink)'};"),
 ("const TRAMC='#a7a3b5';","const TRAMC='var(--tram)';"),
 ('fill="#fffbef"','fill="var(--sheet)"'),
 ('const S={view:','const S={theme:getTheme(),view:'),
 ("""<div class="navs">
  <button class="btn sm ghost" data-act="go" data-v="rules">""","""<div class="navs">${themeBtn()}
  <button class="btn sm ghost" data-act="go" data-v="rules">"""),
 ("""<button class="btn sm ghost" data-act="sound">${S.sound?'Sound on':'Sound off'}</button></div>`:''}</div>""",
  """<button class="btn sm ghost" data-act="sound">${S.sound?'Sound on':'Sound off'}</button></div>`:''}<div style="display:flex;justify-content:flex-end;margin-top:12px">${themeBtn()}</div></div>"""),
 ("  case 'sound':S.sound=!S.sound;render();break;}}","  case 'sound':S.sound=!S.sound;render();break;\n  case 'theme':setTheme(S.theme==='dark'?'light':'dark');render();break;}}"),
]
for a,b in jrep:
  n=js.count(a)
  if not n: sys.exit('js miss: '+a[:60])
  js=js.replace(a,b)
# skyline windows -> lit windows in dark
js=js.replace('<pattern id="win" width="12" height="14" patternUnits="userSpaceOnUse"><rect x="3" y="3" width="5" height="6" fill="var(--sheet)"/>','<pattern id="win" width="12" height="14" patternUnits="userSpaceOnUse"><rect x="3" y="3" width="5" height="6" fill="var(--win)"/>')
helpers="""
/* ==== THEME ==== */
function getTheme(){let t=null;try{t=localStorage.getItem('payup-theme');}catch(e){}
  if(t!=='dark'&&t!=='light')t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';return t;}
function applyTheme(t){document.documentElement.dataset.theme=t;}
function setTheme(t){S.theme=t;applyTheme(t);try{localStorage.setItem('payup-theme',t);}catch(e){}}
const MOON='<svg viewBox="0 0 24 24"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="currentColor"/></svg>';
const SUN='<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.6" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
function themeBtn(){const d=S.theme==='dark';return `<button class="btn sm ghost theme" data-act="theme" aria-label="Switch to ${d?'light':'dark'} mode">${d?SUN:MOON}${d?'Light':'Dark'}</button>`;}
"""
js=js.replace('/* ==== UI ==== */',helpers+'/* ==== UI ==== */',1)
js=js.replace("(async()=>{render();","(async()=>{applyTheme(S.theme);render();",1)
out=rest_head+css+js
# apply theme before first paint
out=out.replace('<body>','<body>\n<script>try{var t=localStorage.getItem("payup-theme");if(t!=="dark"&&t!=="light")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t;}catch(e){}</script>',1)
open('index.html','w').write(out)
print(len(out))
