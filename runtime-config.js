// The checked-in build keeps legacy compatibility. tools/build-cloud.mjs enables
// the authoritative same-origin server only in the Cloudflare deployment bundle.
// GitHub Pages više nije adresa igre: pitanja su samo na serveru, pa stara adresa vodi na Cloudflare
// (pozivnica iz # ostaje). Ostale adrese (testovi, lokalni razvoj) se ne preusmjeravaju.
if (/\.github\.io$/i.test(location.hostname)) location.replace('https://trivia-tavern.chaos-ballad.workers.dev/' + location.hash);
globalThis.TAVERN_CLOUD = null;
