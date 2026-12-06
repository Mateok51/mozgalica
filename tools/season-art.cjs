// Generira SVG ukrase tema (pozadina gore/dolje i ukras na logotipu) i upisuje ih u styles.css između oznaka.
// Pokretanje: node tools/season-art.cjs   (zatim provjeri izgled: ?sezona=<tema>)
const fs = require('node:fs'), path = require('node:path');
const U = (w, h, inner) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}'>${inner}</svg>`) + '")';
const heart = (x, y, s, f) => `<path transform='translate(${x} ${y}) scale(${s})' fill='${f}' d='M0 .38C-.55-.1-.45-.52-.2-.52-.08-.52 0-.44 0-.36 0-.44.08-.52.2-.52.45-.52.55-.1 0 .38Z'/>`;
const star = (x, y, r, f) => { let p = ''; for (let i = 0; i < 10; i++) { const a = Math.PI * i / 5 - Math.PI / 2, d = i % 2 ? r * 0.42 : r; p += (i ? 'L' : 'M') + (x + Math.cos(a) * d).toFixed(1) + ' ' + (y + Math.sin(a) * d).toFixed(1); } return `<path d='${p}Z' fill='${f}'/>`; };
const egg = (x, y, w, h, f, s) => `<ellipse cx='${x}' cy='${y}' rx='${w}' ry='${h}' fill='${f}'/><path d='M${x - w} ${y} q${w / 2} ${-h / 3} ${w} 0 t${w} 0' stroke='${s}' stroke-width='3' fill='none'/>`;
const leaf = (x, y, r, f) => `<path transform='translate(${x} ${y}) rotate(${r})' d='M0 0C10-12 24-12 34 0 24 12 10 12 0 0Z' fill='${f}'/>`;

// ---- pozadine: gornji i donji traka (ponavljaju se vodoravno) ----
const A = {};
A.christmas = {
  top: U(120, 52, `<path d='M-2 10Q30 34 60 10Q90 34 122 10' stroke='#1d7a40' stroke-width='14' fill='none'/><path d='M-2 10Q30 34 60 10Q90 34 122 10' stroke='#6fe09a' stroke-width='5' fill='none' stroke-dasharray='2 5'/><circle cx='30' cy='37' r='8' fill='#e0383c'/><rect x='27' y='25' width='6' height='6' fill='#f4d27a'/><circle cx='90' cy='37' r='8' fill='#f4c542'/><rect x='87' y='25' width='6' height='6' fill='#f4d27a'/><circle cx='60' cy='11' r='3.5' fill='#e0383c'/><circle cx='0' cy='11' r='3.5' fill='#e0383c'/><circle cx='120' cy='11' r='3.5' fill='#e0383c'/>`), topH: 52,
  bot: U(220, 78, `<path d='M40 56l16-34 16 34zM44 44l12-26 12 26z' fill='#0f4a29'/><path d='M150 56l12-26 12 26z' fill='#0f4a29'/><path d='M0 54Q55 34 110 54T220 54V78H0Z' fill='#eef4ff'/><path d='M0 62Q55 46 110 62T220 62V78H0Z' fill='#cfdcf4'/><circle cx='56' cy='20' r='3' fill='#f4d27a'/>`), botH: 78,
  base: 'linear-gradient(180deg, #0f4a2c 0%, #0a2a1c 55%, #4a0e16 100%)', tint: 'radial-gradient(60% 35% at 50% 100%, rgba(255,220,160,.12), transparent 70%)'
};
A.newyear = {
  top: U(150, 54, `<path d='M20 0V26M62 0V40M105 0V20M135 0V34' stroke='#e9c466' stroke-width='2'/>${star(20, 32, 9, '#ffd45a')}${star(62, 46, 7, '#f4f4ff')}${star(105, 26, 8, '#c58bff')}${star(135, 40, 7, '#ffd45a')}`), topH: 54,
  bot: U(260, 90, `<path d='M0 90V52h22V36h26v22h18V28h30v36h24V44h28v20h20V30h34v34h26V48h32v42Z' fill='#080a24'/><path d='M0 90V68h260v22Z' fill='#05061a'/>` + [[8, 46], [30, 44], [36, 50], [74, 40], [88, 38], [96, 48], [132, 52], [160, 38], [168, 38], [202, 42], [214, 54], [236, 56]].map(([x, y]) => `<rect x='${x}' y='${y}' width='4' height='5' fill='#ffd45a' opacity='.85'/>`).join('')), botH: 90,
  base: 'linear-gradient(180deg, #1a1450 0%, #0c0a2e 60%, #1a0b3a 100%)', tint: 'radial-gradient(30% 22% at 22% 22%, rgba(255,212,90,.28), transparent 70%), radial-gradient(32% 24% at 80% 38%, rgba(190,120,255,.3), transparent 70%)'
};
A.valentine = {
  top: U(100, 50, `<path d='M0 4Q50 20 100 4' stroke='#ffb3cc' stroke-width='2' fill='none'/>${heart(25, 26, 26, '#ff3d6e')}${heart(75, 28, 22, '#ff9ec0')}`), topH: 50,
  bot: U(66, 34, `<path d='M0 34V16a16.5 16.5 0 0 1 33 0 16.5 16.5 0 0 1 33 0V34Z' fill='#ffd1e0'/><path d='M0 34V24a16.5 16.5 0 0 1 33 0 16.5 16.5 0 0 1 33 0V34Z' fill='#ff7eab'/>`), botH: 34,
  base: 'linear-gradient(180deg, #6a1238 0%, #3a0a24 60%, #21081a 100%)', tint: 'radial-gradient(50% 30% at 50% 100%, rgba(255,120,170,.25), transparent 70%)'
};
A.carnival = {
  top: U(120, 46, `<path d='M0 4H120' stroke='#fff' stroke-width='2'/><path d='M0 4l30 0-15 34zM30 4h30l-15 34zM60 4h30l-15 34zM90 4h30l-15 34z' fill='#ff4b9d'/><path d='M30 4h30l-15 34z' fill='#ffd45a'/><path d='M60 4h30l-15 34z' fill='#34d6ee'/><path d='M90 4h30l-15 34z' fill='#7be060'/>`), topH: 46,
  bot: U(200, 58, `<path d='M0 40Q25 10 50 40T100 40T150 40T200 40' stroke='#ff4b9d' stroke-width='6' fill='none' opacity='.9'/><path d='M0 50Q25 24 50 50T100 50T150 50T200 50' stroke='#34d6ee' stroke-width='5' fill='none' opacity='.9'/><path d='M0 30Q25 4 50 30T100 30T150 30T200 30' stroke='#ffd45a' stroke-width='5' fill='none' opacity='.85'/>` + [[20, 10, '#ff4b9d'], [70, 14, '#7be060'], [118, 8, '#ffd45a'], [170, 16, '#34d6ee']].map(([x, y, c]) => `<rect x='${x}' y='${y}' width='7' height='4' rx='1' fill='${c}' transform='rotate(35 ${x} ${y})'/>`).join('')), botH: 58,
  base: 'linear-gradient(135deg, #3a1070 0%, #1d0b3e 50%, #5a0f55 100%)', tint: 'radial-gradient(40% 30% at 15% 20%, rgba(52,214,238,.2), transparent 70%), radial-gradient(40% 30% at 85% 70%, rgba(255,75,157,.22), transparent 70%)'
};
A.easter = {
  top: U(120, 50, `<path d='M0 4Q30 16 60 4T120 4' stroke='#e9d9ff' stroke-width='2' fill='none'/>${egg(30, 28, 11, 14, '#ffb3d9', '#fff')}${egg(90, 30, 11, 14, '#a8f0c6', '#fff09a')}<path d='M60 6V16' stroke='#e9d9ff' stroke-width='2'/>${egg(60, 26, 9, 11, '#fff09a', '#ffb3d9')}`), topH: 50,
  bot: U(180, 74, `<path d='M0 74V42Q30 28 60 44T120 40T180 42V74Z' fill='#3f9e4c'/><path d='M0 74V56Q45 44 90 58T180 54V74Z' fill='#2c7a3a'/>${egg(48, 48, 12, 16, '#ffb3d9', '#fff')}${egg(128, 44, 12, 16, '#9bd7ff', '#fff09a')}<path d='M10 42l4-12 4 12M80 38l4-14 4 14M150 40l4-12 4 12' stroke='#5fcf6f' stroke-width='2' fill='none'/>`), botH: 74,
  base: 'linear-gradient(180deg, #4a5aa8 0%, #2f3f78 45%, #1f4a40 100%)', tint: 'radial-gradient(50% 30% at 80% 8%, rgba(255,240,170,.3), transparent 70%)'
};
A.statehood = {
  top: U(40, 28, `<rect width='40' height='28' fill='#fff'/><rect width='20' height='14' fill='#e11d2e'/><rect x='20' y='14' width='20' height='14' fill='#e11d2e'/><rect y='26' width='40' height='2' fill='#f4c542'/>`), topH: 28,
  bot: U(60, 42, `<rect width='60' height='14' fill='#e11d2e'/><rect y='14' width='60' height='14' fill='#fff'/><rect y='28' width='60' height='14' fill='#1f4fd8'/><rect width='60' height='2' fill='#f4c542'/>`), botH: 42,
  base: 'linear-gradient(180deg, #14308a 0%, #0c1b52 60%, #09103a 100%)', tint: 'radial-gradient(50% 30% at 50% 0%, rgba(255,255,255,.12), transparent 70%)'
};
A.halloween = {
  top: U(170, 62, `<path d='M40 0V32M118 0V22' stroke='#c8b6ff' stroke-width='1.5'/><circle cx='40' cy='38' r='7' fill='#0b0510'/><circle cx='40' cy='30' r='4.5' fill='#0b0510'/><path d='M33 36l-9-6M33 40l-10 2M47 36l9-6M47 40l10 2' stroke='#0b0510' stroke-width='2'/><circle cx='38' cy='29' r='1.2' fill='#ff7a1a'/><circle cx='42' cy='29' r='1.2' fill='#ff7a1a'/><g transform='translate(118 22)'><path d='M0 0c-8-6-18-4-24 2 6 0 8 4 10 6 2-3 6-4 8-2 2-2 6-1 8 2 2-2 4-6 10-6-6-6-16-8-24-2z' fill='#0b0510'/></g>`), topH: 62,
  bot: U(230, 92, `<path d='M0 92V70Q60 58 120 70T230 68V92Z' fill='#0b0510'/><path d='M168 70V34M168 48l-16-14M168 42l14-14M168 56l-18-6' stroke='#0b0510' stroke-width='5' stroke-linecap='round'/><circle cx='42' cy='66' r='15' fill='#ff7a1a'/><path d='M32 62l5-5 5 5zM46 62l5-5 5 5zM34 72q9 6 18 0' fill='#2b1200' stroke='#2b1200' stroke-width='2'/><circle cx='100' cy='70' r='9' fill='#e8650f'/><rect x='99' y='58' width='3' height='6' fill='#2d5a1c'/>`), botH: 92,
  base: 'linear-gradient(180deg, #2a0a4a 0%, #14071f 55%, #3a1004 100%)', tint: 'radial-gradient(50% 30% at 50% 100%, rgba(255,122,26,.35), transparent 70%), radial-gradient(18% 14% at 85% 18%, rgba(255,240,190,.3), transparent 70%)'
};
A.spring = {
  top: U(160, 44, `<path d='M0 8Q40 24 80 8T160 8' stroke='#6b4a2a' stroke-width='4' fill='none'/>${leaf(18, 14, 60, '#7bd05a')}${leaf(100, 16, 70, '#7bd05a')}<circle cx='40' cy='22' r='7' fill='#ffb3d9'/><circle cx='40' cy='22' r='2.5' fill='#fff09a'/><circle cx='122' cy='20' r='7' fill='#fff'/><circle cx='122' cy='20' r='2.5' fill='#ffcf5a'/><circle cx='78' cy='14' r='6' fill='#ffd1ea'/>`), topH: 44,
  bot: U(180, 74, `<path d='M0 74V44Q45 30 90 46T180 42V74Z' fill='#4fb04f'/><path d='M0 74V58Q45 48 90 60T180 56V74Z' fill='#2f8a3a'/>` + [[24, '#ff5d8f'], [70, '#ffd45a'], [118, '#fff'], [160, '#ff9ec0']].map(([x, c], i) => `<path d='M${x} 60V${38 + (i % 2) * 6}' stroke='#2a7a30' stroke-width='3'/><circle cx='${x}' cy='${34 + (i % 2) * 6}' r='7' fill='${c}'/><circle cx='${x}' cy='${34 + (i % 2) * 6}' r='2.5' fill='#fff09a'/>`).join('')), botH: 74,
  base: 'linear-gradient(180deg, #2a6a52 0%, #1d4a34 55%, #14301f 100%)', tint: 'radial-gradient(40% 25% at 85% 5%, rgba(255,240,170,.3), transparent 70%)'
};
A.summer = {
  top: U(140, 40, `<path d='M0 3H140' stroke='#fff3c4' stroke-width='2'/><g><ellipse cx='25' cy='20' rx='9' ry='12' fill='#ff7a3d'/><ellipse cx='70' cy='22' rx='9' ry='12' fill='#ffd45a'/><ellipse cx='115' cy='20' rx='9' ry='12' fill='#34d6c8'/><path d='M25 3v5M70 3v7M115 3v5' stroke='#fff3c4' stroke-width='2'/></g>`), topH: 40,
  bot: U(200, 80, `<path d='M0 80V62H200V80Z' fill='#f0cf82'/><path d='M0 62Q25 36 50 56T100 54T150 56T200 52V68H0Z' fill='#18b8c0'/><path d='M0 66Q25 50 50 62T100 60T150 62T200 60V70H0Z' fill='#0f8fa3'/><path d='M0 58q10-8 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0' fill='none' stroke='#fff' stroke-width='3' opacity='.8' transform='translate(0 2)'/>`), botH: 80,
  base: 'linear-gradient(180deg, #c4561f 0%, #a8421c 28%, #0f6f86 70%, #0a4a68 100%)', tint: 'radial-gradient(30% 22% at 82% 8%, rgba(255,250,200,.7), transparent 70%)'
};
A.autumn = {
  top: U(150, 52, `<path d='M0 4Q40 20 75 4T150 4' stroke='#5a3014' stroke-width='5' fill='none'/>` + [[20, 18, 80, '#e8650f'], [50, 20, 100, '#c0392b'], [88, 18, 80, '#f0a020'], [120, 22, 100, '#c0392b']].map(([x, y, r, c]) => leaf(x, y, r, c)).join('')), topH: 52,
  bot: U(170, 66, `<path d='M0 66V40Q30 24 60 40T120 38T170 40V66Z' fill='#b0501a'/>` + [[10, 36, 20, '#e8650f'], [58, 32, -30, '#f0a020'], [100, 36, 40, '#c0392b'], [140, 34, -10, '#e8650f'], [30, 48, 10, '#c0392b'], [82, 50, -20, '#f0a020'], [124, 50, 30, '#f0a020']].map(([x, y, r, c]) => leaf(x, y, r, c)).join('') + `<path d='M0 66V54Q40 48 85 56T170 54V66Z' fill='#7a3512'/>`), botH: 66,
  base: 'linear-gradient(180deg, #6a2e0a 0%, #3e1a08 55%, #251008 100%)', tint: 'radial-gradient(45% 28% at 18% 6%, rgba(255,170,60,.3), transparent 70%)'
};
A.winter = {
  top: U(100, 44, `<path d='M0 0H100V8H0Z' fill='#eaf3ff'/>` + [[10, 20], [34, 30], [58, 16], [80, 26]].map(([x, h]) => `<path d='M${x - 5} 8L${x} ${8 + h}L${x + 5} 8Z' fill='#bfe3ff' opacity='.9'/>`).join('')), topH: 44,
  bot: U(270, 84, `<path d='M0 84V50Q70 30 140 52T270 48V84Z' fill='#eef6ff'/><path d='M0 84V64Q90 50 180 66T270 62V84Z' fill='#c8dcf6'/><g transform='translate(200 18)'><circle cx='0' cy='40' r='15' fill='#fff'/><circle cx='0' cy='18' r='11' fill='#fff'/><circle cx='-3.5' cy='15' r='1.5' fill='#222'/><circle cx='3.5' cy='15' r='1.5' fill='#222'/><path d='M0 19l9 2-9 2z' fill='#ff7a1a'/><rect x='-12' y='24' width='24' height='4' fill='#d33'/></g>`), botH: 84,
  base: 'linear-gradient(180deg, #1b4a8a 0%, #0f2c58 55%, #091a36 100%)', tint: 'radial-gradient(60% 30% at 50% 0%, rgba(180,220,255,.25), transparent 70%)'
};

// ---- ukrasi na logotipu (koordinate slike 1280x842) ----
const L = (inner) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 -220 1280 1062'>${inner}</svg>`) + '")';
const hat = (x, y, r, body, trim, pom) => `<g transform='translate(${x} ${y}) rotate(${r})'><path d='M0 0C20-110 150-200 270-150 330-120 290-60 280 0Z' fill='${body}'/><path d='M0 0C60-40 200-40 280 0' stroke='rgba(0,0,0,.15)' stroke-width='10' fill='none'/><rect x='-14' y='-6' width='306' height='56' rx='28' fill='${trim}'/><circle cx='280' cy='-150' r='34' fill='${pom}'/></g>`;
const LG = {};
LG.christmas = L(hat(70, 150, -16, '#d9262c', '#fff', '#fff') + `<g transform='translate(1070 760)'><path d='M0 0q40-60 90-30-20 40-90 30z M0 0q-30-70-100-50 10 50 100 50z' fill='#1f7a3a' stroke='#0f4a24' stroke-width='5'/><circle cx='10' cy='-4' r='13' fill='#e0383c'/><circle cx='34' cy='4' r='11' fill='#e0383c'/><circle cx='-14' cy='6' r='11' fill='#e0383c'/></g><path d='M170 788q40-30 100-10t110 0' stroke='#fff' stroke-width='0'/>`);
LG.newyear = L(`<g transform='translate(960 70) rotate(14)'><path d='M0 0L70 -150L140 0Z' fill='#ffd45a'/><path d='M20 -40h100M38 -90h64' stroke='#7a4fd8' stroke-width='14'/><circle cx='70' cy='-156' r='22' fill='#f4f4ff'/></g>${star(130, 80, 40, '#ffd45a')}${star(1220, 400, 30, '#f4f4ff')}${star(60, 600, 26, '#c58bff')}${star(1180, 120, 24, '#c58bff')}${star(230, 800, 30, '#ffd45a')}${star(1090, 800, 34, '#f4f4ff')}`);
LG.valentine = L(heart(150, 140, 170, '#ff3d6e') + heart(250, 60, 80, '#ff9ec0') + heart(1130, 120, 120, '#ff5d8f') + heart(1190, 290, 70, '#ffd1e0') + heart(120, 740, 100, '#ff5d8f') + heart(1170, 760, 130, '#ff3d6e'));
LG.carnival = L(`<g transform='translate(70 40) rotate(-12)'><path d='M0 90Q60 30 170 60Q250 20 330 90Q300 190 220 150Q170 120 120 150Q40 190 0 90Z' fill='#7a2cc8' stroke='#ffd45a' stroke-width='8'/><ellipse cx='95' cy='100' rx='34' ry='22' fill='#140826'/><ellipse cx='235' cy='100' rx='34' ry='22' fill='#140826'/><path d='M165 40l10 60-10-14-10 14z' fill='#ffd45a'/></g><path d='M1100 30q-60 100 30 200M1180 60q-30 80 20 160' stroke='#ff4b9d' stroke-width='9' fill='none'/><path d='M60 760q60-60 130 0t130 0' stroke='#34d6ee' stroke-width='9' fill='none'/><path d='M1000 800q50-50 110 0t110 0' stroke='#ffd45a' stroke-width='9' fill='none'/>`);
LG.easter = L(`<g transform='translate(640 70)'><ellipse cx='-62' cy='-120' rx='44' ry='118' transform='rotate(-14 -62 -120)' fill='#fff' stroke='#ffb3d9' stroke-width='8'/><ellipse cx='-62' cy='-120' rx='20' ry='86' transform='rotate(-14 -62 -120)' fill='#ffb3d9'/><ellipse cx='62' cy='-120' rx='44' ry='118' transform='rotate(14 62 -120)' fill='#fff' stroke='#ffb3d9' stroke-width='8'/><ellipse cx='62' cy='-120' rx='20' ry='86' transform='rotate(14 62 -120)' fill='#ffb3d9'/></g>${egg(130, 790, 60, 78, '#ffb3d9', '#fff')}${egg(1160, 790, 58, 74, '#a8f0c6', '#fff09a')}${egg(230, 810, 44, 56, '#fff09a', '#ff9ec0')}`);
LG.statehood = L(`<g transform='translate(540 -4)'><path d='M0 0h200v150q0 70-100 100Q0 220 0 150Z' fill='#fff' stroke='#e11d2e' stroke-width='9'/>${[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => (r + c) % 2 === 0 ? `<rect x='${c * 40}' y='${r * 40}' width='40' height='40' fill='#e11d2e'/>` : '').join('')).join('')}</g><path d='M110 780h1060' stroke='#e11d2e' stroke-width='16'/><path d='M110 800h1060' stroke='#fff' stroke-width='16'/><path d='M110 820h1060' stroke='#1f4fd8' stroke-width='16'/>`);
LG.halloween = L(`<path d='M1140 0V150' stroke='#c8b6ff' stroke-width='5'/><circle cx='1140' cy='190' r='36' fill='#0b0510'/><circle cx='1140' cy='150' r='22' fill='#0b0510'/><path d='M1110 180l-50-30M1110 195l-60 10M1170 180l50-30M1170 195l60 10' stroke='#0b0510' stroke-width='8'/><circle cx='1132' cy='146' r='5' fill='#ff7a1a'/><circle cx='1148' cy='146' r='5' fill='#ff7a1a'/><g transform='translate(60 780)'><circle cx='60' cy='0' r='60' fill='#ff7a1a'/><path d='M30 -10l16-18 16 18zM68 -10l16-18 16 18zM30 20q30 24 62 0' fill='#2b1200' stroke='#2b1200' stroke-width='8'/><rect x='54' y='-70' width='14' height='22' fill='#2d5a1c'/></g><g transform='translate(110 110) rotate(-14)'><path d='M0 0C30-40 120-100 170-210 190-110 280-50 330 0Z' fill='#1a0a2a'/><rect x='-20' y='-6' width='370' height='34' rx='14' fill='#1a0a2a'/><rect x='80' y='-40' width='130' height='24' fill='#ff7a1a'/></g>`);
LG.spring = L(`${[[110, 790, '#ff5d8f'], [190, 810, '#ffd45a'], [1100, 800, '#fff'], [1180, 780, '#ff9ec0']].map(([x, y, c]) => `<path d='M${x} ${y + 40}V${y}' stroke='#2a7a30' stroke-width='9'/><circle cx='${x}' cy='${y - 8}' r='34' fill='${c}'/><circle cx='${x}' cy='${y - 8}' r='12' fill='#fff09a'/>`).join('')}<g transform='translate(1130 90)'><ellipse cx='-30' cy='0' rx='34' ry='48' fill='#ffb347' transform='rotate(-28)'/><ellipse cx='30' cy='0' rx='34' ry='48' fill='#ff8a47' transform='rotate(28)'/><rect x='-4' y='-30' width='8' height='60' rx='4' fill='#3a2a1a'/></g>`);
LG.summer = L(`<g transform='translate(1130 110)'>${[...Array(12)].map((_, i) => `<rect x='-6' y='-100' width='12' height='36' rx='6' fill='#ffd45a' transform='rotate(${i * 30})'/>`).join('')}<circle r='54' fill='#ffb52e'/></g><g transform='translate(130 760)'><circle r='56' fill='#fff'/><path d='M0 0L-56 0A56 56 0 0 1 -28 -48Z M0 0L28 -48A56 56 0 0 1 56 0Z M0 0L-28 48A56 56 0 0 1 28 48Z' fill='#e0383c'/><path d='M0 0L-28 -48A56 56 0 0 1 28 -48Z M0 0L56 0A56 56 0 0 1 28 48Z M0 0L-28 48A56 56 0 0 1 -56 0Z' fill='#1f9bff'/></g>`);
LG.autumn = L([[90, 120, 20], [200, 70, 70], [1130, 100, 110], [1180, 760, 10], [80, 770, 200], [1060, 800, 140]].map(([x, y, r], i) => `<g transform='scale(2.2)' transform-origin='0 0'>${leaf(x / 2.2, y / 2.2, r, ['#e8650f', '#c0392b', '#f0a020'][i % 3])}</g>`).join('') + `<g transform='translate(1190 160)'><ellipse rx='30' ry='38' fill='#a0642a'/><path d='M-32 -14Q0 -50 32 -14Z' fill='#5a3014'/></g>`);
LG.winter = L(`<path d='M120 100Q170 60 260 78Q360 40 460 78Q560 56 640 80Q760 52 860 80Q970 52 1050 90Q1110 80 1160 110' stroke='#fff' stroke-width='22' fill='none' stroke-linecap='round'/><path d='M200 100l8 50 8-50M420 90l8 70 8-70M820 90l8 60 8-60M1000 100l8 44 8-44' stroke='#bfe3ff' stroke-width='10' fill='none'/>${star(120, 760, 30, '#fff')}${star(1180, 770, 26, '#cfe9ff')}`);

const bulbTile = (pts) => U(120, 52, pts.map(([x, c]) => { const y = 10 + 48 * (x % 60 / 60) * (1 - x % 60 / 60); return `<circle cx='${x}' cy='${y + 3}' r='4.2' fill='${c}'/><rect x='${x - 1.5}' y='${y - 1}' width='3' height='4' fill='#3a2a14'/>`; }).join(''));
const tr = (g, a) => g.replace(/#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/gi, (m, r, g2, b) => `rgba(${parseInt(r, 16)}, ${parseInt(g2, 16)}, ${parseInt(b, 16)}, ${a})`);
const KEYS = Object.keys(A);
const rules = [];
for (const k of KEYS) {
  const a = A[k], key = k;
  rules.push(`html[data-season="${key}"] { --sc-top: ${a.top}; --sc-top-h: ${a.topH}px; --sc-bot: ${a.bot}; --sc-bot-h: ${a.botH}px; --sc-base: ${tr(a.base, 0.76)}; --sc-tint: ${a.tint}; --sc-logo: ${LG[k]}; }`);
}
const css = `  /* season-art:start (generirano: node tools/season-art.cjs) */
  html[data-season] body { background:
    var(--sc-top) left top / auto var(--sc-top-h) repeat-x,
    var(--sc-bot) left bottom / auto var(--sc-bot-h) repeat-x,
    var(--sc-tint) fixed, var(--sc-base) fixed, var(--sc-wood) center / cover fixed no-repeat var(--abyss); }
  html[data-season] { --sc-wood: url("ui/bg-p.webp"); }
  @media (orientation: landscape) { html[data-season] { --sc-wood: url("ui/bg-l.webp"); } }
  @media (orientation: portrait) { html[data-season] { --sc-wood: url("ui/bg-mobile.webp"); } }
  /* tijekom igre vrh je zauzet gornjom trakom (igrač, runda, bodovi): bez vijenca i lampica */
  html[data-season][data-ph]:not([data-ph="lobby"]):not(:has(#app .home)) { --sc-top: none; }
  html[data-season][data-ph]:not([data-ph="lobby"]):not(:has(#app .home)) .season-lights { display: none; }
  .season-lights { position: absolute; left: 0; right: 0; top: 0; height: 52px; }
  .season-lights::before, .season-lights::after { content: ""; position: absolute; inset: 0; background-repeat: repeat-x; background-position: left top; background-size: auto 52px; filter: drop-shadow(0 0 4px rgba(255, 230, 150, 0.95)); animation: seasonBlink 1.6s ease-in-out infinite; }
  .season-lights::before { background-image: ${bulbTile([[15, '#ff5a5a'], [75, '#5cc8ff']])}; }
  .season-lights::after { background-image: ${bulbTile([[45, '#ffd45a'], [105, '#5cf08a']])}; animation-delay: -0.8s; }
  @keyframes seasonBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
  @media (prefers-reduced-motion: reduce) { .season-lights::before, .season-lights::after { animation: none; } .season-lights::after { opacity: 0.55; } }
  html[data-season] .h, html[data-season] .p-title, html[data-season] .tv-title { text-shadow: 0 2px 6px rgba(0, 0, 0, 0.85), 0 0 2px rgba(0, 0, 0, 0.9); }
  html[data-season] .logo:has(.lt)::before { display: block; content: ""; position: absolute; inset: -26.1% 0 0 0; z-index: 2; pointer-events: none; background: var(--sc-logo) center / contain no-repeat; }
${rules.map((r) => '  ' + r).join('\n')}
  /* season-art:end */`;
const p = path.join(__dirname, '..', 'styles.css');
let s = fs.readFileSync(p, 'utf8');
if (/season-art:start/.test(s)) s = s.replace(/ {2}\/\* season-art:start[\s\S]*?season-art:end \*\//, css.replace(/\$/g, '$$$$'));
else s = s.replace('\n  /* Dijalog postavke teme */', '\n' + css + '\n\n  /* Dijalog postavke teme */');
fs.writeFileSync(p, s);
console.log('ok', KEYS.length, (css.length / 1024).toFixed(1) + ' KB');
