// 실행 파일 찾기와 안전한 프로세스 실행 (macOS·Windows·Linux 공통)
const { spawn, execFile } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const WIN = process.platform === 'win32';
let env = { ...process.env }, ready = null;

// Finder에서 켠 앱은 PATH가 짧다. 로그인 셸에게 진짜 PATH를 물어본다.
function init() {
  return ready ||= new Promise(done => {
    const home = os.homedir();
    const extra = WIN
      ? [path.join(home, '.local', 'bin'), path.join(process.env.APPDATA || home, 'npm'), path.join(process.env.LOCALAPPDATA || home, 'agy', 'bin'), path.join(process.env.LOCALAPPDATA || home, 'Programs', 'agy')]
      : [path.join(home, '.local/bin'), '/opt/homebrew/bin', '/usr/local/bin', path.join(home, '.npm-global/bin'), path.join(home, '.bun/bin'), path.join(home, '.volta/bin')];
    const finish = shellPath => {
      const key = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH';
      const list = [...(shellPath || env[key] || '').split(path.delimiter), ...(env[key] || '').split(path.delimiter), ...extra].filter(Boolean);
      env[key] = [...new Set(list)].join(path.delimiter);
      done(env);
    };
    if (WIN) return finish('');
    execFile(process.env.SHELL || '/bin/zsh', ['-ilc', 'printf "__P__%s__P__" "$PATH"'], { timeout: 6000 }, (_, out = '') => finish((String(out).match(/__P__(.*?)__P__/) || [])[1]));
  });
}
function which(bin) {
  if (path.isAbsolute(bin)) return fs.existsSync(bin) ? bin : null;
  const key = Object.keys(env).find(k => k.toUpperCase() === 'PATH') || 'PATH';
  const exts = WIN ? ['.exe', '.cmd', '.bat', '.com'] : [''];
  for (const d of (env[key] || '').split(path.delimiter)) for (const x of exts) {
    const p = path.join(d, bin + x);
    try { if (fs.statSync(p).isFile()) { if (!WIN) fs.accessSync(p, fs.constants.X_OK); return p; } } catch { /* 다음 경로 */ }
  }
  return null;
}
// npm으로 깐 CLI는 Windows에서 .cmd 파일이라 cmd.exe를 거쳐야 한다.
// 사용자가 쓴 글은 절대 인자로 넘기지 않고 stdin으로만 보낸다.
function command(file, args) {
  if (!WIN || !/\.(cmd|bat)$/i.test(file)) return { file, args, opt: {} };
  const q = s => '"' + String(s).replace(/"/g, '""').replace(/%/g, '%%') + '"';
  return { file: process.env.ComSpec || 'cmd.exe', args: ['/d', '/s', '/c', '"' + [file, ...args].map(q).join(' ') + '"'], opt: { windowsVerbatimArguments: true } };
}
function run(file, args, { cwd, extraEnv } = {}) {
  const c = command(file, args);
  return spawn(c.file, c.args, { cwd, env: { ...env, ...extraEnv }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, detached: !WIN, ...c.opt });
}
function capture(file, args, ms = 15000) {
  return new Promise(res => {
    let out = '', p; try { p = run(file, args, { cwd: os.homedir() }); } catch (e) { return res({ code: -1, out: e.message }); }
    const t = setTimeout(() => kill(p), ms);
    p.stdin.on('error', () => {}); p.stdin.end();
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
    p.on('error', e => { clearTimeout(t); res({ code: -1, out: e.message }); });
    p.on('close', code => { clearTimeout(t); res({ code, out }); });
  });
}
function kill(p) { // 자식이 띄운 프로세스까지 함께 정리
  if (!p || p.exitCode !== null || !p.pid) return;
  if (WIN) { spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => {}); return; }
  const sig = s => { try { process.kill(-p.pid, s); } catch { try { p.kill(s); } catch { /* 이미 끝남 */ } } };
  sig('SIGINT'); setTimeout(() => { if (p.exitCode === null) sig('SIGTERM'); }, 1500).unref(); setTimeout(() => { if (p.exitCode === null) sig('SIGKILL'); }, 5000).unref();
}
module.exports = { init, which, run, capture, kill, command, getEnv: () => env, WIN };
