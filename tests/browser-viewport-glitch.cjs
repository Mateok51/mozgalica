// Kratko pogrešna veličina prikaza (iPhone): početni ekran i izbornici, svi ekrani partije na mobitelu i cijela dnevna tura.
// Opis i provjere: tests/viewport-glitch-lib.cjs
require('./viewport-glitch-lib.cjs')(['home', 'extra', 'phone', 'daily']).catch((e) => { console.error(e); process.exit(1); });
