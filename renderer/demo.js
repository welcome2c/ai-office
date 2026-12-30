/* 앱 없이 브라우저로 열었을 때 쓰는 연습용 데이터. 실제 AI는 부르지 않는다. */
if (!window.officeAPI) (() => {
  let cb = () => {}; const emit = e => setTimeout(() => cb(e)), sleep = ms => new Promise(r => setTimeout(r, ms));
  const C = { claude: ['#d9774f', 'Claude'], codex: ['#2f9e83', 'GPT'], gemini: ['#5b7be8', 'Gemini'] }; let n = 0;
  const mk = (provider, name, role, more) => ({ id: 'demo-' + ++n + name, provider, name, role, persona: '', permission: 'edit', model: '', cwd: '/Users/me/AI-Office', color: C[provider][0], label: C[provider][1], status: 'idle', queued: 0, ...more });
  const emps = [mk('claude', '김대리', '개발자'), mk('claude', '박주임', '코드 리뷰어'), mk('claude', '이과장', '기획자'), mk('codex', '최사원', '개발자'), mk('codex', '정대리', '테스터'), mk('gemini', '한주임', '작가'), mk('gemini', '오팀장', '기획자')];
  const logs = {}, settings = { company: 'AI 사무실', banter: true, liveDebate: false, debateEvery: 30, debateMax: 3, topics: ['테스트는 어디까지 짜야 하나', '좋은 커밋 메시지란'], hour: 'auto', shell: '', watch: true };
  const accounts = Object.keys(C).map(k => ({ key: k, label: C[k][1], cli: { claude: 'Claude Code', codex: 'Codex CLI', gemini: 'Antigravity CLI' }[k], installed: true, loggedIn: true, version: '', how: '예시 계정', install: '' }));
  const get = id => emps.find(e => e.id === id), crew = () => emit({ type: 'crew', employees: emps.map(e => ({ ...e })) }); let meeting = null, stopM = false; const stopped = new Set(), waits = {};
  const REPLY = {
    개발자: [[['read', 'Read', 'src/login/LoginForm.tsx'], ['run', 'Bash', 'npm test -- login'], ['write', 'Edit', 'src/login/LoginForm.tsx'], ['run', 'Bash', 'npm test']], '요청하신 부분을 고쳤습니다.\n\n- `LoginForm.tsx`에서 버튼을 두 번 누르면 요청이 두 번 가던 문제를 막았습니다\n- 실패 메시지가 화면에 남도록 바꿨습니다\n\n테스트 14개가 모두 통과했습니다. 비밀번호 재설정 화면은 아직 손대지 않았습니다.'],
    '코드 리뷰어': [[['read', 'Grep', 'fetchUser('], ['read', 'Read', 'src/api/user.ts']], '두 군데를 고치는 게 좋겠습니다.\n\n1. `user.ts` 42번째 줄에서 응답이 비었을 때를 확인하지 않습니다\n2. 같은 요청을 세 화면에서 따로 부르고 있습니다\n\n첫 번째가 급합니다. 로그아웃 직후에 앱이 멈출 수 있습니다.'],
    테스터: [[['run', 'Bash', 'npm run e2e'], ['read', 'Read', 'e2e/report.json']], '28개 중 27개가 통과했고 하나가 실패했습니다.\n\n**재현 순서**\n1. 장바구니에 상품을 담는다\n2. 다른 탭에서 로그아웃한다\n3. 결제를 누르면 빈 화면이 나온다'],
    기획자: [[['read', 'Read', 'docs/요구사항.md'], ['web', 'WebSearch', '비슷한 서비스 온보딩']], '이번 주 범위를 셋으로 줄이면 좋겠습니다.\n\n- 로그인과 가입\n- 첫 화면 안내\n- 알림 설정\n\n결제는 다음으로 미루는 편이 안전합니다. 환불 규칙이 아직 정해지지 않았습니다.'],
    작가: [[['read', 'Read', 'docs/릴리스.md'], ['write', 'Write', 'docs/공지.md']], '공지 초안을 썼습니다.\n\n> 로그인이 더 빨라졌어요. 버튼을 여러 번 누르지 않아도 됩니다.\n\n날짜와 버전 번호는 비워 두었으니 채워 주세요.'],
  };
  const st = (id, status, more) => emit({ type: 'status', id, status, ...more });
  async function work(e, text) {
    stopped.delete(e.id); e.status = 'working'; (logs[e.id] ||= []); emit({ type: 'message', id: e.id, message: { role: 'me', text, at: Date.now() } }); st(e.id, 'working', { kind: 'think' }); await sleep(3200);
    const [tools, ans] = REPLY[e.role] || REPLY.개발자, parts = [];
    for (const [kind, name, v] of tools) { if (stopped.has(e.id)) break;
      if (kind === 'run' && !parts.some(p => p.t === 'note')) { // 첫 명령은 허용을 물어본다
        e.asks = [{ id: 'ask-' + Date.now(), kind, name, detail: v, reason: '', again: `${name}(${v})` }]; crew(); emit({ type: 'ask', id: e.id, name, text: v }); st(e.id, 'working', { kind: 'ask' });
        const how = await new Promise(r => { waits[e.id] = r; }); e.asks = []; crew(); if (how === 'stop') break; parts.push({ t: 'note', v: `${how === 'deny' ? '거절함' : '허용함'}: ${name} ${v}` }); if (how === 'deny') continue;
      }
      parts.push({ t: 'tool', kind, name, v }); st(e.id, 'working', { kind }); emit({ type: 'stream', id: e.id, parts: [...parts] }); await sleep(2300); }
    for (let i = 0; i < ans.length && !stopped.has(e.id); i += 5) { st(e.id, 'working', { kind: 'write' }); emit({ type: 'stream', id: e.id, parts: [...parts, { t: 'text', v: ans.slice(0, i + 5) }] }); await sleep(60); }
    const cut = stopped.has(e.id); parts.push(cut ? { t: 'note', v: '작업을 멈췄어요' } : { t: 'text', v: ans }); e.status = 'idle';
    emit({ type: 'message', id: e.id, message: { role: 'ai', parts, at: Date.now() } }); st(e.id, cut ? 'idle' : 'done', { text: ans }); crew();
  }
  const TALKS = ['저는 작은 것부터 내보내자는 쪽입니다. 한 번에 다 바꾸면 어디서 문제가 났는지 찾기 어려워요.', '반은 동의해요. 다만 화면 흐름은 한 번에 바꿔야 쓰는 사람이 덜 헷갈립니다. 안쪽 코드만 나누면 어떨까요.', '실패하는 경우부터 정리하죠. 네트워크가 끊겼을 때 지금은 아무 안내도 없습니다.', '그럼 순서를 정합시다. 오류 안내 먼저, 그다음 화면 흐름, 마지막이 코드 정리.', '좋습니다. 저는 오류 문구를 오늘 안에 써 둘게요.', '저는 끊김 상황 테스트를 먼저 만들겠습니다. 그래야 고친 걸 확인할 수 있어요.'];
  async function meet(o) {
    const crewIn = o.ids.map(get).filter(Boolean).slice(0, 6), m = meeting = { id: 'm' + Date.now(), topic: o.topic, at: Date.now(), who: crewIn.map(e => ({ id: e.id, name: e.name, label: e.label, color: e.color })), lines: [], summary: '', state: 'running', total: crewIn.length * o.rounds }; stopM = false; emit({ type: 'meeting', meeting: { ...m } }); await sleep(4200);
    for (let i = 0; i < m.total && !stopM; i++) { const e = crewIn[i % crewIn.length], t = TALKS[i % TALKS.length]; emit({ type: 'speaking', id: e.id, phase: 'think' }); await sleep(1500); for (let k = 6; k < t.length + 6 && !stopM; k += 6) { emit({ type: 'speaking', id: e.id, phase: 'talk', text: t.slice(0, k) }); await sleep(70); } m.lines.push({ id: e.id, name: e.name, text: t }); emit({ type: 'speaking', id: e.id, phase: 'talk', text: t, final: true }); emit({ type: 'meeting', meeting: { ...m } }); await sleep(2600); }
    if (!stopM) { emit({ type: 'speaking', id: crewIn[0].id, phase: 'think' }); await sleep(1800); m.summary = '### 결론\n작은 단위로 나눠 내보낸다.\n\n### 의견이 갈린 점\n화면 흐름을 한 번에 바꿀지 나눠 바꿀지.\n\n### 다음 할 일\n1. 연결이 끊겼을 때 안내 문구 쓰기\n2. 끊김 상황 테스트 만들기\n3. 화면 흐름 바꾸기'; }
    m.state = stopM ? 'stopped' : 'done'; meeting = null; emit({ type: 'meeting', meeting: m, ended: true });
  }
  const guests = [{ id: 'guest-demo-shop', sessionId: 'demo-shop', provider: 'claude', cwd: '/Users/me/projects/shop-web', folder: 'shop-web', text: '빌드 설정을 확인하고 있습니다. 끝나면 바뀐 부분을 정리하겠습니다.', working: true, tool: 'Bash', at: Date.now() }];
  window.officeAPI = {
    on: f => { cb = f; }, state: async () => ({ employees: emps.map(e => ({ ...e })), logs, settings, meetings: [], meeting: null, guests, platform: 'demo', home: '/Users/me/AI-Office', terminal: false, demo: true, termsOpen: [], feed: [] }), accounts: async () => accounts,
    hire: async p => { const e = mk(p.provider, p.name || '신입', p.role, { persona: p.persona || '', permission: p.permission, cwd: p.cwd || '/Users/me/AI-Office' }); if (p.sessionId) { guests.length = 0; emit({ type: 'guests', guests: [] }); } emps.push(e); cb({ type: 'crew', employees: emps.map(e => ({ ...e })) }); return e; },
    update: async (id, p) => { const e = get(id); if (p.newSession) { logs[id] = []; emit({ type: 'log', id, log: [] }); } else Object.assign(e, p); crew(); return e; }, fire: async id => { emps.splice(emps.findIndex(e => e.id === id), 1); crew(); },
    send: async (id, t) => { const e = get(id); if (e.status === 'working') return { ok: false, error: '앞의 업무가 끝나면 다시 지시해 주세요.' }; if (meeting?.who.some(w => w.id === id)) return { ok: false, error: '회의가 끝나면 지시할 수 있어요.' }; work(e, t); return { ok: true }; }, answer: async (id, _, how) => { waits[id]?.(how); return { ok: true }; }, stop: async id => { stopped.add(id); waits[id]?.('stop'); },
    meet: async o => { meet(o); }, stopMeeting: async () => { stopM = true; }, settings: async p => { Object.assign(settings, p); emit({ type: 'settings', settings: { ...settings } }); }, pickFolder: async () => null, termOpen: async () => ({ ok: false }), termWrite() {}, termResize() {}, termClose() {}, openFolder() {},
  };
  // 처음 열었을 때 일하는 모습이 바로 보이도록 두 명에게 일을 맡겨 둔다
  setTimeout(() => work(emps[0], '로그인 버튼을 여러 번 누르면 요청이 겹쳐요. 고쳐 주세요.'), 900); setTimeout(() => work(emps[4], '결제 흐름 전체 테스트 돌려 주세요.'), 2600);
})();
