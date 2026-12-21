// 星海远征：余烬 — 深空战术手册系列（4 张）
// Palette: ink-navy / black, acid lime #D2F26B, cream, small ember-orange accents.
import { starfield } from './shared.mjs';

const LIME = '#D2F26B';
const CREAM = '#F2EDDF';
const EMBER = '#FF6B45';
const DAY = { 1: LIME, 2: CREAM, 3: EMBER };

const pad2 = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ───────────────────────── shared Starsea chrome ───────────────────────── */

const SS_CSS = `
.page.ss{
  --bg:#07111B; --panel:#0D1C29; --panel2:#112333; --lime:${LIME}; --cream:${CREAM};
  --muted:#98A9B2; --dim:#6E828D; --ember:${EMBER};
  --hair:rgba(242,237,223,.15); --hair-l:rgba(210,242,107,.28);
  --grotesk:'Space Grotesk','Microsoft YaHei',sans-serif; --display:'ZCOOL XiaoWei','Microsoft YaHei',serif; --body:'Microsoft YaHei',sans-serif;
  position:relative;width:900px;height:1200px;overflow:hidden;color:var(--cream);font-family:var(--body);line-height:1.5;
  padding:32px 44px 26px;display:flex;flex-direction:column;
  background:
    radial-gradient(560px 420px at 88% -6%, rgba(210,242,107,.15), transparent 62%),
    radial-gradient(560px 440px at -8% 108%, rgba(255,107,69,.11), transparent 66%),
    linear-gradient(168deg,#0C1A27 0%,#07121C 48%,#050D15 100%);
}
.page.ss > *{position:relative;z-index:1;}
.page.ss > .sky{position:absolute;inset:0;z-index:0;pointer-events:none;}
.page.ss::before{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;
  background-image:linear-gradient(rgba(242,237,223,.042) 1px,transparent 1px),linear-gradient(90deg,rgba(242,237,223,.042) 1px,transparent 1px);
  background-size:54px 54px;
  -webkit-mask-image:radial-gradient(125% 92% at 50% 42%,#000 28%,transparent 90%);mask-image:radial-gradient(125% 92% at 50% 42%,#000 28%,transparent 90%);}
.page.ss::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;opacity:.055;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E");}
.ss-head{flex:none;display:flex;align-items:center;justify-content:space-between;height:45px;padding-bottom:11px;border-bottom:1px solid var(--hair);}
.ss-brand{display:flex;align-items:center;gap:10px;white-space:nowrap;}
.ss-brand .mark{width:25px;height:25px;flex:none;}
.ss-brand .cn{font-family:var(--display);font-size:26px;line-height:1;letter-spacing:1.5px;color:var(--cream);}
.ss-brand .en{font:600 16px/1 var(--grotesk);letter-spacing:2.2px;color:var(--lime);margin-left:2px;transform:translateY(1px);}
.ss-head-right{display:flex;align-items:center;gap:16px;white-space:nowrap;}
.ss-head-right .mid{display:flex;align-items:center;gap:8px;font-size:17px;color:var(--muted);letter-spacing:1.4px;}
.ss-head-right .mid i{width:5px;height:5px;border-radius:50%;background:var(--lime);display:inline-block;}
.ss-head-right .no{font:600 16px/1 var(--grotesk);letter-spacing:1.5px;color:var(--lime);border:1px solid rgba(210,242,107,.45);padding:5px 9px 4px;border-radius:2px;}
.ss-foot{flex:none;margin-top:auto;padding-top:12px;border-top:1px solid var(--hair);display:flex;align-items:center;justify-content:space-between;gap:12px;color:#8195A0;font-size:16px;line-height:1;letter-spacing:.4px;white-space:nowrap;}
.ss-foot .mid{font:500 16px/1 var(--grotesk);letter-spacing:1.4px;color:#6F838E;}
.ss-foot .idx{font:600 16px/1 var(--grotesk);color:#A9BAC2;letter-spacing:1.2px;}
.ss-kicker{display:flex;align-items:center;gap:11px;font:600 17px/1 var(--grotesk);letter-spacing:2.2px;color:var(--lime);text-transform:uppercase;white-space:nowrap;}
.ss-kicker .cn{font-family:var(--body);font-weight:400;letter-spacing:2px;color:#D6DFDF;}
.ss-kicker .pill{border:1px solid rgba(210,242,107,.45);border-radius:2px;padding:4px 8px 3px;line-height:1;}
.ss-kicker .rule{flex:1;height:1px;background:linear-gradient(90deg,rgba(210,242,107,.55),rgba(210,242,107,.06));}
.ss-kicker .end{font-weight:500;color:#8296A1;letter-spacing:1.8px;}
.ss-h1{font-family:var(--display);font-weight:400;font-size:70px;line-height:1.12;letter-spacing:1px;color:var(--cream);white-space:nowrap;display:flex;align-items:baseline;}
.ss-h1 em{font-style:normal;color:var(--lime);}
.ss-h1 .sep{display:inline-block;width:1px;height:52px;background:rgba(242,237,223,.3);margin:0 20px;transform:translateY(-9px);}
.ss-dek{font-size:21px;line-height:1.55;color:#B9C8CE;letter-spacing:.25px;}
.ss-panel{position:relative;border:1px solid var(--hair-l);border-radius:6px;overflow:hidden;
  background:linear-gradient(180deg,rgba(16,33,48,.94),rgba(8,20,31,.97));
  box-shadow:0 18px 40px rgba(0,0,0,.32), inset 0 1px 0 rgba(242,237,223,.06);}
.ss-panel-head{display:flex;align-items:center;justify-content:space-between;gap:12px;height:44px;padding:0 18px;border-bottom:1px solid var(--hair);white-space:nowrap;}
.ss-panel-head .l{display:flex;align-items:center;gap:10px;font:600 16px/1 var(--grotesk);letter-spacing:2px;color:var(--lime);}
.ss-panel-head .l i{display:inline-block;width:7px;height:7px;background:var(--lime);transform:rotate(45deg);}
.ss-panel-head .l span{font-family:var(--body);font-weight:400;letter-spacing:1.4px;color:#D5DEDF;font-size:17px;}
.ss-panel-head .r{display:flex;align-items:center;gap:9px;font-size:17px;color:#C7D3D5;letter-spacing:.3px;}
.ss-panel-head .r b{font:700 18px/1 var(--grotesk);color:var(--lime);letter-spacing:.6px;}
.ss-panel-head .r .sep{color:#4E6370;}
.footnote{font-size:16px;color:#7F939E;letter-spacing:.3px;}
`;
// note: --hair-l defined inside .page.ss, .ss-panel is always nested inside .page.ss.

function ssPage({ no, idx, body, extraCss = '' }) {
  const mark = `<svg class="mark" viewBox="0 0 25 25" aria-hidden="true"><path d="M12.5 1 L14.7 10.3 L24 12.5 L14.7 14.7 L12.5 24 L10.3 14.7 L1 12.5 L10.3 10.3 Z" fill="${LIME}"/><circle cx="12.5" cy="12.5" r="2.2" fill="#07111B"/></svg>`;
  return {
    css: SS_CSS + extraCss,
    html: `<div class="page ss" id="page">
  ${starfield(100 + Number(idx), 900, 1200, 46)}
  <header class="ss-head">
    <div class="ss-brand">${mark}<span class="cn">星海远征：余烬</span><span class="en">STARSEA: EMBERS</span></div>
    <div class="ss-head-right"><span class="mid"><i></i>深空战术手册</span><span class="no">FIELD GUIDE · ${no}</span></div>
  </header>
  ${body}
  <footer class="ss-foot"><span>拾略 · 示例攻略图 / SAMPLE</span><span class="mid">STARSEA: EMBERS · 非官方玩家攻略采集</span><span class="idx">${idx} / 04</span></footer>
</div>`,
  };
}

/* ═══════════════════════════════════════════════════════════════════════
   01 · 开荒路线｜第一章全收集
   ═══════════════════════════════════════════════════════════════════════ */

const S1_CSS = `
.s1-title{flex:none;margin-top:22px;}
.s1-title .ss-h1{margin-top:9px;}
.s1-title .ss-dek{margin-top:8px;}

.s1-map{flex:none;margin-top:18px;}
.s1-map svg.map{width:100%;height:398px;}
.s1-map .m-cap{font:500 16px/1 var(--grotesk);fill:#8CA2AD;letter-spacing:1.4px;}
.s1-map .pin-n{font:700 16px/1 var(--grotesk);fill:#07111B;}
.s1-map .pin-l{font:400 19px/1 var(--body);fill:#ECEFE9;paint-order:stroke;stroke:#08141E;stroke-width:5px;stroke-linejoin:round;letter-spacing:.4px;}
.s1-map .day-lbl{font:700 16px/1 var(--grotesk);letter-spacing:1.6px;}

.s1-days{flex:none;margin-top:18px;display:flex;flex-direction:column;gap:11px;}
.s1-day{display:flex;align-items:center;gap:15px;padding:13px 16px 14px 15px;min-height:88px;border-radius:5px;border:1px solid var(--hair);border-left:3px solid var(--dc);
  background:linear-gradient(90deg,rgba(19,38,54,.92) 0%,rgba(11,26,39,.82) 62%,rgba(9,22,34,.74) 100%);}
.s1-day .dcol{flex:none;width:108px;}
.s1-day .dnum{font:700 27px/1 var(--grotesk);letter-spacing:1px;color:var(--dc);white-space:nowrap;}
.s1-day .dsub{font-size:16px;line-height:1.2;color:#93A8B2;margin-top:7px;white-space:nowrap;}
.s1-day .dbody{flex:1;min-width:0;}
.s1-day .chain{display:flex;flex-wrap:wrap;align-items:center;gap:3px 5px;font-size:20px;line-height:1.3;font-weight:700;color:#F1EEE3;letter-spacing:.2px;}
.s1-day .ci{display:inline-flex;align-items:center;white-space:nowrap;}
.s1-day .ci b{font:700 16px/1 var(--grotesk);color:#07111B;background:var(--dc);width:25px;height:25px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;margin-right:6px;flex:none;padding-bottom:1px;}
.s1-day .arr{font:500 18px/1 var(--grotesk);color:#728793;margin:0 1px;}
.s1-day .tip{font-size:18px;line-height:1.45;color:#A5B6BE;margin-top:5px;letter-spacing:.15px;}

.s1-rule{flex:none;margin-top:15px;display:flex;align-items:center;gap:12px;padding:12px 15px;border:1px dashed rgba(255,107,69,.6);border-radius:5px;background:linear-gradient(90deg,rgba(255,107,69,.11),rgba(255,107,69,.035));}
.s1-rule .lab{flex:none;display:flex;align-items:center;gap:7px;font-size:18px;font-weight:700;color:#FF9071;letter-spacing:.6px;white-space:nowrap;}
.s1-rule .lab svg{width:20px;height:20px;}
.s1-rule p{font-size:20px;line-height:1.4;color:#ECE5D7;letter-spacing:.15px;white-space:nowrap;}
`;

function s1MapSvg() {
  // 12 chest pins, three day colours. Outer ring = teleport anchor.
  const pins = [
    { n: 1, x: 76, y: 300, lx: 78, ly: 341, label: '坠毁舱', a: 'middle' },
    { n: 2, x: 150, y: 250, lx: 150, ly: 216, label: '余烬哨站', a: 'middle', anchor: true },
    { n: 3, x: 244, y: 300, lx: 244, ly: 341, label: '冷却井', a: 'middle' },
    { n: 4, x: 338, y: 228, lx: 338, ly: 194, label: '废弃加油站', a: 'middle' },
    { n: 5, x: 426, y: 264, lx: 426, ly: 305, label: '旧公路', a: 'middle', anchor: true },
    { n: 6, x: 514, y: 178, lx: 514, ly: 144, label: '风蚀峡谷', a: 'middle' },
    { n: 7, x: 582, y: 238, lx: 582, ly: 279, label: '信号残骸', a: 'middle' },
    { n: 8, x: 612, y: 140, lx: 612, ly: 106, label: '地下管廊', a: 'middle' },
    { n: 9, x: 664, y: 214, lx: 664, ly: 255, label: '观测站', a: 'middle', anchor: true },
    { n: 10, x: 746, y: 206, lx: 746, ly: 247, label: '熔炉外环', a: 'middle', anchor: true },
    { n: 11, x: 704, y: 128, lx: 724, ly: 134, label: '蚀日祭坛', a: 'start' },
    { n: 12, x: 768, y: 62, lx: 747, ly: 47, label: '熔炉核心', a: 'end' },
  ];
  const dayOf = (n) => (n <= 5 ? 1 : n <= 9 ? 2 : 3);

  const pinSvg = pins.map((p) => {
    const c = DAY[dayOf(p.n)];
    return `<g>
      ${p.anchor ? `<circle cx="${p.x}" cy="${p.y}" r="20" fill="none" stroke="${c}" stroke-opacity=".55" stroke-width="1.2" stroke-dasharray="2.5 3.5"/>` : ''}
      <circle cx="${p.x}" cy="${p.y}" r="13" fill="${c}" stroke="#07111B" stroke-width="2.2"/>
      <text x="${p.x}" y="${p.y + 5.6}" text-anchor="middle" class="pin-n">${pad2(p.n)}</text>
      <text x="${p.lx}" y="${p.ly}" text-anchor="${p.a}" class="pin-l">${p.label}</text>
    </g>`;
  }).join('');

  const r = starfield(7101, 812, 374, 34, ['#F2EDDF', '#9FB4C0', '#D2F26B']);

  return `<svg class="map" viewBox="0 -10 812 398" xmlns="http://www.w3.org/2000/svg" data-allow-svg-clip aria-hidden="true">
  <defs>
    <pattern id="s1grid" width="58" height="58" patternUnits="userSpaceOnUse">
      <path d="M58 0H0V58" fill="none" stroke="rgba(242,237,223,.055)" stroke-width="1"/>
      <path d="M29 0V58M0 29H58" fill="none" stroke="rgba(242,237,223,.022)" stroke-width="1"/>
    </pattern>
    <radialGradient id="s1planet" cx="34%" cy="30%" r="82%">
      <stop offset="0" stop-color="#2F6470"/><stop offset=".55" stop-color="#133445"/><stop offset="1" stop-color="#081825"/>
    </radialGradient>
    <linearGradient id="s1fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${LIME}" stop-opacity="0"/><stop offset=".25" stop-color="${LIME}" stop-opacity=".9"/><stop offset="1" stop-color="${LIME}" stop-opacity=".15"/>
    </linearGradient>
  </defs>
  <rect x="0" y="-10" width="812" height="398" fill="url(#s1grid)"/>
  ${r}
  <!-- deep-space backdrop: planet, moon, orbital tracks -->
  <g>
    <circle cx="96" cy="92" r="106" fill="none" stroke="rgba(242,237,223,.08)"/>
    <circle cx="96" cy="92" r="78" fill="none" stroke="rgba(210,242,107,.22)" stroke-dasharray="2 7"/>
    <ellipse cx="96" cy="92" rx="120" ry="34" transform="rotate(-22 96 92)" fill="none" stroke="rgba(242,237,223,.14)"/>
    <ellipse cx="96" cy="92" rx="92" ry="25" transform="rotate(-22 96 92)" fill="none" stroke="rgba(242,237,223,.32)" stroke-width="1.1"/>
    <circle cx="96" cy="92" r="44" fill="url(#s1planet)" stroke="rgba(242,237,223,.42)" stroke-width="1.1"/>
    <path d="M55 78 C74 61 112 59 135 82" fill="none" stroke="rgba(210,242,107,.42)" stroke-width="1.5"/>
    <path d="M55 102 C82 119 117 117 141 97" fill="none" stroke="rgba(210,242,107,.24)" stroke-width="1.5"/>
    <path d="M69 58 C82 74 86 102 78 127" fill="none" stroke="rgba(242,237,223,.16)" stroke-width="1"/>
    <circle cx="198" cy="49" r="4.2" fill="${CREAM}"/>
    <circle cx="198" cy="49" r="9" fill="none" stroke="rgba(242,237,223,.25)"/>
    <text x="34" y="180" class="m-cap">HELION-7 · 赫利俄斯-7</text>
  </g>
  <!-- faint range rings around the furnace sector -->
  <g fill="none" stroke="rgba(255,107,69,.20)" stroke-width="1">
    <circle cx="752" cy="86" r="58" stroke-dasharray="2 7"/>
    <circle cx="752" cy="86" r="92" stroke-dasharray="1 9" opacity=".55"/>
  </g>
  <!-- route: three days, three colours -->
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M30 300 L76 300 C108 300 122 270 150 250 C182 230 212 286 244 300 C278 314 308 250 338 228 C368 208 398 254 426 264 C458 278 488 196 514 178 C538 162 556 240 582 238 C606 236 592 154 612 140 C634 126 642 226 664 214 C692 226 718 224 746 206 C772 190 718 154 704 128 C690 102 742 88 768 62" stroke="${LIME}" stroke-opacity=".12" stroke-width="9"/>
    <path d="M30 300 L76 300 C108 300 122 270 150 250 C182 230 212 286 244 300 C278 314 308 250 338 228 C368 208 398 254 426 264" stroke="${DAY[1]}" stroke-width="2.8"/>
    <path d="M426 264 C458 278 488 196 514 178 C538 162 556 240 582 238 C606 236 592 154 612 140 C634 126 642 226 664 214" stroke="${DAY[2]}" stroke-width="2.8"/>
    <path d="M664 214 C692 226 718 224 746 206 C772 190 718 154 704 128 C690 102 742 88 768 62" stroke="${DAY[3]}" stroke-width="2.8"/>
  </g>
  <!-- start marker and small direction chevrons -->
  <g fill="none" stroke="#D2F26B" stroke-width="1.6"><circle cx="30" cy="300" r="5"/><circle cx="30" cy="300" r="11" opacity=".45"/></g>
  <g fill="${DAY[1]}">
    <path d="M286 252 l11 3 l-7 8 z" transform="rotate(148 291 256)"/>
    <path d="M476 216 l11 4 l-8 7 z" transform="rotate(92 482 221)"/>
    <path d="M726 117 l4 10 l9 -5 z" transform="rotate(-20 731 121)"/>
  </g>
  ${pinSvg}
  <!-- scale + north -->
  <g transform="translate(640,346)" opacity=".9">
    <path d="M0 0 H40 M0 -4 V4 M20 -3 V3 M40 -4 V4" fill="none" stroke="#9FB4BE" stroke-width="1.3"/>
    <text x="49" y="5" class="m-cap" style="letter-spacing:.8px">2 km</text>
  </g>
  <g transform="translate(782,344)">
    <path d="M0 -15 L6 5 L0 1 L-6 5 Z" fill="${LIME}"/>
    <text x="0" y="-21" text-anchor="middle" class="m-cap" style="letter-spacing:0;fill:#D2F26B;font-weight:700">N</text>
  </g>
  <text x="26" y="362" class="m-cap" style="letter-spacing:1.6px;fill:#738895">SECTOR 07 · 余烬航道 · 北向上</text>
</svg>`;
}

const S1_DAYS = [
  {
    n: '01', color: DAY[1], time: '约 55 分钟', title: '登陆区 · 旧公路',
    items: [['01', '坠毁舱'], ['02', '余烬哨站'], ['03', '冷却井'], ['04', '废弃加油站'], ['05', '旧公路']],
    tip: '先激活 02 号锚点；04 在加油站二楼收银台后，别在一楼空柜前绕圈。',
  },
  {
    n: '02', color: DAY[2], time: '约 100 分钟', title: '风蚀峡谷 · 观测站',
    items: [['06', '风蚀峡谷'], ['07', '信号残骸'], ['08', '地下管廊'], ['09', '观测站']],
    tip: '06 需贴峡谷西壁走岩缝；08 入口在阀门 B2，点亮 09 锚点再回头补 07。',
  },
  {
    n: '03', color: DAY[3], time: '约 75 分钟', title: '熔炉外环 · 核心',
    items: [['10', '熔炉外环'], ['11', '蚀日祭坛'], ['12', '熔炉核心']],
    tip: '开战前先拿 12 号箱（祭坛后侧）；通关后熔炉封锁，无法折返补漏。',
  },
];

const s1Html = (() => {
  const days = S1_DAYS.map((d) => `
    <div class="s1-day" style="--dc:${d.color}">
      <div class="dcol"><div class="dnum">DAY ${d.n}</div><div class="dsub">${d.time} · ${d.items.length} 箱</div></div>
      <div class="dbody">
        <div class="chain">${d.items.map(([n, name], i) => `${i ? '<i class="arr">→</i>' : ''}<span class="ci"><b>${n}</b>${name}</span>`).join('')}</div>
        <div class="tip">${d.tip}</div>
      </div>
    </div>`).join('');
  const body = `
  <section class="s1-title">
    <div class="ss-kicker"><span class="pill">CHAPTER 01</span><span class="cn">余烬航道 · 开荒期</span><span class="rule"></span><span class="end">3-DAY ROUTE / 12 CHESTS</span></div>
    <h1 class="ss-h1">开荒路线<span class="sep"></span><em>第一章全收集</em></h1>
    <p class="ss-dek">沿主线点亮 4 座锚点，顺路收齐 12 个宝箱，第三天直取熔炉核心。</p>
  </section>
  <section class="ss-panel s1-map" data-fit>
    <div class="ss-panel-head">
      <div class="l"><i></i>ROUTE MAP<span>余烬航道 · 第一章路线图</span></div>
      <div class="r"><span>宝箱</span><b>12 / 12</b><span class="sep">/</span><span>锚点</span><b>4</b><span class="sep">/</span><span>全程约 3 小时 50 分</span></div>
    </div>
    ${s1MapSvg()}
  </section>
  <section class="s1-days" data-overlap-ignore>${days}</section>
  <div class="s1-rule">
    <span class="lab"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5 L18.5 16.5 H1.5 Z" fill="none" stroke="#FF9071" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 7 V11.6" stroke="#FF9071" stroke-width="1.9" stroke-linecap="round"/><circle cx="10" cy="14" r="1.1" fill="#FF9071"/></svg>开荒铁律</span>
    <p>先开锚点再补箱；12 号箱须在打 Boss 前拿，通关后本章封锁。</p>
  </div>`;
  return { css: S1_CSS, html: ssPage({ no: 'SG-01', idx: '01', body, extraCss: S1_CSS }).html, cssFinal: SS_CSS + S1_CSS };
})();

/* ═══════════════════════════════════════════════════════════════════════
   02 · 无伤攻略｜蚀日者三阶段
   ═══════════════════════════════════════════════════════════════════════ */

const S2_CSS = `
.s2-title{flex:none;margin-top:16px;}
.s2-title .ss-h1{margin-top:8px;}
.s2-title .ss-dek{margin-top:6px;}
.s2-hp{flex:none;margin-top:14px;}
.s2-hp .hp-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;white-space:nowrap;min-height:28px;}
.s2-hp .hp-meta .l{display:flex;align-items:baseline;gap:9px;}
.s2-hp .hp-meta .lab{font:700 16px/1 var(--grotesk);letter-spacing:2px;color:var(--lime);}
.s2-hp .hp-meta .nm{font-size:20px;font-weight:700;color:var(--cream);letter-spacing:.6px;}
.s2-hp .hp-meta .l b{font:600 18px/1 var(--grotesk);color:#B8C8CE;letter-spacing:.6px;}
.s2-hp .hp-meta .r{display:flex;align-items:center;gap:9px;font-size:17px;color:#93A7B1;letter-spacing:.2px;}
.s2-hp .hp-meta .r b{font-weight:700;color:var(--cream);}
.s2-hp .hp-meta .r i{width:3px;height:3px;border-radius:50%;background:#5F7581;display:inline-block;}
.s2-hp .hp-bar{display:flex;gap:4px;height:34px;margin-top:8px;}
.s2-hp .seg{display:flex;align-items:center;justify-content:space-between;padding:0 11px;border-radius:3px;color:#07111B;line-height:1;white-space:nowrap;position:relative;overflow:hidden;}
.s2-hp .seg b{font:700 18px/1 var(--grotesk);letter-spacing:1px;}
.s2-hp .seg span{font:600 16px/1 var(--grotesk);letter-spacing:.4px;}
.s2-hp .seg.p1{background:${LIME};}
.s2-hp .seg.p2{background:${CREAM};}
.s2-hp .seg.p3{background:${EMBER};}
.s2-hp .seg::after{content:"";position:absolute;inset:0;background:repeating-linear-gradient(115deg,transparent 0 9px,rgba(7,17,27,.07) 9px 10px);pointer-events:none;}

.s2-phases{flex:none;margin-top:11px;display:flex;flex-direction:column;gap:12px;}
.s2-phase{position:relative;display:flex;align-items:stretch;gap:14px;padding:17px 16px 17px 16px;border-radius:6px;border:1px solid var(--hair);border-left:3px solid var(--pc);
  background:linear-gradient(100deg,rgba(19,38,54,.95) 0%,rgba(12,27,41,.9) 55%,rgba(9,22,34,.86) 100%);
  box-shadow:0 10px 26px rgba(0,0,0,.22), inset 0 1px 0 rgba(242,237,223,.05);}
.s2-phase .ph-id{width:156px;flex:none;display:flex;flex-direction:column;align-items:flex-start;}
.s2-phase .ph-top{display:flex;align-items:baseline;gap:9px;white-space:nowrap;}
.s2-phase .pno{font:700 38px/1 var(--grotesk);letter-spacing:1px;color:var(--pc);}
.s2-phase .ptime{font-size:16px;color:#8FA3AD;line-height:1;}
.s2-phase .pname{font-family:var(--display);font-size:31px;line-height:1.2;color:var(--cream);letter-spacing:2px;margin-top:7px;white-space:nowrap;}
.s2-phase .prange{font:600 18px/1 var(--grotesk);color:var(--pc);letter-spacing:.6px;margin-top:6px;white-space:nowrap;}
.s2-phase .pem{margin-top:auto;padding-top:4px;}
.s2-phase .pem svg{width:76px;height:52px;}
.s2-phase .ph-main{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;}
.s2-phase .atk{display:flex;align-items:flex-start;gap:10px;padding:6px 0;border-top:1px solid rgba(242,237,223,.1);}
.s2-phase .atk:first-child{border-top:0;padding-top:1px;}
.s2-phase .atk:last-child{padding-bottom:1px;}
.s2-phase .an{width:118px;flex:none;display:flex;align-items:center;gap:7px;font-size:20px;line-height:1.4;font-weight:700;color:var(--cream);letter-spacing:.3px;white-space:nowrap;}
.s2-phase .an i{width:21px;height:21px;flex:none;border-radius:50%;border:1.2px solid var(--pc);color:var(--pc);font:700 16px/1 var(--grotesk);font-style:normal;display:inline-flex;align-items:center;justify-content:center;padding-bottom:1px;}
.s2-phase .atk p{flex:1;font-size:19px;line-height:1.42;color:#B5C5CB;letter-spacing:.1px;}
.s2-phase .ph-win{width:188px;flex:none;border-left:1px solid rgba(210,242,107,.26);padding-left:13px;display:flex;flex-direction:column;justify-content:center;}
.s2-phase .wt{display:flex;align-items:center;gap:6px;font-size:18px;line-height:1;font-weight:700;letter-spacing:1.2px;color:var(--pc);margin-bottom:7px;white-space:nowrap;}
.s2-phase .wt svg{width:17px;height:17px;flex:none;}
.s2-phase .wi{position:relative;padding-left:12px;font-size:18px;line-height:1.42;color:#C3D0D4;letter-spacing:.1px;margin-top:5px;}
.s2-phase .wi::before{content:"";position:absolute;left:0;top:8px;width:5px;height:5px;border-radius:50%;background:var(--pc);}
.s2-phase .wi b{font-weight:700;color:var(--cream);}
.s2-alert{flex:none;margin-top:14px;display:flex;align-items:center;gap:11px;padding:11px 15px;border:1px dashed rgba(255,107,69,.6);border-radius:5px;background:linear-gradient(90deg,rgba(255,107,69,.11),rgba(255,107,69,.035));}
.s2-alert .lab{flex:none;display:flex;align-items:center;gap:7px;font-size:18px;font-weight:700;color:#FF9071;letter-spacing:.5px;white-space:nowrap;}
.s2-alert .lab svg{width:20px;height:20px;flex:none;}
.s2-alert p{font-size:20px;line-height:1.4;color:#ECE5D7;letter-spacing:.15px;white-space:nowrap;}
`;

const S2_PHASES = [
  {
    p: 'P1', name: '日冕展开', range: '100% → 70%', time: '约 2 分钟', color: LIME,
    atks: [
      ['日珥横扫', '朝抬手反方向绕背，贴住左后腿外侧；被扫到叠 1 层灼烧。'],
      ['追踪耀斑', '火球逼近时侧前闪避穿过，别向后跑；爆炸后原地停 1 秒。'],
      ['日轮坠落', '红圈亮起默数 1 秒再二段跳，落地立刻离开焦痕。'],
    ],
    wins: [['4 秒', '｜横扫收招硬直，贴身打日核。'], ['6 秒', '｜耀斑三连全爆后跪地，开聚能射线。']],
    icon: `<svg viewBox="0 0 76 52" aria-hidden="true"><circle cx="30" cy="26" r="10.5" fill="${LIME}"/><g stroke="${LIME}" stroke-width="2" stroke-linecap="round"><path d="M30 5v7M30 40v7M9 26h7M44 26h7M15 11l5 5M40 36l5 5M16 41l5-5M40 16l5-5"/></g><path d="M54 42 Q68 32 61 12" fill="none" stroke="${EMBER}" stroke-width="2" stroke-dasharray="3 4"/><circle cx="61" cy="12" r="2.6" fill="${EMBER}"/></svg>`,
  },
  {
    p: 'P2', name: '蚀影分光', range: '70% → 35%', time: '约 2 分 30 秒', color: CREAM,
    atks: [
      ['三角光牢', '顺时针贴外圈跑，光墙合拢前翻滚穿过缝隙；别停脚。'],
      ['日蚀脉冲', '两圈扩散环，第一圈是虚影；第二圈亮起时迎面闪避穿过。'],
      ['蚀影突刺', '看影子辨真身，朝真身背后闪；分身落地没有伤害判定。'],
    ],
    wins: [['6 秒', '｜光牢合拢落空，真身僵直。'], ['5 秒', '｜第二圈脉冲散尽，真身落地；只打真身。']],
    icon: `<svg viewBox="0 0 76 52" aria-hidden="true"><circle cx="38" cy="26" r="19" fill="none" stroke="${CREAM}" stroke-opacity=".28" stroke-width="1.4" stroke-dasharray="3 4"/><circle cx="18" cy="27" r="7" fill="${CREAM}" opacity=".38"/><circle cx="58" cy="27" r="7" fill="${CREAM}" opacity=".38"/><circle cx="38" cy="9" r="6.5" fill="${CREAM}" opacity=".38"/><circle cx="38" cy="27" r="8.5" fill="${CREAM}"/><circle cx="38" cy="27" r="3" fill="#07111B"/><path d="M13 9 L22 17 M63 9 L54 17" stroke="${EMBER}" stroke-width="1.8" stroke-linecap="round"/></svg>`,
  },
  {
    p: 'P3', name: '黑日坠临', range: '35% → 0%', time: '约 2 分钟', color: EMBER,
    atks: [
      ['黑日引力', '被吸向中心时躲到陨石掩体后；每块掩体只能挡一次。'],
      ['流星雨', '看地面橙圈，沿 1 点钟方向空隙斜穿，别走直线。'],
      ['终焉射线', '两道反向光束，跟着同向走位；不要翻滚，被扫到即死。'],
    ],
    wins: [['5 秒', '｜引力爆发后核心过载，绕背输出。'], ['7 秒', '｜掩体碎裂后射线停转，抢打胸口。']],
    icon: `<svg viewBox="0 0 76 52" aria-hidden="true"><circle cx="38" cy="26" r="23" fill="none" stroke="${EMBER}" stroke-opacity=".38" stroke-width="1.5" stroke-dasharray="2.5 4.5"/><circle cx="38" cy="26" r="15" fill="#050C13" stroke="${EMBER}" stroke-width="2.4"/><circle cx="38" cy="26" r="4" fill="${EMBER}"/><path d="M38 2v7M38 43v7M7 26h7M62 26h7" stroke="${EMBER}" stroke-width="1.8" stroke-linecap="round"/><path d="M38 6l-4 5h8zM38 46l-4-5h8z" fill="${EMBER}"/></svg>`,
  },
];

const S2_HTML = (() => {
  const cards = S2_PHASES.map((ph) => `
    <article class="s2-phase" style="--pc:${ph.color}">
      <div class="ph-id">
        <div class="ph-top"><span class="pno">${ph.p}</span><span class="ptime">${ph.time}</span></div>
        <div class="pname">${ph.name}</div>
        <div class="prange">${ph.range}</div>
        <div class="pem">${ph.icon}</div>
      </div>
      <div class="ph-main">
        ${ph.atks.map(([name, how], i) => `<div class="atk"><span class="an"><i>${i + 1}</i>${name}</span><p>${how}</p></div>`).join('')}
      </div>
      <div class="ph-win">
        <div class="wt"><svg viewBox="0 0 17 17" aria-hidden="true"><path d="M9.6 1.2 L2.6 9.6 H7.7 L6.9 15.8 L14.4 6.9 H9.1 Z" fill="${ph.color}"/></svg>输出窗口</div>
        ${ph.wins.map(([t, d]) => `<div class="wi"><b>${t}</b>${d}</div>`).join('')}
      </div>
    </article>`).join('');
  const body = `
  <section class="s2-title">
    <div class="ss-kicker"><span class="pill">BOSS FILE</span><span class="cn">熔炉核心 · 最终首领</span><span class="rule"></span><span class="end">NO-HIT RUN / 09 MOVES</span></div>
    <h1 class="ss-h1"><em>无伤攻略</em><span class="sep"></span>蚀日者三阶段</h1>
    <p class="ss-dek">三阶段共 9 个技能：躲法只看抬手，输出只抢白核；转场别乱交闪避。</p>
  </section>
  <section class="s2-hp" data-fit>
    <div class="hp-meta">
      <div class="l"><span class="lab">BOSS HP</span><span class="nm">蚀日者 · 日冕形态</span><b>865,000</b></div>
      <div class="r"><span>弱点 <b>胸口日核</b></span><i></i><span>推荐装等 <b>48</b></span><i></i><span>无伤时长 <b>6–8 分钟</b></span></div>
    </div>
    <div class="hp-bar">
      <div class="seg p1" style="flex:30"><b>P1</b><span>100% → 70%</span></div>
      <div class="seg p2" style="flex:35"><b>P2</b><span>70% → 35%</span></div>
      <div class="seg p3" style="flex:35"><b>P3</b><span>35% → 0%</span></div>
    </div>
  </section>
  <section class="s2-phases">${cards}</section>
  <div class="s2-alert">
    <span class="lab"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.5 L18.5 16.5 H1.5 Z" fill="none" stroke="#FF9071" stroke-width="1.7" stroke-linejoin="round"/><path d="M10 7 V11.6" stroke="#FF9071" stroke-width="1.9" stroke-linecap="round"/><circle cx="10" cy="14" r="1.1" fill="#FF9071"/></svg>灭团点 · P2→P3</span>
    <p>转场连放两圈脉冲，第二圈才掉血；闪避别交在光牢里。</p>
  </div>`;
  return ssPage({ no: 'SG-02', idx: '02', body, extraCss: S2_CSS }).html;
})();

/* ═══════════════════════════════════════════════════════════════════════
   03 · 毕业配装｜热能流词条优先级
   ═══════════════════════════════════════════════════════════════════════ */

const S3_CSS = `
.s3-title{flex:none;margin-top:16px;}
.s3-trow{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:8px;}
.s3-trow .ss-h1{font-size:64px;}
.s3-trow .ss-h1 .sep{height:46px;margin:0 15px;transform:translateY(-7px);}
.s3-prio{flex:none;padding:2px 0 5px 16px;border-left:1px solid rgba(210,242,107,.34);margin-bottom:3px;}
.s3-prio .pl{display:block;font:600 16px/1 var(--grotesk);letter-spacing:1.6px;color:#9CB0BB;white-space:nowrap;}
.s3-prio .pl b{font-family:var(--body);font-weight:400;letter-spacing:1.2px;color:#CBD6D9;margin-left:4px;}
.s3-prio .pv{display:flex;align-items:center;gap:6px;margin-top:9px;white-space:nowrap;line-height:1;}
.s3-prio .pv b{font-size:22px;font-weight:700;color:var(--cream);letter-spacing:.4px;}
.s3-prio .pv b:first-child{color:var(--lime);}
.s3-prio .pv i{font:500 20px/1 var(--grotesk);font-style:normal;color:#7E98A4;margin:0 1px;transform:translateY(-1px);}
.s3-title .ss-dek{margin-top:7px;}

.s3-top{flex:none;display:flex;gap:12px;margin-top:14px;align-items:stretch;}
.s3-ph{flex:none;height:38px;padding:0 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;border-bottom:1px solid var(--hair);white-space:nowrap;}
.s3-ph .l{display:flex;align-items:center;gap:7px;font:600 16px/1 var(--grotesk);letter-spacing:1.8px;color:var(--lime);}
.s3-ph .l i{width:6px;height:6px;background:var(--lime);transform:rotate(45deg);display:inline-block;flex:none;}
.s3-ph .l span{font-family:var(--body);font-weight:400;letter-spacing:1.1px;color:#D4DEE0;font-size:17px;}
.s3-ph .r{font:500 16px/1 var(--grotesk);letter-spacing:.8px;color:#8FA4AE;}
.s3-ph .r.note{font-family:var(--body);font-weight:400;letter-spacing:.2px;font-size:17px;color:#C7D3D6;}

.s3-weapon{width:306px;flex:none;display:flex;flex-direction:column;}
.s3-wbody{flex:1;display:flex;flex-direction:column;padding:6px 14px 12px;background:radial-gradient(180px 90px at 50% 28%,rgba(210,242,107,.13),transparent 72%);}
.s3-wbody .gun-wrap{height:98px;display:flex;align-items:center;justify-content:center;}
.s3-wbody .gun-wrap svg{width:270px;height:96px;}
.s3-wbody .wname{font-size:25px;font-weight:700;color:var(--cream);letter-spacing:.8px;line-height:1.25;margin-top:3px;white-space:nowrap;}
.s3-wbody .wsub{font-size:17px;color:#9FB2BB;line-height:1.2;margin-top:6px;white-space:nowrap;}
.s3-wbody .wchips{display:flex;gap:6px;margin-top:auto;padding-top:9px;white-space:nowrap;}
.s3-wbody .wchips span{font-size:16px;line-height:1;color:#D9E6B5;border:1px solid rgba(210,242,107,.32);border-radius:2px;padding:5px 6px 5px;background:rgba(210,242,107,.06);letter-spacing:.1px;}

.s3-stats{flex:1;min-width:0;display:flex;flex-direction:column;}
.s3-sbody{flex:1;display:flex;flex-direction:column;justify-content:center;padding:6px 14px 8px;}
.s3-srow{display:grid;grid-template-columns:96px 82px 1fr 92px;align-items:center;column-gap:9px;height:29px;}
.s3-srow .sl{font-size:18px;color:#D6DFDF;letter-spacing:.3px;white-space:nowrap;}
.s3-srow .sv{font:700 22px/1 var(--grotesk);color:var(--cream);letter-spacing:.2px;text-align:right;white-space:nowrap;}
.s3-srow .st{font-size:16px;color:#899EA8;text-align:right;white-space:nowrap;letter-spacing:.1px;}
.s3-srow .sbar{height:6px;border-radius:3px;background:rgba(242,237,223,.1);overflow:hidden;position:relative;}
.s3-srow .sbar i{display:block;height:100%;border-radius:3px;background:#9BB0BA;}
.s3-srow.hot .sl{color:#F0EEE4;font-weight:700;}
.s3-srow.hot .sv{color:var(--lime);}
.s3-srow.hot .sbar i{background:linear-gradient(90deg,#9FC44A,${LIME});}
.s3-srow.hot .sbar::after{content:"";position:absolute;top:0;bottom:0;width:1px;background:rgba(7,17,27,.75);}

.s3-affix{flex:none;margin-top:14px;}
.s3-affix .agrid{padding:0 16px 4px;}
.s3-affix .ahead,.s3-affix .arow{display:grid;grid-template-columns:44px 170px 112px 1fr 52px;align-items:center;column-gap:9px;}
.s3-affix .ahead{height:32px;font-size:16px;color:#8196A1;letter-spacing:1.2px;border-bottom:1px solid rgba(242,237,223,.16);white-space:nowrap;}
.s3-affix .ahead span:last-child{text-align:center;}
.s3-affix .arow{min-height:47px;padding:5px 0;border-bottom:1px solid rgba(242,237,223,.09);}
.s3-affix .arow:last-child{border-bottom:0;}
.s3-affix .arow.t0{background:linear-gradient(90deg,rgba(210,242,107,.085),rgba(210,242,107,.015) 62%,transparent);margin:0 -16px;padding-left:16px;padding-right:16px;grid-template-columns:44px 170px 112px 1fr 52px;}
.s3-affix .rk{font:700 22px/1 var(--grotesk);color:#E9E5D8;letter-spacing:.4px;}
.s3-affix .arow.t0 .rk{color:var(--lime);}
.s3-affix .arow.t1 .rk{color:#F0EDE2;}
.s3-affix .arow.t2 .rk{color:#93A7B1;}
.s3-affix .aw{font-size:20px;font-weight:700;color:var(--cream);letter-spacing:.2px;white-space:nowrap;}
.s3-affix .at{font:600 18px/1.2 var(--grotesk),var(--body);color:#C9D6DA;white-space:nowrap;letter-spacing:.2px;}
.s3-affix .ay{font-size:18px;line-height:1.42;color:#B3C3C9;letter-spacing:.1px;}
.s3-affix .tier{justify-self:center;display:inline-flex;align-items:center;justify-content:center;min-width:50px;height:26px;border-radius:2px;font:700 16px/1 var(--grotesk);letter-spacing:.6px;padding:0 5px;white-space:nowrap;}
.s3-affix .tier.t0{background:var(--lime);color:#07111B;}
.s3-affix .tier.t1{border:1px solid rgba(210,242,107,.6);color:var(--lime);}
.s3-affix .tier.t2{border:1px solid rgba(160,179,189,.55);color:#B2C2C9;}
.s3-affix .tier.tx{border:1px dashed rgba(140,160,171,.55);color:#93A7B1;}

.s3-bottom{flex:none;display:flex;gap:12px;margin-top:12px;align-items:stretch;}
.s3-set{width:368px;flex:none;display:flex;flex-direction:column;}
.s3-set .sbody{flex:1;padding:9px 14px 11px;}
.s3-set .sname{font-size:22px;font-weight:700;color:var(--cream);letter-spacing:.4px;line-height:1.3;white-space:nowrap;}
.s3-set .sname span{font-weight:400;font-size:18px;color:#A9BCC4;margin-left:3px;}
.s3-set .sline{display:flex;align-items:flex-start;gap:8px;margin-top:6px;font-size:18px;line-height:1.42;color:#BDCCD1;letter-spacing:.1px;}
.s3-set .sline b{flex:none;font:700 16px/1.55 var(--grotesk),var(--body);color:var(--lime);width:44px;white-space:nowrap;}
.s3-save{flex:1;min-width:0;display:flex;flex-direction:column;}
.s3-save .sbody{flex:1;display:flex;flex-direction:column;justify-content:center;padding:8px 14px 10px;}
.s3-save .sli{display:flex;align-items:baseline;gap:8px;font-size:18px;line-height:1.45;color:#C4D1D5;white-space:nowrap;letter-spacing:.05px;}
.s3-save .sli + .sli{margin-top:4px;}
.s3-save .sli b{flex:none;font:700 16px/1 var(--grotesk);color:#FF8F70;letter-spacing:.6px;}
.s3-save .sli em{font-style:normal;color:var(--cream);font-weight:700;}

.s3-loop{flex:none;margin-top:10px;display:flex;align-items:center;gap:10px;height:44px;padding:0 14px;border:1px solid rgba(210,242,107,.3);border-radius:5px;background:linear-gradient(90deg,rgba(210,242,107,.09),rgba(210,242,107,.025));white-space:nowrap;}
.s3-loop .lab{display:flex;align-items:center;gap:7px;font-size:18px;font-weight:700;color:var(--lime);letter-spacing:.6px;flex:none;}
.s3-loop .lab svg{width:19px;height:19px;flex:none;}
.s3-loop .steps{display:flex;align-items:center;gap:8px;font-size:18px;color:#E6E9DD;letter-spacing:.1px;}
.s3-loop .steps i{font:500 17px/1 var(--grotesk);font-style:normal;color:#7D97A3;margin:0 1px;}
.s3-loop .steps b{color:var(--cream);font-weight:700;}
`;

const S3_GUN = `<svg viewBox="0 0 270 96" aria-hidden="true">
  <defs>
    <linearGradient id="s3gun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A5266"/><stop offset="1" stop-color="#0B2030"/></linearGradient>
    <radialGradient id="s3core" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#FBFFE0"/><stop offset=".55" stop-color="${LIME}"/><stop offset="1" stop-color="${LIME}" stop-opacity=".25"/></radialGradient>
  </defs>
  <g stroke="rgba(242,237,223,.16)" stroke-width="1"><path d="M6 12H172" stroke-dasharray="2 6"/><path d="M6 90H172" stroke-dasharray="2 6"/></g>
  <ellipse cx="136" cy="88" rx="102" ry="5" fill="${LIME}" opacity=".09"/>
  <!-- stock -->
  <path d="M6 48 L30 39 L56 40 L66 46 L66 58 L44 65 L24 59 L8 55 Z" fill="url(#s3gun)" stroke="#F2EDDF" stroke-opacity=".58" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M24 48 L52 45" stroke="${LIME}" stroke-opacity=".6" stroke-width="1.5" stroke-linecap="round"/>
  <!-- receiver -->
  <path d="M62 38 L152 32 L176 36 L180 44 L180 54 L158 61 L74 63 L64 55 Z" fill="url(#s3gun)" stroke="${LIME}" stroke-width="1.7" stroke-linejoin="round"/>
  <!-- top rail + optic -->
  <rect x="90" y="27" width="52" height="6" rx="2" fill="#0B2030" stroke="#F2EDDF" stroke-opacity=".62" stroke-width="1.2"/>
  <circle cx="116" cy="21" r="7" fill="#0B2030" stroke="${LIME}" stroke-width="2"/><path d="M116 11V15M116 27V31M106 21H110M122 21H126" stroke="${LIME}" stroke-width="1.5" stroke-linecap="round"/>
  <!-- handguard -->
  <path d="M180 38 L238 37 L246 42 L246 50 L180 53 Z" fill="url(#s3gun)" stroke="#F2EDDF" stroke-opacity=".58" stroke-width="1.4" stroke-linejoin="round"/>
  <g stroke="${LIME}" stroke-width="1.9" stroke-linecap="round"><path d="M198 42v6M210 41.5v6M222 41v6"/></g>
  <!-- barrel + muzzle -->
  <rect x="246" y="42" width="13" height="8" fill="#17384C" stroke="#F2EDDF" stroke-opacity=".62" stroke-width="1.2"/>
  <rect x="257" y="38.5" width="8" height="15" rx="2" fill="${LIME}"/>
  <!-- heat core -->
  <circle cx="154" cy="46" r="12.5" fill="none" stroke="${LIME}" stroke-opacity=".38" stroke-width="1.5"/>
  <circle cx="154" cy="46" r="8" fill="url(#s3core)"/>
  <path d="M154 39 L161 46 L154 53 L147 46 Z" fill="none" stroke="#0B1B28" stroke-width="1.3"/>
  <!-- magazine -->
  <path d="M102 62 L129 61 L138 84 L117 88 Z" fill="url(#s3gun)" stroke="${LIME}" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M111 69 L128 68 M114 76 L131 75" stroke="${LIME}" stroke-opacity=".58" stroke-width="1.5" stroke-linecap="round"/>
  <!-- grip -->
  <path d="M68 62 L86 61 L80 86 L62 82 Z" fill="url(#s3gun)" stroke="#F2EDDF" stroke-opacity=".58" stroke-width="1.4" stroke-linejoin="round"/>
  <path d="M68 68 L82 67 M66 74 L80 73" stroke="#F2EDDF" stroke-opacity=".28" stroke-width="1.4"/>
  <!-- tick details -->
  <g fill="${LIME}"><circle cx="80" cy="44" r="1.6"/><circle cx="86" cy="44" r="1.6"/></g>
  <path d="M140 63 L140 70 M134 67 H146" stroke="${LIME}" stroke-opacity=".55" stroke-width="1.2"/>
</svg>`;

const S3_STATS = [
  ['暴击率', '68%', 68, '阈值 ≥65%', true],
  ['暴击伤害', '214%', 82, '基准 200%', true],
  ['热能伤害', '+96%', 80, '独立乘区', true],
  ['冷却缩减', '38%', 76, '阈值 ≥35%', true],
  ['弱点增伤', '+45%', 75, 'Boss 向', false],
  ['过热效率', '24%', 60, '手感向', false],
];

const S3_AFFIX = [
  { rk: '01', name: '暴击率 / 暴伤', target: '65% / 200%+', why: '第一乘区，未满 65% 前别堆其他。', tier: 'T0', cls: 't0' },
  { rk: '02', name: '热能伤害', target: '+90% 起', why: '独立乘区，武器与核心必留。', tier: 'T0', cls: 't0' },
  { rk: '03', name: '冷却缩减', target: '35%–38%', why: '对齐 12 秒循环；超过 40% 收益断崖。', tier: 'T1', cls: 't1' },
  { rk: '04', name: '弱点增伤', target: '+45%', why: 'Boss 日核阶段收益最高，清怪换范围。', tier: 'T1', cls: 't1' },
  { rk: '05', name: '过热效率', target: '20%+', why: '手感向：长线作战可留一条。', tier: 'T2', cls: 't2' },
  { rk: '06', name: '护盾回复', target: '按需 1 条', why: '生存压力大时补一条即可。', tier: '可选', cls: 'tx' },
];

const S3_HTML = (() => {
  const stats = S3_STATS.map(([label, value, pct, target, hot]) => `<div class="s3-srow${hot ? ' hot' : ''}"><span class="sl">${label}</span><b class="sv">${value}</b><div class="sbar"><i style="width:${pct}%"></i></div><span class="st">${target}</span></div>`).join('');
  const rows = S3_AFFIX.map((a) => `<div class="arow ${a.cls}"><span class="rk">${a.rk}</span><span class="aw">${a.name}</span><span class="at">${a.target}</span><span class="ay">${a.why}</span><span class="tier ${a.cls}">${a.tier}</span></div>`).join('');
  const body = `
  <section class="s3-title">
    <div class="ss-kicker"><span class="pill">LOADOUT FILE</span><span class="cn">焚星者 · 60 级 · 版本 1.3「余烬重燃」</span><span class="rule"></span><span class="end">PYRO BUILD / SOLO &amp; RAID</span></div>
    <div class="s3-trow">
      <h1 class="ss-h1"><em>毕业配装</em><span class="sep"></span>热能流</h1>
      <div class="s3-prio"><span class="pl">词条优先级 <b>PRIORITY</b></span><div class="pv"><b>暴击</b><i>›</i><b>热能伤害</b><i>›</i><b>冷却缩减</b></div></div>
    </div>
    <p class="ss-dek">暴击是第一乘区，热能伤害决定上限，冷却缩减把爆发变成循环。</p>
  </section>
  <section class="s3-top">
    <div class="ss-panel s3-weapon" data-fit>
      <div class="s3-ph"><div class="l"><i></i>PRIMARY<span>主武器</span></div><div class="r">ITEM LV.60</div></div>
      <div class="s3-wbody">
        <div class="gun-wrap">${S3_GUN}</div>
        <div class="wname">熵隙 · 炽核步枪</div>
        <div class="wsub">神话级 · 热能突击步枪 · 调律 3 / 3</div>
        <div class="wchips"><span>灼心弹膛</span><span>暴击 +12%</span><span>过热 −8%</span></div>
      </div>
    </div>
    <div class="ss-panel s3-stats" data-fit>
      <div class="s3-ph"><div class="l"><i></i>STAT TARGETS<span>面板目标</span></div><div class="r">SOLO · 无队友增益</div></div>
      <div class="s3-sbody">${stats}</div>
    </div>
  </section>
  <section class="ss-panel s3-affix" data-fit>
    <div class="s3-ph"><div class="l"><i></i>AFFIX RANKING<span>词条刷取顺序</span></div><div class="r note">暴击 &gt; 热能伤害 &gt; 冷却缩减 · 前三优先</div></div>
    <div class="agrid">
      <div class="ahead"><span>顺位</span><span>词条</span><span>目标值</span><span>为什么排在这里</span><span>档位</span></div>
      ${rows}
    </div>
  </section>
  <section class="s3-bottom">
    <div class="ss-panel s3-set" data-fit>
      <div class="s3-ph"><div class="l"><i></i>SET BONUS<span>套装</span></div><div class="r">4 / 4</div></div>
      <div class="sbody">
        <div class="sname">余烬之心<span>· 四件套</span></div>
        <div class="sline"><b>2 件</b><span>热能伤害 +15%。</span></div>
        <div class="sline"><b>4 件</b><span>暴击附加「燃点」5 秒，叠满 3 层引爆 320% 热能伤害。</span></div>
      </div>
    </div>
    <div class="ss-panel s3-save" data-fit>
      <div class="s3-ph"><div class="l"><i></i>DON'T<span>替换避坑</span></div><div class="r">3 NOTES</div></div>
      <div class="sbody">
        <div class="sli"><b>01</b><span>冷却缩减别超 40%，多出的换<em>弱点增伤</em>。</span></div>
        <div class="sli"><b>02</b><span>没暴击的暴伤等于 0，先满 <em>65%</em> 再堆。</span></div>
        <div class="sli"><b>03</b><span>贴脸不吃弱点加成，站 <em>8 米外</em>打日核。</span></div>
      </div>
    </div>
  </section>
  <div class="s3-loop">
    <span class="lab"><svg viewBox="0 0 19 19" aria-hidden="true"><path d="M15.5 6.2 A6.5 6.5 0 1 0 16 10.5" fill="none" stroke="#D2F26B" stroke-width="1.8" stroke-linecap="round"/><path d="M16.6 2.6 L15.6 6.8 L11.6 5.4" fill="none" stroke="#D2F26B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>循环口诀</span>
    <div class="steps"><span>霜点挂<b>冷凝</b></span><i>→</i><span>过热射击叠 <b>3 层燃点</b></span><i>→</i><span><b>聚能射线</b>引爆</span><i>→</i><span>普攻填充 <b>4 秒</b></span></div>
  </div>`;
  return ssPage({ no: 'SG-03', idx: '03', body, extraCss: S3_CSS }).html;
})();

/* ═══════════════════════════════════════════════════════════════════════
   04 · 隐藏支线｜失落的航行日志
   ═══════════════════════════════════════════════════════════════════════ */

const S4_CSS = `
.s4-title{flex:none;margin-top:16px;}
.s4-title .ss-h1{font-size:64px;margin-top:8px;}
.s4-title .ss-h1 .sep{height:46px;margin:0 15px;transform:translateY(-7px);}
.s4-title .ss-dek{margin-top:6px;}

.s4-meta{flex:none;margin-top:13px;display:grid;grid-template-columns:1fr 1fr;gap:7px 28px;padding:10px 16px 11px;border-radius:5px;border:1px solid var(--hair);background:linear-gradient(90deg,rgba(18,36,51,.86),rgba(11,25,38,.72));}
.s4-meta .mi{display:flex;align-items:baseline;gap:9px;white-space:nowrap;min-width:0;}
.s4-meta .mk{flex:none;font-size:16px;line-height:1.5;color:#89A0AB;letter-spacing:1.2px;}
.s4-meta .mv{font-size:19px;line-height:1.5;font-weight:700;color:#EDEFE4;letter-spacing:.3px;}
.s4-meta .mv em{font-style:normal;color:var(--lime);font-family:var(--grotesk);font-weight:700;}

.s4-logs{flex:none;margin-top:16px;display:flex;flex-direction:column;gap:11px;}
.s4-log{position:relative;display:flex;align-items:center;gap:14px;padding:16px 16px 16px 15px;border-radius:6px;border:1px solid var(--hair);border-left:3px solid var(--lc);
  background:linear-gradient(100deg,rgba(18,37,53,.95) 0%,rgba(12,27,41,.9) 58%,rgba(9,22,34,.86) 100%);
  box-shadow:0 10px 24px rgba(0,0,0,.2), inset 0 1px 0 rgba(242,237,223,.05);}
.s4-log.last{background:linear-gradient(100deg,rgba(36,32,30,.62) 0%,rgba(14,26,38,.94) 42%,rgba(9,22,34,.9) 100%);}
.s4-log .lid{width:118px;flex:none;display:flex;flex-direction:column;align-items:flex-start;}
.s4-log .llab{display:flex;align-items:center;gap:6px;font:700 16px/1 var(--grotesk);letter-spacing:2.2px;color:var(--lc);white-space:nowrap;}
.s4-log .llab svg{width:18px;height:14px;flex:none;}
.s4-log .lnum{font:700 56px/1 var(--grotesk);letter-spacing:0px;color:var(--lc);margin-top:12px;}
.s4-log .lpill{margin-top:7px;display:inline-block;font-size:16px;line-height:1;font-weight:700;color:#DCE5E1;border:1px solid rgba(242,237,223,.28);border-radius:2px;padding:5px 8px 5px;white-space:nowrap;letter-spacing:.5px;}
.s4-log.last .lpill{border-color:rgba(255,107,69,.6);color:#FFB39E;}
.s4-log .lmid{flex:1;min-width:0;}
.s4-log .ltrow{display:flex;align-items:center;gap:10px;white-space:nowrap;}
.s4-log .ltitle{font-family:var(--display);font-size:29px;line-height:1.2;letter-spacing:1.6px;color:var(--cream);}
.s4-log .ltitle i{font-style:normal;color:var(--lc);margin-right:2px;font-family:var(--body);font-weight:400;}
.s4-log .lwarn{display:inline-flex;align-items:center;gap:5px;font-size:16px;line-height:1;font-weight:700;color:#FFB39E;border:1px solid rgba(255,107,69,.6);background:rgba(255,107,69,.12);border-radius:2px;padding:4px 7px 4px;letter-spacing:.2px;}
.s4-log .lq{font-size:20px;line-height:1.55;color:#DDE5E2;letter-spacing:.15px;margin-top:3px;}
.s4-log .lq .by{font-size:18px;color:#91A6B0;margin-left:4px;white-space:nowrap;}
.s4-log .lloc{display:flex;align-items:center;gap:6px;font-size:18px;line-height:1.4;color:#9FB3BD;margin-top:4px;white-space:nowrap;letter-spacing:.2px;}
.s4-log .lloc svg{width:15px;height:17px;flex:none;}
.s4-log .lloc b{color:#CBD8DC;font-weight:400;}
.s4-log .lright{width:234px;flex:none;border-left:1px solid rgba(242,237,223,.13);padding-left:14px;}
.s4-log .rlab{display:flex;align-items:center;gap:6px;font-size:16px;line-height:1;font-weight:700;letter-spacing:1.4px;color:var(--lc);margin-bottom:6px;white-space:nowrap;}
.s4-log .rlab i{width:5px;height:5px;border-radius:50%;background:var(--lc);display:inline-block;}
.s4-log .rtext{font-size:18px;line-height:1.5;color:#C2D0D5;letter-spacing:.1px;}

.s4-tip{flex:none;margin-top:13px;display:flex;align-items:center;gap:11px;padding:11px 15px;border:1px dashed rgba(210,242,107,.5);border-radius:5px;background:linear-gradient(90deg,rgba(210,242,107,.09),rgba(210,242,107,.025));}
.s4-tip .lab{flex:none;display:flex;align-items:center;gap:7px;font-size:18px;font-weight:700;color:var(--lime);letter-spacing:.6px;white-space:nowrap;}
.s4-tip .lab svg{width:19px;height:19px;flex:none;}
.s4-tip p{font-size:20px;line-height:1.4;color:#ECE5D7;letter-spacing:.15px;white-space:nowrap;}
`;

const S4_LOGS = [
  {
    n: '01', title: '偏航', color: LIME, pill: '起点',
    quote: '“第 41 日，导航星图被未知信号改写。我们偏离了航道 17 度。”', by: '—— 领航员 岑',
    loc: '风蚀峡谷 · 长庚号驾驶舱（E-03）',
    trig: '调查驾驶舱里的录音机，读完自动获得「权限卡」；无需战斗。',
  },
  {
    n: '02', title: '静默', color: CREAM, pill: '前置 01',
    quote: '“第 44 日，通讯频道只剩同一段 17 秒的底噪。它像是在等我们回应。”', by: '',
    loc: '观测站 · 废弃电台（F-06）',
    trig: '持权限卡关闭干扰源，在电台背面拾取；电台需主线「静默观测」后恢复供电。',
  },
  {
    n: '03', title: '回声', color: LIME, pill: '前置 02',
    quote: '“第 47 日，我们收到了自己的求救信号。时间戳是三天后。”', by: '—— 实习通讯员 禾',
    loc: '地下管廊 · 密封舱 B2（D-08）',
    trig: '带齐前两段日志，用「聚光」按 3→1→2 点亮星图刻痕；顺序错会重置。',
  },
  {
    n: '04', title: '归航', color: EMBER, pill: '前置 03', last: true, warn: '唯一易漏 · 战前拿',
    quote: '“第 52 日，我们没有返航。但如果你读到了这里，请替我们把灯点亮。”', by: '',
    loc: '熔炉核心 · 祭坛左侧回廊（H-12）',
    trig: '带齐前三段日志，在 Boss 战前调查「无名碑」；开战后回廊封锁，只能下周目。',
  },
];

const S4_HTML = (() => {
  const wave = (c) => `<svg viewBox="0 0 18 14" aria-hidden="true"><g fill="${c}"><rect x="0" y="5" width="2" height="4" rx="1"/><rect x="4" y="2" width="2" height="10" rx="1"/><rect x="8" y="0" width="2" height="14" rx="1"/><rect x="12" y="4" width="2" height="6" rx="1"/><rect x="16" y="6" width="2" height="2" rx="1"/></g></svg>`;
  const pin = (c) => `<svg viewBox="0 0 15 17" aria-hidden="true"><path d="M7.5 1.2 C4.1 1.2 1.5 3.8 1.5 7.1 C1.5 11.2 7.5 15.9 7.5 15.9 C7.5 15.9 13.5 11.2 13.5 7.1 C13.5 3.8 10.9 1.2 7.5 1.2 Z" fill="none" stroke="${c}" stroke-width="1.5"/><circle cx="7.5" cy="7" r="2.1" fill="${c}"/></svg>`;
  const logs = S4_LOGS.map((l) => `
    <article class="s4-log${l.last ? ' last' : ''}" style="--lc:${l.color}">
      <div class="lid">
        <div class="llab">${wave(l.color)}LOG ${l.n}</div>
        <div class="lnum">${l.n}</div>
        <div class="lpill">${l.pill}</div>
      </div>
      <div class="lmid">
        <div class="ltrow"><div class="ltitle"><i>「</i>${l.title}<i>」</i></div>${l.warn ? `<span class="lwarn">${l.warn}</span>` : ''}</div>
        <p class="lq">${l.quote}${l.by ? `<span class="by">${l.by}</span>` : ''}</p>
        <div class="lloc">${pin(l.color)}<b>位置</b>${l.loc}</div>
      </div>
      <div class="lright">
        <div class="rlab"><i></i>触发条件</div>
        <p class="rtext">${l.trig}</p>
      </div>
    </article>`).join('');
  const body = `
  <section class="s4-title">
    <div class="ss-kicker"><span class="pill">HIDDEN QUEST</span><span class="cn">第三章 · 风蚀峡谷</span><span class="rule"></span><span class="end">4 LOGS / 1 HIDDEN ENDING</span></div>
    <h1 class="ss-h1"><em>隐藏支线</em><span class="sep"></span>失落的航行日志</h1>
    <p class="ss-dek">按 01 → 04 顺序读取；漏读任意一段，隐藏结局线索「余烬之外」当周目关闭。</p>
  </section>
  <section class="s4-meta">
    <div class="mi"><span class="mk">触发章节</span><span class="mv">第三章「风蚀峡谷」</span></div>
    <div class="mi"><span class="mk">接取地点</span><span class="mv">余烬哨站 · 档案员「鹭」</span></div>
    <div class="mi"><span class="mk">前置条件</span><span class="mv">完成主线「穿过冷却井」</span></div>
    <div class="mi"><span class="mk">任务奖励</span><span class="mv">星图残页 <em>×4</em> · 称号「拾星者」</span></div>
  </section>
  <section class="s4-logs">${logs}</section>
  <div class="s4-tip">
    <span class="lab"><svg viewBox="0 0 19 19" aria-hidden="true"><path d="M2 10.2 L7.2 15 L17 4.5" fill="none" stroke="#D2F26B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>交付</span>
    <p>读完回余烬哨站找档案员「鹭」交付，解锁隐藏结局前置「余烬之外」。</p>
  </div>`;
  return ssPage({ no: 'SG-04', idx: '04', body, extraCss: S4_CSS }).html;
})();

export const starseaPages = {
  'demo-starsea-01': { css: SS_CSS + S1_CSS, html: s1Html.html },
  'demo-starsea-02': { css: SS_CSS + S2_CSS, html: S2_HTML },
  'demo-starsea-03': { css: SS_CSS + S3_CSS, html: S3_HTML },
  'demo-starsea-04': { css: SS_CSS + S4_CSS, html: S4_HTML },
};
