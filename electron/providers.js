// 공식 CLI 세 종류의 실행 인자와 출력 해석. 로그인 정보는 각 CLI가 직접 보관하고, 이 앱은 읽지 않는다.
const SAFE_ID = /^[A-Za-z0-9_-]{6,100}$/;
const SAFE_MODEL = /^[A-Za-z0-9._:\/\[\]-]{1,80}$/;
const short = (s, n = 90) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// 도구 이름을 머리 위 아이콘 종류로 바꾼다
function toolKind(name) {
  const n = String(name || '').toLowerCase();
  if (/web|search_web|fetch|browser/.test(n)) return 'web';
  if (/edit|write|notebook|create|replace|file_change|patch/.test(n)) return 'write';
  if (/bash|shell|command|powershell|terminal|run/.test(n)) return 'run';
  if (/read|grep|glob|list|view|find|search|ls/.test(n)) return 'read';
  return 'think';
}

// 허용 카드에 보여 줄 내용. 사용자가 보고 판단하는 글이라, 자르면 잘랐다고 적는다
const full = (s, n = 8000) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + `\n… (${s.length - n}자 더 있음)` : s; };
function askDetail(i = {}) {
  if (i.command) return full(i.command);
  const file = i.file_path || i.notebook_path, mark = (t, m) => String(t).split('\n').map(l => m + l).join('\n');
  if (file && i.old_string !== undefined) return full([file, mark(i.old_string, '- '), mark(i.new_string, '+ ')].join('\n'));
  if (file && i.content !== undefined) return full(file + '\n' + mark(i.content, '+ '));
  return full(Object.keys(i).length === 1 && typeof Object.values(i)[0] === 'string' ? Object.values(i)[0] : JSON.stringify(i, null, 2));
}

// opts.ask가 켜지면 stdin을 열어 두고, CLI가 허용을 물을 때마다 { type:'ask', answer } 이벤트를 보낸다.
// hello는 처음 보낼 메시지, parser의 두 번째 인자 io는 { write, prompt, cwd, opts }이다.
const providers = {
  claude: {
    label: 'Claude', cli: 'Claude Code', bin: 'claude', color: '#d9774f',
    install: { darwin: 'curl -fsSL https://claude.ai/install.sh | bash', win32: 'irm https://claude.ai/install.ps1 | iex', linux: 'curl -fsSL https://claude.ai/install.sh | bash' },
    login: ['auth', 'login'], status: ['auth', 'status'],
    readStatus(code, out) { try { const j = JSON.parse(out.slice(out.indexOf('{'))); return { ok: !!j.loggedIn, how: j.loggedIn ? (/api/i.test(j.authMethod || '') ? 'API 키 (사용량만큼 과금)' : [j.subscriptionType, '구독'].filter(Boolean).join(' ')) : '' }; } catch { return { ok: code === 0, how: '' }; } },
    turn(o) {
      const mode = { read: o.ask ? 'manual' : 'dontAsk', edit: 'acceptEdits', auto: 'auto' }[o.permission] || 'dontAsk';
      const a = ['-p', '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--permission-mode', mode, '--allowedTools=WebSearch'];
      if (o.ask) a.push('--input-format', 'stream-json', '--permission-prompt-tool', 'stdio', '--disallowedTools=AskUserQuestion');
      if (o.personaFile) a.push('--append-system-prompt-file', o.personaFile);
      if (o.model) a.push('--model', o.model);
      if (o.ephemeral) a.push('--no-session-persistence'); else if (o.sessionId) a.push('--resume', o.sessionId);
      return a;
    },
    stdin: text => text,
    hello: text => ({ type: 'user', message: { role: 'user', content: text } }),
    interactive: o => o.sessionId ? ['--resume', o.sessionId] : [],
    parser(emit, io) {
      let streamed = false, err = null;
      return e => {
        if (e.type === 'control_request') {
          const r = e.request || {}, reply = response => io.write({ type: 'control_response', response: { request_id: e.request_id, ...response } });
          if (r.subtype !== 'can_use_tool') return reply({ subtype: 'error', error: '지원하지 않는 요청' });
          // 계속 허용은 CLI가 제안한 규칙만, 이번 실행 동안만 적용한다. 설정 파일에는 남기지 않는다
          const rules = (r.permission_suggestions || []).filter(s => s.type === 'addRules' && s.behavior === 'allow').map(s => ({ ...s, destination: 'session' }));
          emit({
            type: 'ask', id: e.request_id, kind: toolKind(r.tool_name), name: r.display_name || r.tool_name, tool: r.tool_name, detail: askDetail(r.input), reason: short(r.decision_reason || r.description, 300),
            again: rules.flatMap(s => s.rules || []).map(x => x.toolName + (x.ruleContent ? `(${x.ruleContent})` : '')).join(', '),
            answer: how => reply({ subtype: 'success', response: how === 'deny' ? { behavior: 'deny', message: '사용자가 이 작업을 거절했다. 다른 방법으로 우회하지 말고, 필요하면 이유를 설명한다.' } : { behavior: 'allow', updatedInput: r.input, ...(how === 'again' ? { updatedPermissions: rules } : {}) } }),
          });
          return;
        }
        if (e.type === 'control_cancel_request') return emit({ type: 'ask-end', id: e.request_id });
        if (e.parent_tool_use_id) return; // 하위 에이전트의 내부 대화는 생략
        if (e.type === 'system' && e.subtype === 'init') emit({ type: 'session', id: e.session_id, model: e.model });
        else if (e.type === 'system' && e.subtype === 'api_retry') emit({ type: 'note', text: `연결 재시도 ${e.attempt}/${e.max_retries}` });
        else if (e.type === 'stream_event') {
          const v = e.event || {};
          if (v.type === 'content_block_start') { streamed = v.content_block?.type === 'text' || streamed; if (v.content_block?.type === 'thinking') emit({ type: 'phase', kind: 'think' }); if (v.content_block?.type === 'text') emit({ type: 'text-start' }); }
          if (v.type === 'content_block_delta' && v.delta?.type === 'text_delta') emit({ type: 'delta', text: v.delta.text });
        } else if (e.type === 'assistant') {
          if (e.error) { err = e.error; return; } // 오류 문구는 result에서 한 번만 보여 준다
          for (const b of e.message?.content || []) {
            if (b.type === 'tool_use') { const i = b.input || {}; emit({ type: 'tool', kind: toolKind(b.name), name: b.name, detail: short(i.command || i.file_path || i.path || i.pattern || i.query || i.url || i.description) }); }
            if (b.type === 'text' && !streamed) emit({ type: 'text', text: b.text });
          }
          streamed = false;
        } else if (e.type === 'user') emit({ type: 'phase', kind: 'think' });
        else if (e.type === 'result') {
          const denied = (e.permission_denials || []).map(d => d.tool_name);
          if (e.is_error || (e.subtype && e.subtype !== 'success')) emit({ type: 'error', text: e.result || err || e.errors?.join('\n') || e.subtype });
          else emit({ type: 'done', text: e.result || '', denied: [...new Set(denied)] });
        }
      };
    },
  },

  codex: {
    label: 'GPT', cli: 'Codex CLI', bin: 'codex', color: '#2f9e83',
    install: { darwin: 'npm install -g @openai/codex', win32: 'npm install -g @openai/codex', linux: 'npm install -g @openai/codex' },
    login: ['login'], status: ['login', 'status'],
    readStatus(code, out) { return { ok: code === 0 && !/not logged in/i.test(out), how: code === 0 ? (/api key/i.test(out) ? 'API 키 (사용량만큼 과금)' : /chatgpt/i.test(out) ? 'ChatGPT 계정' : '') : '' }; },
    turn(o) {
      if (o.ask) return ['app-server']; // exec은 허용을 물을 수 없어서, 업무 대화는 app-server로 주고받는다
      const a = ['exec', '--json', '--skip-git-repo-check'];
      if (o.permission === 'auto') a.push('--approve-for-me'); else a.push('--sandbox', o.permission === 'edit' ? 'workspace-write' : 'read-only');
      if (o.model) a.push('--model', o.model);
      if (o.ephemeral) a.push('--ephemeral'); else if (o.sessionId) a.push('resume', o.sessionId);
      a.push('-');
      return a;
    },
    stdin: text => text,
    hello: () => ({ id: 'init', method: 'initialize', params: { clientInfo: { name: 'ai-office', title: 'AI Office', version: '0.1.0' }, capabilities: null } }),
    interactive: o => o.sessionId ? ['resume', o.sessionId] : [],
    parser(emit, io) {
      if (io?.opts.ask) return codexServer(emit, io);
      let last = '', err = '';
      return e => {
        const i = e.item || {};
        if (e.type === 'thread.started') emit({ type: 'session', id: e.thread_id });
        else if (e.type === 'item.started' || e.type === 'item.completed') {
          const done = e.type === 'item.completed';
          if (i.type === 'agent_message' && done) { last = i.text; emit({ type: 'text', text: i.text }); }
          else if (i.type === 'reasoning') emit({ type: 'phase', kind: 'think' });
          else if (i.type === 'command_execution' && !done) emit({ type: 'tool', kind: 'run', name: '명령 실행', detail: short(i.command) });
          else if (i.type === 'file_change' && done) emit({ type: 'tool', kind: 'write', name: '파일 수정', detail: short((i.changes || []).map(c => c.path).join(', ')) });
          else if (i.type === 'web_search' && done) emit({ type: 'tool', kind: 'web', name: '웹 검색', detail: short(i.query) });
          else if (i.type === 'mcp_tool_call' && !done) emit({ type: 'tool', kind: toolKind(i.tool), name: i.tool || 'MCP', detail: short(i.server) });
          else if (i.type === 'error' && done) emit({ type: 'note', text: short(i.message, 200) });
          else if (done) emit({ type: 'phase', kind: 'think' });
        } else if (e.type === 'error') { err = e.message || ''; if (/reconnect|retry/i.test(err)) emit({ type: 'note', text: short(err, 160) }); }
        else if (e.type === 'turn.failed') emit({ type: 'error', text: e.error?.message || err || '작업이 실패했습니다' });
        else if (e.type === 'turn.completed') emit({ type: 'done', text: last });
      };
    },
  },

  gemini: {
    label: 'Gemini', cli: 'Antigravity CLI', bin: 'agy', color: '#5b7be8',
    install: { darwin: 'curl -fsSL https://antigravity.google/cli/install.sh | bash', win32: 'irm https://antigravity.google/cli/install.ps1 | iex', linux: 'curl -fsSL https://antigravity.google/cli/install.sh | bash' },
    login: ['login'], status: ['login', '--status'],
    readStatus(code) { return { ok: code === 0, how: code === 0 ? 'Google 계정' : '' }; },
    turn(o) {
      const a = ['--input-format', 'stream-json', '--output-format', 'stream-json'];
      if (o.permission === 'edit') a.push('--mode', 'accept-edits');
      if (o.permission === 'auto') a.push('--mode', 'auto');
      if (o.model) a.push('--model', o.model);
      if (!o.ephemeral && o.sessionId) a.push('--conversation', o.sessionId);
      return a;
    },
    stdin: text => JSON.stringify({ event: 'user', message: { content: text } }) + '\n',
    interactive: o => o.sessionId ? ['--conversation', o.sessionId] : [],
    parser(emit) {
      let id = null, open = -1, any = false; const seen = new Set();
      return e => {
        const s = e.step_update || {}, r = e.result || {}, cid = s.conversation_id || r.conversation_id;
        if (cid && cid !== id) { id = cid; emit({ type: 'session', id }); }
        if (e.event === 'step_update') {
          if (s.step_type === 'tool' && !seen.has(s.step_index)) { seen.add(s.step_index); const p = s.tool_info?.parameters || {}; emit({ type: 'tool', kind: toolKind(s.tool_name), name: s.tool_name, detail: short(p.CommandLine || p.AbsolutePath || p.TargetFile || p.Query || Object.values(p)[0]) }); }
          if (s.step_type === 'agent_response' && s.text_delta) { if (open !== s.step_index) { open = s.step_index; emit({ type: 'text-start' }); } any = true; emit({ type: 'delta', text: s.text_delta }); }
        }
        if (e.event === 'result') {
          if (r.status && r.status !== 'SUCCESS') emit({ type: 'error', text: r.error?.message || (typeof r.error === 'string' ? r.error : '') || r.status });
          else { if (!any && r.response) emit({ type: 'text', text: r.response }); emit({ type: 'done', text: r.response || '' }); }
        }
      };
    },
  },
};
// Codex app-server(JSON-RPC): 연결 → 대화 열기 → 업무 시작 → 알림과 허용 요청
function codexServer(emit, { write, prompt, cwd, opts: o }) {
  let thread = null, last = '', err = ''; const files = new Map();
  const request = e => {
    const p = e.params || {}, reply = result => write({ id: e.id, result }), ask = (name, kind, detail, answer) => emit({ type: 'ask', id: String(e.id), kind, name, tool: name, detail: full(detail), reason: short(p.reason, 300), again: '', answer: how => reply(answer(how !== 'deny')) });
    const decide = ok => ({ decision: ok ? 'accept' : 'decline' });
    if (e.method === 'item/commandExecution/requestApproval') { const n = p.networkApprovalContext; return ask(n ? '네트워크 접속' : '명령 실행', n ? 'web' : 'run', [n && `${n.protocol} ${n.host}`, p.command, p.cwd && p.cwd !== cwd && `폴더: ${p.cwd}`].filter(Boolean).join('\n'), decide); }
    if (e.method === 'item/fileChange/requestApproval') return ask('파일 수정', 'write', [p.grantRoot && `이 폴더 아래 쓰기 허용: ${p.grantRoot}`, ...(files.get(p.itemId) || []).map(c => `${c.path}\n${c.diff || ''}`)].filter(Boolean).join('\n') || '바뀔 내용을 받지 못했어요', decide);
    if (e.method === 'item/permissions/requestApproval') return ask('추가 권한', 'think', JSON.stringify(p.permissions, null, 2), ok => ({ permissions: ok ? Object.fromEntries(Object.entries(p.permissions || {}).filter(([, v]) => v)) : {}, scope: 'turn' }));
    if (e.method === 'mcpServer/elicitation/request') {
      if (p.mode !== 'url' && !p.requestedSchema?.required?.length) return ask(`MCP ${p.serverName}`, 'think', [p.message, p._meta?.tool_params && JSON.stringify(p._meta.tool_params, null, 2)].filter(Boolean).join('\n'), ok => ({ action: ok ? 'accept' : 'decline', content: ok ? {} : null, _meta: null }));
      emit({ type: 'note', text: `MCP ${p.serverName}의 입력 요청은 CLI에서만 답할 수 있어 거절했어요. 업무가 끝나면 ‘CLI로 이어가기’에서 다시 시도하세요.` }); return reply({ action: 'decline', content: null, _meta: null });
    }
    if (e.method === 'item/tool/requestUserInput') return reply({ answers: {} });
    write({ id: e.id, error: { code: -32601, message: 'unsupported' } });
  };
  return e => {
    if (e.method && e.id !== undefined) return request(e);
    if (e.error && e.id !== undefined) return emit({ type: 'error', text: e.error.message || '작업이 실패했습니다' });
    if (e.id === 'init') {
      write({ method: 'initialized' });
      const p = { cwd, approvalPolicy: 'on-request', approvalsReviewer: o.permission === 'auto' ? 'auto_review' : 'user', sandbox: o.permission === 'edit' || o.permission === 'auto' ? 'workspace-write' : 'read-only', ...(o.model ? { model: o.model } : {}) };
      return write(o.sessionId ? { id: 'thread', method: 'thread/resume', params: { threadId: o.sessionId, excludeTurns: true, ...p } } : { id: 'thread', method: 'thread/start', params: p });
    }
    if (e.id === 'thread') { thread = e.result.thread.id; emit({ type: 'session', id: thread }); return write({ id: 'turn', method: 'turn/start', params: { threadId: thread, input: [{ type: 'text', text: prompt, text_elements: [] }] } }); }
    const p = e.params || {}, i = p.item || {}, start = e.method === 'item/started';
    if (start && i.type === 'fileChange') files.set(i.id, i.changes || []);
    if (e.method === 'serverRequest/resolved') return emit({ type: 'ask-end', id: String(p.requestId) });
    if (!thread || p.threadId !== thread) return; // 하위 에이전트의 내부 대화는 생략
    if (e.method === 'item/agentMessage/delta') emit({ type: 'delta', text: p.delta });
    else if (start) {
      if (i.type === 'agentMessage') emit({ type: 'text-start' });
      else if (i.type === 'commandExecution') emit({ type: 'tool', kind: 'run', name: '명령 실행', detail: short(i.command) });
      else if (i.type === 'mcpToolCall') emit({ type: 'tool', kind: toolKind(i.tool), name: i.tool || 'MCP', detail: short(i.server) });
      else if (i.type === 'reasoning') emit({ type: 'phase', kind: 'think' });
    } else if (e.method === 'item/completed') {
      if (i.type === 'agentMessage') last = i.text;
      else if (i.type === 'fileChange' && i.status === 'completed') emit({ type: 'tool', kind: 'write', name: '파일 수정', detail: short((i.changes || []).map(c => c.path).join(', ')) });
      else if (i.type === 'webSearch') emit({ type: 'tool', kind: 'web', name: '웹 검색', detail: short(i.query) });
      else emit({ type: 'phase', kind: 'think' });
    } else if (e.method === 'error') { err = p.error?.message || ''; if (p.willRetry) emit({ type: 'note', text: short(err, 160) }); }
    else if (e.method === 'turn/completed') { const t = p.turn || {}; if (t.status === 'completed') emit({ type: 'done', text: last }); else emit({ type: 'error', text: t.error?.message || err || '작업이 중단됐습니다' }); }
  };
}
module.exports = { providers, toolKind, SAFE_ID, SAFE_MODEL, short };
