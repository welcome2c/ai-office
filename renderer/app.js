/* 화면: 직원 채용, 업무 지시, 회의, 계정, 설정 */
(() => {
  const api = window.officeAPI, $ = s => document.querySelector(s), COLORS = { claude: '#d9774f', codex: '#2f9e83', gemini: '#5b7be8' }, LABEL = { claude: 'Claude', codex: 'GPT', gemini: 'Gemini' };
  const KIND = { think: '생각 중', write: '작성 중', read: '자료 읽는 중', run: '명령 실행 중', web: '검색 중', term: '터미널 근무 중', ask: '허용 기다리는 중' };
  const PERM = [['read', '읽기만', '파일을 읽고 답합니다. 수정이나 명령 실행은 먼저 물어봅니다'], ['edit', '파일 수정', '작업 폴더의 파일을 고칩니다. 명령 실행은 대부분 먼저 물어봅니다'], ['auto', '알아서', '수정과 명령 실행까지 하고, 위험한 동작은 CLI의 자동 심사가 거릅니다']];
  const ROLES = [['개발자', '요구사항을 구현한다. 기존 코드 방식을 따르고 바뀐 파일을 보고한다.'], ['코드 리뷰어', '버그, 보안, 가독성 순서로 살피고 파일과 줄 번호로 지적한다. 직접 고치지 않는다.'], ['기획자', '목표와 범위를 정리하고 빠진 질문을 찾는다.'], ['테스터', '실패할 만한 상황을 찾아 재현 순서와 함께 보고한다.'], ['작가', '읽는 사람에 맞춰 짧고 분명한 글을 쓴다.'], ['팀원', '']];
  const NAMES = ['김대리', '박주임', '이과장', '최사원', '정대리', '한주임', '오팀장', '윤사원', '서과장', '문대리', '강주임', '배사원', '신과장', '류대리', '남사원', '조주임'];

  function h(sel, ...kids) { const [t, ...c] = sel.split('.'), e = document.createElement(t || 'div'); if (c.length) e.className = c.join(' '); if (kids[0] && kids[0].constructor === Object) { for (const [k, v] of Object.entries(kids.shift())) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list' && k !== 'form') e[k] = v; else if (v !== false && v != null) e.setAttribute(k, v); } e.append(...kids.flat(9).filter(k => k != null && k !== false)); return e; }
  const face = (id, color) => { const c = h('canvas'); Office.portrait(id, color, c); return c; };
  const clock = t => (new Date(t).toDateString() === new Date().toDateString() ? '' : `${new Date(t).getMonth() + 1}/${new Date(t).getDate()} `) + new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false });
  const base = p => String(p || '').split(/[\\/]/).filter(Boolean).pop() || p;
  let toastT; const toast = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3800); };

  // 최소 마크다운: 먼저 전부 이스케이프하고 허용한 문법만 되살린다
  const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const inline = s => esc(s).split(/(`[^`]+`)/).map(p => /^`[^`]+`$/.test(p) ? `<code>${p.slice(1, -1)}</code>` : p.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')).join('');
  function md(src) {
    const out = []; let list = null; const flush = () => { if (list) { out.push(`<${list.t}>${list.i.map(x => `<li>${inline(x)}</li>`).join('')}</${list.t}>`); list = null; } };
    src.split(/(^```[^\n]*\n[\s\S]*?(?:^```\s*$|$(?![\s\S])))/m).forEach(b => {
      if (b.startsWith('```')) { flush(); out.push(`<pre><code>${esc(b.replace(/^```[^\n]*\n/, '').replace(/\n?```\s*$/, ''))}</code></pre>`); return; }
      const L = b.split('\n'); let para = []; const endP = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
      for (let i = 0; i < L.length; i++) {
        const l = L[i]; let m;
        if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|[\s:|-]+\|\s*$/.test(L[i + 1] || '')) { endP(); flush(); const row = x => x.trim().slice(1, -1).split('|').map(c => inline(c.trim())); let t = `<table><tr>${row(l).map(c => `<th>${c}</th>`).join('')}</tr>`; i += 2; for (; i < L.length && /^\s*\|/.test(L[i]); i++) t += `<tr>${row(L[i]).map(c => `<td>${c}</td>`).join('')}</tr>`; i--; out.push(t + '</table>'); }
        else if ((m = l.match(/^#{1,6}\s+(.*)/))) { endP(); flush(); out.push(`<h3>${inline(m[1])}</h3>`); }
        else if ((m = l.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)/))) { endP(); const t = m[1] ? 'ol' : 'ul'; if (list?.t !== t) { flush(); list = { t, i: [] }; } list.i.push(m[2]); }
        else if (!l.trim()) { endP(); if (!/^\s*(?:[-*]|\d+[.)])\s/.test(L[i + 1] || '')) flush(); }
        else { flush(); para.push(l); }
      }
      endP();
    }); flush();
    const d = h('div.md'); d.innerHTML = out.join(''); return d;
  }

  const st = { emps: [], guests: [], logs: {}, live: {}, kind: {}, fresh: new Set(), err: new Set(), feed: [], drafts: {}, meetings: [], meeting: null, accounts: null, settings: {}, view: 'home', sel: null, tab: 'chat', terms: new Set() };
  const office = new Office($('#cv'), $('#ov'), { onSelect: id => id ? open(id) : go('home') });
  const emp = id => st.emps.find(e => e.id === id), guest = id => st.guests.find(g => g.id === id);
  const feed = (id, text, detail) => { st.feed.unshift({ at: Date.now(), id, name: emp(id)?.name || guest(id)?.folder || '', text, detail }); st.feed.splice(60); if (st.view === 'home') panel(); };

  function syncScene(instant) {
    office.setEmployees([...st.emps.map(e => ({ id: e.id, name: e.name, color: e.color })), ...st.guests.map(g => ({ id: g.id, name: g.folder, color: COLORS[g.provider], guest: true }))], instant);
    for (const e of st.emps) { const a = office.agents.get(e.id); if (!a || e.status === 'working' || st.terms.has(e.id)) continue; if (e.outside && a.status === 'idle') { office.setStatus(e.id, 'working', 'term'); a.outside = true; } else if (!e.outside && a.outside) { a.outside = false; if (a.status === 'working') office.setStatus(e.id, 'done'); } }
    for (const g of st.guests) { const a = office.agents.get(g.id); if (g.working && a?.status === 'idle') office.setStatus(g.id, 'working', 'term'); if (!g.working && a?.status === 'working') office.setStatus(g.id, 'done'); }
  }
  const statusText = e => st.terms.has(e.id) ? KIND.term : e.asks?.length ? KIND.ask : e.status === 'working' ? (KIND[st.kind[e.id]] || KIND.think) + (e.queued ? ` (대기 ${e.queued})` : '') : st.meeting?.who.some(w => w.id === e.id) ? '회의 중' : e.outside ? KIND.term : st.fresh.has(e.id) ? '보고 도착' : st.err.has(e.id) ? '도움 요청' : '쉬는 중';
  function roster() {
    const cell = (id, color, name, sub, cls) => h('li', h('button' + cls, { onclick: () => open(id), 'aria-pressed': String(st.sel === id) }, face(id, color), h('b', name), h('small', sub)));
    const keep = $('#roster').scrollTop;
    $('#roster').replaceChildren(...st.emps.map(e => cell(e.id, e.color, e.name, statusText(e), (st.sel === e.id ? '.on' : '') + (st.fresh.has(e.id) || e.asks?.length ? '.new' : '') + (st.err.has(e.id) ? '.err' : ''))), ...st.guests.map(g => cell(g.id, COLORS[g.provider], g.folder, g.working ? '바깥에서 근무 중' : '바깥에서 대기 중', st.sel === g.id ? '.on' : '')), h('li', h('button.plus', { onclick: () => hire() }, '직원 채용')));
    $('#roster').scrollTop = keep;
  }

  const go = (view, more) => { Object.assign(st, { view, sel: null }, more); office.selected = st.sel; if (st.sel) { st.fresh.delete(st.sel); st.err.delete(st.sel); } roster(); panel(); };
  const open = (id, tab = st.terms.has(id) ? 'cli' : 'chat') => go(guest(id) ? 'guest' : 'emp', { sel: id, tab });

  /* ---------- 오른쪽 패널 ---------- */
  let term = null; const killTerm = () => { if (term) { term.ro.disconnect(); term.x.dispose(); term = null; } };
  function panel() { killTerm(); const p = $('#panel'); p.replaceChildren(...({ home, emp: empView, guest: guestView, meet: meetView, accounts: accountsView, settings: settingsView, shell: () => [h('div.ph', h('h2', '사무실 터미널'), h('p', '여기서 실행한 claude, codex 세션도 잠시 뒤 직원으로 나타나요.')), termBox('shell', { action: 'shell' })], login: () => [h('div.ph', h('h2', `${LABEL[st.prov]} 로그인`), h('p', '브라우저가 열리면 로그인하세요. 로그인 정보는 공식 CLI가 보관하고 이 앱은 읽지 않아요.')), termBox('login-' + st.prov, { action: 'login', provider: st.prov })] })[st.view]()); }

  function home() {
    if (!st.emps.length) return [h('div.ph', h('h2', '아직 직원이 없어요'), h('p', '연결할 AI를 고르면 첫 직원이 문을 열고 들어옵니다.')), h('div.scroll', h('div.row', Object.keys(LABEL).map(k => h('button.btn', { onclick: () => hire(k) }, `${LABEL[k]} 채용`))))];
    const busy = st.emps.filter(e => e.status === 'working' || e.outside || st.terms.has(e.id)).length;
    return [h('div.ph', h('h2', '업무 일지'), h('p', busy ? `${st.emps.length}명 중 ${busy}명이 일하고 있어요.` : '모두 쉬는 중이에요. 직원을 눌러 일을 시키세요.')),
      h('div.scroll', st.feed.length ? h('ul.log', st.feed.map(f => h('li', h('time', clock(f.at)), h('div', emp(f.id) || guest(f.id) ? h('button', { onclick: () => open(f.id) }, f.name) : h('b', f.name), ' ' + f.text, f.detail && h('p', f.detail))))) : h('p.note', '업무 지시와 보고, 회의 기록이 여기에 쌓입니다.'))];
  }

  function parts(list) { return list.map(p => p.t === 'text' ? md(p.v) : p.t === 'tool' ? h('div.tool', h('b', p.name), h('span', { title: p.v }, p.v)) : h(p.t === 'error' ? 'div.err' : 'div.note', p.v)); }
  function message(m) { if (m.role === 'me') return h('div.msg.me', h('div', m.text)); const bad = m.parts.some(p => p.t === 'error'); return h('div.msg', parts(m.parts), h('div.end', m.src === 'term' ? h('span', '터미널에서') : !bad && h('span.seal', '완료'), clock(m.at))); }
  function updateCli(button, e) {
    if (!button || !e) return;
    const reason = e.status === 'working' || e.outside ? '업무가 끝난 뒤 이어갈 수 있어요.'
      : st.meeting?.who.some(w => w.id === e.id) ? '회의가 끝난 뒤 이어갈 수 있어요.'
      : !e.sessionId && !st.demo ? '먼저 업무 대화에서 첫 업무를 지시하세요.' : '';
    button.disabled = !!reason;
    button.title = reason || '이 대화를 CLI에서 계속합니다.';
  }
  function empView() {
    const e = emp(st.sel); if (!e) return home();
    const tab = (k, t) => h('button', { role: 'tab', 'aria-selected': String(st.tab === k), onclick: () => { st.tab = k; panel(); } }, t);
    const top = [h('div.ph', h('div.who', face(e.id, e.color), h('div', h('h2', e.name), h('p', `${e.label} ${e.role || '팀원'}, ${base(e.cwd)}`)), h('button.btn.sub', { onclick: () => go('home') }, '닫기')))];
    if (st.tab === 'cli') {
      const back = h('button.btn.sub', { id: 'cli-back', disabled: !st.terms.has(e.id), onclick: async () => {
        if (!confirm('CLI를 종료하고 업무 대화로 돌아갈까요? 실행 중인 명령은 중단될 수 있어요.')) return;
        back.disabled = true;
        await api.termClose(e.id);
      } }, 'CLI 종료 후 업무 대화로');
      return [...top, h('div.cli-bar', back, e.provider === 'gemini' && h('small', 'Gemini는 CLI 기록이 업무 대화에 표시되지 않아요.')), termBox(e.id, { action: 'chat', id: e.id })];
    }
    const cli = h('button.cli-link', { onclick: () => {
      if (st.demo) return toast('데스크톱 앱에서 같은 세션을 CLI로 이어갈 수 있어요.');
      if (!st.terminal || !window.Terminal) return toast('내장 터미널을 사용할 수 없어요. npm install을 다시 실행해 주세요.');
      open(e.id, 'cli');
    } }, 'CLI로 이어가기');
    top.push(h('div.emp-nav', h('div.tabs', { role: 'tablist' }, tab('chat', '업무 대화'), tab('card', '인사카드')), st.tab === 'chat' && cli));
    updateCli(cli, e);
    if (st.tab === 'card') return [...top, card(e)];
    const log = st.logs[e.id] || [], live = h('div.msg', { id: 'live' }), box = h('div.scroll', { id: 'chat' }, log.length ? log.map(message) : h('div.empty', h('p', '첫 업무를 지시해 보세요. 이 직원은 대화 내용을 계속 기억합니다.')), live);
    const input = h('textarea', { rows: 1, id: 'say', placeholder: '업무 지시', 'aria-label': '업무 지시', value: st.drafts[e.id] || '', oninput: () => { st.drafts[e.id] = input.value; }, onkeydown: ev => { if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); send(); } } });
    const send = async () => { const t = input.value.trim(); if (!t) return; const r = await api.send(e.id, t); if (r?.error) return toast(r.error); if (r?.ok) { input.value = ''; st.drafts[e.id] = ''; } };
    setTimeout(() => { drawLive(); drawAsks(); box.scrollTop = 1e9; if (innerWidth > 900) input.focus(); });
    return [...top, box, h('div', { id: 'asks', hidden: true }), h('div.compose', input, h('button.btn', { id: 'go', onclick: () => send() }, '지시'), h('div.row', { id: 'busy', hidden: e.status !== 'working' }, h('span.live', ''), h('button.btn.bad', { onclick: () => api.stop(e.id) }, '멈추기')))];
  }
  // 허용 요청. 연달아 눌러 다음 요청까지 허용하는 실수를 막으려고 새로 그린 뒤 잠깐 단추를 잠근다
  function drawAsks() {
    const e = emp(st.sel), box = $('#asks'); if (!e || !box) return; const list = e.asks || [], key = list.map(a => a.id).join(); if (box.dataset.key === key) return; box.dataset.key = key; box.hidden = !list.length;
    const btn = (a, cls, how, t, title) => h('button' + cls, { disabled: true, title: title || '', onclick: async () => { box.querySelectorAll('button').forEach(b => { b.disabled = true; }); const r = await api.answer(e.id, a.id, how); if (r?.error) toast(r.error); } }, t);
    box.replaceChildren(...list.map(a => h('div.ask', h('h3', `${a.name}, 허용할까요?`), a.reason && h('p', a.reason), h('pre', { tabIndex: 0 }, a.detail), a.again && h('p', `계속 허용하면 이번 업무 동안 묻지 않아요: ${a.again}`), h('div.row', btn(a, '.btn', 'once', '허용'), a.again && btn(a, '.btn.sub', 'again', '계속 허용'), btn(a, '.btn.bad', 'deny', '거절')))));
    setTimeout(() => { if (box.dataset.key === key) box.querySelectorAll('button').forEach(b => { b.disabled = false; }); }, 500);
  }
  function drawLive() {
    const e = emp(st.sel), box = $('#chat'), live = $('#live'); if (!e || !live) return; updateCli($('.cli-link'), e); const near = box.scrollHeight - box.scrollTop - box.clientHeight < 90;
    live.replaceChildren(...(e.status === 'working' ? parts(st.live[e.id] || []) : [])); const b = $('#busy'); if (b) { b.hidden = e.status !== 'working'; b.firstChild.textContent = statusText(e); } if (near) box.scrollTop = 1e9;
  }

  const permField = v => h('fieldset', h('legend', '업무 권한'), h('small', 'Gemini는 물어보지 않고, 권한 밖의 일은 건너뜁니다.'), PERM.map(([k, t, d]) => h('label.opt', h('input', { type: 'radio', name: 'permission', value: k, checked: k === v }), h('b', t), h('small', d))));
  function folderField(cwd) { const name = h('bdi', cwd), out = h('output', { title: cwd }, name); let v = cwd; const el = h('div.f', h('span', '작업 폴더'), h('div.folder', out, h('button.btn.sub', { type: 'button', onclick: async () => { const p = await api.pickFolder(); if (p) { v = p; name.textContent = p; out.title = p; } } }, '바꾸기'))); el.val = () => v; return el; }
  function card(e) {
    const f = folderField(e.cwd), form = h('form', { onsubmit: async ev => { ev.preventDefault(); const d = new FormData(form); await api.update(e.id, { name: d.get('name'), role: d.get('role'), persona: d.get('persona'), model: d.get('model'), permission: d.get('permission'), cwd: f.val() }); toast('저장했어요. 다음 지시부터 적용됩니다.'); } },
      h('label.f', h('span', '이름'), h('input', { type: 'text', name: 'name', value: e.name, maxLength: 16 })), h('label.f', h('span', '역할'), h('input', { type: 'text', name: 'role', value: e.role })),
      h('label.f', h('span', '업무 방식'), h('textarea', { name: 'persona', rows: 3, value: e.persona })), f, permField(e.permission),
      h('label.f', h('span', '모델'), h('input', { type: 'text', name: 'model', value: e.model, placeholder: 'CLI 기본값' })), h('button.btn', '저장'));
    let sure = false; const fire = h('button.btn.bad', { type: 'button', onclick: () => { if (!sure) { sure = true; fire.textContent = '정말 퇴사 처리하기'; fire.classList.add('sure'); setTimeout(() => { sure = false; fire.textContent = '퇴사'; fire.classList.remove('sure'); }, 4000); } else { api.fire(e.id); go('home'); } } }, '퇴사');
    return h('div.scroll', { style: 'padding-top:16px' }, form, h('div.row', { style: 'margin-top:20px' }, h('button.btn.sub', { onclick: () => api.openFolder(e.id) }, '폴더 열기'), h('button.btn.sub', { onclick: async () => { await api.update(e.id, { newSession: true }); toast('기억을 비우고 새 대화를 시작합니다.'); } }, '새 대화로 시작'), fire));
  }

  function termBox(key, o) {
    const el = h('div', { id: 'term' });
    if (!st.terminal || !window.Terminal) return h('div.scroll', { style: 'padding-top:16px' }, h('p.note', st.demo ? '설치한 앱에서는 여기에 진짜 터미널이 열립니다. 이 직원의 대화를 claude, codex, agy 화면에서 그대로 이어갈 수 있어요.' : '내장 터미널을 쓸 수 없어요. 프로젝트 폴더에서 npm install을 다시 실행해 주세요.'));
    setTimeout(async () => {
      if (!el.isConnected) return; const x = new Terminal({ fontSize: 13, fontFamily: 'Menlo, Consolas, "D2Coding", monospace', cursorBlink: true, theme: { background: '#15192a', foreground: '#e6ebfb', cursor: '#ffc94d' } }), fit = new FitAddon.FitAddon(); x.loadAddon(fit); x.open(el); fit.fit();
      const ro = new ResizeObserver(() => { try { fit.fit(); api.termResize(key, x.cols, x.rows); } catch { /* 닫히는 중 */ } }); term = { x, key, ro }; x.onData(d => api.termWrite(key, d));
      const r = await api.termOpen({ ...o, cols: x.cols, rows: x.rows }).catch(err => ({ error: err.message }));
      if (!el.isConnected) return;
      if (!r?.ok) {
        const error = r?.error || '터미널을 열지 못했어요';
        if (o.action === 'chat') { open(key, 'chat'); toast(error); }
        else x.write(`\r\n${error}\r\n`);
        return;
      }
      if (r.replay) x.write(r.replay);
      ro.observe(el); x.focus();
    });
    return el;
  }

  function guestView() {
    const g = guest(st.sel); if (!g) return home();
    return [h('div.ph', h('div.who', face(g.id, COLORS[g.provider]), h('div', h('h2', g.folder), h('p', `바깥 터미널에서 ${LABEL[g.provider]} 사용 중`)), h('button.btn.sub', { onclick: () => go('home') }, '닫기'))),
      h('div.scroll', h('p.note', g.cwd), h('div.msg', g.text ? md(g.text) : h('p', '아직 한 말이 없어요.')), h('p', { style: 'color:var(--soft);font-size:14px;margin:4px 0 12px' }, '이 앱의 직원으로 채용하면 터미널에서 나눈 대화를 업무 대화로 가져와 이어갑니다. 바깥 터미널은 먼저 닫아 주세요.'), h('button.btn', { disabled: g.working, onclick: async () => { const e = await api.hire({ provider: g.provider, name: nextName(), role: '개발자', cwd: g.cwd, sessionId: g.sessionId, permission: 'read' }); if (e?.id) open(e.id); } }, g.working ? '일이 끝나면 채용할 수 있어요' : '우리 직원으로 채용'))];
  }

  function meetView() {
    const m = st.meeting || st.meetings.find(x => x.id === st.mid);
    if (!m) return [h('div.ph', h('h2', '회의실')), h('div.scroll', h('button.btn', { onclick: meet }, '회의 소집'))];
    const e = emp(m.who[0].id);
    return [h('div.ph', h('h2', m.casual ? '휴게실 토론' : '회의'), h('p', m.topic)), h('div.scroll', { id: 'mlog' }, m.lines.map(l => h('div.line', h('b', l.name), h('small', m.who.find(w => w.id === l.id)?.label || ''), h(l.error ? 'div.err' : 'div', l.error ? l.text : md(l.text)))),
      m.state === 'running' && h('div.line', { id: 'mlive' }, h('span.live', m.lines.length >= m.total ? '회의록을 정리하는 중' : '발언을 기다리는 중')),
      m.summary && h('div.line', h('h3', { style: 'font:700 16px var(--px);margin-bottom:8px' }, '회의록'), md(m.summary), h('div.row', { style: 'margin-top:14px' }, h('span.seal', '결재'), e && h('button.btn', { onclick: () => { st.drafts[e.id] = `아래 회의록의 "다음 할 일"을 진행해 줘.\n\n안건: ${m.topic}\n\n${m.summary}`; open(e.id); } }, `${e.name}에게 맡기기`))),
      m.state === 'stopped' && h('p.note', '회의를 중간에 끝냈어요.')),
      m.state === 'running' ? h('div.compose', h('span.hint', `발언 ${Math.min(m.lines.length + 1, m.total)}/${m.total}`), h('button.btn.sub', { onclick: () => api.stopMeeting() }, '회의 끝내기')) : h('div.compose', h('button.btn.sub', { onclick: meet }, '새 회의 소집'))];
  }

  function accountsView() {
    const a = st.accounts, box = h('div.scroll', !a ? h('p.note', '설치된 CLI를 확인하는 중') : a.map(p => h('div.acct', h('h3', p.label, h('small', p.cli + (p.version ? ' ' + p.version : ''))),
      !p.installed ? [h('p', '설치되어 있지 않아요. 터미널에서 아래 명령을 실행하세요.'), h('code', p.install), h('div.row', h('button.btn.sub', { onclick: () => navigator.clipboard.writeText(p.install).then(() => toast('명령을 복사했어요'), () => toast('복사하지 못했어요. 직접 선택해 복사해 주세요.')) }, '명령 복사'), h('button.btn.sub', { onclick: () => go('shell') }, '터미널 열기'))]
        : p.loggedIn ? [h('p', h('span.ok', '연결됨'), p.how ? ` ${p.how}` : ''), h('div.row', h('button.btn', { onclick: () => hire(p.key) }, `${p.label} 직원 채용`))]
          : [h('p', '로그인이 필요해요.'), h('div.row', h('button.btn', { onclick: () => { st.prov = p.key; go('login', { prov: p.key }); } }, '로그인'))])));
    return [h('div.ph', h('h2', '계정 연결'), h('p', '각 회사의 공식 CLI에 로그인해 두면 그 계정으로 일합니다. 사용량도 그 계정에서 빠져요.')), box, h('div.compose', h('button.btn.sub', { onclick: loadAccounts }, '다시 확인'))];
  }
  async function loadAccounts() { st.accounts = null; if (st.view === 'accounts') panel(); st.accounts = await api.accounts(); if (st.view === 'accounts') panel(); }

  function settingsView() {
    const s = st.settings, set = p => api.settings(p), chk = (k, t, d) => h('label.chk', h('input', { type: 'checkbox', checked: s[k], onchange: ev => set({ [k]: ev.target.checked }) }), h('span', t), h('small', d)), num = (k, t) => h('label.f', h('span', t), h('input', { type: 'number', value: s[k], onchange: ev => set({ [k]: ev.target.value }) }));
    return [h('div.ph', h('h2', '설정')), h('div.scroll', h('div.form', h('label.f', h('span', '회사 이름'), h('input', { type: 'text', value: s.company, maxLength: 24, onchange: ev => set({ company: ev.target.value }) })),
      h('div', chk('banter', '쉴 때 잡담하기', '미리 써 둔 대사라서 AI 사용량을 쓰지 않아요.'), chk('liveDebate', '쉴 때 진짜로 토론하기', '쉬는 직원 둘이 아래 주제로 AI 토론을 합니다. 한 번에 AI를 네 번 부르므로 계정 사용량이 줄어요.'), chk('watch', '바깥 터미널 세션 보여 주기', '다른 터미널에서 켠 Claude Code와 Codex 세션을 파견 직원으로 표시해요.')),
      h('div.two', num('debateEvery', '토론 간격(분)'), num('debateMax', '하루 최대 횟수')),
      h('label.f', h('span', '토론 주제'), h('textarea', { rows: 4, value: (s.topics || []).join('\n'), onchange: ev => set({ topics: ev.target.value.split('\n') }) }), h('small', '한 줄에 하나씩 적으세요.')),
      h('label.f', h('span', '사무실 시간'), h('select', { onchange: ev => set({ hour: ev.target.value }) }, [['auto', '실제 시각에 맞춤'], ['day', '항상 낮'], ['night', '항상 밤']].map(([v, t]) => h('option', { value: v, selected: s.hour === v }, t)))),
      st.platform === 'win32' && h('label.f', h('span', '사무실 터미널'), h('select', { onchange: ev => set({ shell: ev.target.value }) }, [['', 'PowerShell'], ['cmd.exe', '명령 프롬프트(cmd)'], ['pwsh.exe', 'PowerShell 7']].map(([v, t]) => h('option', { value: v, selected: s.shell === v }, t))))))];
  }

  /* ---------- 채용과 회의 창 ---------- */
  const nextName = () => NAMES.find(n => !st.emps.some(e => e.name === n)) || '신입';
  function modal(form) { const d = $('#dlg'); d.replaceChildren(form); d.showModal(); }
  const shut = () => $('#dlg').close();
  function hire(prov = 'claude') {
    const f = folderField(st.home || ''), roleIn = h('select', { name: 'role', onchange: () => { pers.value = ROLES.find(r => r[0] === roleIn.value)[1]; } }, ROLES.map(r => h('option', r[0]))), pers = h('textarea', { name: 'persona', rows: 2, value: ROLES[0][1] });
    const form = h('form', { onsubmit: async ev => { ev.preventDefault(); const d = Object.fromEntries(new FormData(form)); try { const e = await api.hire({ ...d, cwd: f.val() }); shut(); if (e?.id) open(e.id); } catch (x) { toast(String(x.message).replace(/^Error invoking.*?Error: /, '')); } } },
      h('h2', '직원 채용'), h('fieldset', h('legend', '어떤 AI로 뽑을까요'), h('div.pick', Object.keys(LABEL).map(k => { const a = st.accounts?.find(x => x.key === k); return h('label', h('input', { type: 'radio', name: 'provider', value: k, checked: k === prov }), face('hire-' + k, COLORS[k]), h('b', LABEL[k]), h('small', !a ? '확인 중' : a.loggedIn ? '연결됨' : a.installed ? '로그인 필요' : '설치 필요')); })), h('small', '같은 AI를 여러 명 뽑을 수 있어요. 직원마다 대화가 따로 이어집니다.')),
      h('div.two', h('label.f', h('span', '이름'), h('input', { type: 'text', name: 'name', value: nextName(), maxLength: 16 })), h('label.f', h('span', '역할'), roleIn)),
      h('label.f', h('span', '업무 방식'), pers), f, permField('read'), h('div.end-row', h('button.btn.sub', { type: 'button', onclick: shut }, '취소'), h('button.btn', '채용')));
    modal(form);
  }
  function meet() {
    if (st.meeting) return go('meet'); const free = st.emps.filter(e => e.status !== 'working' && !st.terms.has(e.id)); if (free.length < 2) return toast('일하고 있지 않은 직원이 두 명 이상 필요해요.');
    const cost = h('small'), calc = () => { const n = form.querySelectorAll('[name=who]:checked').length, r = +form.rounds.value; cost.textContent = n < 2 ? '두 명 이상 골라 주세요.' : `발언 ${n * r}번과 회의록 1번, AI를 모두 ${n * r + 1}번 부릅니다. 참석한 직원의 계정 사용량을 씁니다.`; };
    const form = h('form', { onchange: () => calc(), onsubmit: ev => { ev.preventDefault(); const d = new FormData(form), ids = d.getAll('who'); if (ids.length < 2) return calc(); if (!d.get('topic').trim()) return form.topic.focus(); shut(); api.meet({ topic: d.get('topic'), ids, rounds: +d.get('rounds'), minutes: true }); go('meet'); } },
      h('h2', '회의 소집'), h('label.f', h('span', '안건'), h('textarea', { name: 'topic', rows: 3, placeholder: '예: 로그인 화면을 새로 만들지, 지금 것을 고칠지' })), h('fieldset', h('legend', '참석자 (최대 6명)'), free.map((e, i) => h('label.chk', h('input', { type: 'checkbox', name: 'who', value: e.id, checked: i < 3 }), h('span', `${e.name}, ${e.label} ${e.role || ''}`)))),
      h('label.f', h('span', '발언 횟수'), h('select', { name: 'rounds' }, [[1, '한 바퀴'], [2, '두 바퀴'], [3, '세 바퀴']].map(([v, t]) => h('option', { value: v, selected: v === 2 }, t))), cost), h('div.end-row', h('button.btn.sub', { type: 'button', onclick: shut }, '취소'), h('button.btn', '회의 시작')));
    modal(form); calc();
  }

  /* ---------- 앱에서 오는 소식 ---------- */
  const on = {
    crew(e) { const before = new Set(st.emps.map(x => x.id)), had = st.emps.length; st.emps = e.employees; syncScene(); for (const x of st.emps) if (!before.has(x.id)) feed(x.id, '입사했어요'); roster(); const busy = st.emps.filter(x => x.outside).length, moved = busy !== st.out; st.out = busy; if (st.view === 'emp' && !emp(st.sel)) go('home'); else if (st.view === 'emp' && st.tab === 'chat') { drawLive(); drawAsks(); } else if (st.view === 'home' && (had !== st.emps.length || moved)) panel(); },
    message(e) { (st.logs[e.id] ||= []).push(e.message); if (e.message.role === 'ai') delete st.live[e.id]; else { st.fresh.delete(e.id); st.err.delete(e.id); feed(e.id, '업무를 받았어요', e.message.text); } if (st.sel === e.id && st.tab === 'chat' && $('#live')) { $('#chat .empty')?.remove(); $('#live').before(message(e.message)); $('#live').replaceChildren(); $('#chat').scrollTop = 1e9; } },
    log(e) { st.logs[e.id] = e.log; if (st.sel === e.id) panel(); },
    history(e) { // 터미널 대화가 들어오면 읽던 위치와 입력 중인 글은 그대로 두고 대화만 바꾼다
      st.logs[e.id] = e.log; const box = $('#chat'), live = $('#live'); if (st.sel !== e.id || st.tab !== 'chat' || !box || !live) return;
      const near = box.scrollHeight - box.scrollTop - box.clientHeight < 90, top = box.scrollTop; box.replaceChildren(...e.log.map(message), live); box.scrollTop = near ? 1e9 : top;
    },
    stream(e) { st.live[e.id] = e.parts; if (st.sel === e.id && st.tab === 'chat') drawLive(); },
    status(e) {
      const x = emp(e.id); if (!x) return; const was = x.status, k = st.kind[e.id]; x.status = e.status === 'working' ? 'working' : 'idle';
      if (e.status === 'working') { st.kind[e.id] = e.kind; if (was !== 'working') office.setStatus(e.id, 'working', e.kind); else office.setIcon(e.id, e.kind === 'ask' ? 'err' : e.kind); if (was !== 'working' || k !== e.kind) { roster(); if (st.sel === e.id) drawLive(); if (was !== 'working' && st.view === 'home') panel(); } return; }
      office.setStatus(e.id, e.status); if (e.status !== 'idle') { const t = (e.text || '').replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim(); office.say(e.id, t.length > 58 ? t.slice(0, 58) + '…' : t, 7); feed(e.id, e.status === 'done' ? '보고했어요' : '막혔어요', t); if (st.sel !== e.id) (e.status === 'done' ? st.fresh : st.err).add(e.id); }
      roster(); if (st.sel === e.id && st.tab === 'chat') drawLive();
    },
    ask(e) { const t = e.text.replace(/\s+/g, ' '); office.say(e.id, `${e.name}, 허용해 주세요`, 7); feed(e.id, `허용을 기다려요: ${e.name}`, t); },
    meeting(e) {
      const start = !st.meeting && !e.ended; st.meeting = e.ended ? null : e.meeting; st.mid = e.meeting.id;
      if (start) { office.startMeeting(e.meeting.who.map(w => w.id)); st.feed.unshift({ at: Date.now(), name: '회의', text: e.meeting.topic }); roster(); }
      if (e.ended) { office.endMeeting(); st.meetings.unshift(e.meeting); st.feed.unshift({ at: Date.now(), name: '회의', text: '끝났어요', detail: e.meeting.topic }); roster(); }
      updateCli($('.cli-link'), emp(st.sel));
      if (st.view === 'meet') { panel(); const l = $('#mlog'); if (l) l.scrollTop = 1e9; } else if (st.view === 'home') panel();
    },
    speaking(e) { office.speaking(e.id, e.phase); if (e.phase === 'talk') { const t = e.text.replace(/\s+/g, ' '); office.say(e.id, t.length > 64 ? (e.final ? t.slice(0, 62) + '…' : '…' + t.slice(-62)) : t, e.final ? Math.min(6, 2 + t.length * .03) : 5); } const l = $('#mlive'); if (l && st.meeting) { const w = st.meeting.who.find(x => x.id === e.id); l.replaceChildren(h('b', w.name), h('small', w.label), e.phase === 'talk' ? md(e.text) : h('div.live', st.meeting.lines.length >= st.meeting.total ? '회의록을 정리하는 중' : '생각하는 중')); const m = $('#mlog'); m.scrollTop = 1e9; } },
    guests(e) { st.guests = e.guests; syncScene(); roster(); if (st.view === 'guest') { if (guest(st.sel)) panel(); else go('home'); } },
    accounts(e) { st.accounts = e.accounts; },
    settings(e) { st.settings = e.settings; apply(); },
    term(e) { if (term?.key === e.key) term.x.write(e.data); const a = office.agents.get(e.key); if (a) { clearTimeout(a.tt); if (a.status === 'working') a.icon = 'term'; } },
    'term-open'(e) {
      st.terms.add(e.key);
      if (!emp(e.key)) return;
      office.setStatus(e.key, 'working', 'term'); roster();
      if (st.sel === e.key) {
        if (st.tab !== 'cli') open(e.key, 'cli');
        else $('#cli-back').disabled = false;
      }
    },
    'term-exit'(e) {
      st.terms.delete(e.key);
      if (emp(e.key)) {
        office.setStatus(e.key, 'idle'); roster();
        if (st.sel === e.key && st.tab === 'cli') open(e.key, 'chat');
      } else if (term?.key === e.key) term.x.write('\r\n터미널이 끝났어요. 상단 메뉴에서 다시 열 수 있습니다.\r\n');
      if (e.key.startsWith('login-')) { loadAccounts(); go('accounts'); }
    },
    focus(e) { open(e.id); }, toast(e) { toast(e.text); },
  };
  function apply() { const s = st.settings; $('#company').textContent = s.company; document.title = s.company; office.banter = s.banter; office.hourMode = s.hour; }

  $('#b-hire').onclick = () => hire(); $('#b-meet').onclick = meet; $('#b-term').onclick = () => go('shell'); $('#b-acct').onclick = () => { go('accounts'); if (!st.accounts) loadAccounts(); }; $('#b-set').onclick = () => go('settings');
  $('#dlg').addEventListener('click', e => { if (e.target === $('#dlg')) shut(); });

  api.on(e => on[e.type]?.(e));
  api.state().then(s => {
    Object.assign(st, { emps: s.employees, logs: s.logs, settings: s.settings, meetings: s.meetings, guests: s.guests, platform: s.platform, home: s.home, terminal: s.terminal, demo: s.demo, terms: new Set(s.termsOpen) }); if (s.demo) $('#head-note').textContent = '둘러보기용 화면입니다. 직원의 답은 준비된 예시예요.'; if (s.feed) st.feed = s.feed;
    apply(); syncScene(true); for (const e of st.emps) if (e.status === 'working') office.setStatus(e.id, 'working', 'think'); go('home'); document.fonts?.ready.then(() => roster()); api.accounts().then(a => { st.accounts = a; if (!s.demo && !st.emps.length && !a.some(x => x.loggedIn)) go('accounts'); });
  });
  window.__office = { office, st, open, go };
})();
