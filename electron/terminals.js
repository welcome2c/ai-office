// 앱 안에서 여는 진짜 터미널. node-pty가 없으면 기본 터미널 앱을 대신 연다.
const os = require('os'), fs = require('fs'), path = require('path');
const { providers } = require('./providers'); const shell = require('./shell');
let pty = null; try { pty = require('node-pty'); } catch { /* 내장 터미널 없이 동작 */ }
// node-pty 1.1.0의 macOS 배포본은 도우미 파일에 실행 권한이 빠져 있어 직접 붙여 준다
if (pty && process.platform === 'darwin') try { const d = path.join(path.dirname(require.resolve('node-pty/package.json')).replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep), 'prebuilds', `darwin-${process.arch}`, 'spawn-helper'); fs.chmodSync(d, 0o755); } catch { /* 직접 빌드한 경우 */ }

class Terminals {
  constructor(emit) { this.emit = emit; this.map = new Map(); }
  has(key) { return this.map.has(key); }
  get available() { return !!pty; }
  // spec: {key, provider, action:'chat'|'login'|'shell', sessionId, cwd, cols, rows, shellPath}
  async open(s) {
    await shell.init(); if (this.map.has(s.key)) return { ok: true, replay: this.map.get(s.key).tail };
    if (!pty) return { ok: false, error: '내장 터미널 모듈을 불러오지 못했어요. npm install을 다시 실행해 주세요.' };
    const def = shell.WIN ? 'powershell.exe' : (process.env.SHELL || '/bin/zsh');
    let file = s.shellPath || def, args = shell.WIN ? [] : ['-l'];
    if (s.provider) {
      const p = providers[s.provider], bin = shell.which(p.bin); if (!bin) return { ok: false, error: `${p.cli}가 설치되어 있지 않아요` };
      const c = shell.command(bin, s.action === 'login' ? p.login : p.interactive({ sessionId: s.sessionId })); file = c.file; args = c.opt.windowsVerbatimArguments ? c.args.join(' ') : c.args;
    }
    const cwd = s.cwd && fs.existsSync(s.cwd) ? s.cwd : os.homedir();
    try {
      const t = pty.spawn(file, args, { name: 'xterm-256color', cols: s.cols || 80, rows: s.rows || 24, cwd, env: { ...shell.getEnv(), TERM: 'xterm-256color', COLORTERM: 'truecolor' } });
      const o = { t, tail: '', at: Date.now() }; this.map.set(s.key, o);
      t.onData(d => { o.tail = (o.tail + d).slice(-60000); this.emit({ type: 'term', key: s.key, data: d }); });
      t.onExit(({ exitCode }) => { this.map.delete(s.key); this.emit({ type: 'term-exit', key: s.key, code: exitCode }); });
      this.emit({ type: 'term-open', key: s.key }); return { ok: true };
    } catch (e) { return { ok: false, error: e.message }; }
  }
  write(key, d) { this.map.get(key)?.t.write(d); }
  resize(key, c, r) { try { this.map.get(key)?.t.resize(Math.max(20, c | 0), Math.max(5, r | 0)); } catch { /* 닫히는 중 */ } }
  close(key) { const o = this.map.get(key); if (o) { try { o.t.kill(); } catch { /* 이미 끝남 */ } } }
  closeAll() { for (const k of this.map.keys()) this.close(k); }
}
module.exports = { Terminals };
