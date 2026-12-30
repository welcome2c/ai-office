const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path');
const { providers, toolKind } = require('../electron/providers');
const run = (k, evs) => { const out = [], p = providers[k].parser(e => out.push(e)); evs.forEach(p); return out; };

test('Claude: 글, 도구, 권한 거부를 읽는다', () => {
  const o = run('claude', [
    { type: 'system', subtype: 'init', session_id: 's1', model: 'm' },
    { type: 'stream_event', event: { type: 'content_block_start', content_block: { type: 'text' } } },
    { type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: '안녕' } } },
    { type: 'assistant', message: { content: [{ type: 'text', text: '안녕' }, { type: 'tool_use', name: 'Bash', input: { command: 'npm test' } }] } },
    { type: 'result', subtype: 'success', is_error: false, result: '끝', permission_denials: [{ tool_name: 'Bash' }, { tool_name: 'Bash' }] }]);
  assert.deepEqual(o.map(e => e.type), ['session', 'text-start', 'delta', 'tool', 'done']); assert.equal(o[3].kind, 'run'); assert.deepEqual(o[4].denied, ['Bash']);
});
test('Claude: subtype이 success여도 is_error면 실패로 본다', () => assert.equal(run('claude', [{ type: 'result', subtype: 'success', is_error: true, result: '한도 초과' }])[0].type, 'error'));
test('Codex: 세션, 명령, 답', () => {
  const o = run('codex', [{ type: 'thread.started', thread_id: 't1' }, { type: 'item.started', item: { type: 'command_execution', command: 'ls' } }, { type: 'item.completed', item: { type: 'agent_message', text: '답' } }, { type: 'turn.completed' }]);
  assert.deepEqual(o.map(e => e.type), ['session', 'tool', 'text', 'done']); assert.equal(o[3].text, '답');
});
test('Gemini: 도구는 단계마다 한 번만', () => {
  const tool = { event: 'step_update', step_update: { conversation_id: 'c1', step_index: 1, step_type: 'tool', tool_name: 'run_command', tool_info: { parameters: { CommandLine: 'ls' } } } };
  const o = run('gemini', [tool, tool, { event: 'step_update', step_update: { conversation_id: 'c1', step_index: 2, step_type: 'agent_response', text_delta: '안녕' } }, { event: 'result', result: { conversation_id: 'c1', status: 'SUCCESS', response: '안녕' } }]);
  assert.deepEqual(o.map(e => e.type), ['session', 'tool', 'text-start', 'delta', 'done']);
});
test('기본 권한은 셋 다 읽기 전용', () => {
  assert.ok(providers.claude.turn({ permission: 'read' }).includes('dontAsk')); assert.ok(providers.codex.turn({ permission: 'read' }).includes('read-only')); assert.ok(!providers.gemini.turn({ permission: 'read' }).includes('--mode'));
  for (const p of Object.values(providers)) for (const m of ['read', 'edit', 'auto']) assert.ok(!p.turn({ permission: m }).some(a => /dangerously|bypass/i.test(a)));
});
test('도구 아이콘 분류', () => assert.deepEqual(['Edit', 'Bash', 'Read', 'WebSearch'].map(toolKind), ['write', 'run', 'read', 'web']));
test('직원 채용, 16명 제한, 저장과 다시 열기', () => {
  const { Crew } = require('../electron/crew'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), mk = () => new Crew({ dir: d, home: path.join(d, 'home'), emit() {} }), c = mk();
  const e = c.hire({ provider: 'claude', name: '김대리', permission: '이상한값', model: 'a b; rm', sessionId: '../x' }); assert.equal(e.permission, 'read'); assert.equal(e.model, ''); assert.equal(e.sessionId, null);
  for (let i = 0; i < 15; i++) c.hire({ provider: 'codex' }); assert.throws(() => c.hire({ provider: 'codex' }), /16/); c.flush(); assert.equal(mk().data.employees.length, 16);
});
test('바깥 세션: Codex 하위 세션은 파견 직원으로 세지 않는다', () => {
  const { Watcher } = require('../electron/watcher'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), t = new Date(), claimed = [];
  const day = path.join(d, String(t.getFullYear()), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')); fs.mkdirSync(day, { recursive: true });
  const main = '01a2bf3f-cbc0-7463-8c16-e422a850a281', sub = '01a2c4c2-7693-78d1-8bda-b571a0ad7f98';
  const put = (id, source) => fs.writeFileSync(path.join(day, `rollout-2026-12-30T09-00-00-${id}.jsonl`), JSON.stringify({ type: 'session_meta', payload: { id, cwd: d, source } }) + '\n');
  put(main, 'cli'); put(sub, { subagent: { other: 'guardian' } });
  const w = new Watcher({ emit() {}, known: () => new Set(), claim: s => { claimed.push(s.sessionId); return false; }, claudeDir: path.join(d, 'none'), codexDir: d }); w.scan();
  assert.deepEqual(w.guests.map(g => g.sessionId), [main]); assert.deepEqual(claimed, [main]); // 직원 세션으로 잘못 연결되지도 않는다
});
test('바깥 세션: 해고하거나 새 대화로 바꾼 직원의 세션은 다시 쓸 때만 보인다', () => {
  const { Crew } = require('../electron/crew'), { Watcher } = require('../electron/watcher'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), dir = path.join(d, 'claude', 'p'); fs.mkdirSync(dir, { recursive: true });
  const ids = ['e6a4dcbf-5c2c-4fdd-8947-2e4f8a72f1e2', '25fcb5d2-8c06-4d4b-b5f7-6813bdf06acc'], file = id => path.join(dir, id + '.jsonl');
  for (const id of ids) fs.writeFileSync(file(id), JSON.stringify({ type: 'assistant', cwd: d, message: { content: [{ type: 'text', text: '끝' }] } }) + '\n');
  const c = new Crew({ dir: d, home: path.join(d, 'home'), emit() {} }), [a, b] = ids.map(sessionId => c.hire({ provider: 'claude', sessionId }));
  const w = new Watcher({ emit() {}, known: () => new Set(c.data.employees.map(e => e.sessionId).filter(Boolean)), left: id => c.data.left?.[id], claudeDir: path.join(d, 'claude'), codexDir: path.join(d, 'none') });
  c.fire(a.id); c.update(b.id, { newSession: true }); w.scan(); assert.equal(w.guests.length, 0);
  c.data.left[ids[0]] -= 60e3; w.scan(); assert.deepEqual(w.guests.map(g => g.sessionId), [ids[0]]); c.flush();
});
test('바깥 세션: 시작 표시가 멀리 밀려난 긴 Codex 작업도 근무 중으로 본다', () => {
  const { Watcher } = require('../electron/watcher'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), t = new Date(), id = '01a2bff5-3773-73c2-a58b-667d0ffaa3e7';
  const day = path.join(d, String(t.getFullYear()), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')); fs.mkdirSync(day, { recursive: true });
  const file = path.join(day, `rollout-2026-12-30T09-00-00-${id}.jsonl`), add = (type, payload) => fs.appendFileSync(file, JSON.stringify({ type, payload }) + '\n');
  const w = new Watcher({ emit() {}, known: () => new Set(), claudeDir: path.join(d, 'none'), codexDir: d }), working = () => { w.scan(); return w.guests[0].working; };
  add('session_meta', { id, cwd: d, source: 'cli' }); assert.equal(working(), false);
  add('event_msg', { type: 'task_started' }); for (let i = 0; i < 100; i++) add('response_item', { type: 'custom_tool_call', name: 'exec', input: 'x'.repeat(1000) }); assert.equal(working(), true);
  add('event_msg', { type: 'task_complete', last_agent_message: '끝' }); assert.equal(working(), false);
});
test('Claude 허용 요청: 한 번, 계속, 거절', () => {
  const sent = [], out = [], p = providers.claude.parser(e => out.push(e), { write: o => sent.push(o) }), rule = { type: 'addRules', behavior: 'allow', destination: 'localSettings', rules: [{ toolName: 'Bash', ruleContent: 'npm test' }] };
  p({ type: 'control_request', request_id: 'r1', request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'npm test' }, permission_suggestions: [rule, { type: 'setMode', mode: 'acceptEdits', destination: 'session' }] } });
  assert.equal(out[0].detail, 'npm test'); assert.equal(out[0].again, 'Bash(npm test)'); for (const how of ['once', 'again', 'deny']) out[0].answer(how);
  const [once, again, deny] = sent.map(s => s.response.response); assert.equal(once.behavior, 'allow'); assert.equal(once.updatedPermissions, undefined); assert.deepEqual(again.updatedPermissions, [{ ...rule, destination: 'session' }]); assert.equal(deny.behavior, 'deny');
});
test('Codex 허용 요청: 대화를 열고 묻고 답한다', () => {
  const sent = [], out = [], p = providers.codex.parser(e => out.push(e), { write: o => sent.push(o), prompt: '일', cwd: '/w', opts: { ask: true, permission: 'edit', sessionId: 'thread-1' } });
  p({ id: 'init', result: {} }); assert.equal(sent[1].method, 'thread/resume'); assert.equal(sent[1].params.sandbox, 'workspace-write'); assert.equal(sent[1].params.approvalsReviewer, 'user');
  p({ id: 'thread', result: { thread: { id: 'thread-1' } } }); assert.equal(sent[2].method, 'turn/start');
  p({ method: 'item/started', params: { threadId: 'thread-1', item: { type: 'fileChange', id: 'f', changes: [{ path: '/w/a', diff: '+x' }] } } }); p({ method: 'item/fileChange/requestApproval', id: 0, params: { threadId: 'thread-1', itemId: 'f' } });
  const ask = out.find(e => e.type === 'ask'); assert.equal(ask.detail, '/w/a\n+x'); ask.answer('deny'); assert.deepEqual(sent[3], { id: 0, result: { decision: 'decline' } });
  p({ method: 'turn/completed', params: { threadId: '하위', turn: { status: 'completed' } } }); assert.ok(!out.some(e => e.type === 'done')); // 하위 에이전트가 끝난 것은 업무 끝이 아니다
  p({ method: 'turn/completed', params: { threadId: 'thread-1', turn: { status: 'completed' } } }); assert.equal(out.at(-1).type, 'done');
});
test('터미널 대화 가져오기: 채용 때 전부, 그 뒤엔 늘어난 만큼, 앱 업무는 겹치지 않게', async () => {
  const { Crew } = require('../electron/crew'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), id = '25fcb5d2-8c06-4d4b-b5f7-6813bdf06acc', dir = path.join(d, 'c', 'p'), file = path.join(dir, id + '.jsonl'); fs.mkdirSync(dir, { recursive: true });
  let t = Date.now() - 60e3; const add = (type, content, more) => fs.appendFileSync(file, JSON.stringify({ type, timestamp: new Date(t += 1000).toISOString(), message: { role: type, content }, ...more }) + '\n'), say = v => add('assistant', [{ type: 'text', text: v }]), tool = () => add('assistant', [{ type: 'tool_use', name: 'Bash', input: { command: 'ls' } }]);
  add('user', '안녕'); tool(); add('user', [{ type: 'tool_result', content: 'x' }]); tool(); say('반가워요'); add('user', '요약', { isCompactSummary: true }); add('user', '알림', { origin: { kind: 'task-notification' } });
  const c = new Crew({ dir: d, home: path.join(d, 'home'), emit() {}, sessions: { claude: path.join(d, 'c'), codex: path.join(d, 'x') } }), e = c.hire({ provider: 'claude', sessionId: id }), view = () => c.log(e.id).map(m => m.text || m.parts.map(p => p.t === 'tool' ? p.name : p.v).join('/'));
  await c.sync(e); assert.deepEqual(view(), ['안녕', '작업 2번/반가워요']);
  say('덧붙임'); fs.appendFileSync(file, '{"type":"user"'); await c.sync(e); assert.deepEqual(view(), ['안녕', '작업 2번/반가워요/덧붙임']); fs.appendFileSync(file, '}\n');
  t = Date.now(); c.push(e.id, { role: 'me', text: '앱 업무', at: t }); add('user', '앱 업무'); say('앱 답'); c.push(e.id, { role: 'ai', parts: [{ t: 'text', v: '앱 답' }], at: t + 1 }); await c.sync(e, true);
  add('user', '터미널에서 또'); say('네'); await c.sync(e); assert.deepEqual(view().slice(2), ['앱 업무', '앱 답', '터미널에서 또', '네']);
  delete e.hist; c.data.logs[e.id] = c.log(e.id).filter(m => m.src !== 'term'); await c.sync(e); assert.deepEqual(view(), ['안녕', '작업 2번/반가워요/덧붙임', '앱 업무', '앱 답', '터미널에서 또', '네']); c.flush();
});
test('채용한 직원이 바깥 터미널에서 일하면 근무 중으로 보인다', async () => {
  const { Crew } = require('../electron/crew'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'office-')), id = '25fcb5d2-8c06-4d4b-b5f7-6813bdf06acc', dir = path.join(d, 'c', 'p'), file = path.join(dir, id + '.jsonl'); fs.mkdirSync(dir, { recursive: true });
  const add = (type, content, entrypoint = 'cli') => fs.appendFileSync(file, JSON.stringify({ type, entrypoint, timestamp: new Date().toISOString(), message: { role: type, content } }) + '\n'), text = v => [{ type: 'text', text: v }]; add('user', '해 줘');
  const c = new Crew({ dir: d, home: path.join(d, 'home'), emit() {}, sessions: { claude: path.join(d, 'c'), codex: path.join(d, 'x') } }), e = c.hire({ provider: 'claude', sessionId: id }), out = () => { c.look(); return c.publicList()[0].outside; }; await c.sync(e);
  assert.equal(out(), true); add('user', [{ type: 'tool_result', content: 'x'.repeat(90000) }]); assert.equal(out(), true); // 큰 도구 결과가 와도 그대로
  add('assistant', text('끝')); assert.equal(out(), false); add('user', '또'); assert.equal(out(), true); add('user', text('[Request interrupted by user]')); assert.equal(out(), false);
  add('user', '앱 업무', 'sdk-cli'); assert.equal(out(), false); c.flush();
});

test('CLI로 이어가기는 직원의 기존 세션 ID를 전달한다', () => {
  const sessionId = 'session-a';
  assert.deepStrictEqual(providers.claude.interactive({ sessionId }), ['--resume', sessionId]);
  assert.deepStrictEqual(providers.codex.interactive({ sessionId }), ['resume', sessionId]);
  assert.deepStrictEqual(providers.gemini.interactive({ sessionId }), ['--conversation', sessionId]);
});
