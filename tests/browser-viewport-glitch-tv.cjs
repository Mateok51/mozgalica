// Kratko pogrešna veličina prikaza: svi ekrani partije na TV-u i na mobitelu položeno. Opis i provjere: tests/viewport-glitch-lib.cjs
require('./viewport-glitch-lib.cjs')(['tv', 'land']).catch((e) => { console.error(e); process.exit(1); });
