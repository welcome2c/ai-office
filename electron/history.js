// 직원의 CLI 세션 기록에서 터미널로 나눈 대화를 읽어 업무 대화에 보여 준다. 기록 파일은 읽기만 하고, 어디로도 보내지 않는다.
const fs = require('fs'), os = require('os'), path = require('path');
const { short } = require('./providers');
const roots = () => ({ claude: path.join(process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'), 'projects'), codex: path.join(process.env.CODEX_HOME || path.join(os.homedir(), '.codex'), 'sessions') });
const KEEP = 200; // 업무 대화가 보관하는 메시지 수와 같다

async function find(provider, id, dirs = roots()) {
  const ls = async d => { try { return await fs.promises.readdir(d, { withFileTypes: true }); } catch { return []; } };
  const walk = async (d, depth, hit) => { for (const f of (await ls(d)).sort((a, b) => a.name < b.name ? 1 : -1)) { const p = path.join(d, f.name); if (f.isDirectory()) { const r = depth && await walk(p, depth - 1, hit); if (r) return r; } else if (hit(f.name)) return p; } return null; };
  if (provider === 'claude') return walk(dirs.claude, 1, n => n === id + '.jsonl');
  if (provider === 'codex') return walk(dirs.codex, 3, n => n.startsWith('rollout-') && n.endsWith(id + '.jsonl'));
  return null;
}

const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => /^(text|input_text|output_text)$/i.test(x.type) ? x.text : /image/i.test(x.type) ? '[이미지]' : '').filter(Boolean).join('\n') : '';
// 줄이 수 MB일 수 있어 필요한 줄만 해석한다. 본문 속 따옴표는 \"로 저장되므로 이 검사에 걸리지 않는다
const has = (b, ...k) => k.some(x => b.includes(x));
const readers = {
  claude(b) {
    if (!has(b, '"type":"assistant"', '"type":"user"', '"type":"queued_command"') || has(b, '"type":"tool_result"')) return [];
    const e = JSON.parse(b); if (e.isSidechain || e.isMeta || e.isCompactSummary) return [];
    const at = Date.parse(e.timestamp), a = e.attachment, me = (c, origin) => { const v = textOf(c).trim(); return (origin && origin.kind !== 'human') || !v || /^<[a-z-]+>|^\[Request interrupted/.test(v) ? [] : [{ me: v, at }]; };
    if (a?.type === 'queued_command') return a.commandMode === 'prompt' && !a.isMeta ? me(a.prompt, a.origin) : []; // 일하는 도중에 보낸 말
    if (e.type === 'user') return me(e.message?.content, e.origin);
    if (e.type !== 'assistant' || !Array.isArray(e.message?.content)) return [];
    return e.message.content.flatMap(c => c.type === 'text' && c.text.trim() ? [{ text: c.text, at }] : c.type === 'tool_use' ? [{ tool: c.name, v: short(c.input?.command || c.input?.file_path || c.input?.pattern || c.input?.query || c.input?.description), at }] : []);
  },
  codex(b, id) {
    if (!has(b, '"type":"UserMessage"', '"type":"AgentMessage"', '"type":"CommandExecution"', '"type":"FileChange"', '"type":"McpToolCall"', '"type":"user_message"', '"type":"agent_message"')) return [];
    const e = JSON.parse(b), p = e.payload || {}, i = p.item || {}, at = Date.parse(e.timestamp); if (e.type !== 'event_msg' || (p.thread_id && p.thread_id !== id)) return [];
    const kind = p.type === 'item_completed' ? i.type : p.type, v = p.type === 'item_completed' ? textOf(i.content) : String(p.message || '');
    if (kind === 'UserMessage' || kind === 'user_message') return v.trim() ? [{ me: v.trim(), at }] : [];
    if (kind === 'AgentMessage' || kind === 'agent_message') return v.trim() ? [{ text: v, at }] : [];
    if (kind === 'CommandExecution') return [{ tool: '명령 실행', v: short(Array.isArray(i.command) ? i.command.at(-1) : i.command), at }];
    if (kind === 'FileChange') return [{ tool: '파일 수정', v: '', at }];
    if (kind === 'McpToolCall') return [{ tool: i.tool || 'MCP', v: short(i.server), at }];
    return [];
  },
};

// pos부터 끝까지 읽어 대화 조각과 다음에 읽을 위치를 돌려준다. 아직 쓰는 중인 마지막 줄은 다음으로 미룬다
async function read(provider, id, file, pos, end) {
  let out = [], rest = [], next = pos; if (end <= pos) return { out, pos };
  for await (const chunk of fs.createReadStream(file, { start: pos, end: end - 1, highWaterMark: 1 << 20 })) {
    let from = 0, i;
    while ((i = chunk.indexOf(10, from)) >= 0) {
      const line = rest.length ? Buffer.concat([...rest, chunk.subarray(from, i)]) : chunk.subarray(from, i); rest = []; from = i + 1; next += line.length + 1;
      try { out.push(...readers[provider](line, id)); } catch { /* 깨진 줄은 건너뛴다 */ }
    }
    if (from < chunk.length) rest.push(chunk.subarray(from));
    if (out.length > 40000) out = out.slice(-20000);
  }
  return { out, pos: next };
}

// 조각을 업무 대화에 합친다. 앱에서 시킨 업무는 이미 대화에 있으므로 mine과 짝지어 건너뛴다
function merge(log, out, mine, skip) {
  const add = []; let cur = log.at(-1)?.src === 'term' && log.at(-1).role === 'ai' ? log.at(-1) : null, lastMe = null;
  for (const o of out) {
    if (o.me !== undefined) {
      if (lastMe && lastMe.me === o.me && o.at - lastMe.at < 2000) continue; lastMe = o;
      const k = mine.findIndex(m => o.at >= m.at - 2000 && (o.me === m.text || o.me.endsWith('\n---\n\n' + m.text))); skip = k >= 0; if (skip) mine.splice(k, 1); else add.push({ role: 'me', text: o.me, at: o.at, src: 'term' }); cur = null; continue;
    }
    if (skip) continue;
    if (!cur) add.push(cur = { role: 'ai', parts: [], at: o.at, src: 'term' }); cur.at = o.at;
    const l = cur.parts.at(-1);
    if (o.text !== undefined) { if (l?.v !== o.text) cur.parts.push({ t: 'text', v: o.text }); }
    else if (l?.n) { l.n++; l.name = `작업 ${l.n}번`; l.v = o.v || l.v; } else cur.parts.push({ t: 'tool', kind: 'run', name: o.tool, v: o.v, n: 1 }); // 이어진 도구 사용은 한 줄로 묶는다
  }
  return { log: [...log, ...add].sort((a, b) => a.at - b.at).slice(-KEEP), skip };
}
module.exports = { find, read, merge };
