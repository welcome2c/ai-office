const { app, BrowserWindow, ipcMain, dialog, shell: osShell, Menu, Notification, nativeTheme } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const { Crew } = require('./crew'), { Terminals } = require('./terminals'), { Watcher } = require('./watcher');

if (process.env.AI_OFFICE_DATA) app.setPath('userData', process.env.AI_OFFICE_DATA); // 시험용 별도 저장소
if (!app.requestSingleInstanceLock()) app.quit();
nativeTheme.themeSource = 'light';
let win, crew, terms, watcher, debateTimer, debates = { day: '', n: 0 };

const emit = ev => {
  if (ev.type === 'term-exit' && crew?.get(ev.key)) crew.sync(crew.get(ev.key));
  if (win && !win.isDestroyed()) win.webContents.send('office', ev);
  // 창을 안 보고 있을 때 업무가 끝나거나 허용이 필요하면 알려 준다
  if ((ev.type === 'ask' || (ev.type === 'status' && (ev.status === 'done' || ev.status === 'error'))) && win && !win.isFocused() && Notification.isSupported()) {
    const e = crew.get(ev.id); if (!e) return;
    const n = new Notification({ title: `${e.name} ${ev.type === 'ask' ? '허용 요청' : ev.status === 'done' ? '업무 보고' : '도움 요청'}`, body: (ev.text || '').slice(0, 140) });
    n.on('click', () => { win.show(); win.focus(); emit({ type: 'focus', id: e.id }); }); n.show();
  }
};

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, title: 'AI 사무실', backgroundColor: '#2447c9', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  const ext = url => { if (/^https:\/\//.test(url)) osShell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { ext(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); ext(url); });
  win.on('closed', () => { win = null; });
}

// 쉬는 직원끼리 진짜 AI로 토론하기 (설정에서 켰을 때만, 하루 횟수 제한)
function scheduleDebate() {
  clearInterval(debateTimer); const s = crew.data.settings; if (!s.liveDebate) return;
  debateTimer = setInterval(() => {
    const day = new Date().toDateString(); if (debates.day !== day) debates = { day, n: 0 };
    if (debates.n >= s.debateMax || crew.meeting || !win) return;
    const free = crew.data.employees.filter(e => !crew.jobs.has(e.id) && !terms.has(e.id)).sort(() => Math.random() - .5).slice(0, 2);
    const topic = s.topics[Math.random() * s.topics.length | 0]; if (free.length < 2 || !topic) return;
    debates.n++; crew.startMeeting({ topic, ids: free.map(e => e.id), rounds: 2, minutes: false, casual: true });
  }, Math.max(5, s.debateEvery) * 60e3);
}

// 아직 대화가 없는 직원이 터미널에서 새로 시작한 세션이면 그 직원 것으로 삼는다
function claimSession({ provider, sessionId, cwd, born }) {
  const real = p => { try { return fs.realpathSync(p); } catch { return p; } };
  const e = crew.data.employees.find(e => !e.sessionId && e.provider === provider && terms.has(e.id) && born >= terms.map.get(e.id).at - 1500 && real(e.cwd) === real(cwd));
  if (e) { e.sessionId = sessionId; crew.save(); } return !!e;
}

const api = {
  state: () => ({ employees: crew.publicList(), logs: crew.data.logs, settings: crew.data.settings, meetings: crew.data.meetings, meeting: crew.meeting, guests: watcher.guests, platform: process.platform, home: crew.home, terminal: terms.available, termsOpen: [...terms.map.keys()] }),
  accounts: () => crew.accounts(),
  hire: p => crew.hire(p), update: (id, p) => crew.update(id, p), fire: id => crew.fire(id),
  send: (id, t) => crew.send(id, t), answer: (id, askId, how) => crew.answer(id, askId, how), stop: id => crew.stop(id),
  meet: o => { crew.startMeeting(o).then(r => { if (!r.ok) emit({ type: 'toast', text: r.error }); }); }, stopMeeting: () => crew.stopMeeting(),
  settings: p => {
    const s = crew.data.settings, n = (v, a, b) => Math.max(a, Math.min(b, v | 0));
    if (p.company !== undefined) s.company = String(p.company).slice(0, 24) || 'AI 사무실';
    for (const k of ['banter', 'liveDebate', 'watch']) if (p[k] !== undefined) s[k] = !!p[k];
    if (p.debateEvery !== undefined) s.debateEvery = n(p.debateEvery, 5, 240);
    if (p.debateMax !== undefined) s.debateMax = n(p.debateMax, 1, 20);
    if (Array.isArray(p.topics)) s.topics = p.topics.map(t => String(t).trim().slice(0, 200)).filter(Boolean).slice(0, 30);
    if (['auto', 'day', 'night'].includes(p.hour)) s.hour = p.hour;
    if (['', 'powershell.exe', 'cmd.exe', 'pwsh.exe'].includes(p.shell)) s.shell = p.shell;
    crew.save(); if (p.watch !== undefined) s.watch ? watcher.start() : watcher.stop(); scheduleDebate(); emit({ type: 'settings', settings: s }); return s;
  },
  pickFolder: async () => { const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] }); return r.canceled ? null : r.filePaths[0]; },
  termOpen: o => {
    const size = { cols: o.cols | 0, rows: o.rows | 0 };
    if (o.action === 'login') return terms.open({ key: 'login-' + o.provider, provider: o.provider, action: 'login', ...size });
    if (o.action === 'shell') return terms.open({ key: 'shell', action: 'shell', cwd: crew.home, shellPath: process.platform === 'win32' ? crew.data.settings.shell : '', ...size });
    const e = crew.get(o.id); if (!e) return { ok: false }; if (crew.jobs.has(e.id)) return { ok: false, error: '지금 하는 일이 끝나면 터미널을 열 수 있어요.' };
    if (!e.sessionId) return { ok: false, error: '업무 대화에서 먼저 대화를 시작해 주세요.' };
    if (crew.outside.has(e.id) || crew.meeting?.who.some(w => w.id === e.id)) return { ok: false, error: '다른 작업이 끝난 뒤 이어가세요.' };
    return terms.open({ key: e.id, provider: e.provider, action: 'chat', sessionId: e.sessionId, cwd: e.cwd, ...size });
  },
  termWrite: (k, d) => terms.write(k, String(d)), termResize: (k, c, r) => terms.resize(k, c, r), termClose: k => terms.close(k),
  openFolder: id => { const e = crew.get(id); if (e) osShell.openPath(e.cwd); },
};

app.whenReady().then(() => {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null);
  app.setAppUserModelId('kr.aioffice.app');
  const home = process.env.AI_OFFICE_HOME || path.join(os.homedir(), 'AI-Office');
  terms = new Terminals(emit);
  crew = new Crew({ dir: app.getPath('userData'), home, emit, terminals: terms });
  watcher = new Watcher({ emit, known: () => new Set(crew.data.employees.map(e => e.sessionId).filter(Boolean)), left: id => crew.data.left?.[id], claim: claimSession });
  for (const [k, fn] of Object.entries(api)) ipcMain.handle('office:' + k, (ev, ...a) => { if (ev.senderFrame !== win?.webContents.mainFrame) throw new Error('거부됨'); return fn(...a); });
  createWindow(); crew.syncAll(); setInterval(() => crew.syncAll(), 3000); if (crew.data.settings.watch) watcher.start(); scheduleDebate();
  app.on('activate', () => { if (!win) createWindow(); });
});
app.on('second-instance', () => { if (win) { win.show(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { crew?.stopAll(); terms?.closeAll(); watcher?.stop(); crew?.flush(); });
module.exports = { api };
