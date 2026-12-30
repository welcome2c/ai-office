/* 사무실 엔진: 길찾기, 자리 배정, 쉬는 행동, 회의 장면을 맡는다. */
(() => {
  const S = window.Sprites, T = 16, COLS = 30, ROWS = 18;
  const CANCEL = Symbol('cancel');
  const pick = a => a[Math.random() * a.length | 0], rnd = (a, b) => a + Math.random() * (b - a);
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- 지도 ---------- */
  const solid = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, () => r < 3));
  const block = (c0, r0, c1, r1) => { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) solid[r][c] = true; };
  block(8, 3, 8, 6); block(0, 9, 8, 9);              // 회의실 유리벽 (7~8행이 문)
  block(1, 4, 6, 7);                                  // 회의 탁자와 의자
  block(11, 4, 18, 7); block(11, 11, 18, 14);         // 책상 두 섬과 의자
  block(2, 12, 6, 14);                                // 탁구대
  block(22, 3, 29, 3); block(23, 6, 27, 7);           // 탕비실
  block(23, 11, 27, 12); block(24, 14, 27, 14); block(28, 10, 29, 12); // 소파, 탁자, 오락기
  block(22, 14, 22, 14); block(28, 14, 28, 14);       // 빈백
  block(9, 16, 14, 16); block(22, 10, 22, 10); block(0, 10, 0, 10); block(29, 17, 29, 17);

  const at = (c, r, x, y, dir, more) => ({ c, r, x: x ?? c * T + 8, y: y ?? r * T + 13, dir: dir || 'down', ...more });
  const DESKS = [];
  for (const [seat, r0, r1] of [[0, 4, 3], [1, 7, 8]]) for (let i = 0; i < 4; i++) for (const oy of [0, 7])
    DESKS.push({ i: DESKS.length, col: i, isl: oy ? 1 : 0, side: seat, spot: at(11 + i * 2, r1 + oy, 176 + i * 32 + 16, (r0 + oy) * T + (seat ? 14 : 21), seat ? 'up' : 'down') });
  // 배정 순서: 앞섬 위아래를 먼저 채워 마주 보게 앉힌다
  DESKS.sort((a, b) => a.isl - b.isl || a.col - b.col || a.side - b.side);

  const MEET = [at(2, 3, 42, 82, 'down'), at(5, 8, 90, 122, 'up'), at(5, 3, 90, 82, 'down'), at(2, 8, 42, 122, 'up'), at(4, 3, 66, 82, 'down'), at(4, 8, 66, 122, 'up')];
  const DOOR = at(20, 3, 332, 58, 'down');
  const SPOTS = {
    coffee: [at(23, 4, 372, 76, 'up'), at(24, 4, 398, 76, 'up')],
    stool: [at(22, 7, 375, 119, 'right'), at(28, 7, 433, 119, 'left')],
    sofa: [at(23, 13, 384, 206, 'down'), at(25, 13, 405, 206, 'down'), at(26, 13, 426, 206, 'down')],
    bean: [at(22, 13, 360, 235, 'down'), at(28, 13, 460, 235, 'down')],
    window: [at(10, 3, 168, 60, 'up'), at(12, 3, 200, 60, 'up'), at(14, 3, 232, 60, 'up')],
    shelf: [at(17, 3, 284, 60, 'up'), at(18, 3, 302, 60, 'up')],
    arcade: [at(29, 13, 466, 213, 'up')],
    pingL: [at(1, 13, 17, 222, 'right')], pingR: [at(7, 13, 116, 222, 'left')],
    plant: [at(9, 4, 158, 74, 'left'), at(21, 11, 341, 184, 'right'), at(1, 11, 26, 184, 'left')],
    cooler: [at(29, 4, 473, 77, 'up')],
    stretch: [at(20, 9), at(9, 14), at(20, 15), at(17, 16), at(9, 10)],
  };
  const TALK = [[13, 9], [16, 9], [9, 12], [20, 6], [23, 9], [26, 9], [17, 16], [2, 16], [24, 16], [19, 9]];

  function route(c0, r0, c1, r1) {
    if (c0 === c1 && r0 === r1) return [];
    const key = (c, r) => r * COLS + c, prev = new Map([[key(c0, r0), null]]), q = [[c0, r0]];
    while (q.length) {
      const [c, r] = q.shift();
      if (c === c1 && r === r1) { const out = []; let k = key(c, r); while (k !== null) { out.unshift([k % COLS, k / COLS | 0]); k = prev.get(k); } return out.slice(1); }
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nc = c + dc, nr = r + dr, k = key(nc, nr); if (nc < 0 || nr < 3 || nc >= COLS || nr >= ROWS || prev.has(k)) continue; if (solid[nr][nc] && !(nc === c1 && nr === r1)) continue; prev.set(k, key(c, r)); q.push([nc, nr]); }
    }
    return [[c1, r1]];
  }

  /* ---------- 잡담 대본 (토큰을 쓰지 않는다) ---------- */
  const BANTER = [
    ['점심 뭐 먹지', '제육 아니면 돈까스', '어제도 제육이었는데', '그럼 돈까스네'],
    ['탕수육은 부먹이지', '찍먹이 맞아', '소스가 스며야 맛이 완성돼', '바삭함을 버리는 거잖아', '그냥 처먹자', '그게 정답이다'],
    ['탭이야 스페이스야', '스페이스 두 칸', '나는 네 칸', '우리 같은 저장소 쓰면 안 되겠다'],
    ['금요일에 배포해도 돼?', '해도 되지', '진짜?', '네가 주말에 출근한다면'],
    ['변수 이름 추천 좀', 'data 어때', '벌써 data2까지 있어', 'finalData2로 가자'],
    ['컨텍스트 꽉 찬 느낌 알아?', '회의 세 개 하고 나면 그래', '난 요약하고 다시 시작해', '부럽다 그 능력'],
    ['주석은 많이 달아야지', '코드가 설명해야 해', '네 코드 설명이 안 되던데', '그건 주석을 안 읽어서야'],
    ['이거 내 자리에선 됐는데', '그럼 네 자리를 배포하자', '컨테이너가 그렇게 나왔대', '역사는 반복되는구나'],
    ['프롬프트가 "잘 해줘"였어', '그래서 어떻게 했어', '잘 했지', '프로네'],
    ['버그야 기능이야?', '문서에 적혀 있으면 기능', '문서가 없는데', '그럼 아직 비밀 기능이야'],
    ['민초 먹을래?', '치약 맛이잖아', '치약이 민초 맛인 거야', '그 논리는 인정'],
    ['테스트 몇 개 짰어?', '하나', '통과했어?', '하나라서 통과율 백 퍼센트'],
    ['정규식으로 해결했어', '그럼 문제가 두 개가 됐네', '이미 세 개야'],
    ['사장님 온다', '키보드 소리 내', '우리 지금 할 일 없는데', '그러니까 더 크게'],
    ['다크 모드가 눈에 편해', '낮에는 라이트지', '우리 눈이 있긴 해?', '그림에는 있잖아'],
    ['오늘 커밋 메시지 뭐 썼어', '수정', '어제는?', '진짜 수정'],
    ['커피 몇 잔째야', '셀 수 있으면 아직 부족한 거야'],
    ['고양이가 키보드 밟았어', '그래서 빌드 깨졌어?', '아니 고쳐졌어', '채용하자'],
  ];
  const SOLO = { window: ['날씨 좋다', '저기 새로 생긴 카페 가봐야지', '구름 모양이 세미콜론이네'], nap: ['...정규식...', '...오 분만...'], arcade: ['한 판만 더', '최고 기록이다', '아 아깝다'], plant: ['많이 컸네', '물 줄 시간이다'], stretch: ['으아 허리야', '찌뿌둥하다'], cat: ['이리 와 봐', '너도 출근했구나'], coffee: ['진하게 한 잔'] };
  const NIGHT = ['야근 없는 회사 맞지?', '슬슬 졸리다'];

  class Office {
    constructor(canvas, overlay, opt = {}) {
      this.cv = canvas; this.g = canvas.getContext('2d'); this.ov = overlay; this.opt = opt;
      this.agents = new Map(); this.waiters = []; this.t = 0; this.last = 0; this.selected = null; this.hourMode = 'auto'; this.banter = true;
      this.bg = S.background(); this.busy = new Set(); this.doorOpen = 0; this.ball = null; this.meetIds = []; this.cat = { x: 150, y: 246, dir: 'right', pose: 'sleep', path: [], until: 14, c: 9, r: 15 };
      this.resize = this.resize.bind(this); new ResizeObserver(this.resize).observe(canvas.parentElement); this.resize();
      canvas.addEventListener('pointermove', e => { const a = this.hit(e); canvas.style.cursor = a ? 'pointer' : 'default'; this.hover = a?.id; });
      canvas.addEventListener('pointerleave', () => { this.hover = null; });
      canvas.addEventListener('click', e => { const a = this.hit(e); opt.onSelect?.(a ? a.id : null); });
      const loop = ts => { const dt = Math.min(.05, (ts - this.last) / 1000 || 0); this.last = ts; this.tick(dt); this.draw(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
      // 창이 가려져 있어도 업무 상태는 따라가도록 천천히 돌린다
      setInterval(async () => { if (document.hidden) for (let i = 0; i < 20; i++) { this.tick(.05); await null; await null; } }, 1000);
    }
    resize() { const w = this.cv.clientWidth || S.W, k = Math.max(1, Math.min(6, Math.ceil(w * (devicePixelRatio || 1) / S.W))); this.k = k; this.cv.width = S.W * k; this.cv.height = S.H * k; this.g.imageSmoothingEnabled = false; }
    hour() { if (this.hourMode === 'day') return 13; if (this.hourMode === 'night') return 22; const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
    hit(e) { const b = this.cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * S.W, y = (e.clientY - b.top) / b.height * S.H; return [...this.agents.values()].filter(a => a.show && Math.abs(a.x - x) < 10 && y < a.y + 5 && y > a.y - 27).sort((a, b) => b.y - a.y)[0]; }

    /* 직원 목록을 맞춘다: 새 직원은 문으로 들어오고 퇴사자는 걸어 나간다 */
    setEmployees(list, instant) {
      const ids = new Set(list.map(e => e.id));
      for (const a of this.agents.values()) if (!ids.has(a.id) && a.status !== 'leave') this.leave(a);
      for (const e of list) {
        let a = this.agents.get(e.id);
        if (a) { a.name = e.name; a.tag.querySelector('b').textContent = e.name; if (a.color !== e.color) { a.color = e.color; a.look = S.lookFor(e.id, e.color); } if (a.status === 'leave') { a.status = 'idle'; a.tok = null; } continue; }
        a = { id: e.id, name: e.name, color: e.color, guest: e.guest, look: S.lookFor(e.id, e.color), ...DOOR, x: DOOR.x, y: DOOR.y - 6, path: [], pose: 'stand', status: 'idle', show: false, seed: S.hash(e.id), nextAct: 0 };
        a.desk = this.freeDesk();
        a.tag = document.createElement('div'); a.tag.className = 'tag'; a.tag.append(document.createElement('b')); a.tag.firstChild.textContent = e.name; if (e.guest) a.tag.classList.add('guest');
        a.bub = document.createElement('div'); a.bub.className = 'bub'; a.bub.hidden = true;
        this.ov.append(a.tag, a.bub); this.agents.set(e.id, a);
        if (instant && a.desk) { Object.assign(a, a.desk.spot, { show: true, pose: 'sit' }); a.nextAct = this.t + rnd(.5, 9); } else this.enter(a, list.indexOf(e));
      }
    }
    freeDesk() { const used = new Set([...this.agents.values()].map(a => a.desk?.i)); return DESKS.find(d => !used.has(d.i)) || null; }

    /* ---------- 스크립트 도우미 ---------- */
    until(cond, ok) { return new Promise((res, rej) => this.waiters.push({ cond, ok, res, rej })); }
    script(agents, fn) {
      const tok = {}, ok = () => agents.every(a => a.tok === tok);
      for (const a of agents) { this.release(a); a.tok = tok; a.acting = true; a.icon = null; }
      const h = {
        wait: s => { const end = this.t + s; return this.until(() => this.t >= end, ok); },
        go: (a, spot, run) => { this.walk(a, spot, run); return this.until(() => !a.path.length && !a.final, ok); },
        say: (a, txt, s) => this.say(a.id, txt, s ?? Math.min(4.2, 1.5 + txt.length * .075)),
        hold: (a, key) => { this.busy.add(key); (a.keys ||= []).push(key); },
      };
      fn(h).catch(e => { if (e !== CANCEL) console.error(e); }).finally(() => { for (const a of agents) if (a.tok === tok) { this.release(a); a.tok = null; a.acting = false; a.nextAct = this.t + rnd(1, 5); if (!this.seated(a)) a.pose = 'stand'; } });
    }
    release(a) { for (const k of a.keys || []) this.busy.delete(k); a.keys = []; if (a.ball) { this.ball = null; a.ball = false; } }
    seated(a) { return a.pose === 'sit' || a.pose === 'type'; }
    walk(a, spot, run) { a.path = route(a.c, a.r, spot.c, spot.r).map(([c, r]) => ({ x: c * T + 8, y: r * T + 13, c, r })); a.final = spot; a.run = run; a.pose = 'walk'; if (still.matches) { a.path = []; Object.assign(a, { x: spot.x, y: spot.y, c: spot.c, r: spot.r, dir: spot.dir, final: null, pose: 'stand' }); } }
    take(kind) { const i = SPOTS[kind].findIndex((_, i) => !this.busy.has(kind + i)); return i < 0 ? null : { spot: SPOTS[kind][i], key: kind + i }; }

    say(id, text, secs = 3.5) {
      const a = this.agents.get(id); if (!a) return;
      if (!text) { a.bub.hidden = true; a.bubEnd = 0; return; }
      a.bub.textContent = text; a.bub.hidden = false; a.bubEnd = this.t + secs; a.bub.classList.toggle('long', text.length > 22);
    }

    /* ---------- 장면 ---------- */
    enter(a, i = 0) { this.script([a], async h => { await h.wait(.2 + (i % 8) * .7); this.doorOpen = this.t + .9; a.show = true; await h.go(a, at(20, 4)); if (Math.random() < .5) h.say(a, pick(['안녕하세요!', '출근했습니다', '잘 부탁드려요']), 2.2); if (a.desk) { await h.go(a, a.desk.spot); a.pose = 'sit'; await h.wait(rnd(2, 5)); } }); }
    leave(a) { a.status = 'leave'; this.script([a], async h => { a.show = true; h.say(a, a.guest ? '먼저 들어갑니다' : '그동안 감사했습니다', 2.6); await h.wait(.8); await h.go(a, DOOR); this.doorOpen = this.t + .8; await h.wait(.35); a.tag.remove(); a.bub.remove(); this.agents.delete(a.id); if (this.selected === a.id) this.selected = null; }); }

    setStatus(id, status, detail) {
      const a = this.agents.get(id); if (!a || a.status === 'leave') return;
      const was = a.status; a.status = status; a.detail = detail;
      if (status === 'working' && was !== 'working') this.script([a], async h => {
        a.show = true; if (a.desk) await h.go(a, a.desk.spot, true); a.pose = 'type'; a.icon = a.detail || 'think';
        await this.until(() => a.status !== 'working', () => a.tok && a.status === 'working');
      });
      if (status === 'working') { if (a.pose === 'type') a.icon = detail || 'think'; }
      if (status === 'done' || status === 'error') this.script([a], async h => {
        a.show = true; if (a.desk) await h.go(a, a.desk.spot, true);
        a.pose = status === 'done' ? 'up' : 'sit'; a.icon = status === 'done' ? 'ok' : 'err'; await h.wait(status === 'done' ? 2.4 : 6); a.pose = 'sit'; await h.wait(4); a.icon = null; a.status = 'idle';
      });
      if (status === 'idle' && was === 'working') { a.tok = null; a.acting = false; a.icon = null; a.pose = 'sit'; a.nextAct = this.t + rnd(3, 8); }
    }
    setIcon(id, kind) { const a = this.agents.get(id); if (a && a.status === 'working') { a.detail = kind; if (a.pose === 'type') a.icon = kind; } }

    startMeeting(ids) { this.meetIds = ids.slice(0, MEET.length); this.meetIds.forEach((id, i) => { const a = this.agents.get(id); if (!a) return; a.status = 'meeting'; this.script([a], async h => { a.show = true; await h.go(a, MEET[i], true); a.pose = 'sit'; await this.until(() => a.status !== 'meeting', () => a.status === 'meeting'); }); }); }
    speaking(id, on) { for (const m of this.meetIds) { const a = this.agents.get(m); if (a && a.status === 'meeting' && !a.path.length && !a.final) { a.pose = on && m === id ? 'talk-sit' : 'sit'; a.icon = on === 'think' && m === id ? 'think' : null; if (on === 'think' && m === id) a.pose = 'sit'; } } }
    endMeeting() { for (const id of this.meetIds) { const a = this.agents.get(id); if (a && a.status === 'meeting') { a.status = 'idle'; a.tok = null; a.acting = false; a.icon = null; a.pose = 'sit'; a.nextAct = this.t + rnd(.5, 2.5); } } this.meetIds = []; }

    /* ---------- 쉬는 행동 ---------- */
    idle(a) {
      const free = [...this.agents.values()].filter(o => o !== a && o.status === 'idle' && !o.acting && o.show && this.t >= o.nextAct - 3);
      const night = this.hour() < 6 || this.hour() > 21;
      const opts = [['coffee', 3], ['sofa', 2.4], ['window', 1.4], ['shelf', 1.5], ['arcade', 1.6], ['plant', 1], ['stretch', 1], ['desk', 1.6], ['cat', 1], ['nap', night ? 3 : 1.1]];
      if (free.length) { opts.push(['ping', 2.6]); if (this.banter) opts.push(['talk', 6]); }
      let n = Math.random() * opts.reduce((s, o) => s + o[1], 0), kind = 'desk'; for (const [k, w] of opts) if ((n -= w) <= 0) { kind = k; break; }
      const solo = (k, p = .35) => this.banter && Math.random() < p ? pick(night && Math.random() < .3 ? NIGHT : SOLO[k]) : null;
      const use = (kind, fn) => { const s = this.take(kind); if (!s) { a.nextAct = this.t + 1; return; } this.script([a], async h => { h.hold(a, s.key); await h.go(a, s.spot); a.pose = 'stand'; await fn(h, s.spot); }); };
      if (kind === 'talk') { this.chat(a, pick(free)); return; }
      if (kind === 'ping') { const b = pick(free); if (this.busy.has('ping')) { a.nextAct = this.t + 1; return; } this.pingpong(a, b); return; }
      if (kind === 'coffee') use('coffee', async h => { const s = solo('coffee', .3); if (s) h.say(a, s); await h.wait(3); this.release(a); const seat = this.take('stool'); if (seat && Math.random() < .7) { h.hold(a, seat.key); await h.go(a, seat.spot); a.pose = 'sitcup'; await h.wait(rnd(7, 13)); } else { await h.go(a, at(...pick([[21, 5], [22, 5], [25, 4], [27, 5], [24, 8], [27, 9]]))); a.dir = pick(['down', 'left', 'right']); a.pose = 'cup'; await h.wait(rnd(5, 9)); } });
      else if (kind === 'sofa') use(Math.random() < .6 ? 'sofa' : 'bean', async h => { a.pose = pick(['phone', 'read', 'sitcup']); a.sitOn = true; await h.wait(rnd(9, 17)); });
      else if (kind === 'nap') use('sofa', async h => { a.pose = 'sleep'; const s = solo('nap', .5); await h.wait(5); if (s) h.say(a, s); await h.wait(rnd(9, 18)); a.pose = 'up'; await h.wait(1); });
      else if (kind === 'window') use('window', async h => { const s = solo('window'); await h.wait(1.5); if (s) h.say(a, s); await h.wait(rnd(5, 9)); });
      else if (kind === 'shelf') use('shelf', async h => { await h.wait(2.6); a.dir = 'down'; a.pose = 'read'; await h.wait(rnd(6, 11)); });
      else if (kind === 'arcade') use('arcade', async h => { a.pose = 'type'; const s = solo('arcade', .6); await h.wait(4); if (s) h.say(a, s); await h.wait(rnd(6, 10)); });
      else if (kind === 'plant') use('plant', async h => { a.pose = 'water'; const s = solo('plant', .4); if (s) h.say(a, s); await h.wait(4); });
      else if (kind === 'stretch') use('stretch', async h => { a.dir = 'down'; a.pose = 'up'; const s = solo('stretch', .5); if (s) h.say(a, s); await h.wait(3); });
      else if (kind === 'cat') this.script([a], async h => { const k = this.cat; k.until = Math.max(k.until, this.t + 12); k.path = []; k.pose = k.pose === 'walk' ? 'sit' : k.pose; const side = k.c > 1 && !solid[k.r][k.c - 1] ? -1 : 1; await h.go(a, at(k.c + side, k.r, k.x + side * 15, k.y, side < 0 ? 'right' : 'left')); const s = solo('cat', .6); if (s) h.say(a, s); a.pose = 'talk'; k.heart = this.t + 3; await h.wait(3.2); });
      else this.script([a], async h => { if (a.desk) await h.go(a, a.desk.spot); a.pose = 'sit'; await h.wait(rnd(5, 10)); });
    }
    chat(a, b, lines) {
      const i = TALK.findIndex((_, i) => !this.busy.has('talk' + i)); const [c, r] = TALK[(i + (Math.random() * 6 | 0)) % TALK.length], key = 'talk' + TALK.findIndex(t => t[0] === c && t[1] === r);
      if (this.busy.has(key)) { a.nextAct = this.t + 1; return; }
      lines ||= pick(BANTER);
      this.script([a, b], async h => {
        h.hold(a, key); this.walk(a, at(c, r, c * T + 4, r * T + 11, 'right')); this.walk(b, at(c + 1, r, c * T + 28, r * T + 11, 'left'));
        await this.until(() => !a.path.length && !a.final && !b.path.length && !b.final, () => a.tok && a.tok === b.tok);
        for (const [k, line] of lines.entries()) { const [me, you] = k % 2 ? [b, a] : [a, b]; me.pose = 'talk'; you.pose = 'stand'; const d = Math.min(3.6, 1.5 + line.length * .07); h.say(me, line, d + .1); await h.wait(d); me.pose = 'stand'; await h.wait(.25); }
        await h.wait(.6);
      });
    }
    pingpong(a, b) {
      this.script([a, b], async h => {
        h.hold(a, 'ping'); this.walk(a, SPOTS.pingL[0]); this.walk(b, SPOTS.pingR[0]);
        await this.until(() => !a.path.length && !a.final && !b.path.length && !b.final, () => a.tok && a.tok === b.tok);
        a.pose = b.pose = 'swing'; a.ball = true; this.ball = { t0: this.t, a, b }; const n = rnd(12, 20), s = [0, 0];
        for (let t = 0; t < n; t += 4) { await h.wait(4); if (this.banter && Math.random() < .55) { const w = Math.random() < .5 ? 0 : 1; s[w]++; h.say([a, b][w], pick(['나이스!', `${s[w]}점`, '받아봐', '스매시!']), 1.5); } }
        this.ball = null; a.pose = b.pose = 'stand'; const w = s[0] === s[1] ? null : s[0] > s[1] ? a : b; if (w && this.banter) { h.say(w, '이겼다!', 1.8); w.pose = 'up'; w.dir = 'down'; } await h.wait(1.8);
      });
    }

    /* ---------- 매 프레임 ---------- */
    tick(dt) {
      this.t += dt;
      for (const a of this.agents.values()) {
        if (a.path.length || a.final) {
          const n = a.path[0] || a.final, sp = (a.run ? 92 : 46) * dt, dx = n.x - a.x, dy = n.y - a.y, d = Math.hypot(dx, dy);
          if (d > .5) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          if (d <= sp) { a.x = n.x; a.y = n.y; a.c = n.c; a.r = n.r; if (a.path.length) a.path.shift(); else { a.dir = a.final.dir; a.final = null; a.pose = 'stand'; } } else { a.x += dx / d * sp; a.y += dy / d * sp; }
        } else if (a.status === 'idle' && !a.acting && a.show && this.t >= a.nextAct) this.idle(a);
        if (a.bubEnd && this.t > a.bubEnd) { a.bub.hidden = true; a.bubEnd = 0; }
      }
      const run = this.waiters; this.waiters = [];
      for (const w of run) { if (!w.ok()) w.rej(CANCEL); else if (w.cond()) w.res(); else this.waiters.push(w); }
      const k = this.cat;
      if (k.path.length) { const n = k.path[0], dx = n.x - k.x, dy = n.y - k.y, d = Math.hypot(dx, dy), sp = 34 * dt; if (Math.abs(dx) > .5) k.dir = dx > 0 ? 'right' : 'left'; if (d <= sp) { k.x = n.x; k.y = n.y; k.c = n.c; k.r = n.r; k.path.shift(); if (!k.path.length) { k.pose = Math.random() < .5 ? 'sleep' : 'sit'; k.until = this.t + rnd(9, 26); } } else { k.x += dx / d * sp; k.y += dy / d * sp; } }
      else if (this.t > k.until && !still.matches) { let c, r; do { c = Math.random() * COLS | 0; r = 3 + Math.random() * 15 | 0; } while (solid[r][c]); k.path = route(k.c, k.r, c, r).map(([c, r]) => ({ x: c * T + 8, y: r * T + 12, c, r })); k.pose = 'walk'; }
    }

    draw() {
      const g = this.g, now = this.t * 1000, r = S.px(g), hour = this.hour();
      g.setTransform(this.k, 0, 0, this.k, 0, 0); g.drawImage(this.bg, 0, 0); S.sky(g, hour, now);
      // 벽시계
      const d = new Date(), ang = (v, n) => v / n * Math.PI * 2 - Math.PI / 2; g.strokeStyle = S.INK; g.lineWidth = 1; for (const [v, n, l] of [[d.getHours() % 12 + d.getMinutes() / 60, 12, 3.4], [d.getMinutes(), 60, 5.4]]) { g.beginPath(); g.moveTo(435.5, 13.5); g.lineTo(435.5 + Math.cos(ang(v, n)) * l, 13.5 + Math.sin(ang(v, n)) * l); g.stroke(); }
      if (this.doorOpen > this.t) { r(321, 6, 22, 42, '#2a3a44'); r(321, 6, 5, 42, '#3d7f7a'); r(326, 6, 1, 42, '#2c5d59'); }
      const L = []; const add = (y, f) => L.push([y, f]);
      const byDesk = new Map(); for (const a of this.agents.values()) if (a.desk) byDesk.set(a.desk.i, a);
      const atDesk = a => a && a.show && !a.path.length && !a.final && a.desk && a.x === a.desk.spot.x && a.y === a.desk.spot.y;
      add(64, () => { S.counter(g, now); S.fridge(g); S.cooler(g); });
      for (const k of DESKS) {
        const a = byDesk.get(k.i), on = a && a.status === 'working' && atDesk(a), x = 176 + k.col * 32, y = k.isl ? 192 : 80, tint = a ? a.color : '#8fa1b5';
        if (!k.side) add(y - 6, () => S.chairFront(g, k.spot.x, k.spot.y - 1, '#4d5668'));
        if (!k.side) add(y + 34, () => S.desk(g, x, y));
        add(y + 34.1, () => { if (!k.side) { S.monitorBack(g, x, y - 2, on, tint); S.deskStuff(g, x, y, k.i); } else { S.monitorFront(g, x, y + 13, on, tint, now, k.i); S.deskStuff(g, x, y + 15, k.i + 2); if (a) { r(x + 4, y + 31, 24, 3, tint); } } if (!k.side && a) r(x + 13, y + 9, 6, 2, tint); });
        if (k.side) { const sat = atDesk(a) && (a.pose === 'type' || a.pose === 'sit'); add(k.spot.y + 2, () => sat ? S.chairFront(g, k.spot.x, k.spot.y + 1, '#4d5668') : S.chairFront(g, k.spot.x, k.spot.y + 1, '#5c6679')); }
      }
      add(110, () => S.meetingTable(g));
      for (const [i, m] of MEET.entries()) add(m.dir === 'down' ? m.y - 3 : m.y + 2, () => S.chairFront(g, m.x, m.y + (m.dir === 'up' ? 1 : -1), '#2f6f72'));
      add(113, () => S.glassV(g, 48, 112)); add(160, () => S.glassH(g));
      add(232, () => S.pingpong(g)); add(125, () => S.roundTable(g)); add(117, () => { S.stool(g, 375, 119); S.stool(g, 433, 119); });
      add(204, () => S.sofa(g)); add(246, () => S.lowTable(g)); add(234, () => { S.bean(g, 360, 236, '#e07a4d'); S.bean(g, 460, 236, '#7a5bb0'); });
      add(200, () => S.arcade(g, this.busy.has('arcade0'), now)); add(281, () => { S.printer(g); S.cabinets(g); });
      add(63, () => S.plant(g, 145, 62)); add(173, () => { S.plant(g, 358, 173, true); S.plant(g, 9, 173, true); }); add(286, () => S.plant(g, 471, 285, true));
      for (const a of this.agents.values()) if (a.show) add(a.y + 1, () => {
        const moving = a.path.length || a.final, f = moving ? (now / (a.run ? 75 : 130) | 0) % 4 : a.pose === 'type' ? (now / 130 + a.seed | 0) % 2 : a.pose === 'stand' || a.pose === 'sit' || a.pose === 'cup' || a.pose === 'phone' || a.pose === 'read' ? ((now + a.seed % 4000) % 3700 < 130 ? 9 : 0) : (now / (a.pose === 'sleep' ? 900 : a.pose === 'swing' ? 380 : 210) + (a.dir === 'left' ? 1 : 0) | 0) % 2;
        const x = Math.round(a.x), y = Math.round(a.y);
        S.shadow(g, x, y); if (this.selected === a.id) { g.fillStyle = '#ffe07a'; g.fillRect(x - 9, y - 1, 18, 3); g.fillRect(x - 7, y - 3, 14, 7); }
        g.drawImage(S.sprite(a.look, a.dir, moving ? 'walk' : a.pose, f), x - S.FX, y - S.FY);
        if (a.pose === 'sleep') for (let i = 0; i < 2; i++) { const p = (now / 1500 + i * .5) % 1, zx = x + 8 + p * 7 | 0, zy = y - 24 - p * 12 | 0; g.globalAlpha = 1 - p; r(zx, zy, 4, 1, '#2447c9'); r(zx + 2, zy + 1, 1, 1, '#2447c9'); r(zx + 1, zy + 2, 1, 1, '#2447c9'); r(zx, zy + 3, 4, 1, '#2447c9'); g.globalAlpha = 1; }
      });
      const k = this.cat; add(k.y, () => { S.shadow(g, k.x | 0, k.y | 0, 12); S.cat(g, k.x | 0, k.y | 0, k.dir, k.pose, now / (k.pose === 'walk' ? 140 : 600) | 0); if (k.heart > this.t) { const p = (k.heart - this.t) / 3, hx = k.x | 0, hy = k.y - 20 - (1 - p) * 8 | 0; r(hx - 2, hy, 2, 2, '#c8322b'); r(hx + 1, hy, 2, 2, '#c8322b'); r(hx - 2, hy + 1, 5, 2, '#c8322b'); r(hx - 1, hy + 3, 3, 1, '#c8322b'); r(hx, hy + 4, 1, 1, '#c8322b'); } });
      L.sort((a, b) => a[0] - b[0]); for (const [, f] of L) f();
      if (this.ball) { const p = (this.t - this.ball.t0) / .76 % 2, u = p < 1 ? p : 2 - p, x = 24 + u * 85, y = 204 - Math.abs(Math.sin((p % 1) * Math.PI * 1.5)) * 13; r(x | 0, y | 0, 3, 3, '#fff'); r(x | 0, 211, 2, 1, 'rgba(0,0,0,.3)'); }

      // 시간대 조명
      const dark = hour < 5.5 || hour > 20 ? 1 : hour > 17.5 ? (hour - 17.5) / 2.5 : hour < 7.5 ? (7.5 - hour) / 2 : 0;
      if (dark > 0) {
        g.globalCompositeOperation = 'multiply'; const m = (a, b) => Math.round(a + (b - a) * dark); g.fillStyle = `rgb(${m(255, 150)},${m(250, 152)},${m(240, 205)})`; g.fillRect(0, 0, S.W, S.H);
        g.globalCompositeOperation = 'lighter'; const glow = (x, y, rad, c, al) => { const q = g.createRadialGradient(x, y, 1, x, y, rad); q.addColorStop(0, c + Math.round(al * dark * 255).toString(16).padStart(2, '0')); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
        glow(404, 96, 74, '#ffb45e', .34); glow(405, 212, 70, '#ff9d55', .28); glow(66, 90, 74, '#bfe8e0', .2); glow(64, 212, 60, '#ffc27a', .18); glow(466, 176, 30, '#ff7ad0', .22);
        for (const a of this.agents.values()) if (a.status === 'working' && atDesk(a)) glow(a.x, a.y + (a.desk.side ? -22 : 0), 26, '#8fc4ff', .24);
        g.globalCompositeOperation = 'source-over';
      }
      for (const a of this.agents.values()) if (a.show && a.icon && a.bub.hidden) S.icon(g, a.x + (a.desk?.side && atDesk(a) ? 17 : 0), a.y - (a.desk?.side && atDesk(a) ? 16 : 28), a.icon, now);
      this.place();
    }
    place() { // 이름표와 말풍선은 또렷하게 읽히도록 글자(DOM)로 얹는다
      const w = this.ov.clientWidth, k = w / S.W; this.ov.classList.toggle('tiny', k < 1.5);
      for (const a of this.agents.values()) {
        const top = a.desk && a.x === a.desk.spot.x && a.y === a.desk.spot.y && !a.desk.side && !a.path.length;
        a.tag.style.display = a.show ? '' : 'none'; a.tag.style.transform = `translate(${a.x * k}px,${(top ? a.y - 28 : a.y + 5) * k}px) translate(-50%,${top ? '-100%' : '0'})`;
        a.tag.style.visibility = top && (a.icon || !a.bub.hidden) ? 'hidden' : ''; a.tag.classList.toggle('sel', this.selected === a.id); a.tag.style.zIndex = a.y | 0;
        if (!a.bub.hidden) { const bw = a.bub.offsetWidth / 2, x = Math.max(bw + 4, Math.min(w - bw - 4, a.x * k)); a.bub.style.setProperty('--tail', `${a.x * k - x}px`); const y = Math.max(a.bub.offsetHeight + 8, (a.y - 29) * k); a.bub.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`; a.bub.style.zIndex = 400 + (a.y | 0); }
      }
    }
  }
  window.Office = Office;
  Office.portrait = (id, color, canvas) => { canvas.width = 18; canvas.height = 18; const g = canvas.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(S.sprite(S.lookFor(id, color), 'down', 'stand', 0), 3, 1, 18, 18, 0, 0, 18, 18); };
})();
