// 직원(=CLI 세션) 관리: 업무 지시, 대기열, 중단, 회의
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { providers, SAFE_ID, SAFE_MODEL } = require('./providers');
const shell = require('./shell'), history = require('./history'), { working } = require('./watcher');

// CLI의 영어 오류에 다음에 할 일을 붙여 준다
function explain(t) {
  if (/not logged in|isn't signed in|not signed in|authentication|unauthori[sz]ed|\/login|\b401\b/i.test(t)) return '로그인이 필요해요. 위쪽 계정 메뉴에서 로그인한 뒤 다시 지시해 주세요.\n\n' + t;
  if (/usage limit|session limit|rate.?limit|quota|\b429\b/i.test(t)) return '이 계정의 사용 한도에 걸렸어요. 한도가 풀린 뒤 다시 지시하거나 다른 직원에게 맡겨 주세요.\n\n' + t;
  return t;
}

class Crew {
  constructor({ dir, home, emit, terminals, sessions }) {
    this.sessions = sessions; this.files = new Map(); this.syncing = new Map(); this.outside = new Set(); this.looks = new Map();
    this.dir = dir; this.home = home; this.emit = emit; this.terminals = terminals; this.file = path.join(dir, 'office.json');
    this.jobs = new Map(); this.queues = new Map(); this.asks = new Map(); this.meeting = null; this.acct = {};
    let d = {}; try { d = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { /* 첫 실행 */ }
    this.data = { employees: [], logs: {}, meetings: [], ...d, settings: { company: 'AI 사무실', banter: true, liveDebate: false, debateEvery: 30, debateMax: 3, topics: ['이 프로젝트에서 가장 먼저 고칠 것', '테스트는 어디까지 짜야 하나', '좋은 커밋 메시지란'], hour: 'auto', shell: '', watch: true, ...(d.settings || {}) } };
  }
  save() { clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 400); }
  flush() { clearTimeout(this.timer); fs.mkdirSync(this.dir, { recursive: true }); const tmp = this.file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.data)); fs.renameSync(tmp, this.file); }
  get(id) { return this.data.employees.find(e => e.id === id); }
  log(id) { return this.data.logs[id] ||= []; }
  publicList() { return this.data.employees.map(e => ({ ...e, color: providers[e.provider].color, label: providers[e.provider].label, status: this.jobs.has(e.id) ? 'working' : 'idle', queued: (this.queues.get(e.id) || []).length, outside: this.outside.has(e.id), asks: (this.asks.get(e.id) || []).map(({ answer, ...a }) => a) })); }
  changed() { this.save(); this.emit({ type: 'crew', employees: this.publicList() }); }
  clean(p) {
    const o = {};
    if (p.name !== undefined) o.name = String(p.name).trim().slice(0, 16) || '이름 없음';
    if (p.role !== undefined) o.role = String(p.role).trim().slice(0, 24);
    if (p.persona !== undefined) o.persona = String(p.persona).slice(0, 2000);
    if (p.permission !== undefined) o.permission = ['read', 'edit', 'auto'].includes(p.permission) ? p.permission : 'read';
    if (p.model !== undefined) o.model = SAFE_MODEL.test(p.model || '') ? p.model : '';
    if (p.cwd !== undefined) { try { if (fs.statSync(p.cwd).isDirectory()) o.cwd = p.cwd; } catch { /* 없는 폴더는 무시 */ } }
    return o;
  }
  hire(p) {
    if (!providers[p.provider]) throw new Error('알 수 없는 AI입니다');
    if (this.data.employees.length >= 16) throw new Error('자리가 꽉 찼어요. 책상은 16개입니다');
    fs.mkdirSync(this.home, { recursive: true });
    const e = { id: crypto.randomUUID(), provider: p.provider, name: '신입', role: '', persona: '', permission: 'read', model: '', cwd: this.home, sessionId: SAFE_ID.test(p.sessionId || '') ? p.sessionId : null, hiredAt: Date.now(), ...this.clean(p) };
    this.data.employees.push(e); this.changed(); this.sync(e); return e;
  }
  // 터미널에서 나눈 대화를 업무 대화로 가져온다. e.hist는 어디까지 읽었는지: { id 세션, pos 파일 위치, at 읽은 시각, skip 앱 업무를 건너뛰는 중 }
  syncAll() { for (const e of this.data.employees) if (!this.jobs.has(e.id)) this.sync(e); this.look(); }
  look() { // 바깥 터미널에서 일하는 직원을 찾아 상태에 반영한다
    const now = new Set();
    for (const e of this.data.employees) { const file = this.files.get(e.sessionId)?.path; if (!file || this.jobs.has(e.id) || this.terminals?.has(e.id)) continue; const m = this.looks.get(file) || {}; this.looks.set(file, m); try { if (working(e.provider, file, m)) now.add(e.id); } catch { /* 기록 파일이 없거나 깨졌다 */ } }
    if (now.size === this.outside.size && [...now].every(id => this.outside.has(id))) return; this.outside = now; this.emit({ type: 'crew', employees: this.publicList() });
  }
  sync(e, own = false) { // own: 앱이 시킨 업무가 방금 끝남. 이미 대화에 있으니 읽은 것으로만 친다
    const run = (this.syncing.get(e.id) || Promise.resolve()).then(() => this.pull(e, own)).catch(() => {}).finally(() => { if (this.syncing.get(e.id) === run) this.syncing.delete(e.id); });
    if (!own && this.syncing.has(e.id)) return this.syncing.get(e.id);
    this.syncing.set(e.id, run); return run;
  }
  async pull(e, own) {
    const sid = e.sessionId; if (!sid || !['claude', 'codex'].includes(e.provider)) return;
    let f = this.files.get(sid); if (!f?.path) { if (f && !own && Date.now() - f.at < 30e3) return; f = { path: await history.find(e.provider, sid, this.sessions), at: Date.now() }; this.files.set(sid, f); } if (!f.path) return;
    const st = await fs.promises.stat(f.path).catch(() => null); if (!st) { this.files.delete(sid); return; }
    const h = e.hist?.id === sid ? e.hist : { id: sid, pos: 0, at: 0, skip: false }, now = Date.now();
    if (own && (h.pos || !e.hist)) { if (e.sessionId === sid) { e.hist = { id: sid, pos: st.size, at: now, skip: false }; this.save(); } return; }
    if (st.size <= h.pos) return;
    const r = await history.read(e.provider, sid, f.path, h.pos, st.size); if (this.get(e.id) !== e || e.sessionId !== sid) return;
    const log = this.log(e.id), m = history.merge(log, r.out, log.filter(x => x.role === 'me' && x.src !== 'term' && x.at >= h.at - 2000), h.skip);
    e.hist = { id: sid, pos: r.pos, at: now, skip: m.skip }; this.save();
    if (r.out.length) { this.data.logs[e.id] = m.log; this.emit({ type: 'history', id: e.id, log: m.log }); }
  }
  // 직원과 끊어진 세션을 기억해 둔다. 기록 파일이 남아 있어도 바깥 터미널로 오해하지 않게 한다
  release(e) { if (!e?.sessionId) return; const now = Date.now(), left = Object.entries(this.data.left || {}).filter(([, at]) => now - at < 36e5); this.data.left = { ...Object.fromEntries(left), [e.sessionId]: now }; }
  update(id, p) { const e = this.get(id); if (e) { Object.assign(e, this.clean(p)); if (p.newSession) { this.release(e); e.sessionId = null; delete e.hist; this.data.logs[id] = []; this.emit({ type: 'log', id, log: [] }); } this.changed(); } return e; }
  fire(id) { this.release(this.get(id)); this.stop(id); this.terminals?.close(id); this.data.employees = this.data.employees.filter(e => e.id !== id); delete this.data.logs[id]; fs.rm(this.personaPath(id), () => {}); this.changed(); }

  async accounts() {
    await shell.init();
    const list = await Promise.all(Object.entries(providers).map(async ([key, p]) => {
      const file = shell.which(p.bin), base = { key, label: p.label, cli: p.cli, color: p.color, install: p.install[process.platform] || p.install.linux, installed: !!file };
      if (!file) return { ...base, loggedIn: false, version: '', how: '' };
      const [v, s] = await Promise.all([shell.capture(file, ['--version']), shell.capture(file, p.status)]);
      const st = p.readStatus(s.code, s.out);
      return { ...base, version: (v.out.match(/\d+\.\d+[\w.-]*/) || [''])[0], loggedIn: st.ok, how: st.how };
    }));
    for (const a of list) this.acct[a.key] = a;
    this.emit({ type: 'accounts', accounts: list }); return list;
  }

  personaPath(id) { return path.join(this.dir, 'persona-' + id + '.txt'); }
  personaText(e) { return [`너의 이름은 "${e.name}"이고, 이 사무실에서 맡은 역할은 "${e.role || '팀원'}"이다.`, e.persona, '답변은 한국어로 하고, 마지막에는 무엇을 했고 무엇이 남았는지 짧게 보고한다.'].filter(Boolean).join('\n'); }

  // CLI를 한 번 돌리고 이벤트를 흘려보낸다. 끝나면 {ok, text, error}
  exec({ key, provider, cwd, prompt, opts, on }) {
    return new Promise(async res => {
      await shell.init();
      const p = providers[provider], file = shell.which(p.bin);
      if (!file) return res({ ok: false, error: `${p.cli}가 설치되어 있지 않아요. 계정 메뉴에서 설치해 주세요.` });
      if (!fs.existsSync(cwd)) return res({ ok: false, error: `작업 폴더를 찾을 수 없어요: ${cwd}` });
      let child, buf = '', err = '', end = null, dead = false;
      try { child = shell.run(file, p.turn(opts), { cwd }); } catch (e) { return res({ ok: false, error: e.message }); }
      const job = { child, stopped: false }, live = !!(opts.ask && p.hello); this.jobs.set(key, job);
      const write = o => { if (child.stdin.writable) child.stdin.write(JSON.stringify(o) + '\n'); };
      const parse = p.parser(ev => { if (live && (ev.type === 'done' || ev.type === 'error')) child.stdin.end(); if (ev.type === 'done') end = { ok: true, text: ev.text, denied: ev.denied }; else if (ev.type === 'error') end = { ok: false, error: explain(String(ev.text)) }; else on(ev); }, { write, prompt, cwd, opts });
      const line = l => { l = l.trim(); if (!l) return; let j; try { j = JSON.parse(l); } catch { err += l + '\n'; return; } try { parse(j); } catch (e) { err += e.message + '\n'; } };
      child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
      child.stdout.on('data', d => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } });
      child.stderr.on('data', d => { err = (err + d).slice(-4000); });
      child.stdin.on('error', () => {}); if (live) write(p.hello(prompt)); else child.stdin.end(p.stdin(prompt));
      const finish = code => {
        if (dead) return; dead = true; line(buf); this.jobs.delete(key);
        if (job.stopped) return res({ ok: false, stopped: true, error: '작업을 멈췄어요' });
        if (end) return res(end);
        res({ ok: false, error: explain(err.trim().split('\n').slice(-6).join('\n')) || `${p.cli}가 답 없이 끝났어요 (코드 ${code})` });
      };
      child.on('error', e => { err += e.message; finish(-1); }); child.on('close', finish);
    });
  }

  send(id, text) {
    const e = this.get(id); text = String(text || '').trim(); if (!e || !text) return { ok: false };
    if (this.terminals?.has(id)) return { ok: false, error: '이 직원은 지금 터미널에서 일하고 있어요. CLI를 종료하면 업무 대화에서 이어서 시킬 수 있어요.' };
    this.push(id, { role: 'me', text, at: Date.now() });
    if (this.jobs.has(id)) { const q = this.queues.get(id) || []; q.push(text); this.queues.set(id, q); this.changed(); return { ok: true, queued: q.length }; }
    this.work(e, text); return { ok: true };
  }
  push(id, m) { const l = this.log(id); l.push(m); if (l.length > 200) l.splice(0, l.length - 200); this.emit({ type: 'message', id, message: m }); this.save(); }

  async work(e, text) {
    const id = e.id, first = !e.sessionId;
    let prompt = text, personaFile = null;
    this.outside.delete(id); this.jobs.set(id, { child: null }); // 연달아 누른 지시가 겹쳐 실행되지 않게 자리를 먼저 잡는다
    fs.mkdirSync(this.dir, { recursive: true });
    if (e.provider === 'claude') { personaFile = this.personaPath(id); fs.writeFileSync(personaFile, this.personaText(e)); }
    else if (first) prompt = this.personaText(e) + '\n\n---\n\n' + text;
    this.emit({ type: 'status', id, status: 'working', kind: 'think' });
    await this.sync(e); if (!this.jobs.has(id) || !this.get(id)) return; // 터미널에서 이어 온 대화를 먼저 가져온다
    const parts = [], refused = new Set(), addText = t => { const l = parts[parts.length - 1]; if (l?.t === 'text' && l.open) l.v += t; else parts.push({ t: 'text', v: t, open: true }); };
    const r = await this.exec({
      key: id, provider: e.provider, cwd: e.cwd, prompt, opts: { sessionId: e.sessionId, permission: e.permission, model: e.model, personaFile, ask: true },
      on: ev => {
        if (ev.type === 'session') { if (SAFE_ID.test(ev.id || '') && e.sessionId !== ev.id) { e.sessionId = ev.id; this.save(); } return; }
        if (ev.type === 'text-start') { const l = parts[parts.length - 1]; if (l) l.open = false; }
        if (ev.type === 'delta') { addText(ev.text); this.emit({ type: 'status', id, status: 'working', kind: 'write' }); }
        if (ev.type === 'text') { parts.push({ t: 'text', v: ev.text }); }
        if (ev.type === 'tool') { parts.push({ t: 'tool', kind: ev.kind, name: ev.name, v: ev.detail }); this.emit({ type: 'status', id, status: 'working', kind: ev.kind }); }
        if (ev.type === 'phase') this.emit({ type: 'status', id, status: 'working', kind: ev.kind });
        if (ev.type === 'ask') {
          const { type, answer, ...a } = ev, list = this.asks.get(id) || []; this.asks.set(id, list);
          list.push({ ...a, answer: how => { if (how === 'deny') refused.add(a.tool); parts.push({ t: 'note', v: `${how === 'deny' ? '거절함' : how === 'again' ? '이번 업무 동안 허용함' : '허용함'}: ${a.name} ${a.detail.replace(/\s+/g, ' ').slice(0, 120)}` }); answer(how); this.stream(id, parts); } });
          this.changed(); this.emit({ type: 'ask', id, name: a.name, text: a.detail }); this.emit({ type: 'status', id, status: 'working', kind: 'ask' }); return;
        }
        if (ev.type === 'ask-end') { const l = this.asks.get(id) || [], k = l.findIndex(a => a.id === ev.id); if (k >= 0) { l.splice(k, 1); this.changed(); } return; }
        if (ev.type === 'note') parts.push({ t: 'note', v: ev.text });
        this.stream(id, parts);
      },
    });
    this.asks.delete(id); clearTimeout(this.st?.[id]); if (this.st) delete this.st[id];
    if (!this.get(id)) return;
    this.sync(e, true); const seen = this.files.get(e.sessionId)?.path; if (seen) this.looks.set(seen, { after: Date.now() + 3000 }); // 멈춘 업무의 기록을 터미널 근무로 오해하지 않게 한다
    if (r.ok && !parts.some(p => p.t === 'text' && p.v.trim()) && r.text) parts.push({ t: 'text', v: r.text });
    if (r.denied) r.denied = r.denied.filter(t => !refused.has(t)); // 사용자가 직접 거절한 것은 권한 문제가 아니다
    if (r.denied?.length) parts.push({ t: 'note', v: `권한이 없어 건너뛴 작업: ${r.denied.join(', ')}. 인사카드에서 권한을 올릴 수 있어요.` });
    if (!r.ok) parts.push({ t: r.stopped ? 'note' : 'error', v: r.error });
    parts.forEach(p => delete p.open);
    this.push(id, { role: 'ai', parts, at: Date.now() });
    this.emit({ type: 'status', id, status: r.ok ? 'done' : r.stopped ? 'idle' : 'error', text: (r.text || parts.filter(p => p.t === 'text').pop()?.v || r.error || '').trim() });
    const q = this.queues.get(id); const next = q?.shift(); this.changed();
    if (next && !r.stopped) this.work(e, next); else if (r.stopped) { this.queues.delete(id); this.changed(); }
  }
  stream(id, parts) { this.st ||= {}; if (this.st[id]) return; this.st[id] = setTimeout(() => { delete this.st[id]; this.emit({ type: 'stream', id, parts }); }, 70); }
  // 허용 요청에 답한다. how: once(한 번) | again(이번 업무 동안) | deny. 모르는 값은 거절로 본다
  answer(id, askId, how) {
    const l = this.asks.get(id) || [], k = l.findIndex(a => a.id === askId); if (k < 0) return { ok: false, error: '이미 끝난 요청이에요' };
    const [a] = l.splice(k, 1); a.answer(how === 'once' || (how === 'again' && a.again) ? how : 'deny');
    this.changed(); if (!l.length) this.emit({ type: 'status', id, status: 'working', kind: 'think' }); return { ok: true };
  }
  stop(id) { const j = this.jobs.get(id); if (j?.child) { j.stopped = true; shell.kill(j.child); } this.queues.delete(id); }
  stopAll() { for (const j of this.jobs.values()) if (j.child) { j.stopped = true; shell.kill(j.child); } }

  /* 회의: 참석자가 차례로 앞사람 말을 읽고 답한다. 업무 세션과 섞이지 않게 매번 새 세션을 쓰고, 읽기 권한만 준다. */
  async startMeeting({ topic, ids, rounds = 2, minutes = true, casual = false }) {
    if (this.meeting) return { ok: false, error: '이미 회의 중이에요' };
    topic = String(topic || '').trim().slice(0, 2000);
    const crew = [...new Set(ids)].map(i => this.get(i)).filter(e => e && !this.jobs.has(e.id) && !this.terminals?.has(e.id)).slice(0, 6);
    if (!topic) return { ok: false, error: '안건을 적어 주세요' };
    if (crew.length < 2) return { ok: false, error: '일하고 있지 않은 직원이 두 명 이상 필요해요' };
    rounds = Math.max(1, Math.min(4, rounds | 0));
    const m = this.meeting = { id: crypto.randomUUID(), topic, casual, at: Date.now(), who: crew.map(e => ({ id: e.id, name: e.name, role: e.role, color: providers[e.provider].color, label: providers[e.provider].label })), lines: [], summary: '', state: 'running', stopped: false, total: rounds * crew.length };
    this.emit({ type: 'meeting', meeting: m });
    const script = () => m.lines.map(l => `[${l.name}] ${l.text}`).join('\n\n');
    const ask = async (e, prompt, on) => this.exec({ key: 'meeting', provider: e.provider, cwd: e.cwd, prompt, opts: { ephemeral: true, permission: 'read', model: e.model }, on });
    outer: for (let r = 0; r < rounds; r++) for (const e of crew) {
      if (m.stopped) break outer;
      this.emit({ type: 'speaking', id: e.id, phase: 'think' });
      let live = '';
      const res = await ask(e, `너는 사무실 회의에 참석한 "${e.name}"(${e.role || '팀원'})이다. ${e.persona || ''}\n참석자: ${crew.map(c => `${c.name}(${c.role || '팀원'})`).join(', ')}\n안건: ${topic}\n\n${m.lines.length ? '지금까지 나온 말:\n' + script() : '네가 첫 발언자다.'}\n\n네 차례다. ${casual ? '휴게실에서 나누는 편한 말투로' : '회의에서 말하듯'} 두세 문장으로 말한다. 앞사람 의견에 근거를 들어 동의하거나 반박하고, 새 의견을 하나 더한다. 이름표나 머리말 없이 말만 쓴다.`, ev => { if (ev.type === 'delta') { live += ev.text; this.emit({ type: 'speaking', id: e.id, phase: 'talk', text: live }); } });
      if (m.stopped) break outer;
      const text = res.ok ? (res.text || live).trim() : '(' + res.error + ')';
      m.lines.push({ id: e.id, name: e.name, text, error: !res.ok }); this.emit({ type: 'speaking', id: e.id, phase: 'talk', text, final: true }); this.emit({ type: 'meeting', meeting: m });
      if (m.lines.slice(-crew.length).length === crew.length && m.lines.slice(-crew.length).every(l => l.error)) break outer; // 모두 실패하면 더 부르지 않는다
      await new Promise(r => setTimeout(r, Math.min(3500, 900 + text.length * 14)));
    }
    if (!m.stopped && minutes && m.lines.some(l => !l.error)) {
      this.emit({ type: 'speaking', id: crew[0].id, phase: 'think' });
      const res = await ask(crew[0], `아래 회의를 한국어 회의록으로 정리해라. "결론", "의견이 갈린 점", "다음 할 일" 세 제목으로 쓰고, 할 일은 바로 지시할 수 있게 구체적으로 적는다. 회의에 없던 내용은 넣지 않는다.\n\n안건: ${topic}\n\n${script()}`, () => {});
      m.summary = res.ok ? res.text : '';
    }
    m.state = m.stopped ? 'stopped' : 'done'; this.data.meetings.unshift(m); this.data.meetings.splice(20); this.meeting = null; this.save();
    this.emit({ type: 'meeting', meeting: m, ended: true }); return { ok: true };
  }
  stopMeeting() { if (!this.meeting) return; this.meeting.stopped = true; const j = this.jobs.get('meeting'); if (j?.child) { j.stopped = true; shell.kill(j.child); } }
}
module.exports = { Crew };
