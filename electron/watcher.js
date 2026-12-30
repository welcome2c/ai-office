// 앱 바깥 터미널에서 돌고 있는 Claude Code / Codex 세션을 찾아 '파견 직원'으로 보여 준다.
// 세션 기록 파일의 마지막 부분만 읽고, 어디로도 보내지 않는다.
const fs = require('fs'), os = require('os'), path = require('path');
const { short, SAFE_ID } = require('./providers');
const ALIVE = 12 * 60e3; // 마지막 활동 뒤 12분이 지나면 퇴근

const TAIL = 48 * 1024; // 기록 파일 끝에서 읽는 크기
function tail(file, size, n = TAIL) { const fd = fs.openSync(file, 'r'); try { const len = Math.min(size, n), b = Buffer.alloc(len); fs.readSync(fd, b, 0, len, size - len); const l = b.toString('utf8').split('\n'); if (len < size) l.shift(); return l; } finally { fs.closeSync(fd); } }
function head(file, n = 256 * 1024) { const fd = fs.openSync(file, 'r'); try { const b = Buffer.alloc(n), k = fs.readSync(fd, b, 0, n, 0); return b.toString('utf8', 0, k).split('\n')[0]; } finally { fs.closeSync(fd); } }
const rows = l => l.map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);

function claude(file, st) {
  const L = rows(tail(file, st.size)).filter(e => (e.type === 'user' || e.type === 'assistant') && !e.isSidechain); const z = L[L.length - 1]; if (!z) return null;
  const last = [...L].reverse().find(e => e.type === 'assistant' && e.message?.content?.some?.(c => c.type === 'text'));
  const tool = z.message?.content?.find?.(c => c.type === 'tool_use');
  return { cwd: z.cwd, text: last?.message.content.filter(c => c.type === 'text').map(c => c.text).join('\n'), working: !(z.type === 'user' && /^\[Request interrupted|^<local-command/.test(typeof z.message?.content === 'string' ? z.message.content : z.message?.content?.[0]?.text || '')) && !(z.type === 'assistant' && !tool && z.message?.stop_reason !== 'tool_use'), tool: tool?.name, entry: z.entrypoint };
}
function codex(file, st, memo) {
  if (!memo.cwd) { try { const h = JSON.parse(head(file)); memo.cwd = h.payload?.cwd; memo.id = h.payload?.id; memo.sub = !!h.payload?.source?.subagent; } catch { /* 첫 줄이 길면 이름만 쓴다 */ } }
  if (memo.sub) return null; // 승인 심사(guardian) 같은 Codex 내부 하위 세션은 사람이 켠 터미널이 아니다
  // 일이 길어지면 시작 표시(task_started)가 읽는 범위 밖으로 밀려난다. 잘린 기록에 끝 표시가 없으면 아직 일하는 중이다
  const L = rows(tail(file, st.size)); let working = st.size > TAIL, text = '', tool = null;
  for (const e of L) { const p = e.payload || {}; if (e.type === 'event_msg') { if (p.type === 'task_started' || p.type === 'user_message') working = true; if (p.type === 'task_complete' || p.type === 'turn_aborted') { working = false; tool = null; text = p.last_agent_message || text; } if (p.type === 'agent_message') text = p.message || text; } if (e.type === 'response_item' && p.type === 'message' && p.role === 'assistant') text = (p.content || []).map(c => c.text || '').join('') || text; if (e.type === 'response_item' && /function_call$|custom_tool_call$/.test(p.type)) tool = p.name; }
  return { cwd: memo.cwd, id: memo.id, text, working, tool };
}

// 채용한 직원이 바깥 터미널에서 일하는 중인지 본다. 앱이 시킨 업무(sdk-cli)는 세지 않는다
function working(provider, file, m) {
  const st = fs.statSync(file); if (Date.now() - st.mtimeMs > ALIVE) return false;
  if (m.mtime !== st.mtimeMs || m.size !== st.size) { m.info = (provider === 'claude' ? claude : codex)(file, st, m) || m.info || { working: st.size > TAIL }; m.mtime = st.mtimeMs; m.size = st.size; } // 도구 결과 한 줄이 읽는 범위보다 크면 앞의 판단을 유지한다
  return !!m.info.working && m.info.entry !== 'sdk-cli' && st.mtimeMs > (m.after || 0);
}

class Watcher {
  constructor({ emit, known, left, claim, claudeDir, codexDir }) {
    this.emit = emit; this.known = known; this.left = left || (() => 0); this.claim = claim || (() => false); this.memo = new Map(); this.guests = []; this.since = Date.now();
    this.claudeDir = claudeDir || path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects');
    this.codexDir = codexDir || path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions');
  }
  start() { this.stop(); this.scan(); this.timer = setInterval(() => this.scan(), 2500); }
  stop() { clearInterval(this.timer); this.timer = null; if (this.guests.length) { this.guests = []; this.emit({ type: 'guests', guests: [] }); } }
  files() {
    const out = [], ls = d => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
    for (const d of ls(this.claudeDir)) if (d.isDirectory()) for (const f of ls(path.join(this.claudeDir, d.name))) if (f.name.endsWith('.jsonl')) out.push(['claude', path.join(this.claudeDir, d.name, f.name), f.name.slice(0, -6)]);
    for (const back of [0, 1]) { const t = new Date(Date.now() - back * 864e5), d = path.join(this.codexDir, String(t.getFullYear()), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')); for (const f of ls(d)) if (/^rollout-.*\.jsonl$/.test(f.name)) out.push(['codex', path.join(d, f.name), (f.name.match(/[0-9a-f]{8}-[0-9a-f-]{27}/) || [f.name])[0]]); }
    return out;
  }
  scan() {
    const now = Date.now(), list = [], known = this.known();
    for (const [provider, file, id] of this.files()) {
      let st; try { st = fs.statSync(file); } catch { continue; }
      if (now - st.mtimeMs > ALIVE || known.has(id) || !SAFE_ID.test(id)) continue;
      if (st.mtimeMs <= (this.left(id) || 0) + 10e3) continue; // 해고·새 대화로 끊긴 세션. 그 뒤 바깥에서 다시 쓰면 보인다
      const m = this.memo.get(file) || {}; this.memo.set(file, m);
      if (m.mtime !== st.mtimeMs || m.size !== st.size) { try { m.info = (provider === 'claude' ? claude : codex)(file, st, m); } catch { m.info = null; } m.mtime = st.mtimeMs; m.size = st.size; }
      if (!m.info) continue;
      if (this.claim({ provider, sessionId: id, cwd: m.info.cwd || '', born: st.birthtimeMs || st.ctimeMs })) continue;
      const quiet = now - st.mtimeMs;
      list.push({ id: 'guest-' + id, sessionId: id, provider, cwd: m.info.cwd || '', folder: path.basename(m.info.cwd || '') || '터미널', text: short(m.info.text, 600), working: m.info.working && quiet < 5 * 60e3, tool: m.info.tool || '', at: st.mtimeMs });
    }
    list.sort((a, b) => b.at - a.at); list.splice(8);
    const sig = JSON.stringify(list.map(g => [g.id, g.working, g.tool, g.text])); if (sig !== this.sig) { this.sig = sig; this.guests = list; this.emit({ type: 'guests', guests: list }); }
  }
}
module.exports = { Watcher, working };
