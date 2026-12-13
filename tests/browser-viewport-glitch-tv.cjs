// Kratko pogrešna veličina prikaza: svi ekrani partije na TV-u na mobitelu položeno i na najmanjem mobitelu (320×568). Opis i provjere: tests/viewport-glitch-lib.cjs
require('./viewport-glitch-lib.cjs')(['tv', 'land', 'small']).catch((e) => { console.error(e); process.exit(1); });
