// Actual app creation/recovery adapters and actual cloud transport, with an HTTP
// 200 response and controlled WebSocket/timer seams. No iPhone device claim.
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.join(__dirname, '..'), app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const transport = fs.readFileSync(path.join(root, 'cloud-transport.js'), 'utf8');
const secret = 'a'.repeat(22), key = 'mz_cloud_resume_v1';
function fixture(storage = new Map(), options = {}) {
  const requests = [], sockets = [], jobs = new Map(), bindings = new Map(), elements = new Map([['hname', { value: 'Ana' }], ['hform', {}]]);
  const screen = { className: '', innerHTML: '' }; let sequence = 0;
  class WS {
    constructor(url) { this.url = url; this.readyState = 0; this.sent = []; sockets.push(this); }
    send(value) { this.sent.push(JSON.parse(value)); }
    close() { this.readyState = 3; }
    open() { this.readyState = 1; this.onopen(); }
  }
  const context = vm.createContext({ URL, AbortController, Date, WebSocket: WS,
    fetch: async (url, request) => {
      requests.push({ url, owner: JSON.parse(request.body) });
      if (options.waitForResponse) await options.waitForResponse;
      return { ok: options.ok !== false, text: async () => JSON.stringify(options.response || { code: requests.length === 1 ? 'ABCD' : 'WXYZ', secret: requests.length === 1 ? secret : 'b'.repeat(22) }) };
    },
    setTimeout: (fn, ms) => { const id = ++sequence; jobs.set(id, { fn, ms }); return id; }, clearTimeout: id => jobs.delete(id),
    setInterval: (fn, ms) => { const id = ++sequence; jobs.set(id, { fn, ms }); return id; }, clearInterval: id => jobs.delete(id),
    PID: 'ana', SK: 'f'.repeat(32), myAv: 0, mode: 'home', S: null, PV: null, L: { s: -1 },
    cloudRecoveryDismissed: false, cloudSession: null, cloudCredentials: null, cloudView: null, cloudAttempt: 0, cloudTvSig: '', cloudResend: false, cloudRetry: null, cloudTakeover: null,
    pcode: '', pname: '', netNote: '', connectionWasLost: false, game: null, HOST_RS: null, PLAYER_RS: null, lastSig: '', hostErr: '',
    ppeer: null, pconn: null, TAVERN_CLOUD: { apiOrigin: 'https://game.test' }, CLOUD_RECOVERY_KEY: key,
    localStorage: {
      getItem: name => { if (options.blockRead) throw Error('SecurityError: localStorage read denied'); return storage.get(name) || null; },
      setItem: (name, value) => { if (options.blockWrite) throw Error('QuotaExceededError: localStorage write denied'); storage.set(name, value); },
      removeItem: name => storage.delete(name),
    },
    ...(options.tabStorage ? { sessionStorage: {
      getItem: name => { if (options.blockTabRead) throw Error('SecurityError: sessionStorage read denied'); return options.tabStorage.get(name) || null; },
      setItem: (name, value) => { if (options.blockTabWrite) throw Error('QuotaExceededError: sessionStorage write denied'); options.tabStorage.set(name, value); },
      removeItem: name => options.tabStorage.delete(name),
    } } : {}),
    location: { hash: '' }, document: { hidden: false, documentElement: { dataset: {} }, getElementById: name => elements.get(name) },
    $app: screen, SCENE: { swap: (html) => { screen.innerHTML = html; } }, bind: (name, callback) => bindings.set(name, callback), esc: String,
    store: { get: name => name === 'mz_name' ? 'Ana' : storage.get(name), set: (name, value) => storage.set(name, value) },
    cloudEnabled: () => true, okRS: value => typeof value === 'string' && /^[A-Za-z0-9_-]{22}$/.test(value),
    freshLocal: s => ({ s }), rememberRS() {}, render() {}, keepAwake() {}, phoneShown: () => false,
    reset() { throw Error('This flow must use the explicit retry/new-room actions'); },
    clearInputBindings() {}, stopFxTimer() {}, checkConnection() {}, directReady: () => false, retrySoon() {}, toolNotice() {},
    failJoin() { context.mode = 'join'; }, applyState(d) { context.S = d; context.L.s = d.s; }, meOf: d => d.P.find(p => p.id === 'ana'),
  });
  const cloud = app.slice(app.indexOf('  function clearCloudRecovery('), app.indexOf('  function diagnostic('));
  const resume = app.slice(app.indexOf('  function resumeConnection()'), app.indexOf("  document.addEventListener('visibilitychange'", app.indexOf('  function resumeConnection()')));
  const hostStart = app.slice(app.indexOf('  function startHost()'), app.indexOf('  // Pitanja (data/questions.js)'));
  const phoneForm = app.slice(app.indexOf('  function hostFormV()'), app.indexOf('  // ---------- demo:'));
  const tvForm = app.slice(app.indexOf('  function hostV()'), app.indexOf('  // ---------- prijelazi scena'));
  vm.runInContext(transport + '\n' + cloud + '\n' + resume + '\n' + hostStart + '\n' + phoneForm + '\n' + tvForm, context);
  return { context, requests, sockets, jobs, storage, bindings, elements, screen };
}
test('HTTP-confirmed new phone and TV rooms are recoverable before their first WebSocket state', async () => {
  for (const noTv of [true, false]) {
    const f = fixture(); await f.context.startCloudRoom(noTv, 'Ana');
    assert.equal(f.requests.length, 1, 'The server successfully created exactly one room');
    assert.equal(f.sockets.length, 1, 'Admission has started but no WebSocket state was received');
    const saved = f.storage.get(key);
    assert(saved, 'HTTP 200 room credentials must be persisted before awaiting the first WebSocket state');
    const record = JSON.parse(saved);
    assert.deepEqual({ code: record.code, role: record.role, pid: record.pid, noTv: record.noTv, name: record.name, secret: record.secret },
      { code: 'ABCD', role: 'host', pid: 'ana', noTv, name: 'Ana', secret });
  }
});
test('reload during initial admission resumes the HTTP-created room without another create POST', async () => {
  const first = fixture(); await first.context.startCloudRoom(true, 'Ana');
  const reloaded = fixture(first.storage); reloaded.context.restoreCloudRecovery();
  assert.equal(reloaded.requests.length, 0);
  assert.equal(reloaded.sockets.length, 1, 'Reload must reconnect to the already-created room');
  assert.equal(reloaded.sockets[0].url, 'wss://game.test/api/rooms/ABCD');
  reloaded.sockets[0].open();
  assert.equal(reloaded.sockets[0].sent[0].secret, secret);
  assert.equal(reloaded.sockets[0].sent[0].pid, first.requests[0].owner.pid);
});
test('initial admission timeout retries the created room on resume instead of losing its owner credentials', async () => {
  for (const noTv of [true, false]) {
    const f = fixture(); await f.context.startCloudRoom(noTv, 'Ana');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    assert.equal(f.context.mode, noTv ? 'hostform' : 'host');
    f.context.resumeConnection();
    assert.equal(f.requests.length, 1, 'Retry must not consume another room creation');
    assert.equal(f.sockets.length, 2, 'A server-confirmed new owner must retry its original room even before first WS admission');
    assert.equal(f.sockets[1].url, 'wss://game.test/api/rooms/ABCD');
  }
});
test('failed or malformed creation responses never become resumable owner receipts', async () => {
  for (const options of [{ ok: false, response: { message: 'Unavailable' } }, { response: { code: 'ABCD', secret: 'bad' } }, { response: { code: 'wrong', secret } }]) {
    const f = fixture(new Map(), options); await f.context.startCloudRoom(true, 'Ana');
    assert.equal(f.requests.length, 1);
    assert.equal(f.sockets.length, 0);
    assert.equal(f.storage.has(key), false, 'An unconfirmed HTTP response cannot create recovery credentials');
    f.context.resumeConnection(); assert.equal(f.sockets.length, 0);
  }
});
test('deliberately leaving while create HTTP is pending cannot later replace the recovery target', async () => {
  let release;
  const waitForResponse = new Promise(resolve => { release = resolve; });
  const f = fixture(new Map(), { waitForResponse }), pending = f.context.startCloudRoom(true, 'Ana');
  assert.equal(f.requests.length, 1);
  f.context.closeCloud(); f.context.mode = 'home';
  release(); await pending;
  assert.equal(f.sockets.length, 0);
  assert.equal(f.storage.has(key), false, 'A late HTTP response after deliberate cancellation must remain ignored');
});
test('an authoritative initial auth rejection still removes a creation receipt', async () => {
  const f = fixture(); await f.context.startCloudRoom(true, 'Ana');
  const socket = f.sockets[0]; socket.open(); socket.onmessage({ data: JSON.stringify({ t: 'error', reason: 'auth' }) });
  assert.equal(f.storage.has(key), false);
  f.context.resumeConnection(); assert.equal(f.sockets.length, 1, 'Definitive rejection must not retry saved owner credentials');
});
test('the phone and TV retry-screen action reconnects the HTTP-confirmed room without another POST', async () => {
  for (const noTv of [true, false]) {
    const f = fixture(); await f.context.startCloudRoom(noTv, 'Ana');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    if (noTv) f.context.hostFormV(); else f.context.hostV();
    assert(f.bindings.has('retryRoom'), 'The timeout screen must expose the existing-room retry action');
    assert(f.bindings.has('retryNew'), 'Opening another room must be a separate explicit action');
    const oldRetryRoom = f.bindings.get('retryRoom'), oldRetryNew = f.bindings.get('retryNew');
    assert(f.context.hostErr, 'The original admission failure must actually be present before retry');
    oldRetryRoom();
    assert.equal(f.context.hostErr, '', 'Retry must clear the old phone/TV error before rendering the resumed session');
    assert.equal(f.requests.length, 1, 'Clicking retry must not create another room');
    assert.equal(f.sockets.length, 2);
    f.sockets[1].open();
    assert.equal(f.sockets[1].sent[0].secret, secret);
    assert.equal(f.sockets[1].sent[0].pid, 'ana');
    assert.equal(f.sockets[1].sent[0].role, noTv ? 'player' : 'host', 'Retry must preserve phone-owner versus TV-owner admission');
    assert.equal(JSON.parse(f.storage.get(key)).code, 'ABCD');
    oldRetryRoom(); oldRetryNew();
    assert.equal(f.requests.length, 1, 'Stale callbacks cannot create another room after resume');
    assert.equal(f.sockets.length, 2);
    assert.equal(JSON.parse(f.storage.get(key)).code, 'ABCD');
    // A second timeout has a new retry identity. The earlier screen must not
    // operate on that later retry, even though its room code is still the same.
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    const nextRetry = f.context.cloudRetry;
    assert(nextRetry);
    oldRetryRoom(); oldRetryNew();
    assert.equal(f.context.cloudRetry, nextRetry, 'Stale callbacks cannot consume or clear a later retry marker');
    assert.equal(f.requests.length, 1);
    assert.equal(f.sockets.length, 2, 'The stale retry-room callback cannot reconnect a later timeout');
    assert.equal(JSON.parse(f.storage.get(key)).code, 'ABCD');
  }
});
test('only the separate new-game action discards the failed receipt and allows another room POST', async () => {
  for (const noTv of [true, false]) {
    const f = fixture(); await f.context.startCloudRoom(noTv, 'Ana');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    if (noTv) f.context.hostFormV(); else f.context.hostV();
    assert(f.bindings.has('retryNew'));
    const oldRetryRoom = f.bindings.get('retryRoom'), oldRetryNew = f.bindings.get('retryNew');
    oldRetryNew();
    if (noTv) {
      assert.equal(f.requests.length, 1, 'Phone owner first returns to the explicit new-room form');
      assert.equal(f.storage.has(key), false);
      assert.equal(f.context.cloudRetry, null);
      f.context.resumeConnection(); assert.equal(f.sockets.length, 1, 'Cancelled old-room retry cannot resume behind the new-room form');
      f.context.hostFormV();
      f.elements.get('hform').onsubmit({ preventDefault() {} });
    }
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.requests.length, 2, 'Only the explicit new-game path may send the second create request');
    assert.equal(f.sockets.length, 2);
    assert.equal(f.sockets[1].url, 'wss://game.test/api/rooms/WXYZ');
    assert.equal(JSON.parse(f.storage.get(key)).code, 'WXYZ', 'New creation must replace, rather than silently reuse, the former recovery target');
    oldRetryRoom(); oldRetryNew();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(f.requests.length, 2, 'Stale old-room controls cannot open a third room');
    assert.equal(f.sockets.length, 2);
    assert.equal(JSON.parse(f.storage.get(key)).code, 'WXYZ', 'Stale controls cannot erase the new room receipt');
  }
});
for (const [label, options] of [['quota-blocked writes', { blockWrite: true }], ['security-blocked reads', { blockRead: true }], ['unavailable storage', { blockRead: true, blockWrite: true }]]) {
  for (const noTv of [true, false]) test(`confirmed ${noTv ? 'phone' : 'TV'} owner can retry with ${label} using its in-memory receipt`, async () => {
    const f = fixture(new Map(), options); await f.context.startCloudRoom(noTv, 'Ana');
    assert.equal(f.requests.length, 1);
    assert.equal(f.sockets.length, 1, 'Storage failure must not prevent initial admission');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    assert(f.context.cloudRetry, 'The successful HTTP response confirms a live owner retry independently of storage');
    if (noTv) f.context.hostFormV(); else f.context.hostV();
    assert(f.bindings.has('retryRoom'));
    f.bindings.get('retryRoom')();
    assert.equal(f.requests.length, 1, 'Retry must reuse the confirmed room without a new POST');
    assert.equal(f.sockets.length, 2, 'The visible retry button cannot silently do nothing when storage is unavailable');
    assert.equal(f.sockets[1].url, 'wss://game.test/api/rooms/ABCD');
    f.sockets[1].open();
    assert.equal(f.sockets[1].sent[0].secret, secret);
    assert.equal(f.sockets[1].sent[0].pid, 'ana');
    assert.equal(f.sockets[1].sent[0].name, 'Ana');
    assert.equal(f.sockets[1].sent[0].role, noTv ? 'player' : 'host');
  });
}
test('unverified manual hosts cannot acquire an in-memory retry merely because storage is blocked', () => {
  for (const noTv of [true, false]) {
    const f = fixture(new Map(), { blockRead: true, blockWrite: true });
    f.context.connectCloud({ code: 'ABCD', secret, role: 'host', name: 'Ana' }, noTv);
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    assert.equal(f.context.cloudRetry, null, 'A manual credential attempt has no server confirmation');
    assert.equal(f.context.cloudRetryV(), false);
    f.context.restoreCloudRecovery(); f.context.resumeConnection();
    assert.equal(f.requests.length, 0);
    assert.equal(f.sockets.length, 1, 'Storage failure cannot grant retry authority to unverified credentials');
  }
});
test('a definitive auth rejection after an in-memory retry revokes its authority', async () => {
  for (const noTv of [true, false]) {
    const f = fixture(new Map(), { blockRead: true, blockWrite: true });
    await f.context.startCloudRoom(noTv, 'Ana');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    if (noTv) f.context.hostFormV(); else f.context.hostV();
    const retry = f.bindings.get('retryRoom'); retry();
    assert.equal(f.sockets.length, 2);
    f.sockets[1].open(); f.sockets[1].onmessage({ data: JSON.stringify({ t: 'error', reason: 'auth' }) });
    assert.equal(f.context.cloudRetry, null);
    retry(); f.context.resumeConnection();
    assert.equal(f.sockets.length, 2, 'A retained old UI callback cannot resurrect rejected owner credentials');
    assert.equal(f.requests.length, 1);
  }
});
test('deliberate new-game selection invalidates the blocked-storage owner retry', async () => {
  const f = fixture(new Map(), { blockRead: true, blockWrite: true });
  await f.context.startCloudRoom(true, 'Ana');
  [...f.jobs.values()].find(job => job.ms === 30000).fn(); f.context.hostFormV();
  const retry = f.bindings.get('retryRoom'); f.bindings.get('retryNew')();
  assert.equal(f.context.cloudRetry, null); retry(); f.context.resumeConnection();
  assert.equal(f.sockets.length, 1, 'A deliberate fresh-game action must cancel the RAM-only room recovery');
  assert.equal(f.requests.length, 1);
});
test('expired or malformed in-memory receipts cannot reconnect an owner without storage', async () => {
  const invalid = [
    { savedAt: Date.now() - 21600001 }, { savedAt: Date.now() + 60000 }, { savedAt: NaN },
    { name: '' }, { name: '   ' }, { name: 'x'.repeat(13) }, { name: null },
    { code: 'bad' }, { secret: 'bad' }, { noTv: 'true' },
  ];
  for (const noTv of [true, false]) for (const patch of invalid) {
    const f = fixture(new Map(), { blockWrite: true }); await f.context.startCloudRoom(noTv, 'Ana');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    if (noTv) f.context.hostFormV(); else f.context.hostV();
    Object.assign(f.context.cloudRetry, patch);
    f.bindings.get('retryRoom')();
    assert.equal(f.sockets.length, 1, 'Malformed/expired RAM receipt cannot create a new authenticated connection: ' + JSON.stringify(patch));
    assert.equal(f.requests.length, 1);
  }
});
test('a different valid disk recovery target never falls through to the in-memory retry', async () => {
  for (const noTv of [true, false]) {
    const other = JSON.stringify({ version: 1, savedAt: Date.now(), pid: 'ana', code: 'WXYZ', secret: 'b'.repeat(22), role: 'host', noTv, name: 'Ana' });
    const storage = new Map([[key, other]]), f = fixture(storage, { blockWrite: true });
    await f.context.startCloudRoom(noTv, 'Ana');
    [...f.jobs.values()].find(job => job.ms === 30000).fn();
    assert.equal(f.context.cloudRetry.code, 'ABCD');
    if (noTv) f.context.hostFormV(); else f.context.hostV();
    f.context.resumeConnection();
    assert.equal(f.sockets.length, 1, 'A different stored target must not reconnect either itself or the RAM target through fallback');
    assert.equal(f.requests.length, 1);
    assert.equal(storage.get(key), other, 'The other room’s valid stored identity must be preserved');
    f.bindings.get('retryRoom')();
    assert.equal(f.sockets.length, 2, 'An explicit retry may reconnect only the confirmed room shown by this tab');
    assert.equal(f.sockets[1].url, 'wss://game.test/api/rooms/ABCD');
    assert.equal(storage.get(key), other);
  }
});
test('a malformed disk record is discarded without attempting in-memory fallback in that call', async () => {
  const storage = new Map([[key, '{broken']]), f = fixture(storage, { blockWrite: true });
  await f.context.startCloudRoom(true, 'Ana');
  [...f.jobs.values()].find(job => job.ms === 30000).fn(); f.context.hostFormV();
  f.context.resumeConnection();
  assert.equal(f.sockets.length, 1, 'Malformed persistent data must not be treated as missing data in the same restore call');
  assert.equal(storage.has(key), false);
  assert.equal(f.requests.length, 1);
});


test("reload restores each tab's confirmed room despite another room overwriting the shared fallback", async () => {
  const shared = new Map(), tabA = new Map(), tabB = new Map();
  const a = fixture(shared, { tabStorage: tabA }); await a.context.startCloudRoom(true, 'Ana');
  const b = fixture(shared, { tabStorage: tabB, response: { code: 'WXYZ', secret: 'b'.repeat(22) } }); await b.context.startCloudRoom(true, 'Ana');
  a.context.writeCloudRecovery(a.context.cloudCredentials, true);
  assert.equal(JSON.parse(shared.get(key)).code, 'ABCD', 'Another live room just wrote its heartbeat recovery');
  for (const [tabStorage, code] of [[tabA, 'ABCD'], [tabB, 'WXYZ']]) {
    const reload = fixture(shared, { tabStorage }); reload.context.restoreCloudRecovery();
    assert.equal(reload.requests.length, 0);
    assert.equal(reload.sockets.length, 1);
    assert.equal(reload.sockets[0].url, 'wss://game.test/api/rooms/' + code);
    reload.sockets[0].open();
    assert.equal(reload.sockets[0].sent[0].pid, 'ana');
    assert.equal(reload.sockets[0].sent[0].role, 'player');
  }
});
test("final, auth rejection and leaving one tab preserve a different room's shared recovery", async () => {
  for (const action of ['final', 'auth', 'leave']) {
    const shared = new Map(), tabA = new Map(), tabB = new Map();
    const a = fixture(shared, { tabStorage: tabA }); await a.context.startCloudRoom(true, 'Ana');
    const b = fixture(shared, { tabStorage: tabB, response: { code: 'WXYZ', secret: 'b'.repeat(22) } }); await b.context.startCloudRoom(true, 'Ana');
    const before = shared.get(key);
    if (action === 'final') { a.context.cloudView = { ph: 'final' }; a.context.saveCloudRecovery(); }
    else if (action === 'auth') { a.sockets[0].open(); a.sockets[0].onmessage({ data: JSON.stringify({ t: 'error', reason: 'auth' }) }); }
    else { a.context.clearCloudRecovery(); a.context.closeCloud(); }
    assert.equal(JSON.parse(tabA.get(key)).cleared, true, action + ' dismisses its own tab');
    assert.equal(shared.get(key), before, action + ' cannot delete the other room');
    assert.equal(tabB.get(key), before);
  }
});
test('a malformed tab record is discarded without selecting or deleting another room', async () => {
  const shared = new Map(), tab = new Map([[key, '{bad']]);
  const other = fixture(shared); await other.context.startCloudRoom(true, 'Ana');
  const before = shared.get(key), reload = fixture(shared, { tabStorage: tab });
  reload.context.restoreCloudRecovery();
  assert.equal(reload.sockets.length, 0, 'Do not silently switch rooms after rejecting the tab target');
  assert.equal(tab.has(key), false);
  assert.equal(shared.get(key), before);
});
test('sessionStorage writes still preserve the room when localStorage is blocked', async () => {
  const tab = new Map(), first = fixture(new Map(), { tabStorage: tab, blockRead: true, blockWrite: true });
  await first.context.startCloudRoom(true, 'Ana');
  const reload = fixture(new Map(), { tabStorage: tab, blockRead: true, blockWrite: true });
  reload.context.restoreCloudRecovery();
  assert.equal(reload.sockets.length, 1); assert.equal(reload.requests.length, 0);
  assert.equal(reload.sockets[0].url, 'wss://game.test/api/rooms/ABCD');
});
test('blocked sessionStorage falls back independently to a valid localStorage receipt', async () => {
  const shared = new Map(), tab = new Map();
  const first = fixture(shared, { tabStorage: tab, blockTabRead: true, blockTabWrite: true });
  await first.context.startCloudRoom(true, 'Ana');
  const reload = fixture(shared, { tabStorage: tab, blockTabRead: true, blockTabWrite: true });
  reload.context.restoreCloudRecovery();
  assert.equal(reload.sockets.length, 1); assert.equal(reload.requests.length, 0);
  assert.equal(reload.sockets[0].url, 'wss://game.test/api/rooms/ABCD');
});
test('an explicit different invitation still takes precedence over a valid tab record', async () => {
  const shared = new Map(), tab = new Map(), first = fixture(shared, { tabStorage: tab });
  await first.context.startCloudRoom(true, 'Ana');
  const reload = fixture(shared, { tabStorage: tab }); reload.context.mode = 'join'; reload.context.location.hash = '#WXYZ-' + 'b'.repeat(22);
  reload.context.restoreCloudRecovery();
  assert.equal(reload.sockets.length, 0);
  assert.equal(JSON.parse(tab.get(key)).code, 'ABCD');
});

test('leaving a room suppresses cross-room fallback on lifecycle events and reload', async () => {
  for (const blocked of [false, true]) {
    const shared = new Map(), tab = new Map();
    const a = fixture(shared, { tabStorage: tab, blockTabRead: blocked, blockTabWrite: blocked });
    await a.context.startCloudRoom(true, 'Ana');
    const b = fixture(shared, { response: { code: 'WXYZ', secret: 'b'.repeat(22) } }); await b.context.startCloudRoom(true, 'Ana');
    a.context.clearCloudRecovery(); a.context.closeCloud(); a.context.mode = 'home';
    a.context.resumeConnection(); a.context.restoreCloudRecovery();
    assert.equal(a.sockets.length, 1, 'Live dismissed tab cannot silently enter the other room');
    assert.equal(JSON.parse(shared.get(key)).code, 'WXYZ');
    if (!blocked) {
      const reload = fixture(shared, { tabStorage: tab }); reload.context.restoreCloudRecovery();
      assert.equal(reload.sockets.length, 0, 'The persisted dismissal also guards a new document');
    }
    await a.context.startCloudRoom(true, 'Ana');
    assert.equal(a.context.cloudRecoveryDismissed, false, 'A deliberate successful new creation can be resumed again');
    assert.equal(a.sockets.length, 2);
  }
});
test('a copied tab target yields only to an exact confirmed shared invitation', async () => {
  for (const hash of ['#WXYZ-' + 'b'.repeat(22), '#wxyz-' + 'b'.repeat(22), '#WXYZ-' + 'c'.repeat(22), '#WXYZ', '#ZZZZ-' + 'b'.repeat(22)]) {
    const shared = new Map(), tab = new Map();
    const a = fixture(shared, { tabStorage: tab }); await a.context.startCloudRoom(true, 'Ana');
    const b = fixture(shared, { response: { code: 'WXYZ', secret: 'b'.repeat(22) } }); await b.context.startCloudRoom(true, 'Ana');
    const copied = fixture(shared, { tabStorage: new Map(tab) }); copied.context.location.hash = hash; copied.context.mode = 'join';
    copied.context.restoreCloudRecovery();
    if (hash.toUpperCase().startsWith('#WXYZ-') && hash.endsWith('b'.repeat(22))) {
      assert.equal(copied.sockets.length, 1); assert.equal(copied.sockets[0].url, 'wss://game.test/api/rooms/WXYZ');
      copied.sockets[0].open(); assert.equal(copied.sockets[0].sent[0].secret, 'b'.repeat(22));
      assert.equal(copied.context.cloudCredentials.role, 'host', 'Matching confirmed owner keeps its controls');
    } else assert.equal(copied.sockets.length, 0, 'Another code/secret cannot select a fallback');
  }
});
test('an invalid shared invitation fallback leaves the valid copied tab record intact', async () => {
  const shared = new Map(), tab = new Map(), a = fixture(shared, { tabStorage: tab });
  await a.context.startCloudRoom(true, 'Ana'); const before = tab.get(key);
  shared.set(key, '{bad'); const copied = fixture(shared, { tabStorage: tab });
  copied.context.location.hash = '#WXYZ-' + 'b'.repeat(22); copied.context.mode = 'join'; copied.context.restoreCloudRecovery();
  assert.equal(copied.sockets.length, 0); assert.equal(tab.get(key), before);
});
