// 苔原信号 — 极地生存 · 冰原科考手册系列（3 张）
// Palette: ice grey-blue paper, polar ink, cold cyan, theme ice-blue #9EC5FF,
// signal orange for hazards / key data. Heavy YaHei titles + Space Grotesk numerals.
import { rng } from './shared.mjs';

const C = {
  ink: '#132B3A', ink2: '#335367', muted: '#5D7A8B', cyan: '#2C8299', cyanD: '#1F6B80', orange: '#F26A2B',
  orangeD: '#C94F17', ice: '#9EC5FF', deep: '#122E3D', paper: '#F6F9F8',
};
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ───────────────────────── shared Tundra chrome ───────────────────────── */

const TU_CSS = `
.page.tu{
  --ink:${C.ink}; --ink2:${C.ink2}; --muted:${C.muted}; --cyan:${C.cyan}; --cyan-d:${C.cyanD}; --orange:${C.orange}; --orange-d:${C.orangeD}; --ice:${C.ice}; --deep:${C.deep};
  --line:rgba(19,43,58,.22); --hair:rgba(19,43,58,.12);
  --grotesk:'Space Grotesk','Microsoft YaHei',sans-serif; --body:'Microsoft YaHei',sans-serif;
  position:relative;width:900px;height:1200px;overflow:hidden;padding:28px 44px 24px;display:flex;flex-direction:column;color:var(--ink);font-family:var(--body);line-height:1.5;
  background:
    radial-gradient(120% 66% at 46% 0%, rgba(255,255,255,.8), transparent 62%),
    linear-gradient(172deg,#E4EEF2 0%,#DAE7EE 46%,#CEDEE8 100%);
}
.page.tu > *{position:relative;z-index:1;}
.page.tu > .tu-bg{position:absolute;inset:0;z-index:0;pointer-events:none;}
.page.tu::after{content:"";position:absolute;inset:0;z-index:4;pointer-events:none;opacity:.05;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)'/%3E%3C/svg%3E");}
.tu-head{flex:none;display:flex;align-items:center;justify-content:space-between;height:46px;padding-bottom:10px;border-bottom:1.7px solid var(--ink);position:relative;margin-bottom:5px;white-space:nowrap;}
.tu-head::after{content:"";position:absolute;left:0;right:0;bottom:-5px;height:1px;background:rgba(19,43,58,.32);}
.tu-brand{display:flex;align-items:center;gap:9px;}
.tu-brand .mark{width:31px;height:31px;flex:none;}
.tu-brand .cn{font-size:27px;font-weight:800;letter-spacing:2.6px;color:var(--ink);line-height:1;}
.tu-brand .en{font:700 16px/1 var(--grotesk);letter-spacing:2.4px;color:var(--cyan-d);transform:translateY(-1px);}
.tu-hr{display:flex;align-items:center;gap:9px;font-size:17px;line-height:1;color:var(--ink2);letter-spacing:1px;}
.tu-hr i{width:5px;height:5px;background:var(--orange);display:inline-block;transform:rotate(45deg);flex:none;}
.tu-hr .en{font:600 16px/1 var(--grotesk);letter-spacing:1.8px;color:var(--muted);}
.tu-hr .no{font:700 16px/1 var(--grotesk);letter-spacing:1.1px;color:var(--ink);border:1.5px solid var(--ink);padding:5px 8px 4px;border-radius:2px;background:rgba(158,197,255,.55);}
.tu-foot{flex:none;margin-top:auto;padding-top:9px;border-top:1px solid rgba(19,43,58,.4);display:flex;align-items:center;justify-content:space-between;gap:12px;color:#4B6B7D;font-size:16px;line-height:1.15;letter-spacing:.3px;white-space:nowrap;}
.tu-foot .mid{font:600 16px/1.1 var(--grotesk);letter-spacing:1.6px;color:#3F6174;}
.tu-foot .idx{font:700 16px/1.1 var(--grotesk);letter-spacing:1px;color:var(--ink);}
.tu-kicker{display:flex;align-items:center;gap:10px;white-space:nowrap;font-size:18px;line-height:1;letter-spacing:1.5px;}
.tu-kicker .pill{background:var(--ink);color:#F2F7F6;font:700 16px/1 var(--grotesk);letter-spacing:1.8px;padding:5px 8px 4px;border-radius:2px;}
.tu-kicker .cn{font-weight:700;color:var(--ink);letter-spacing:1.6px;}
.tu-kicker .rule{flex:1;height:1px;background:linear-gradient(90deg,rgba(19,43,58,.45),rgba(19,43,58,.06));}
.tu-kicker .end{font:600 16px/1 var(--grotesk);letter-spacing:2px;color:var(--cyan-d);}
.tu-h1{font-family:var(--body);font-weight:800;font-size:68px;line-height:1.12;letter-spacing:.5px;color:var(--ink);white-space:nowrap;display:flex;align-items:baseline;margin-top:8px;}
.tu-h1 em{font-style:normal;color:var(--orange-d);}
.tu-h1 .sep{display:inline-block;width:2px;height:48px;background:var(--ink);margin:0 17px;transform:translateY(-7px);flex:none;}
.tu-dek{font-size:21px;line-height:1.55;color:#294A5E;letter-spacing:.2px;margin-top:5px;}
.tu-panel{position:relative;border:1.4px solid var(--ink);border-radius:3px;background:rgba(248,251,250,.93);box-shadow:4px 4px 0 rgba(19,43,58,.12);}
.tu-chart .c-grid{font:500 16px 'Space Grotesk','Microsoft YaHei',sans-serif;fill:#5D7A8B;}
.tu-chart .c-val{font:700 16px 'Space Grotesk','Microsoft YaHei',sans-serif;fill:#132B3A;}
.tu-chart .c-day{font:700 16px 'Space Grotesk','Microsoft YaHei',sans-serif;fill:#48697C;letter-spacing:.6px;}
`;

function tuBg(seed = 1) {
  const r = rng(seed * 977 + 3);
  // fine survey grid
  let grid = '';
  for (let x = 30; x < 900; x += 58) grid += `<path d="M${x} 0V1200"/>`;
  for (let y = 24; y < 1200; y += 58) grid += `<path d="M0 ${y}H900"/>`;
  // flowing contour-like lines
  let lines = '';
  for (let i = 0; i < 8; i++) {
    const y0 = 70 + i * 148 + (r() * 46 - 23);
    let d = `M-20 ${y0.toFixed(1)}`;
    for (let x = 0; x <= 900; x += 90) {
      const y1 = y0 + Math.sin(i * 1.1 + (x + 45) / 118) * 32 + (r() * 26 - 13);
      const y2 = y0 + Math.cos(i * 0.8 + (x + 90) / 88) * 24 + (r() * 20 - 10);
      d += ` Q ${x + 45} ${y1.toFixed(1)} ${x + 90} ${y2.toFixed(1)}`;
    }
    lines += `<path d="${d}" fill="none" stroke="#2C8299" stroke-opacity="${(0.065 + r() * 0.04).toFixed(3)}" stroke-width="1.2"/>`;
  }
  let marks = '';
  for (let i = 0; i < 12; i++) {
    const x = 30 + Math.floor(r() * 14) * 58, y = 24 + Math.floor(r() * 19) * 58;
    marks += `<path d="M${x - 5} ${y}H${x + 5}M${x} ${y - 5}V${y + 5}" stroke="#132B3A" stroke-opacity=".2" stroke-width="1.1"/>`;
  }
  return `<svg class="tu-bg" viewBox="0 0 900 1200" preserveAspectRatio="none" aria-hidden="true"><g stroke="#132B3A" stroke-opacity=".04" stroke-width="1">${grid}</g>${lines}${marks}</svg>`;
}

function tuPage({ sheet, idx, body, extraCss = '' }) {
  const mark = `<svg class="mark" viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="#132B3A" stroke-width="2.3" stroke-linecap="round"><path d="M10.5 9.5 A10 10 0 0 0 10.5 22.5"/><path d="M5.5 5.5 A15 15 0 0 0 5.5 26.5"/></g><g fill="none" stroke="#2C8299" stroke-width="2.3" stroke-linecap="round"><path d="M21.5 9.5 A10 10 0 0 1 21.5 22.5"/><path d="M26.5 5.5 A15 15 0 0 1 26.5 26.5"/></g><circle cx="16" cy="16" r="3.6" fill="${C.orange}"/><path d="M16 20V29.5" stroke="#132B3A" stroke-width="2.3" stroke-linecap="round"/></svg>`;
  return `<div class="page tu" id="page">
  ${tuBg(Number(idx))}
  <header class="tu-head">
    <div class="tu-brand">${mark}<span class="cn">苔原信号</span><span class="en">TUNDRA SIGNAL</span></div>
    <div class="tu-hr"><span>极地生存手册</span><i></i><span class="en">FIELD MANUAL</span><span class="no">SHEET ${sheet}</span></div>
  </header>
  ${body}
  <footer class="tu-foot"><span>拾略 · 示例攻略图 / SAMPLE</span><span class="mid">TUNDRA SIGNAL · 冰原科考档案</span><span class="idx">${idx} / 03</span></footer>
</div>`;
}

/* ═══════════════════════════════════════════════════════════════════════
   01 · 极寒生存｜前 7 天物资表
   ═══════════════════════════════════════════════════════════════════════ */

const T1_CSS = `
.t1-title{flex:none;margin-top:14px;}
.t1-title .tu-h1{font-size:67px;}
.t1-facts{flex:none;display:flex;margin-top:12px;border:1.4px solid var(--ink);border-radius:3px;background:rgba(248,251,250,.9);box-shadow:4px 4px 0 rgba(19,43,58,.1);overflow:hidden;}
.t1-facts .tf{flex:1;padding:7px 10px 7px 11px;border-left:1px solid var(--hair);white-space:nowrap;min-width:0;}
.t1-facts .tf:first-child{border-left:0;}
.t1-facts .tf .fl{display:block;font:600 16px/1.2 var(--grotesk);letter-spacing:1.4px;color:var(--cyan-d);}
.t1-facts .tf .fl b{font-family:var(--body);font-weight:700;letter-spacing:.8px;margin-right:4px;}
.t1-facts .tf .fv{display:block;font-size:17px;line-height:1.45;font-weight:700;color:var(--ink);letter-spacing:.05px;margin-top:2px;}
.t1-facts .tf .fv em{font:700 18px/1 var(--grotesk);font-style:normal;color:var(--orange-d);letter-spacing:.2px;}

.t1-table{flex:none;margin-top:13px;padding:0 12px;}
.t1-row{display:grid;grid-template-columns:86px 178px 1fr 148px 68px;align-items:center;column-gap:8px;}
.t1-thead{height:34px;border-bottom:1.5px solid var(--ink);font-size:16px;line-height:1;color:#476779;letter-spacing:.8px;font-weight:700;}
.t1-thead .r{text-align:right;}
.t1-trow{padding:6px 0;border-bottom:1px solid var(--hair);min-height:64px;}
.t1-trow:last-child{border-bottom:0;}
.t1-trow.key{background:linear-gradient(90deg,rgba(242,106,43,.085),rgba(242,106,43,.02) 68%,transparent);margin:0 -12px;padding-left:12px;padding-right:12px;box-shadow:inset 3px 0 0 var(--orange);}
.t1-trow.rest{background:linear-gradient(90deg,rgba(158,197,255,.26),rgba(158,197,255,.05) 70%,transparent);margin:0 -12px;padding-left:12px;padding-right:12px;box-shadow:inset 3px 0 0 var(--cyan);}
.t1-trow .d b{display:block;font:700 25px/1 var(--grotesk);letter-spacing:.4px;color:var(--ink);}
.t1-trow .d span{display:block;font-size:16px;line-height:1.3;color:var(--muted);margin-top:4px;white-space:nowrap;letter-spacing:.2px;}
.t1-trow.key .d b{color:var(--orange-d);}
.t1-trow .r-main{display:block;font-size:18px;line-height:1.3;font-weight:700;color:var(--ink);white-space:nowrap;letter-spacing:.1px;}
.t1-trow .r-sub{display:block;font:600 16px/1.35 var(--grotesk),var(--body);color:var(--muted);margin-top:2px;white-space:nowrap;letter-spacing:.2px;}
.t1-trow .sup{display:flex;flex-wrap:wrap;gap:4px 5px;}
.t1-trow .chip{display:inline-flex;align-items:center;height:24px;padding:0 6px;border:1px solid rgba(19,43,58,.3);border-radius:2px;background:rgba(158,197,255,.22);font-size:16px;line-height:1;font-weight:700;color:var(--ink);white-space:nowrap;letter-spacing:0;}
.t1-trow .chip.hot{border-color:rgba(201,79,23,.55);background:rgba(242,106,43,.12);color:var(--orange-d);}
.t1-trow .ret b{display:block;font:700 21px/1.15 var(--grotesk),var(--body);color:var(--ink);white-space:nowrap;letter-spacing:.2px;}
.t1-trow .ret span{display:block;font-size:16px;line-height:1.35;color:var(--muted);margin-top:2px;white-space:nowrap;letter-spacing:.1px;}
.t1-trow .temp{text-align:right;font:700 21px/1 var(--grotesk);color:var(--cyan-d);white-space:nowrap;letter-spacing:.2px;}
.t1-trow .temp.cold{color:var(--orange-d);}

.t1-temp{flex:none;margin-top:12px;padding:0 12px 2px;}
.t1-temp .th{display:flex;align-items:center;justify-content:space-between;height:34px;border-bottom:1px solid var(--hair);white-space:nowrap;}
.t1-temp .th .l{display:flex;align-items:center;gap:8px;font-size:18px;font-weight:700;color:var(--ink);letter-spacing:.6px;}
.t1-temp .th .l i{display:inline-block;width:18px;height:4px;background:var(--orange);flex:none;}
.t1-temp .th .l span{font:600 16px/1 var(--grotesk);letter-spacing:1.8px;color:var(--cyan-d);font-weight:600;}
.t1-temp .th .r{font-size:16px;color:#48697C;letter-spacing:.2px;}
.t1-temp .th .r b{font:700 17px/1 var(--grotesk);color:var(--orange-d);}
.t1-temp svg.chart{display:block;width:100%;height:106px;}

.t1-rules{flex:none;margin-top:12px;}
.t1-rules .rh{display:flex;align-items:center;gap:9px;white-space:nowrap;height:24px;margin-bottom:6px;}
.t1-rules .rh b{font-size:19px;font-weight:800;letter-spacing:1px;color:var(--ink);}
.t1-rules .rh span{font:600 16px/1 var(--grotesk);letter-spacing:1.8px;color:var(--cyan-d);}
.t1-rules .rh i{flex:1;height:1px;background:linear-gradient(90deg,rgba(19,43,58,.35),rgba(19,43,58,.04));}
.t1-rules .rg{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;}
.t1-rules .rule{display:flex;align-items:flex-start;gap:9px;padding:9px 11px 10px;border:1.2px solid rgba(19,43,58,.7);border-radius:3px;background:rgba(248,251,250,.9);min-height:84px;}
.t1-rules .rule .rn{flex:none;width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;background:var(--orange);color:#FFF8F2;border-radius:2px;font:700 16px/1 var(--grotesk);letter-spacing:.4px;}
.t1-rules .rule p{font-size:17.5px;line-height:1.5;color:#27465A;letter-spacing:.05px;}
.t1-rules .rule p b{color:var(--ink);font-weight:800;}
`;

const T1_DAYS = [
  { d: 'D1', theme: '适应雪原', route: '观测站 → 补给点 1', dist: '单程 2.1 km', sup: ['热汤×2', '口粮×3', '燃料罐×1'], ret: '14:30', trig: '或燃料 −20%', temp: '−18℃' },
  { d: 'D2', theme: '架设中继', route: '补给点 1 → 观测桩', dist: '单程 3.4 km', sup: ['热汤×2', '口粮×4', '燃料罐×2', '信号棒×2'], ret: '14:00', trig: '或起风 ≥10 m/s', temp: '−22℃' },
  { d: 'D3', theme: '取回样本', route: '观测桩 → 坠机残骸', dist: '单程 4.0 km', sup: ['热汤×3', '口粮×4', '燃料罐×2', '保温毯×1'], ret: '13:30', trig: '或能见度 <50 m', temp: '−25℃' },
  { d: 'D4', theme: '穿越白障', route: '残骸 → 风蚀谷营地', dist: '单程 5.2 km', sup: ['热汤×3', '口粮×5', '燃料罐×3', '攀冰绳×1'], ret: '13:00', trig: '或风速 ≥12 m/s', temp: '−29℃', cls: 'key' },
  { d: 'D5', theme: '谷地休整', route: '风蚀谷营地 · 休整', dist: '不外出 · 0 km', sup: ['热汤×4', '口粮×4', '燃料罐×2', '急救包×1'], ret: '不外出', trig: '16:00 封门 · 烘衣', temp: '−31℃', cls: 'rest' },
  { d: 'D6', theme: '冲顶信号塔', route: '营地 → 31 号信号塔', dist: '单程 5.8 km', sup: ['热汤×4', '口粮×5', '燃料罐×4', '铁镐×1', '信号棒×3'], ret: '12:30', trig: '或气温 ≤−28℃', temp: '−33℃', cls: 'key', cold: true },
  { d: 'D7', theme: '发报与撤离', route: '信号塔 → 撤离点', dist: '单程 3.0 km', sup: ['热汤×2', '口粮×3', '燃料罐×2', '信号棒×3'], ret: '12:40', trig: '12:00 发报后启程', temp: '−27℃' },
];

function t1Chart() {
  const W = 782, top = 30, bottom = 76, x0 = 70, x1 = 748;
  const vals = [-18, -22, -25, -29, -31, -33, -27];
  const Y = (v) => top + ((v - -16) / (-34 - -16)) * (bottom - top);
  const pts = vals.map((v, i) => [x0 + i * ((x1 - x0) / 6), Y(v)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L${x1} ${bottom + 6} L${x0} ${bottom + 6} Z`;
  let grid = '';
  [-20, -25, -30].forEach((v) => {
    grid += `<line x1="${x0}" y1="${Y(v).toFixed(1)}" x2="${x1}" y2="${Y(v).toFixed(1)}" stroke="#132B3A" stroke-opacity=".12" stroke-dasharray="3 6"/>`;
  });
  [-20, -30].forEach((v) => {
    grid += `<text x="44" y="${(Y(v) + 5.5).toFixed(1)}" text-anchor="end" class="c-grid">${v}℃</text>`;
  });
  const dots = pts.map((p, i) => {
    const cold = i === 5;
    return `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${cold ? 9 : 0}" fill="${cold ? 'rgba(242,106,43,.22)' : 'none'}"/>
      <circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${cold ? 5.6 : 4.4}" fill="${cold ? '#F26A2B' : '#F8FBFA'}" stroke="${cold ? '#F26A2B' : '#C94F17'}" stroke-width="2.2"/>
      <text x="${p[0].toFixed(1)}" y="${(p[1] - 11).toFixed(1)}" text-anchor="middle" class="c-val" style="${cold ? 'fill:#C94F17' : ''}">${vals[i]}℃</text>
      <text x="${p[0].toFixed(1)}" y="${(bottom + 23).toFixed(1)}" text-anchor="middle" class="c-day">${T1_DAYS[i].d}</text>`;
  }).join('');
  return `<svg class="chart tu-chart" viewBox="0 0 ${W} 106" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><linearGradient id="t1area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F26A2B" stop-opacity=".22"/><stop offset="1" stop-color="#F26A2B" stop-opacity=".02"/></linearGradient></defs>
    ${grid}
    <path d="${area}" fill="url(#t1area)"/>
    <path d="${line}" fill="none" stroke="#F26A2B" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    ${dots}
  </svg>`;
}

const T1_HTML = (() => {
  const rows = T1_DAYS.map((r) => `<div class="t1-row t1-trow ${r.cls || ''}">
      <div class="d"><b>${r.d}</b><span>${r.theme}</span></div>
      <div class="rt"><span class="r-main">${r.route}</span><span class="r-sub">${r.dist}</span></div>
      <div class="sup">${r.sup.map((s) => `<span class="chip${s.startsWith('热汤') ? ' hot' : ''}">${s}</span>`).join('')}</div>
      <div class="ret"><b>${r.ret}</b><span>${r.trig}</span></div>
      <div class="temp${r.cold ? ' cold' : ''}">${r.temp}</div>
    </div>`).join('');
  const body = `
  <section class="t1-title">
    <div class="tu-kicker"><span class="pill">FIELD NOTE 01</span><span class="cn">冰原科考 · 第七观测站</span><span class="rule"></span><span class="end">SURVIVAL PLAN / DAY 1–7</span></div>
    <h1 class="tu-h1">极寒生存<span class="sep"></span>前 <em>7</em> 天物资表</h1>
    <p class="tu-dek">从第七观测站到 31 号信号塔：每天带什么、走到哪、几点必须往回走。</p>
  </section>
  <div class="t1-facts" data-fit>
    <div class="tf"><span class="fl"><b>路线</b>ROUTE</span><span class="fv">全程 <em>23.5 km</em> · 共 6 段</span></div>
    <div class="tf"><span class="fl"><b>日程</b>DAYS</span><span class="fv"><em>7</em> 天 <em>6</em> 夜 · 第 5 日休整</span></div>
    <div class="tf"><span class="fl"><b>夜温</b>NIGHT LOW</span><span class="fv"><em>−18℃</em> 降至 <em>−33℃</em></span></div>
    <div class="tf"><span class="fl"><b>负重</b>LOAD</span><span class="fv">上限 <em>24 kg</em> · 热汤必带</span></div>
  </div>
  <section class="tu-panel t1-table" data-fit>
    <div class="t1-row t1-thead"><span>日 / 主题</span><span>行程 · 单程</span><span>必带物资</span><span>最晚返程</span><span class="r">夜温</span></div>
    ${rows}
  </section>
  <section class="tu-panel t1-temp" data-fit>
    <div class="th"><div class="l"><i></i>夜间最低气温<span>NIGHT LOW / °C</span></div><div class="r">最低 <b>−33℃</b> · 第 6 日冲顶夜，务必 12:30 前下撤</div></div>
    ${t1Chart()}
  </section>
  <section class="t1-rules" data-fit>
    <div class="rh"><b>返程三原则</b><span>TURN-BACK RULES</span><i></i></div>
    <div class="rg">
      <div class="rule"><span class="rn">01</span><p><b>15:30 硬截止：</b>极夜前 40 分钟必须回到有炉火的庇护点。</p></div>
      <div class="rule"><span class="rn">02</span><p><b>−28℃ 或 12 m/s：</b>任一触发立即折返，别赌天气窗口。</p></div>
      <div class="rule"><span class="rn">03</span><p><b>燃料 &lt; 30%：</b>放弃当日目标，先回营补罐再出发。</p></div>
    </div>
  </section>`;
  return tuPage({ sheet: 'T-01', idx: '01', body, extraCss: T1_CSS });
})();

/* ═══════════════════════════════════════════════════════════════════════
   02 · 信号塔解谜｜三段频率
   ═══════════════════════════════════════════════════════════════════════ */

const T2_CSS = `
.t2-title{flex:none;margin-top:14px;}
.t2-console{flex:none;margin-top:12px;padding:11px 16px 11px;background:linear-gradient(155deg,#17394A 0%,#102B3A 52%,#0B2230 100%);border-color:#0A1F2D;box-shadow:5px 5px 0 rgba(19,43,58,.2), inset 0 1px 0 rgba(158,197,255,.16);color:#EDF4F3;}
.t2-console::before{content:"";position:absolute;inset:0;border-radius:2px;background-image:linear-gradient(rgba(158,197,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(158,197,255,.055) 1px,transparent 1px);background-size:32px 32px;pointer-events:none;}
.t2-console > *{position:relative;z-index:1;}
.t2-console .con-head{display:flex;align-items:center;justify-content:space-between;height:24px;white-space:nowrap;}
.t2-console .con-head .l{display:flex;align-items:center;gap:8px;font:700 16px/1 var(--grotesk);letter-spacing:2px;color:var(--ice);}
.t2-console .con-head .led{width:9px;height:9px;border-radius:50%;background:var(--orange);box-shadow:0 0 0 3px rgba(242,106,43,.22);display:inline-block;flex:none;}
.t2-console .con-head .l span{font-family:var(--body);font-weight:400;font-size:17px;letter-spacing:1.4px;color:#D8E5E6;margin-left:3px;}
.t2-console .con-head .r{display:flex;align-items:center;gap:8px;font:600 16px/1 var(--grotesk);letter-spacing:1.6px;color:#8FB3C6;}
.t2-console .con-head .r i{width:4px;height:4px;background:#5E889D;transform:rotate(45deg);display:inline-block;}
.t2-console .con-head .r b{color:#FFB48F;font-weight:700;}
.t2-console .con-body{display:flex;align-items:center;gap:16px;margin-top:5px;}
.t2-console .dial-wrap{width:246px;flex:none;display:flex;flex-direction:column;align-items:center;}
.t2-console .dial-wrap svg{width:244px;height:206px;display:block;}
.t2-console svg .d-lab{font:600 16px 'Space Grotesk','Microsoft YaHei',sans-serif;fill:#BFD2DA;}
.t2-console svg .d-num{font:700 16px 'Space Grotesk','Microsoft YaHei',sans-serif;}
.t2-console .dial-cap{font-size:16px;line-height:1.35;color:#9FB9C7;margin-top:1px;white-space:nowrap;letter-spacing:.3px;}
.t2-console .dial-cap b{color:#DCE8EA;font-weight:700;}
.t2-console .reads{flex:1;min-width:0;display:flex;flex-direction:column;}
.t2-console .fr{display:flex;align-items:center;gap:10px;height:61px;border-bottom:1px dashed rgba(158,197,255,.22);white-space:nowrap;}
.t2-console .fr:first-child{border-top:1px dashed rgba(158,197,255,.22);}
.t2-console .fstep{flex:none;width:34px;height:34px;border-radius:50%;border:1.6px solid var(--fc);color:var(--fc);font:700 16px/1 var(--grotesk);display:inline-flex;align-items:center;justify-content:center;letter-spacing:.3px;}
.t2-console .ffreq{flex:none;width:158px;display:flex;align-items:baseline;gap:5px;color:var(--fc);}
.t2-console .ffreq b{font:700 42px/1 var(--grotesk);letter-spacing:-.5px;}
.t2-console .ffreq span{font:600 16px/1 var(--grotesk);letter-spacing:.4px;color:var(--fc);opacity:.92;margin-left:6px;}
.t2-console .fmeta{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}
.t2-console .fmeta b{font-size:21px;line-height:1.25;font-weight:700;color:#F2F7F6;letter-spacing:.8px;}
.t2-console .fmeta span{font-size:16px;line-height:1.3;color:#9FB9C7;letter-spacing:.15px;}
.t2-console .t2-order{display:flex;align-items:center;gap:7px;height:29px;margin-top:4px;white-space:nowrap;font-size:16px;color:#9FB9C7;letter-spacing:.3px;}
.t2-console .t2-order b{font:700 20px/1 var(--grotesk);color:#F2F7F6;}
.t2-console .t2-order b.c1{color:var(--ice);}
.t2-console .t2-order b.c3{color:#FF9A66;}
.t2-console .t2-order i{font:500 17px/1 var(--grotesk);color:#FF9A66;font-style:normal;margin:0 1px;}
.t2-console .t2-order em{font-style:normal;margin-left:5px;font-size:16px;font-weight:700;color:#FFB48F;border:1px solid rgba(255,138,80,.55);border-radius:2px;padding:3px 6px 3px;line-height:1;}
.t2-console svg.t2-wave{display:block;width:100%;height:52px;margin-top:3px;}
.t2-console svg.t2-wave .w-lab{font:700 16px 'Space Grotesk','Microsoft YaHei',sans-serif;letter-spacing:.8px;}
.t2-console .con-warn{display:flex;align-items:center;gap:9px;margin-top:4px;white-space:nowrap;padding-top:6px;border-top:1px solid rgba(158,197,255,.2);}
.t2-console .con-warn .wtag{flex:none;font-size:16px;line-height:1;font-weight:700;color:#FFD1BC;background:rgba(242,106,43,.22);border:1px solid rgba(255,138,80,.6);border-radius:2px;padding:4px 6px;letter-spacing:.3px;}
.t2-console .con-warn p{font-size:17px;line-height:1.4;color:#CFE0E4;letter-spacing:.1px;}
.t2-console .con-warn p b{color:#FFB48F;font-family:var(--grotesk);font-weight:700;}

.t2-steps{flex:none;margin-top:12px;display:flex;flex-direction:column;gap:8px;}
.t2-step{display:flex;align-items:stretch;gap:12px;padding:8px 13px 8px 12px;border:1.3px solid rgba(19,43,58,.72);border-left:4px solid var(--sc);border-radius:3px;background:rgba(248,251,250,.92);box-shadow:3px 3px 0 rgba(19,43,58,.1);}
.t2-step .s-left{width:122px;flex:none;display:flex;flex-direction:column;justify-content:center;white-space:nowrap;}
.t2-step .s-no{font:700 16px/1 var(--grotesk);letter-spacing:1.8px;color:var(--sc);}
.t2-step .s-freq{display:flex;align-items:baseline;gap:3px;color:var(--ink);margin-top:5px;}
.t2-step .s-freq b{font:700 38px/1 var(--grotesk);letter-spacing:-.5px;color:var(--sc);}
.t2-step .s-freq span{font:600 16px/1 var(--grotesk);color:var(--ink2);margin-left:8px;}
.t2-step .s-mid{flex:1;min-width:0;}
.t2-step .s-title{display:flex;align-items:center;gap:7px;font-size:22px;line-height:1.25;font-weight:800;color:var(--ink);letter-spacing:.6px;white-space:nowrap;}
.t2-step .s-title .chan{font:700 16px/1 var(--grotesk);letter-spacing:.8px;color:var(--ink);background:rgba(158,197,255,.5);border:1px solid rgba(19,43,58,.35);border-radius:2px;padding:3px 5px 3px;}
.t2-step .s-row{display:flex;align-items:flex-start;gap:7px;margin-top:4px;}
.t2-step .s-row .slab{flex:none;display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 5px;border-radius:2px;font-size:16px;line-height:1;font-weight:700;letter-spacing:.4px;white-space:nowrap;margin-top:1px;}
.t2-step .slab.clue{background:rgba(44,130,153,.14);color:var(--cyan-d);border:1px solid rgba(44,130,153,.35);}
.t2-step .slab.act{background:rgba(242,106,43,.12);color:var(--orange-d);border:1px solid rgba(201,79,23,.4);}
.t2-step .s-row p{flex:1;font-size:18px;line-height:1.46;color:#24465B;letter-spacing:.1px;}
.t2-step .s-row p b{color:var(--ink);font-weight:800;}
.t2-step .s-right{width:190px;flex:none;border-left:1px solid var(--hair);padding-left:12px;display:flex;flex-direction:column;justify-content:center;}
.t2-step .s-ok{display:flex;align-items:center;gap:5px;font-size:16px;line-height:1;font-weight:700;color:var(--sc);letter-spacing:.8px;white-space:nowrap;margin-bottom:4px;}
.t2-step .s-ok i{width:15px;height:15px;border-radius:50%;background:var(--sc);display:inline-flex;align-items:center;justify-content:center;flex:none;position:relative;}
.t2-step .s-ok i::after{content:"";width:7px;height:4px;border-left:1.6px solid #fff;border-bottom:1.6px solid #fff;transform:rotate(-45deg);margin-top:-2px;}
.t2-step .s-right p{font-size:17px;line-height:1.46;color:#2D4C60;letter-spacing:.05px;}
`;

function t2Dial() {
  const W = 244, H = 206, cx = 122, cy = 148, r = 80;
  const P = (f, rr = r) => {
    const th = ((205 - (230 * f) / 36) * Math.PI) / 180;
    return [cx + rr * Math.cos(th), cy - rr * Math.sin(th)];
  };
  let ticks = '';
  for (let f = 0; f <= 36; f += 2) {
    const major = f % 9 === 0;
    const p1 = P(f, major ? r - 11 : r - 6), p2 = P(f, r + 3);
    ticks += `<path d="M${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L${p2[0].toFixed(1)} ${p2[1].toFixed(1)}" stroke="${major ? '#DCE8EA' : '#6E99AD'}" stroke-width="${major ? 1.8 : 1.2}" opacity="${major ? 0.95 : 0.7}"/>`;
  }
  let labels = '';
  [0, 9, 18, 27, 36].forEach((f) => {
    const [x, y] = P(f, r + 24);
    labels += `<text x="${x.toFixed(1)}" y="${(y + 5.5).toFixed(1)}" text-anchor="middle" class="d-lab">${f}</text>`;
  });
  const a0 = P(0), a1 = P(36);
  const marks = [[17.3, '#9EC5FF', '1'], [4.6, '#F3F8F7', '2'], [31.8, '#FF8A50', '3']].map(([f, c, n]) => {
    const [x, y] = P(f);
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="${c}" stroke="#0E2634" stroke-width="2.4"/><text x="${x.toFixed(1)}" y="${(y + 5.3).toFixed(1)}" text-anchor="middle" class="d-num" fill="#102B3A">${n}</text>`;
  }).join('');
  const [nx, ny] = P(17.3, 58);
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs><radialGradient id="t2glow" cx="50%" cy="62%" r="55%"><stop offset="0" stop-color="#9EC5FF" stop-opacity=".2"/><stop offset="1" stop-color="#9EC5FF" stop-opacity="0"/></radialGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="96" fill="url(#t2glow)"/>
    <path d="M${a0[0].toFixed(1)} ${a0[1].toFixed(1)} A ${r} ${r} 0 1 1 ${a1[0].toFixed(1)} ${a1[1].toFixed(1)}" fill="none" stroke="#9EC5FF" stroke-opacity=".38" stroke-width="2"/>
    ${ticks}${labels}
    <line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="#FF8A50" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="9" fill="#0E2634" stroke="#9EC5FF" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="3" fill="#9EC5FF"/>
    ${marks}
  </svg>`;
}

function t2Wave() {
  const W = 776, y0 = 15;
  const segs = [
    { x0: 0, x1: 222, c: '#9EC5FF', label: '17.3', n: 13, amp: 8 },
    { x0: 258, x1: 494, c: '#F3F8F7', label: '04.6', n: 6, amp: 10.5 },
    { x0: 530, x1: 776, c: '#FF8A50', label: '31.8', n: 20, amp: 6.5 },
  ];
  let out = '';
  for (const s of segs) {
    const len = s.x1 - s.x0;
    let d = '';
    for (let i = 0; i <= 130; i++) {
      const t = i / 130;
      const x = s.x0 + len * t;
      const env = Math.sin(Math.PI * t);
      const y = y0 + Math.sin(t * Math.PI * 2 * s.n) * s.amp * env * (0.72 + 0.28 * Math.sin(t * Math.PI * 3));
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    out += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="1.8" stroke-linejoin="round"/><text x="${((s.x0 + s.x1) / 2).toFixed(1)}" y="44" text-anchor="middle" class="w-lab" fill="${s.c}">${s.label} MHz</text>`;
  }
  const arrow = (x) => `<path d="M${x} 15 H${x + 17} M${x + 12} 10 L${x + 18} 15 L${x + 12} 20" fill="none" stroke="#FF8A50" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  return `<svg class="t2-wave" viewBox="0 0 ${W} 52" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${out}${arrow(229)}${arrow(501)}</svg>`;
}

const T2_STEPS = [
  {
    no: '01', freq: '17.3', name: '晨昏线', chan: 'CH-1', color: '#1F6B80',
    clue: '塔顶护栏的巡检卡背面写着「17.3」；也可在一层值班台《值班日志》第 3 页找到。',
    act: '主调谐盘顺时针转至 <b>17.3</b>，副盘归零，长按「接收」1 秒。',
    ok: '三长一短电流声；中继器 A 亮橙灯，塔身二层通电。',
  },
  {
    no: '02', freq: '04.6', name: '静默带', chan: 'CH-2', color: '#2F5D78',
    clue: '一层冰层测厚尺旁刻着「04.6 m」，二层墙上也有一道相同刻度。',
    act: '通道切到 <b>CH-2</b>，用细调旋钮降到 <b>04.6</b>；读数回落一次，3 秒内按「锁定」。',
    ok: '底噪骤停，继电器「咔哒」两声；塔身三层通电。',
  },
  {
    no: '03', freq: '31.8', name: '归航信标', chan: 'CH-3', color: '#C94F17',
    clue: '塔顶风向标停在 318°；再记「31 号塔、8 座天线」，31.8 就出来了。',
    act: '通道切回 <b>CH-3</b>，细调至 <b>31.8</b>，长按「发报」3 秒后松手。',
    ok: '信标亮起、铁门解锁；获得撤离坐标与《冰原气象图》。',
  },
];

const T2_HTML = (() => {
  const reads = T2_STEPS.map((s, i) => {
    const fc = i === 0 ? '#9EC5FF' : i === 1 ? '#F3F8F7' : '#FF8A50';
    const meta = [['塔顶巡检卡 / 值班日志', 'CH-1 · 主调谐盘'], ['冰层测厚尺 / 二层刻度', 'CH-2 · 细调旋钮'], ['风向标 318° / 31 号塔 8 天线', 'CH-3 · 发报键']][i];
    return `<div class="fr" style="--fc:${fc}"><span class="fstep">0${i + 1}</span><div class="ffreq"><b>${s.freq}</b><span>MHz</span></div><div class="fmeta"><b>${s.name}</b><span>${meta[1]}</span></div></div>`;
  }).join('');
  const steps = T2_STEPS.map((s) => `<article class="t2-step" style="--sc:${s.color}" data-fit>
      <div class="s-left"><div class="s-no">STEP ${s.no}</div><div class="s-freq"><b>${s.freq}</b><span>MHz</span></div></div>
      <div class="s-mid">
        <div class="s-title">${s.name}<span class="chan">${s.chan}</span></div>
        <div class="s-row"><span class="slab clue">线索</span><p>${s.clue}</p></div>
        <div class="s-row"><span class="slab act">操作</span><p>${s.act}</p></div>
      </div>
      <div class="s-right"><div class="s-ok"><i></i>成功反馈</div><p>${s.ok}</p></div>
    </article>`).join('');
  const body = `
  <section class="t2-title">
    <div class="tu-kicker"><span class="pill">FIELD NOTE 02</span><span class="cn">31 号信号塔 · 塔顶主控台</span><span class="rule"></span><span class="end">FREQUENCY SEQUENCE / 3 STEPS</span></div>
    <h1 class="tu-h1">信号塔解谜<span class="sep"></span><em>三段频率</em></h1>
    <p class="tu-dek">主控台只认一个顺序；输错不扣物资，但天线会归零，得从第一段重新输。</p>
  </section>
  <section class="tu-panel t2-console" data-fit>
    <div class="con-head"><div class="l"><i class="led"></i>MAIN CONSOLE<span>31 号信号塔 · 主控台</span></div><div class="r">POWER 64% <i></i> <b>ORDER LOCKED</b></div></div>
    <div class="con-body">
      <div class="dial-wrap">${t2Dial()}<div class="dial-cap"><b>主调谐盘</b> · 顺转升频 / 逆转降频</div></div>
      <div class="reads">
        ${reads}
        <div class="t2-order"><span>输入顺序</span><b class="c1">17.3</b><i>→</i><b>04.6</b><i>→</i><b class="c3">31.8</b><em>不可跳段</em></div>
      </div>
    </div>
    ${t2Wave()}
    <div class="con-warn"><span class="wtag">错序 / 输错</span><p>触发「静默重启」：天线归零，从 <b>17.3</b> 重新开始；不扣物资，可原地重来。</p></div>
  </section>
  <section class="t2-steps">${steps}</section>`;
  return tuPage({ sheet: 'T-02', idx: '02', body, extraCss: T2_CSS });
})();

/* ═══════════════════════════════════════════════════════════════════════
   03 · 稀有矿脉与补给点（雪线以上 6 个刷新点）
   ═══════════════════════════════════════════════════════════════════════ */

const T3_CSS = `
.t3-title{flex:none;margin-top:13px;}
.t3-hrow{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;margin-top:8px;}
.t3-hrow .tu-h1{font-size:63px;margin-top:0;}
.t3-hrow .tu-h1 .amp{font-size:44px;color:var(--orange-d);margin:0 10px;align-self:center;line-height:1;transform:translateY(-2px);}
.t3-hrow .tu-h1 em{color:var(--cyan-d);}
.t3-badge{flex:none;display:flex;align-items:center;gap:7px;padding-bottom:5px;white-space:nowrap;}
.t3-badge .big{display:flex;align-items:baseline;gap:2px;line-height:1;color:var(--orange-d);}
.t3-badge .big b{font:700 46px/0.9 var(--grotesk);letter-spacing:-1px;}
.t3-badge .big span{font-size:17px;font-weight:700;}
.t3-badge .bt{line-height:1.35;}
.t3-badge .bt b{display:block;font-size:18px;font-weight:800;color:var(--ink);letter-spacing:.3px;}
.t3-badge .bt span{display:block;font-size:16px;color:var(--muted);letter-spacing:.1px;margin-top:1px;}

.t3-map{flex:none;margin-top:12px;padding:8px 10px 2px;overflow:hidden;}
.t3-map svg.topo{display:block;width:100%;height:auto;}
.t3-map svg.topo .m-ore{font:700 17px 'Microsoft YaHei',sans-serif;fill:#132B3A;paint-order:stroke;stroke:#EDF4F6;stroke-width:5px;stroke-linejoin:round;letter-spacing:.2px;}
.t3-map svg.topo .m-sup{font:700 16px 'Microsoft YaHei',sans-serif;fill:#15566A;paint-order:stroke;stroke:#EDF4F6;stroke-width:5px;stroke-linejoin:round;letter-spacing:.1px;}
.t3-map svg.topo .m-pin{font:700 16px 'Space Grotesk','Microsoft YaHei',sans-serif;letter-spacing:.2px;}
.t3-map svg.topo .m-cap{font:600 16px 'Space Grotesk','Microsoft YaHei',sans-serif;fill:#4E7083;letter-spacing:1px;}
.t3-map svg.topo .m-n{font:700 16px 'Space Grotesk',sans-serif;fill:#132B3A;letter-spacing:.5px;}
.t3-map svg.topo .m-water{font:700 17px 'Microsoft YaHei',sans-serif;fill:#2E6A85;paint-order:stroke;stroke:#D5E7EE;stroke-width:4px;stroke-linejoin:round;letter-spacing:1.6px;}
.t3-map svg.topo .m-snow{font:700 16px 'Microsoft YaHei',sans-serif;fill:#C24913;paint-order:stroke;stroke:#EEF4F6;stroke-width:5px;stroke-linejoin:round;letter-spacing:.3px;}
.t3-map svg.topo .m-coord{font:600 16px 'Space Grotesk','Microsoft YaHei',sans-serif;fill:#45697D;letter-spacing:1.2px;}
.t3-legend{height:30px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 3px;white-space:nowrap;font-size:16px;color:#38596C;}
.t3-legend .lg{display:flex;align-items:center;gap:13px;}
.t3-legend .li{display:inline-flex;align-items:center;gap:5px;letter-spacing:.1px;}
.t3-legend .li i.dot-o{width:11px;height:11px;border-radius:50%;background:var(--orange);display:inline-block;flex:none;}
.t3-legend .li i.dot-c{width:11px;height:11px;border-radius:50%;background:var(--cyan);display:inline-block;flex:none;}
.t3-legend .li i.tri{width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:11px solid var(--ink);display:inline-block;flex:none;}
.t3-legend .li i.dash{width:24px;height:0;border-top:2.4px dashed var(--orange-d);display:inline-block;flex:none;}
.t3-legend .rt{font-weight:600;letter-spacing:.6px;color:#446679;}

.t3-supply{flex:none;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:10px;}
.t3-supply .sup-card{padding:7px 9px 8px 10px;border:1.2px solid rgba(19,43,58,.55);border-left:4px solid var(--cyan);border-radius:2px;background:rgba(248,251,250,.88);white-space:nowrap;min-width:0;}
.t3-supply .sup-card .st{display:flex;align-items:center;gap:6px;height:24px;font-size:18px;font-weight:800;color:var(--ink);letter-spacing:.2px;}
.t3-supply .sup-card .st b{flex:none;display:inline-flex;align-items:center;justify-content:center;height:22px;padding:0 5px;border-radius:2px;background:var(--cyan);color:#F6FAF9;font:700 16px/1 var(--grotesk);letter-spacing:.3px;}
.t3-supply .sup-card .si{font-size:16px;line-height:1.4;color:#3E5D70;margin-top:1px;letter-spacing:.05px;}

.t3-ores{flex:none;display:grid;grid-template-columns:repeat(3,1fr);gap:9px 10px;margin-top:12px;}
.t3-ores .ore{--oc:${C.orange};--ot:#10222E;height:128px;padding:8px 10px 8px 11px;border:1.3px solid rgba(19,43,58,.68);border-top:3px solid var(--oc);border-radius:3px;background:rgba(248,251,250,.93);box-shadow:3px 3px 0 rgba(19,43,58,.1);display:flex;flex-direction:column;justify-content:center;}
.t3-ores .otop{display:flex;align-items:center;gap:7px;height:27px;white-space:nowrap;}
.t3-ores .oid{display:inline-flex;align-items:center;justify-content:center;height:24px;padding:0 6px;border-radius:2px;background:var(--oc);color:var(--ot);font:700 16px/1 var(--grotesk);letter-spacing:.3px;flex:none;}
.t3-ores .oname{font-size:23px;line-height:1.2;font-weight:800;color:var(--ink);letter-spacing:.5px;}
.t3-ores .ostars{margin-left:auto;font:700 16px/1 var(--grotesk),var(--body);letter-spacing:1.6px;color:var(--oc);}
.t3-ores .oloc{display:flex;align-items:center;gap:5px;font-size:17px;line-height:1.35;color:#23465A;margin-top:2px;white-space:nowrap;letter-spacing:.05px;}
.t3-ores .oloc svg{width:13px;height:15px;flex:none;}
.t3-ores .oloc b{font-weight:700;color:var(--ink);}
.t3-ores .ometa{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:4px;padding-top:4px;border-top:1px dashed rgba(19,43,58,.22);font-size:16px;line-height:1.25;color:#4D6C7E;white-space:nowrap;}
.t3-ores .ometa b{font:700 17px/1 var(--grotesk),var(--body);color:var(--oc);letter-spacing:.2px;}
.t3-ores .otip{font-size:16px;line-height:1.35;color:#2F5165;margin-top:2px;white-space:nowrap;letter-spacing:.05px;}
`;

/* Deterministic elevation field (u = west→east, v = north→south), metres. */
function tundraElev(u, v) {
  let h = 1330 + 250 * (1 - v);
  h += 300 * Math.exp(-(((u - 0.64) / 0.16) ** 2 + ((v - 0.18) / 0.20) ** 2));
  h += 210 * Math.exp(-(((u - 0.30) / 0.17) ** 2 + ((v - 0.30) / 0.19) ** 2));
  h += 130 * Math.exp(-(((u - 0.82) / 0.15) ** 2 + ((v - 0.62) / 0.16) ** 2));
  h += 90 * Math.exp(-(((u - 0.48) / 0.22) ** 2 + ((v - 0.86) / 0.10) ** 2));
  h -= 250 * Math.exp(-(((u - 0.35) / 0.17) ** 2 + ((v - 0.74) / 0.13) ** 2));
  h += 24 * Math.sin(u * 15 + v * 6) + 16 * Math.sin(u * 8 - v * 12 + 1.1);
  return h;
}

/** Marching-squares contour segments for one elevation level (viewBox 780×440). */
function t3Contour(level, W = 780, H = 440, nx = 72, ny = 42) {
  const vals = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[j * nx + i] = tundraElev(i / (nx - 1), j / (ny - 1));
  const X = (i) => (i * W) / (nx - 1), Y = (j) => (j * H) / (ny - 1);
  const lp = (a, b, va, vb) => a + ((b - a) * (level - va)) / (vb - va);
  let d = '';
  const seg = (p, q) => { d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = vals[j * nx + i], b = vals[j * nx + i + 1], c = vals[(j + 1) * nx + i + 1], e = vals[(j + 1) * nx + i];
    const idx = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (e > level ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const x0 = X(i), x1 = X(i + 1), y0 = Y(j), y1 = Y(j + 1);
    const T = () => [lp(x0, x1, a, b), y0], R = () => [x1, lp(y0, y1, b, c)], B = () => [lp(x0, x1, e, c), y1], L = () => [x0, lp(y0, y1, a, e)];
    const ctr = (a + b + c + e) / 4;
    switch (idx) {
      case 1: case 13: seg(L(), B()); break;
      case 2: case 14: seg(B(), R()); break;
      case 3: case 12: seg(L(), R()); break;
      case 4: case 11: seg(T(), R()); break;
      case 6: case 9: seg(T(), B()); break;
      case 7: case 8: seg(T(), L()); break;
      case 5: if (ctr > level) { seg(T(), L()); seg(B(), R()); } else { seg(T(), R()); seg(L(), B()); } break;
      case 10: if (ctr > level) { seg(T(), R()); seg(L(), B()); } else { seg(T(), L()); seg(B(), R()); } break;
    }
  }
  return d;
}

function t3MapSvg() {
  // contours: 20 m interval; every 100 m is an index contour
  let minor = '', index = '';
  for (let lv = 1220; lv <= 1800; lv += 20) {
    const d = t3Contour(lv);
    if (lv % 100 === 0) index += `<path d="${d}"/>`;
    else minor += `<path d="${d}"/>`;
  }
  const snow = t3Contour(1200);
  const pinOre = (id, x, y) => `<g><circle cx="${x}" cy="${y}" r="15.5" fill="#F26A2B" opacity=".18"/><circle cx="${x}" cy="${y}" r="13.5" fill="#F26A2B" stroke="#F6FAF9" stroke-width="2"/><text x="${x}" y="${y + 5.3}" text-anchor="middle" class="m-pin" fill="#10222E">${id}</text></g>`;
  const pinSup = (id, x, y) => `<g><circle cx="${x}" cy="${y}" r="13" fill="#1F7389" stroke="#F6FAF9" stroke-width="2"/><text x="${x}" y="${y + 5.2}" text-anchor="middle" class="m-pin" fill="#F6FAF9">${id}</text></g>`;
  let dots = '';
  for (let i = 0; i < 22; i++) {
    const r = rng(3300 + i);
    dots += `<circle cx="${(r() * 780).toFixed(0)}" cy="${(r() * 440).toFixed(0)}" r="${(0.8 + r() * 1.1).toFixed(1)}" fill="#3E6B82" opacity=".16"/>`;
  }
  return `<svg class="topo" viewBox="0 0 780 440" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="雪线以上稀有矿脉与补给点地形图">
    <defs>
      <pattern id="t3grid" width="78" height="55" patternUnits="userSpaceOnUse"><path d="M78 0H0V55" fill="none" stroke="#2C6A85" stroke-opacity=".09" stroke-width="1"/></pattern>
      <pattern id="t3hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)"><path d="M0 0V7" stroke="#3F7E99" stroke-opacity=".26" stroke-width="1.1"/></pattern>
      <radialGradient id="t3peaks" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#FFFFFF" stop-opacity=".7"/><stop offset=".6" stop-color="#FFFFFF" stop-opacity=".12"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></radialGradient>
      <linearGradient id="t3lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D6E9F2"/><stop offset="1" stop-color="#BEDBE9"/></linearGradient>
      <clipPath id="t3clip"><rect x="0" y="0" width="780" height="440" rx="2"/></clipPath>
    </defs>
    <g clip-path="url(#t3clip)">
      <rect width="780" height="440" fill="#EDF4F6"/>
      <rect width="780" height="440" fill="url(#t3grid)"/>
      <rect width="780" height="440" fill="url(#t3peaks)"/>
      ${dots}
      <g fill="none" stroke="#56859C" stroke-opacity=".30" stroke-width=".9" stroke-linecap="round">${minor}</g>
      <g fill="none" stroke="#3B6F88" stroke-opacity=".55" stroke-width="1.45" stroke-linecap="round">${index}</g>
      <g fill="none" stroke="#E4662C" stroke-width="2.3" stroke-dasharray="7 5" stroke-linecap="round" opacity=".95"><path d="${snow}"/></g>
      <!-- 镜冰湖：低洼冰蚀湖，位于雪线以下，特种蓝盐晶只长在湖岸雪线一侧 -->
      <path d="M246 325 C250 309 268 300 289 302 C311 304 321 316 318 330 C316 344 300 352 280 352 C260 351 243 342 246 325 Z" fill="url(#t3lake)" stroke="#6DA2BB" stroke-width="1.6"/>
      <path d="M261 322 C270 314 288 312 302 318 M262 333 C276 327 292 326 306 331" fill="none" stroke="#FFFFFF" stroke-opacity=".6" stroke-width="1.3" stroke-linecap="round"/>
      <text x="280" y="340" text-anchor="middle" class="m-water">镜冰湖</text>
    </g>
    <!-- sheet annotations -->
    <text x="18" y="28" class="m-coord">SHEET T-03 · 北纬 64° 冰原</text>
    <text x="18" y="48" class="m-cap" style="letter-spacing:.6px">SNOWLINE SURVEY / 雪线以上</text>
    <g transform="translate(738,60)">
      <circle r="21" fill="rgba(248,251,250,.86)" stroke="rgba(19,43,58,.5)" stroke-width="1.3"/>
      <path d="M0 -13 L5.5 4 L0 1 L-5.5 4 Z" fill="#F26A2B"/>
      <text x="0" y="-26" text-anchor="middle" class="m-n">N</text>
    </g>
    <!-- snowline label sits just above the 1,200 m loop -->
    <text x="298" y="296" text-anchor="middle" class="m-snow">雪线 1,200 m</text>
    <!-- tower -->
    <g>
      <path d="M668 108 L682 138 H654 Z" fill="#132B3A"/>
      <path d="M668 108 V100" stroke="#132B3A" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="668" cy="98" r="3.6" fill="#F26A2B"/>
      <path d="M658 104 A14 14 0 0 1 678 104 M652 98 A21 21 0 0 1 684 98" fill="none" stroke="#132B3A" stroke-width="1.7" stroke-linecap="round"/>
      <text x="690" y="140" class="m-sup" style="font-size:17px;fill:#132B3A">31 号塔</text>
    </g>
    <!-- supply pins + labels -->
    ${pinSup('S1', 444, 300)}<text x="444" y="338" text-anchor="middle" class="m-sup">S1 风蚀谷营地</text>
    ${pinSup('S2', 520, 206)}<text x="502" y="190" text-anchor="end" class="m-sup">S2 观测桩</text>
    ${pinSup('S3', 336, 350)}<text x="336" y="388" text-anchor="middle" class="m-sup">S3 冰湖补给箱</text>
    ${pinSup('S4', 624, 160)}<text x="624" y="198" text-anchor="middle" class="m-sup">S4 塔底补给</text>
    <!-- ore pins + labels -->
    ${pinOre('M1', 222, 146)}<text x="222" y="184" text-anchor="middle" class="m-ore">星冰晶 · 1,690 m</text>
    ${pinOre('M2', 356, 252)}<text x="376" y="258" text-anchor="start" class="m-ore">霜银矿 · 1,390 m</text>
    ${pinOre('M3', 188, 322)}<text x="196" y="362" text-anchor="end" class="m-ore">蓝盐晶 · 1,270 m</text>
    ${pinOre('M4', 560, 258)}<text x="560" y="294" text-anchor="middle" class="m-ore">赤铜矿 · 1,540 m</text>
    ${pinOre('M5', 500, 52)}<text x="520" y="58" text-anchor="start" class="m-ore">星冰晶 · 1,790 m</text>
    ${pinOre('M6', 102, 264)}<text x="102" y="300" text-anchor="middle" class="m-ore">地热硫磺 · 1,420 m</text>
    <!-- scale -->
    <g transform="translate(628,416)">
      <path d="M0 0H72 M0 -4V4 M18 -3V3 M36 -4V4 M54 -3V3 M72 -4V4" fill="none" stroke="#2C4F62" stroke-width="1.4"/>
      <rect x="0" y="-2" width="18" height="4" fill="#2C4F62"/><rect x="36" y="-2" width="18" height="4" fill="#2C4F62"/>
      <text x="0" y="20" text-anchor="middle" class="m-cap" style="letter-spacing:0">0</text>
      <text x="36" y="20" text-anchor="middle" class="m-cap" style="letter-spacing:0">0.5</text>
      <text x="72" y="20" text-anchor="middle" class="m-cap" style="letter-spacing:0">1 km</text>
    </g>
    <text x="18" y="430" class="m-cap" style="letter-spacing:.6px">北向上 · 等高距 20 m · 示意图，非实测比例</text>
  </svg>`;
}

const T3_SUPPLY = [
  { id: 'S1', name: '风蚀谷营地', items: '热汤 · 燃料罐 · 急救包' },
  { id: 'S2', name: '2 号观测桩', items: '信号棒 · 电池 · 口粮' },
  { id: 'S3', name: '冰湖补给箱', items: '口粮 · 热汤 · 冰爪' },
  { id: 'S4', name: '信号塔底层', items: '燃料罐 · 口粮 · 备用绳' },
];

const T3_ORES = [
  { id: 'M1', name: '星冰晶', stars: '★★★★★', oc: '#F26A2B', ot: '#10222E', loc: '北坡冰洞外 · 海拔 1,690 m', refresh: '24 h', yieldTxt: '2–4 块', tip: '带冰镐，走洞口右手岩缝' },
  { id: 'M2', name: '霜银矿', stars: '★★★★☆', oc: '#4C7892', ot: '#FFFFFF', loc: '风蚀谷东壁 · 海拔 1,390 m', refresh: '12 h', yieldTxt: '3–5 块', tip: '沿雪线东行 400 m 即到' },
  { id: 'M3', name: '蓝盐晶', stars: '★★★☆☆', oc: '#2B8AA3', ot: '#FFFFFF', loc: '镜冰湖西岸 · 海拔 1,270 m', refresh: '08 h', yieldTxt: '2–3 块', tip: '清晨采产量 ×2，带冰爪' },
  { id: 'M4', name: '赤铜矿', stars: '★★★★☆', oc: '#B85F33', ot: '#FFFFFF', loc: '观测桩东南 · 海拔 1,540 m', refresh: '16 h', yieldTxt: '2–4 块', tip: '需铁镐，观测桩东南侧' },
  { id: 'M5', name: '星冰晶', stars: '★★★★★', oc: '#F26A2B', ot: '#10222E', loc: '信号塔北侧 · 海拔 1,790 m', refresh: '24 h', yieldTxt: '2–3 块', tip: '冰崖在塔北，冲顶日顺路采' },
  { id: 'M6', name: '地热硫磺', stars: '★★★☆☆', oc: '#D29A36', ot: '#10222E', loc: '雪线断崖下 · 海拔 1,420 m', refresh: '10 h', yieldTxt: '3–6 块', tip: '先喝热汤再采，小心烫伤' },
];

const T3_HTML = (() => {
  const pin = `<svg viewBox="0 0 13 15" aria-hidden="true"><path d="M6.5 1 C3.6 1 1.4 3.2 1.4 6.1 C1.4 9.6 6.5 14 6.5 14 C6.5 14 11.6 9.6 11.6 6.1 C11.6 3.2 9.4 1 6.5 1 Z" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="6.5" cy="6" r="1.9" fill="currentColor"/></svg>`;
  const supply = T3_SUPPLY.map((s) => `<div class="sup-card" data-fit><div class="st"><b>${s.id}</b>${s.name}</div><div class="si">${s.items}</div></div>`).join('');
  const ores = T3_ORES.map((o) => `<article class="ore" data-fit style="--oc:${o.oc};--ot:${o.ot}">
      <div class="otop"><span class="oid">${o.id}</span><span class="oname">${o.name}</span><span class="ostars">${o.stars}</span></div>
      <div class="oloc"><span style="color:${o.oc};display:inline-flex">${pin}</span><span>${o.loc.replace(' · 海拔 ', ' · 海拔 <b>')}</b></span></div>
      <div class="ometa"><span>刷新 <b>${o.refresh}</b></span><span>每次可采 <b>${o.yieldTxt}</b></span></div>
      <div class="otip">建议：${o.tip}</div>
    </article>`).join('');
  const body = `
  <section class="t3-title">
    <div class="tu-kicker"><span class="pill">FIELD NOTE 03</span><span class="cn">北纬 64° 苔原 · 雪线以上</span><span class="rule"></span><span class="end">TOPOGRAPHIC SURVEY / 6 SITES</span></div>
    <div class="t3-hrow">
      <h1 class="tu-h1">稀有矿脉<span class="amp">与</span><em>补给点</em></h1>
      <div class="t3-badge"><div class="big"><b>6</b><span>处</span></div><div class="bt"><b>雪线以上刷新点</b><span>实测 3 个刷新周期</span></div></div>
    </div>
    <p class="tu-dek">雪线 1,200 m 以下不出稀有矿；6 个刷新点、4 处补给，编号与下方清单一对应。</p>
  </section>
  <section class="tu-panel t3-map" data-fit data-allow-svg-clip>
    ${t3MapSvg()}
    <div class="t3-legend">
      <div class="lg"><span class="li"><i class="dot-o"></i>稀有矿脉 M1–M6</span><span class="li"><i class="dot-c"></i>补给点 S1–S4</span><span class="li"><i class="tri"></i>31 号塔</span><span class="li"><i class="dash"></i>雪线 1,200 m</span></div>
      <div class="rt">北向上 · 等高距 20 m</div>
    </div>
  </section>
  <section class="t3-supply" data-fit>${supply}</section>
  <section class="t3-ores" data-fit>${ores}</section>`;
  return tuPage({ sheet: 'T-03', idx: '03', body, extraCss: T3_CSS });
})();

export const tundraPages = {
  'demo-tundra-01': { css: TU_CSS + T1_CSS, html: T1_HTML },
  'demo-tundra-02': { css: TU_CSS + T2_CSS, html: T2_HTML },
  'demo-tundra-03': { css: TU_CSS + T3_CSS, html: T3_HTML },
};
