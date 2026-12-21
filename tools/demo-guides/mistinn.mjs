// 雾隐客栈 — 国风悬疑经营 · 宣纸手抄本系列（3 张）
// Palette: rice paper cream, ink black-green, cinnabar vermilion, pine green, ochre;
// ZCOOL XiaoWei titles, YaHei body, Space Grotesk numerals. All art CSS/SVG.

const C = {
  ink: '#202A25', ink2: '#43514A', muted: '#716C5C', red: '#C0442D', redD: '#9E3322', redS: '#E87358',
  pine: '#3F6E62', pineD: '#2F574D', ochre: '#A9854A', paper: '#F2EAD8', paperL: '#FBF6EA',
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ───────────────────────── shared Mistinn chrome ───────────────────────── */

const MI_CSS = `
.page.mi{
  --paper:#F2EAD8; --paper-l:#FBF6EA; --paper-d:#E8DDC6; --ink:${C.ink}; --ink2:${C.ink2}; --muted:${C.muted};
  --red:${C.red}; --red-d:${C.redD}; --red-s:${C.redS}; --pine:${C.pine}; --pine-d:${C.pineD}; --ochre:${C.ochre};
  --line:rgba(31,42,37,.25); --line-s:rgba(31,42,37,.13);
  --grotesk:'Space Grotesk','Microsoft YaHei',sans-serif; --display:'ZCOOL XiaoWei','Microsoft YaHei',serif; --body:'Microsoft YaHei',sans-serif;
  position:relative;width:900px;height:1200px;overflow:hidden;padding:30px 44px 26px;display:flex;flex-direction:column;color:var(--ink);font-family:var(--body);line-height:1.5;
  background:
    radial-gradient(120% 90% at 48% 34%, rgba(255,250,238,.66), transparent 70%),
    linear-gradient(160deg,#F5EEDE 0%,#F0E6D2 52%,#EADFC8 100%);
  box-shadow:inset 0 0 100px rgba(120,88,44,.16);
}
.page.mi > *{position:relative;z-index:1;}
.page.mi > .mi-wash{position:absolute;inset:0;z-index:0;pointer-events:none;}
.page.mi::before{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.22;mix-blend-mode:multiply;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='260'%3E%3Cfilter id='p'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='matrix' values='0 0 0 0 .36  0 0 0 0 .29  0 0 0 0 .18  0 0 0 .5 0'/%3E%3C/filter%3E%3Crect width='260' height='260' filter='url(%23p)'/%3E%3C/svg%3E");}
.page.mi::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;
  background-image:radial-gradient(140% 130% at 50% 48%, transparent 58%, rgba(118,86,42,.16) 100%);}
.mi-head{flex:none;display:flex;align-items:center;justify-content:space-between;height:46px;padding-bottom:9px;border-bottom:1.6px solid var(--ink);position:relative;margin-bottom:5px;}
.mi-head::after{content:"";position:absolute;left:0;right:0;bottom:-5px;height:1px;background:rgba(31,42,37,.38);}
.mi-brand{display:flex;align-items:center;gap:10px;white-space:nowrap;}
.mi-seal{width:36px;height:36px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:var(--red);color:#FBF3E2;font-family:var(--display);font-size:25px;line-height:1;padding-top:3px;border-radius:3px;transform:rotate(-2deg);box-shadow:inset 0 0 0 2px var(--red), inset 0 0 0 3.2px rgba(251,243,226,.55);}
.mi-brand .cn{font-family:var(--display);font-size:29px;line-height:1;letter-spacing:3px;color:var(--ink);}
.mi-brand .vr{width:1px;height:18px;background:rgba(31,42,37,.4);margin:0 3px;}
.mi-brand .en{font:600 16px/1 var(--grotesk);letter-spacing:2.8px;color:var(--ink2);transform:translateY(1px);}
.mi-hr{display:flex;align-items:center;gap:8px;font-size:18px;line-height:1;color:var(--ink2);white-space:nowrap;}
.mi-hr .hand{font-family:var(--display);font-size:20px;letter-spacing:1.8px;color:var(--ink);}
.mi-hr .dot{color:var(--red);font-weight:700;}
.mi-hr .vol{letter-spacing:1.2px;color:var(--ink2);}
.mi-foot{flex:none;margin-top:auto;padding-top:9px;border-top:1px solid rgba(31,42,37,.38);display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:16px;line-height:1.2;color:#6E6756;letter-spacing:.3px;white-space:nowrap;}
.mi-foot .mid{font-family:var(--display);font-size:18px;letter-spacing:2px;color:var(--ink2);line-height:1;}
.mi-foot .idx{font-weight:700;letter-spacing:1.2px;color:var(--ink2);}
.mi-kicker{display:flex;align-items:center;gap:10px;white-space:nowrap;font-size:18px;line-height:1;letter-spacing:2.2px;color:var(--ink2);}
.mi-kicker .kbar{width:4px;height:17px;background:var(--red);display:inline-block;flex:none;}
.mi-kicker .cn{color:var(--red);font-weight:700;letter-spacing:2.4px;}
.mi-kicker .en{font:600 16px/1 var(--grotesk);letter-spacing:2.2px;color:#7A7463;}
.mi-kicker .rule{flex:1;height:1px;background:linear-gradient(90deg,rgba(31,42,37,.42),rgba(31,42,37,.06));}
.mi-h1{font-family:var(--display);font-weight:400;font-size:76px;line-height:1.12;letter-spacing:2px;color:var(--ink);white-space:nowrap;display:block;margin-top:8px;}
.mi-h1 em{font-style:normal;color:var(--red);}
.mi-h1 .sep{display:inline-block;width:1px;height:52px;background:rgba(31,42,37,.36);margin:0 20px;transform:translateY(-7px);}
.mi-dek{font-size:21px;line-height:1.55;color:var(--ink2);letter-spacing:.2px;margin-top:5px;}
.mi-panel{position:relative;border:1px solid rgba(31,42,37,.36);border-radius:4px;background:rgba(252,247,235,.76);box-shadow:0 8px 22px rgba(92,70,38,.12), inset 0 0 0 3px rgba(252,247,235,.55);}
.mi-note{font-size:16px;color:#776F5E;letter-spacing:.2px;}
.mi-side{flex:none;display:flex;align-items:center;gap:10px;padding-bottom:4px;}
.mi-side .txt{text-align:right;line-height:1.35;white-space:nowrap;}
.mi-side .txt b{display:block;font-family:var(--display);font-weight:400;font-size:22px;letter-spacing:1.4px;color:var(--pine-d);}
.mi-side .txt span{display:block;font-size:16px;color:#7C7462;letter-spacing:.4px;margin-top:2px;}
.mi-side .seal{width:56px;height:56px;flex:none;display:grid;grid-template-columns:1fr 1fr;place-items:center;background:var(--red);color:#FBF3E2;border-radius:3px;font-family:var(--display);font-size:23px;line-height:1;padding:5px 3px 3px;transform:rotate(3deg);box-shadow:inset 0 0 0 2px var(--red), inset 0 0 0 3px rgba(251,243,226,.55), 0 3px 6px rgba(130,42,26,.22);}
.mi-side .seal span{display:block;width:24px;text-align:center;}
`;

function wash(seed = 1) {
  return `<svg class="mi-wash" viewBox="0 0 900 1200" preserveAspectRatio="none" aria-hidden="true">
  <circle cx="742" cy="158" r="104" fill="#D5674A" opacity=".055"/>
  <circle cx="742" cy="158" r="72" fill="none" stroke="#C0442D" stroke-opacity=".10" stroke-width="1.4"/>
  <path d="M0 1098 C80 1052 142 1074 222 1024 C292 980 354 1034 424 1016 C512 994 558 1072 652 1050 C746 1028 828 1084 900 1058 V1200 H0 Z" fill="#31413A" opacity=".055"/>
  <path d="M0 1132 C112 1088 192 1136 302 1088 C392 1048 454 1104 560 1118 C660 1132 760 1094 900 1126 V1200 H0 Z" fill="#31413A" opacity=".07"/>
  <path d="M616 1094 C642 1064 672 1066 692 1084 C712 1062 742 1064 770 1096" fill="none" stroke="#31413A" stroke-opacity=".13" stroke-width="2.4" stroke-linecap="round"/>
  <g fill="#31413A" opacity=".1"><path d="M86 1030 q8 -34 3 -62 q13 26 7 60 Z"/><path d="M96 1028 q17 -28 31 -40 q-10 24 -25 44 Z"/><path d="M80 1028 q-18 -22 -32 -27 q14 18 27 32 Z"/></g>
</svg>`;
}

/** Standard Mistinn page shell: seal header, rice-paper wash, hand-copied footer. */
function miPage({ idx, vol, body, extraCss = '' }) {
  const cnNum = { 1: '壹', 2: '贰', 3: '叁' }[Number(idx)];
  return `<div class="page mi" id="page">
  ${wash(Number(idx))}
  <header class="mi-head">
    <div class="mi-brand"><span class="mi-seal">隐</span><span class="cn">雾隐客栈</span><span class="vr"></span><span class="en">MISTBOUND INN</span></div>
    <div class="mi-hr"><span class="hand">掌柜手记</span><span class="dot">·</span><span class="vol">${vol}</span></div>
  </header>
  ${body}
  <footer class="mi-foot"><span>拾略 · 示例攻略图 / SAMPLE</span><span class="mid">雾隐客栈 · 玩家手抄本</span><span class="idx">${cnNum} / 叁</span></footer>
</div>`;
}

/* ═══════════════════════════════════════════════════════════════════════
   01 · 全结局路线图
   ═══════════════════════════════════════════════════════════════════════ */

const M1_CSS = `
.m1-title{flex:none;margin-top:14px;}
.m1-hrow{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;}
.m1-hrow .mi-h1{margin-top:8px;}
.m1-hstamp{flex:none;display:flex;align-items:center;gap:10px;padding-bottom:3px;}
.m1-hstamp .txt{text-align:right;line-height:1.35;white-space:nowrap;}
.m1-hstamp .txt b{display:block;font-family:var(--display);font-weight:400;font-size:22px;letter-spacing:1.4px;color:var(--pine-d);}
.m1-hstamp .txt span{display:block;font-size:16px;color:#7C7462;letter-spacing:.4px;margin-top:2px;}
.m1-hstamp .seal{width:56px;height:56px;flex:none;display:grid;grid-template-columns:1fr 1fr;place-items:center;background:var(--red);color:#FBF3E2;border-radius:3px;font-family:var(--display);font-size:23px;line-height:1;padding:5px 3px 3px;transform:rotate(3deg);box-shadow:inset 0 0 0 2px var(--red), inset 0 0 0 3px rgba(251,243,226,.55), 0 3px 6px rgba(130,42,26,.22);}
.m1-hstamp .seal span{display:block;width:24px;text-align:center;}

.m1-panel{flex:none;margin-top:14px;padding:10px 0 8px;}
.m1-panel::before{content:"";position:absolute;top:-9px;left:46px;width:82px;height:21px;background:rgba(198,176,124,.62);transform:rotate(-2.6deg);box-shadow:0 1px 2px rgba(60,42,20,.14);z-index:3;border-left:1px dashed rgba(255,250,235,.5);border-right:1px dashed rgba(255,250,235,.5);}
.m1-panel::after{content:"";position:absolute;bottom:-8px;right:58px;width:74px;height:20px;background:rgba(198,176,124,.55);transform:rotate(-3.4deg);box-shadow:0 1px 2px rgba(60,42,20,.12);z-index:3;border-left:1px dashed rgba(255,250,235,.5);border-right:1px dashed rgba(255,250,235,.5);}
.m1-graph{position:relative;width:810px;height:496px;}
.m1-graph svg.wires{position:absolute;left:0;top:0;width:810px;height:496px;z-index:0;pointer-events:none;overflow:hidden;}
.m1-act{position:absolute;top:2px;width:248px;text-align:center;z-index:1;}
.m1-act .at{font-family:var(--display);font-size:22px;line-height:1.3;letter-spacing:1.4px;color:var(--ink);white-space:nowrap;}
.m1-act .at b{font-weight:400;color:var(--red);margin-right:5px;font-size:23px;}
.m1-act .ad{font:600 16px/1.2 var(--grotesk);letter-spacing:2px;color:#8A8069;margin-top:4px;white-space:nowrap;}
.m1-act::after{content:"";display:block;width:120px;height:1px;background:rgba(31,42,37,.3);margin:7px auto 0;}
.m1-node{position:absolute;z-index:2;border-radius:5px;padding:8px 10px;background:#FCF7EC;border:1px solid rgba(31,42,37,.3);box-shadow:0 2px 0 rgba(31,42,37,.07);color:var(--ink);display:flex;flex-direction:column;justify-content:center;overflow:visible;}
.m1-node .nt{display:flex;align-items:center;gap:6px;white-space:nowrap;height:26px;margin-bottom:2px;}
.m1-node .ntt{font-size:20px;font-weight:700;letter-spacing:.2px;color:var(--ink);line-height:1.2;}
.m1-node .kind{font-size:16px;line-height:1;padding:4px 5px 3px;border-radius:2px;font-weight:700;white-space:nowrap;}
.kind.pine{background:rgba(63,110,98,.14);color:#2D594E;}
.kind.ink{background:rgba(31,42,37,.1);color:#3A4640;}
.m1-node .ne{display:flex;align-items:baseline;gap:5px;font-size:17px;line-height:1.4;color:var(--ink2);white-space:nowrap;}
.m1-node .ne b{font:700 17px/1.4 var(--grotesk),var(--body);letter-spacing:.1px;}
.m1-node .ne .up{color:#2C6A53;}
.m1-node .ne .down{color:#B23F28;}
.m1-node .ne .gold{color:#8A682F;}
.m1-node .nl{font-size:17px;line-height:1.38;color:#3D4B44;white-space:nowrap;letter-spacing:.05px;}
.m1-node .nl.gain{color:#2D594E;font-weight:700;}
.m1-node .miss{display:flex;align-items:center;gap:5px;font-size:16px;line-height:1.2;color:#A93722;margin-top:4px;white-space:nowrap;letter-spacing:.1px;}
.m1-node .miss i, .miss-i{flex:none;width:20px;height:20px;border-radius:50%;background:var(--red);color:#FBF3E2;font:700 16px/1 var(--grotesk);display:inline-flex;align-items:center;justify-content:center;font-style:normal;padding-bottom:1px;}
.m1-node.start{background:#26332D;border-color:#26332D;color:#F8F1E3;padding:6px 10px;box-shadow:0 3px 8px rgba(31,42,37,.22);}
.m1-node.start .st-top{display:flex;align-items:baseline;gap:6px;white-space:nowrap;font-size:19px;font-weight:700;letter-spacing:.4px;line-height:1.3;}
.m1-node.start .st-top b{font-family:var(--display);font-weight:400;color:#FFB49B;font-size:21px;letter-spacing:1.6px;}
.m1-node.start .st-sub{font-size:16px;color:#D6D0C0;line-height:1.4;margin-top:1px;white-space:nowrap;letter-spacing:.1px;}
.m1-node.a{border-left:3px solid var(--pine);}
.m1-node.a1{border-left:3px solid var(--pine);}
.m1-node.a2{border-left:3px dashed #8C7D60;background:#F7F0E1;}
.m1-node.b{border-left:3px solid #55635B;background:#F7F0E1;}
.m1-node.b1{border-left:3px solid #3A4640;background:#EFE7D5;}
.m1-node.b2{border-left:3px solid var(--ochre);background:#FAF4E6;}
.m1-node.e1{border:1.5px solid var(--red);background:#FDF4E8;box-shadow:0 0 0 3px rgba(192,68,45,.1), 0 4px 10px rgba(160,50,30,.14);padding:8px 10px;}
.m1-node.e2{border-left:3px solid var(--pine);background:#FAF6E9;}
.m1-node.e3{border-left:3px solid #9C8A66;background:#F6EFDF;}
.m1-node.e4{border-left:3px solid #37443D;background:#ECE4D2;}
.m1-node .etrow{display:flex;align-items:center;gap:7px;white-space:nowrap;height:30px;margin-bottom:2px;}
.m1-node .etag{flex:none;font-size:16px;line-height:1;font-weight:700;letter-spacing:.4px;padding:4px 5px 3px;border-radius:2px;border:1px solid;white-space:nowrap;}
.etag.t1{background:var(--red);color:#FBF3E2;border-color:var(--red);}
.etag.t2{color:#2D594E;border-color:rgba(63,110,98,.55);background:rgba(63,110,98,.07);}
.etag.t3{color:#75654A;border-color:rgba(140,123,92,.55);background:rgba(140,123,92,.07);}
.etag.t4{color:#F4EEDF;background:#37443D;border-color:#37443D;}
.m1-node .ename{font-family:var(--display);font-size:25px;line-height:1.2;letter-spacing:1.8px;color:var(--ink);white-space:nowrap;}
.m1-node.e1 .ename{color:#A73521;}
.m1-node .econ{font-size:16px;line-height:1.5;color:#3C4943;white-space:nowrap;letter-spacing:-.1px;}
.m1-node.memo{background:transparent;border:1px dashed rgba(63,110,98,.55);box-shadow:none;padding:8px 10px;border-radius:4px;}
.m1-node.memo .mt{display:flex;align-items:center;gap:6px;font-family:var(--display);font-size:20px;letter-spacing:1.6px;color:var(--pine-d);line-height:1.3;margin-bottom:3px;white-space:nowrap;}
.m1-node.memo .mt i{display:inline-block;width:9px;height:9px;background:var(--red);transform:rotate(45deg);flex:none;}
.m1-node.memo .ml{font-size:16px;line-height:1.55;color:#4A564E;white-space:nowrap;letter-spacing:.05px;}
.m1-node.memo .ml b{font-family:var(--grotesk);font-weight:700;color:var(--ink);}

.m1-truth{flex:none;margin-top:12px;display:flex;align-items:center;gap:12px;padding:9px 14px 9px 12px;border:1px solid rgba(192,68,45,.5);border-left:4px solid var(--red);border-radius:4px;background:linear-gradient(90deg,rgba(253,244,232,.95),rgba(251,244,232,.72));white-space:nowrap;}
.m1-truth .tl{display:flex;align-items:center;gap:8px;flex:none;padding-right:13px;border-right:1px solid rgba(192,68,45,.3);}
.m1-truth .tseal{width:28px;height:28px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:var(--red);color:#FBF3E2;border-radius:2px;font-family:var(--display);font-size:20px;line-height:1;padding-top:2px;}
.m1-truth .tl b{font-size:20px;font-weight:700;letter-spacing:.8px;color:var(--red-d);}
.m1-truth .ti{display:flex;align-items:center;gap:8px;font-size:19px;color:#3E4A44;white-space:nowrap;}
.m1-truth .ti em{font:700 20px/1 var(--grotesk);font-style:normal;color:var(--red-d);letter-spacing:.2px;}
.m1-truth .ti i{font-style:normal;color:var(--red);font-weight:700;font-family:var(--grotesk);margin:0 1px;}
.m1-truth .ti .cir{font-family:var(--grotesk);font-weight:700;color:var(--red);letter-spacing:1px;font-size:18px;}

.m1-miss{flex:none;margin-top:12px;padding:10px 14px 7px;border:1px solid rgba(31,42,37,.3);border-radius:4px;background:rgba(252,247,235,.74);box-shadow:0 6px 16px rgba(92,70,38,.09);}
.m1-miss .mh{display:flex;align-items:center;gap:8px;white-space:nowrap;padding-bottom:7px;border-bottom:1px solid rgba(31,42,37,.18);}
.m1-miss .ms{display:inline-flex;align-items:center;justify-content:center;background:var(--red);color:#FBF3E2;font-family:var(--display);font-size:18px;line-height:1;padding:3px 7px 4px;border-radius:2px;letter-spacing:1.5px;}
.m1-miss .mh b{font-size:22px;font-weight:700;letter-spacing:.6px;color:var(--ink);}
.m1-miss .msub{font-size:17px;color:#7A7260;letter-spacing:.2px;margin-left:2px;}
.m1-miss .mh-r{margin-left:auto;font:700 16px/1 var(--grotesk);letter-spacing:1.8px;color:var(--red);}
.m1-miss .mrow{display:grid;grid-template-columns:32px 196px 206px 1fr;align-items:start;column-gap:8px;padding:7px 0;border-bottom:1px dashed rgba(31,42,37,.24);}
.m1-miss .mrow:last-child{border-bottom:0;padding-bottom:4px;}
.m1-miss .mno{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;background:var(--red);color:#FBF3E2;border-radius:3px;font:700 16px/1 var(--grotesk);letter-spacing:.4px;margin-top:0px;}
.m1-miss .mwhen{font-size:18px;line-height:1.45;color:#5D574A;white-space:nowrap;letter-spacing:.1px;padding-top:1px;}
.m1-miss .mchoice{font-size:18px;line-height:1.45;color:var(--ink);font-weight:700;white-space:nowrap;letter-spacing:.1px;padding-top:1px;}
.m1-miss .meffect{font-size:18px;line-height:1.45;color:#3D4A44;letter-spacing:.1px;}
.m1-miss .meffect b{color:var(--red-d);font-weight:700;}
`;

const M1_NODES = [
  {
    cls: 'start', x: 31, y: 52, w: 198, h: 54,
    html: `<div class="st-top"><b>序章</b><span>雾夜投宿</span></div><div class="st-sub">初始 声望 50 · 银两 120</div>`,
  },
  {
    cls: 'a', x: 31, y: 124, w: 198, h: 98,
    html: `<div class="nt"><span class="ntt">添灯迎客</span><span class="kind pine">待客线</span></div><div class="ne"><span>声望</span><b class="up">+18 → 68</b></div><div class="miss"><i>①</i><span>第 2 日亥时 · 添灯</span></div>`,
  },
  {
    cls: 'b', x: 31, y: 240, w: 198, h: 92,
    html: `<div class="nt"><span class="ntt">减菜涨价</span><span class="kind ink">敛财线</span></div><div class="ne"><span>声望</span><b class="down">−15 → 35</b></div><div class="ne"><span>银两</span><b class="gold">+60 → 180</b></div>`,
  },
  {
    cls: 'memo', x: 31, y: 350, w: 198, h: 138,
    html: `<div class="mt"><i></i>掌柜备忘</div><div class="ml">真结局：声望 <b>≥ 80</b></div><div class="ml">且集齐 <b>4</b> 枚碎片</div><div class="ml">坏结局：声望 <b>&lt; 30</b></div><div class="ml">或 银两 <b>&lt; 80</b></div>`,
  },
  {
    cls: 'a1', x: 300, y: 58, w: 204, h: 116,
    html: `<div class="nt"><span class="ntt">A1 · 追查旧案</span><i class="miss-i">②</i></div><div class="nl">对质选「先问旧账」</div><div class="ne"><span>声望</span><b class="up">+12 → 80</b></div><div class="nl gain">得：撕去的账页</div>`,
  },
  {
    cls: 'a2', x: 300, y: 186, w: 204, h: 88,
    html: `<div class="nt"><span class="ntt">A2 · 息事宁人</span></div><div class="nl">收下封口银，不再深究</div><div class="ne"><span>声望</span><b class="down">−20 → 48</b></div>`,
  },
  {
    cls: 'b1', x: 300, y: 288, w: 204, h: 88,
    html: `<div class="nt"><span class="ntt">B1 · 继续敛财</span></div><div class="nl">赶走说书人，克扣工钱</div><div class="ne"><span>声望</span><b class="down">−20 → 15</b></div>`,
  },
  {
    cls: 'b2', x: 300, y: 388, w: 204, h: 88,
    html: `<div class="nt"><span class="ntt">B2 · 及时收手</span></div><div class="nl">退回定金，重修灶台</div><div class="ne"><span>声望</span><b class="up">+5 → 40</b></div>`,
  },
  {
    cls: 'e1', x: 566, y: 56, w: 240, h: 100,
    html: `<div class="etrow"><span class="etag t1">真结局 01</span><span class="ename">雾散天明</span></div><div class="econ">4 枚真相碎片（需 ①②③）</div><div class="econ">声望 ≥ 80 · 终局选「揭开旧案」</div>`,
  },
  {
    cls: 'e2', x: 566, y: 166, w: 240, h: 96,
    html: `<div class="etrow"><span class="etag t2">好结局 02</span><span class="ename">灯火长明</span></div><div class="econ">碎片未齐 或 选「守店」</div><div class="econ">走 A1 且声望 ≥ 60</div>`,
  },
  {
    cls: 'e3', x: 566, y: 272, w: 240, h: 76,
    html: `<div class="etrow"><span class="etag t3">普通结局 03</span><span class="ename">雾中过客</span></div><div class="econ">声望 30–59：走 A2 或 B2</div>`,
  },
  {
    cls: 'e4', x: 566, y: 358, w: 240, h: 96,
    html: `<div class="etrow"><span class="etag t4">坏结局 04</span><span class="ename">人去楼空</span></div><div class="econ">声望 &lt; 30 或 银两 &lt; 80</div><div class="econ">走 B1：声望跌至 15</div>`,
  },
];

function m1Wires() {
  const arrow = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="8.2" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0.8 1.2 L9 5 L0.8 8.8 Z" fill="${color}"/></marker>`;
  const INK = '#52625A', PINE = '#3F6E62', RED = '#C0442D', OCH = '#9C8A66', DARK = '#37443D';
  const wire = (d, color, marker) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#${marker})"/>`;
  return `<svg class="wires" viewBox="0 0 810 496" aria-hidden="true">
    <defs>${arrow('m1-ink', INK)}${arrow('m1-pine', PINE)}${arrow('m1-red', RED)}${arrow('m1-och', OCH)}${arrow('m1-dark', DARK)}</defs>
    ${wire('M130 106 V121', PINE, 'm1-pine')}
    ${wire('M96 106 V115 Q96 119 92 119 H25 Q21 119 21 123 V282 Q21 286 25 286 H28', INK, 'm1-ink')}
    ${wire('M229 160 C258 160 264 116 295 116', PINE, 'm1-pine')}
    ${wire('M229 192 C258 192 262 231 295 231', PINE, 'm1-pine')}
    ${wire('M229 282 C262 282 262 336 295 336', INK, 'm1-ink')}
    ${wire('M229 308 C262 308 262 439 295 439', OCH, 'm1-och')}
    ${wire('M504 100 C532 100 534 105 563 105', RED, 'm1-red')}
    ${wire('M504 142 C538 142 528 214 563 214', PINE, 'm1-pine')}
    ${wire('M504 246 C536 246 528 302 563 302', OCH, 'm1-och')}
    ${wire('M504 352 C538 352 528 404 563 404', DARK, 'm1-dark')}
    ${wire('M504 444 C546 444 522 322 563 322', OCH, 'm1-och')}
  </svg>`;
}

const M1_HTML = (() => {
  const nodes = M1_NODES.map((n) => `<div class="m1-node ${n.cls}" data-fit style="left:${n.x}px;top:${n.y}px;width:${n.w}px;height:${n.h}px">${n.html}</div>`).join('');
  const body = `
  <section class="m1-title">
    <div class="mi-kicker"><i class="kbar"></i><span class="cn">结局辑要 · 壹</span><span class="rule"></span><span class="en">FOUR ENDINGS / THREE MISSABLES</span></div>
    <div class="m1-hrow">
      <h1 class="mi-h1">全结局路线图</h1>
      <div class="m1-hstamp"><div class="txt"><b>四周目实测</b><span>四条结局线 · 全分支整理</span></div><div class="seal"><span>终</span><span>局</span><span>全</span><span>解</span></div></div>
    </div>
    <p class="mi-dek">声望、银两与四枚真相碎片共同决定终局；先看四条线，再记三个易漏选项。</p>
  </section>
  <section class="mi-panel m1-panel">
    <div class="m1-graph">
      <div class="m1-act" style="left:6px"><div class="at"><b>壹</b>第一幕·三日试营业</div><div class="ad">DAY 1–3</div></div>
      <div class="m1-act" style="left:278px"><div class="at"><b>贰</b>第二幕·灯下疑云</div><div class="ad">DAY 4–5</div></div>
      <div class="m1-act" style="left:562px"><div class="at"><b>叁</b>第三幕·后山旧案</div><div class="ad">DAY 6–7</div></div>
      ${m1Wires()}
      ${nodes}
    </div>
  </section>
  <div class="m1-truth" data-fit>
    <div class="tl"><span class="tseal">真</span><b>真结局前置</b></div>
    <div class="ti"><span>真相碎片 <em>4 / 4</em></span><i>＋</i><span>声望 <em>≥ 80</em></span><i>＋</i><span>终局选「揭开旧案」</span></div>
  </div>
  <section class="m1-miss" data-fit>
    <div class="mh"><span class="ms">易漏</span><b>三个易漏选项</b><span class="msub">错过即锁死真结局 · 建议按日存档</span><span class="mh-r">3 MISSABLES</span></div>
    <div class="mrow"><span class="mno">01</span><span class="mwhen">第 2 日亥时 · 打烊后</span><span class="mchoice">选「去柴房添灯」</span><span class="meffect">阿蘅信任 <b>+1</b>；错过则阿蘅第 5 日离开，<b>药方残页</b>永久缺失。</span></div>
    <div class="mrow"><span class="mno">02</span><span class="mwhen">第 1 日午后 · 搬酒坛</span><span class="mchoice">选「帮伙计搬完」</span><span class="meffect">得「旧账本」；错过则对质没有「先问旧账」，<b>撕去的账页</b>永久缺失。</span></div>
    <div class="mrow"><span class="mno">03</span><span class="mwhen">第 7 日卯时前 · 天亮前</span><span class="mchoice">对说书人「追问那盏灯」</span><span class="meffect">得「灯芯里的钥匙」；错过则第 4 枚碎片缺失，<b>真结局关闭</b>。</span></div>
  </section>`;
  return miPage({ idx: 1, vol: '卷一 · 结局辑要', body, extraCss: M1_CSS }).replace('<div class="page mi" id="page">', '<div class="page mi" id="page">').replace('</div>\n  <footer', '</div>\n  <footer');
})();

/* ═══════════════════════════════════════════════════════════════════════
   02 · 掌柜账本速查表
   ═══════════════════════════════════════════════════════════════════════ */

const M2_CSS = `
.m2-title{flex:none;margin-top:14px;}
.m2-hrow{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-top:8px;}
.m2-hrow .mi-h1{font-size:74px;margin-top:0;}
.m2-hrow .mi-h1 .sep{height:50px;margin:0 16px;transform:translateY(-8px);}
.m2-hrow .mi-dek{flex:none;}

.m2-stats{flex:none;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:13px;}
.m2-tile{display:flex;flex-direction:column;justify-content:space-between;height:86px;padding:8px 12px 8px;border:1px solid rgba(31,42,37,.3);border-top:3px solid var(--tc);border-radius:3px;background:rgba(252,247,235,.8);box-shadow:0 3px 8px rgba(92,70,38,.07);}
.m2-tile .tl{display:flex;align-items:center;justify-content:space-between;font-size:17px;line-height:1.3;color:#5D584A;letter-spacing:.6px;white-space:nowrap;}
.m2-tile .tl em{font-style:normal;font-size:16px;color:var(--red);font-weight:700;letter-spacing:.2px;}
.m2-tile .tv{display:flex;align-items:baseline;gap:4px;line-height:1;white-space:nowrap;}
.m2-tile .tv b{font:700 36px/1 var(--grotesk);color:var(--ink);letter-spacing:-.4px;}
.m2-tile .tv span{font-size:17px;color:#6F6858;}
.m2-tile.dark{background:#26332D;border-color:#26332D;border-top-color:var(--red);}
.m2-tile.dark .tl{color:#D8D1BF;}
.m2-tile.dark .tv b{color:#F8F1E2;}
.m2-tile.dark .tv span{color:#CFC7B4;}
.m2-tile.dark .tl em{color:#FFB49B;}

.m2-ledger{flex:none;margin-top:13px;overflow:hidden;}
.m2-lhead{height:38px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;white-space:nowrap;border-bottom:1.6px solid var(--ink);background:rgba(38,51,45,.065);}
.m2-lhead .l{display:flex;align-items:center;gap:8px;}
.m2-lhead .l i{width:21px;height:21px;flex:none;background:var(--red);color:#FBF3E2;border-radius:2px;font:400 17px/21px var(--display);text-align:center;font-style:normal;padding-top:1px;}
.m2-lhead .l b{font-family:var(--display);font-size:22px;font-weight:400;letter-spacing:1.6px;color:var(--ink);}
.m2-lhead .r{font-size:16px;color:#6F6756;letter-spacing:.15px;}
.m2-table{padding:0 14px;}
.m2-tr{display:grid;grid-template-columns:66px 96px 96px 112px 116px 140px 1fr;align-items:center;height:44px;border-bottom:1px solid rgba(31,42,37,.15);}
.m2-tr > span{padding:0 6px;white-space:nowrap;font-size:20px;line-height:1.15;letter-spacing:.1px;}
.m2-tr > span + span{border-left:1px solid rgba(192,68,45,.2);}
.m2-tr > span.c-in,.m2-tr > span.c-out,.m2-tr > span.c-net,.m2-tr > span.c-bal,.m2-tr > span.c-hid{text-align:right;font-family:var(--grotesk),var(--body);font-variant-numeric:tabular-nums;}
.m2-tr.thead{height:34px;border-bottom:1px solid rgba(31,42,37,.55);}
.m2-tr.thead > span{font-size:16px;line-height:1.2;color:#6C6555;letter-spacing:.5px;}
.m2-tr.thead > span.c-in,.m2-tr.thead > span.c-out,.m2-tr.thead > span.c-net,.m2-tr.thead > span.c-bal,.m2-tr.thead > span.c-hid{font-family:var(--body);font-weight:400;text-align:right;}
.m2-tr.row.alt{background:rgba(192,68,45,.035);}
.m2-tr .c-day{font:700 22px/1 var(--grotesk);color:var(--pine-d);letter-spacing:.3px;padding-left:8px;}
.m2-tr .c-in{color:#2E5E52;font-weight:600;}
.m2-tr .c-out{color:#9F3B27;font-weight:600;}
.m2-tr .c-net{color:var(--ink);font-weight:700;}
.m2-tr .c-bal{color:var(--ink);font-weight:600;}
.m2-tr .c-hid{color:#2E5E52;font-weight:700;}
.m2-tr .c-hid.zero{color:#A69B86;font-weight:500;}
.m2-tr .c-memo{padding-left:12px;font-size:18px;line-height:1.2;color:#4D564E;letter-spacing:.2px;}
.m2-tr.total{height:44px;margin:0 -14px;padding:0 14px;background:#26332D;border-bottom:0;color:#F8F1E3;}
.m2-tr.total > span{color:#F8F1E3;font-size:20px;font-weight:700;}
.m2-tr.total > span + span{border-left-color:rgba(248,241,227,.2);}
.m2-tr.total > .c-day{color:#FFB49B;font-family:var(--display);font-weight:400;font-size:22px;letter-spacing:2px;}
.m2-tr.total > .c-in{color:#F8F1E3;}
.m2-tr.total > .c-out{color:#FFC1AD;}
.m2-tr.total > .c-net,.m2-tr.total > .c-hid{color:#FFD9A8;}
.m2-tr.total > .c-memo{color:#D8D1BF;font-size:17px;font-weight:400;letter-spacing:.4px;}

.m2-recipes{flex:none;margin-top:13px;padding-bottom:8px;}
.m2-rhead{height:38px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;white-space:nowrap;border-bottom:1px solid rgba(31,42,37,.28);background:rgba(63,110,98,.065);}
.m2-rhead .l{display:flex;align-items:center;gap:8px;}
.m2-rhead .l i{width:21px;height:21px;flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:2px;background:var(--pine);color:#FBF3E2;font:400 17px/1 var(--display);font-style:normal;padding-top:1px;}
.m2-rhead .l b{font-family:var(--display);font-weight:400;font-size:22px;letter-spacing:1.5px;color:var(--ink);}
.m2-rhead .r{font-size:16px;color:#6F6756;letter-spacing:.1px;}
.m2-rgrid{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;padding:10px 12px 0;}
.m2-card{position:relative;border:1px solid rgba(31,42,37,.28);border-top:3px solid var(--rc);border-radius:4px;background:linear-gradient(180deg,#FDF9EF,#F7F0E1);padding:8px 10px 9px;display:flex;flex-direction:column;box-shadow:0 2px 0 rgba(31,42,37,.06);}
.m2-card .rtop{display:flex;align-items:center;gap:7px;white-space:nowrap;}
.m2-card .rrank{font:700 16px/1 var(--grotesk);color:var(--rc);letter-spacing:.6px;}
.m2-card .rname{font-family:var(--display);font-size:25px;line-height:1.25;letter-spacing:1.2px;color:var(--ink);}
.m2-card .runlock{font-size:16px;line-height:1.4;color:#6C6555;margin-top:3px;letter-spacing:.05px;white-space:nowrap;}
.m2-card .rbot{display:flex;align-items:flex-end;justify-content:space-between;gap:4px;margin-top:5px;padding-top:6px;border-top:1px dashed rgba(31,42,37,.24);white-space:nowrap;}
.m2-card .rmini{display:flex;flex-direction:column;gap:3px;}
.m2-card .rmini span{font-size:16px;line-height:1.1;color:#7C7462;}
.m2-card .rmini b{font:600 20px/1.2 var(--grotesk);color:#3D4A44;}
.m2-card .rprofit{display:flex;flex-direction:column;align-items:flex-end;gap:6px;}
.m2-card .rprofit span{font-size:16px;line-height:1.1;color:var(--red-d);font-weight:700;}
.m2-card .rprofit b{font:700 30px/1 var(--grotesk);color:var(--red-d);letter-spacing:-.3px;}
.m2-card .rprofit b small{font:600 16px/1 var(--grotesk);color:#7A6E5C;margin-left:2px;letter-spacing:0;}
.m2-card .rbar{height:5px;border-radius:3px;background:rgba(31,42,37,.12);margin-top:7px;overflow:hidden;}
.m2-card .rbar i{display:block;height:100%;border-radius:3px;background:var(--rc);}
.m2-card .rweek{font-size:16px;line-height:1.3;color:#4D594F;margin-top:6px;white-space:nowrap;letter-spacing:.05px;}
.m2-card .rweek b{font-family:var(--grotesk);font-weight:700;color:var(--ink);}
.m2-rfoot{padding:7px 14px 0;font-size:16px;line-height:1.45;color:#625C4E;white-space:nowrap;letter-spacing:.1px;}
.m2-rfoot b{color:var(--red-d);font-weight:700;}
`;

const M2_LEDGER = [
  { d: 'D1', inc: '86', out: '45', net: '+41', bal: '161', hid: '—', memo: '开张采买' },
  { d: 'D2', inc: '104', out: '52', net: '+52', bal: '213', hid: '27', memo: '渔翁温酒' },
  { d: 'D3', inc: '132', out: '60', net: '+72', bal: '285', hid: '44', memo: '清晨采菌' },
  { d: 'D4', inc: '98', out: '41', net: '+57', bal: '342', hid: '38', memo: '旧账对质' },
  { d: 'D5', inc: '176', out: '78', net: '+98', bal: '440', hid: '72', memo: '宴席爆满' },
  { d: 'D6', inc: '151', out: '66', net: '+85', bal: '525', hid: '36', memo: '说书登台' },
  { d: 'D7', inc: '228', out: '84', net: '+144', bal: '669', hid: '101', memo: '终局结算' },
];

const M2_RECIPES = [
  { rank: '01', name: '雾灯煨笋', profit: 38, cost: 14, price: 52, sold: 2, contrib: 76, rc: '#C0442D', pct: 100, unlock: '第 4 日 · 旧账事件后<br>陆砚指点老灶后解锁' },
  { rank: '02', name: '松烟熏鱼', profit: 36, cost: 12, price: 48, sold: 4, contrib: 144, rc: '#3F6E62', pct: 95, unlock: '第 2 日 · 帮渔翁温酒<br>蓑衣客传授熏制手法' },
  { rank: '03', name: '雪顶栗酥', profit: 27, cost: 9, price: 36, sold: 2, contrib: 54, rc: '#A9854A', pct: 71, unlock: '第 2 日 · 阿蘅好感≥2<br>后厨学艺后解锁' },
  { rank: '04', name: '后山野菌汤', profit: 22, cost: 8, price: 30, sold: 2, contrib: 44, rc: '#7A6A55', pct: 58, unlock: '第 3 日 · 清晨采菌<br>小满带路，小游戏成功' },
];

const M2_HTML = (() => {
  const rows = M2_LEDGER.map((r, i) => `<div class="m2-tr row${i % 2 ? ' alt' : ''}"><span class="c-day">${r.d}</span><span class="c-in">${r.inc}</span><span class="c-out">${r.out}</span><span class="c-net">${r.net}</span><span class="c-bal">${r.bal}</span><span class="c-hid${r.hid === '—' ? ' zero' : ''}">${r.hid}</span><span class="c-memo">${r.memo}</span></div>`).join('');
  const cards = M2_RECIPES.map((r) => `<div class="m2-card" style="--rc:${r.rc}">
      <div class="rtop"><span class="rrank">${r.rank}</span><span class="rname">${r.name}</span></div>
      <div class="runlock">${r.unlock}</div>
      <div class="rbot">
        <div class="rmini"><span>成本</span><b>${r.cost}</b></div>
        <div class="rmini"><span>售价</span><b>${r.price}</b></div>
        <div class="rprofit"><span>单份净利</span><b>${r.profit}<small>两</small></b></div>
      </div>
      <div class="rbar"><i style="width:${r.pct}%"></i></div>
      <div class="rweek">本周 <b>${r.sold}</b> 份 · 贡献 <b>${r.contrib}</b> 两</div>
    </div>`).join('');
  const body = `
  <section class="m2-title">
    <div class="mi-kicker"><i class="kbar"></i><span class="cn">账房辑要 · 贰</span><span class="rule"></span><span class="en">LEDGER QUICK REFERENCE / DAY 1–7</span></div>
    <div class="m2-hrow">
      <h1 class="mi-h1">掌柜账本<span class="sep"></span><em>速查表</em></h1>
      <div class="mi-side"><div class="txt"><b>日清月结</b><span>七日流水 · 单位：两银</span></div><div class="seal"><span>日</span><span>清</span><span>月</span><span>结</span></div></div>
    </div>
    <p class="mi-dek">前 7 日流水逐笔对得上：哪天花得多、哪道隐藏菜最赚，一张表看明白。</p>
  </section>
  <section class="m2-stats" data-fit>
    <div class="m2-tile" style="--tc:${C.pine}"><div class="tl">期初本金</div><div class="tv"><b>120</b><span>两</span></div></div>
    <div class="m2-tile" style="--tc:${C.red}"><div class="tl">本周进项</div><div class="tv"><b>975</b><span>两</span></div></div>
    <div class="m2-tile" style="--tc:${C.ochre}"><div class="tl">本周出项</div><div class="tv"><b>426</b><span>两</span></div></div>
    <div class="m2-tile dark"><div class="tl">期末结余<em>净增 +549</em></div><div class="tv"><b>669</b><span>两</span></div></div>
  </section>
  <section class="mi-panel m2-ledger" data-fit>
    <div class="m2-lhead"><div class="l"><i>账</i><b>流水账 · 第 1–7 日</b></div><div class="r">进项与出项均为当日记账数 · 隐藏菜谱净赚已计入流水</div></div>
    <div class="m2-table">
      <div class="m2-tr thead"><span>日</span><span class="c-in">进项</span><span class="c-out">出项</span><span class="c-net">当日净额</span><span class="c-bal">累计结余</span><span class="c-hid">隐藏菜谱净赚</span><span class="c-memo">当日备忘</span></div>
      ${rows}
      <div class="m2-tr total"><span class="c-day">合计</span><span class="c-in">975</span><span class="c-out">426</span><span class="c-net">+549</span><span class="c-bal">669</span><span class="c-hid">318</span><span class="c-memo">期末结余 669 两</span></div>
    </div>
  </section>
  <section class="mi-panel m2-recipes" data-fit>
    <div class="m2-rhead"><div class="l"><i>谱</i><b>隐藏菜谱 · 单份利润榜</b></div><div class="r">单份净利 = 售价 − 食材成本 · 本周售出与贡献已核对</div></div>
    <div class="m2-rgrid">${cards}</div>
    <div class="m2-rfoot">账房批注：<b>松烟熏鱼</b>本周贡献 144 两，为四谱之首；四谱合计净赚 <b>318 两</b>，占周净利 <b>58%</b>。</div>
  </section>`;
  return miPage({ idx: 2, vol: '卷二 · 账本速查', body, extraCss: M2_CSS });
})();

/* ═══════════════════════════════════════════════════════════════════════
   03 · 来客图鉴与隐藏菜谱（图鉴编号 01–18 对照）
   ═══════════════════════════════════════════════════════════════════════ */

const M3_CSS = `
.m3-title{flex:none;margin-top:14px;}
.m3-hrow{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:8px;}
.m3-hrow .mi-h1{font-size:60px;margin-top:0;}
.m3-hrow .mi-h1 .sep{height:42px;margin:0 11px;transform:translateY(-6px);}

.m3-legend{flex:none;display:flex;align-items:center;gap:14px;height:26px;margin-top:10px;white-space:nowrap;}
.m3-legend .lgi{display:flex;align-items:center;gap:5px;font-size:17px;color:#5C5648;letter-spacing:.5px;}
.m3-legend .lgi i{width:9px;height:9px;border-radius:50%;flex:none;}
.m3-legend .lgi b{font:700 17px/1 var(--grotesk);color:var(--ink);margin-left:1px;}
.m3-legend .lgseal{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:17px;font-weight:700;color:var(--red-d);letter-spacing:.3px;}
.m3-legend .lgseal i{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;flex:none;background:var(--red);color:#FBF3E2;border-radius:2px;font-family:var(--display);font-size:18px;font-weight:400;font-style:normal;line-height:1;padding-top:2px;}

.m3-grid{flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:9px 10px;margin-top:10px;}
.m3-card{--rc:#3F6E62;height:118px;padding:9px 11px 9px 12px;border:1px solid rgba(31,42,37,.3);border-left:3px solid var(--rc);border-radius:4px;background:rgba(253,248,238,.84);box-shadow:0 2px 0 rgba(31,42,37,.06);display:flex;flex-direction:column;justify-content:center;}
.m3-card.spec{background:linear-gradient(165deg,#FEF5E9 0%,#FAEADD 100%);border-color:rgba(192,68,45,.52);border-left-color:var(--red);box-shadow:0 3px 10px rgba(160,50,30,.1);}
.m3-card .ctop{display:flex;align-items:center;gap:6px;height:24px;white-space:nowrap;}
.m3-card .cno{font:700 18px/1 var(--grotesk);letter-spacing:.3px;color:#7A6E59;}
.m3-card.spec .cno{color:var(--red-d);}
.m3-card .ctag{display:inline-flex;align-items:center;height:22px;padding:0 6px;border-radius:2px;font-size:16px;line-height:1;font-weight:700;letter-spacing:.6px;color:var(--tc);background:var(--tbg);}
.m3-card .cmark{margin-left:auto;display:flex;align-items:center;gap:5px;font-size:16px;line-height:1;font-weight:700;color:var(--red-d);letter-spacing:.2px;}
.m3-card .cmark i{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:none;background:var(--red);color:#FBF3E2;border-radius:2px;font-family:var(--display);font-size:17px;font-weight:400;font-style:normal;line-height:1;padding-top:2px;}
.m3-card .cmain{display:flex;align-items:baseline;gap:8px;white-space:nowrap;margin-top:2px;}
.m3-card .cname{font-family:var(--display);font-size:27px;line-height:1.2;letter-spacing:1.5px;color:var(--ink);}
.m3-card .cident{font-size:17px;line-height:1.2;color:#6D6656;letter-spacing:.2px;}
.m3-card .cfav{display:flex;align-items:baseline;gap:6px;white-space:nowrap;margin-top:2px;}
.m3-card .cfav .fl{font-size:16px;color:#8B7A66;letter-spacing:1px;line-height:1.2;}
.m3-card .cfav .fv{font-size:19px;line-height:1.25;color:var(--ink);font-weight:700;letter-spacing:.3px;}
.m3-card.spec .cfav .fv{color:var(--red-d);}

.m3-unlock{flex:none;margin-top:12px;display:flex;align-items:center;padding:9px 14px;border:1px solid rgba(31,42,37,.32);border-radius:4px;background:linear-gradient(90deg,rgba(253,246,235,.94),rgba(250,242,228,.78));box-shadow:0 4px 12px rgba(92,70,38,.08);white-space:nowrap;}
.m3-unlock .ul-lab{display:flex;align-items:center;gap:8px;flex:none;padding-right:13px;}
.m3-unlock .ul-lab i{width:32px;height:32px;flex:none;display:inline-flex;align-items:center;justify-content:center;background:var(--red);color:#FBF3E2;border-radius:2px;font:400 22px/1 var(--display);font-style:normal;padding-top:2px;}
.m3-unlock .ul-lab b{display:block;font-family:var(--display);font-weight:400;font-size:21px;line-height:1.2;letter-spacing:1.4px;color:var(--ink);}
.m3-unlock .ul-lab span{display:block;font-size:16px;line-height:1.2;color:#7A7260;margin-top:2px;letter-spacing:.3px;}
.m3-unlock .ul-items{flex:1;display:flex;align-items:center;min-width:0;}
.m3-unlock .uli{flex:1;min-width:0;padding-left:12px;border-left:1px solid rgba(192,68,45,.28);}
.m3-unlock .uli .l1{font-size:18px;line-height:1.3;font-weight:700;color:var(--ink);letter-spacing:.2px;}
.m3-unlock .uli .l1 b{font:700 18px/1 var(--grotesk);color:var(--red-d);margin-right:5px;}
.m3-unlock .uli .l2{font-size:17px;line-height:1.35;color:#365F54;margin-top:1px;letter-spacing:.1px;}
`;

const M3_ROLE = {
  熟客: { tc: '#2F5B50', tbg: 'rgba(63,110,98,.14)', rc: '#3F6E62' },
  贵客: { tc: '#856022', tbg: 'rgba(169,133,74,.2)', rc: '#A9854A' },
  过客: { tc: '#625E51', tbg: 'rgba(110,106,92,.14)', rc: '#8A8474' },
  异客: { tc: '#A73521', tbg: 'rgba(192,68,45,.12)', rc: '#C0442D' },
};

const M3_GUESTS = [
  { no: '01', name: '周铁衣', role: '熟客', ident: '走镖镖师', fav: '酱牛肉' },
  { no: '02', name: '柳青禾', role: '过客', ident: '赶考书生', fav: '阳春面' },
  { no: '03', name: '蓑衣客', role: '异客', ident: '江上渔翁', fav: '松烟熏鱼', recipe: '松烟熏鱼' },
  { no: '04', name: '苏三娘', role: '贵客', ident: '绸缎商人', fav: '桂花酿' },
  { no: '05', name: '了尘', role: '过客', ident: '云游僧', fav: '素斋面' },
  { no: '06', name: '阿福', role: '熟客', ident: '走街货郎', fav: '麦芽糖' },
  { no: '07', name: '阿蘅', role: '异客', ident: '采药女', fav: '雪顶栗酥', recipe: '雪顶栗酥' },
  { no: '08', name: '沈知味', role: '贵客', ident: '对门茶肆掌柜', fav: '陈皮普洱' },
  { no: '09', name: '顾长顺', role: '熟客', ident: '裁缝', fav: '笋干面' },
  { no: '10', name: '白露', role: '过客', ident: '绣娘', fav: '红豆汤' },
  { no: '11', name: '小满', role: '异客', ident: '采药童', fav: '后山野菌汤', recipe: '后山野菌汤' },
  { no: '12', name: '孟掌柜', role: '贵客', ident: '药材商', fav: '当归鸡汤' },
  { no: '13', name: '醒木先生', role: '熟客', ident: '说书人', fav: '卤豆干' },
  { no: '14', name: '无相', role: '异客', ident: '行脚画师', fav: '清粥小菜' },
  { no: '15', name: '陆砚', role: '异客', ident: '账房先生', fav: '雾灯煨笋', recipe: '雾灯煨笋' },
  { no: '16', name: '薛婆婆', role: '过客', ident: '后山守林人', fav: '红糖姜茶' },
  { no: '17', name: '裴公子', role: '贵客', ident: '县衙书吏', fav: '炙羊肉' },
  { no: '18', name: '无名客', role: '异客', ident: '夜半来客', fav: '一盏清茶' },
];

const M3_HTML = (() => {
  const counts = M3_GUESTS.reduce((m, g) => ((m[g.role] = (m[g.role] || 0) + 1), m), {});
  const legend = ['熟客', '贵客', '过客', '异客'].map((r) => `<span class="lgi"><i style="background:${M3_ROLE[r].rc}"></i>${r}<b>${counts[r]}</b></span>`).join('');
  const cards = M3_GUESTS.map((g) => {
    const p = M3_ROLE[g.role];
    return `<div class="m3-card${g.recipe ? ' spec' : ''}" data-fit style="--tc:${p.tc};--tbg:${p.tbg};--rc:${p.rc}">
      <div class="ctop"><span class="cno">No.${g.no}</span><span class="ctag">${g.role}</span>${g.recipe ? '<span class="cmark"><i>谱</i>隐藏菜谱</span>' : ''}</div>
      <div class="cmain"><span class="cname">${g.name}</span><span class="cident">${g.ident}</span></div>
      <div class="cfav"><span class="fl">偏爱</span><span class="fv">${g.fav}</span></div>
    </div>`;
  }).join('');
  const specials = M3_GUESTS.filter((g) => g.recipe).map((g) => `<div class="uli"><div class="l1"><b>${g.no}</b>${g.name}</div><div class="l2">→ ${g.recipe}</div></div>`).join('');
  const body = `
  <section class="m3-title">
    <div class="mi-kicker"><i class="kbar"></i><span class="cn">图鉴辑要 · 叁</span><span class="rule"></span><span class="en">GUEST CATALOGUE 01–18 / HIDDEN RECIPES</span></div>
    <div class="m3-hrow">
      <h1 class="mi-h1">来客图鉴<span class="sep"></span><em>与隐藏菜谱</em></h1>
      <div class="mi-side"><div class="txt"><b>客似云来</b><span>编号 01–18 全收录</span></div><div class="seal"><span>客</span><span>似</span><span>云</span><span>来</span></div></div>
    </div>
    <p class="mi-dek">前厅识人，后厨识谱：18 位来客的编号与偏爱，对应 4 道隐藏菜谱的解锁人。</p>
  </section>
  <div class="m3-legend">${legend}<span class="lgseal"><i>谱</i>朱印 = 可解锁隐藏菜谱（4 位）</span></div>
  <section class="m3-grid" data-fit>${cards}</section>
  <div class="m3-unlock" data-fit>
    <div class="ul-lab"><i>谱</i><div><b>隐藏菜谱</b><span>解锁人对照</span></div></div>
    <div class="ul-items">${specials}</div>
  </div>`;
  return miPage({ idx: 3, vol: '卷三 · 来客图鉴', body, extraCss: M3_CSS });
})();

export const mistinnPages = {
  'demo-mistinn-01': { css: MI_CSS + M1_CSS, html: M1_HTML },
  'demo-mistinn-02': { css: MI_CSS + M2_CSS, html: M2_HTML },
  'demo-mistinn-03': { css: MI_CSS + M3_CSS, html: M3_HTML },
};
