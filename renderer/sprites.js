/* 픽셀 그림 모음: 캐릭터와 사무실 가구를 코드로 그린다. 이미지 파일은 쓰지 않는다. */
(() => {
  const SKIN = ['#f6cfa8', '#eebb90', '#d99c6c', '#b57a4d', '#8a5a3a'];
  const HAIR = ['#2b2430', '#4a3226', '#7a4a2b', '#b5763a', '#5b5f73', '#8c3b3b', '#2f3f63'];
  const INK = '#2a2233';

  // 직원마다 고정된 생김새: id 문자열에서 뽑아낸다
  function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function lookFor(id, color) {
    const h = hash(id);
    return {
      key: id + color, color,
      skin: SKIN[h % 5 > 3 ? 3 : h % 4], hair: HAIR[(h >>> 3) % HAIR.length], style: (h >>> 7) % 7,
      acc: ['', 'glasses', '', 'phones', '', 'glasses', ''][(h >>> 11) % 7], pants: ['#3a4260', '#4b4a55', '#5a4636', '#2f4a52'][(h >>> 15) % 4],
    };
  }
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
    return '#' + [n >> 16, n >> 8 & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
  }

  const cache = new Map();
  const SW = 24, SH = 32, FX = 12, FY = 29; // 스프라이트 크기와 발 기준점

  function sprite(look, dir, pose, f) {
    const key = look.key + dir + pose + f;
    let c = cache.get(key);
    if (c) return c;
    const raw = document.createElement('canvas'); raw.width = SW; raw.height = SH;
    paint(raw.getContext('2d'), look, dir === 'left' ? 'right' : dir, pose, f);
    c = document.createElement('canvas'); c.width = SW; c.height = SH;
    const g = c.getContext('2d');
    if (dir === 'left') { g.translate(SW, 0); g.scale(-1, 1); }
    // 외곽선: 실루엣을 네 방향으로 밀어 어두운 색으로 깐다
    const sil = document.createElement('canvas'); sil.width = SW; sil.height = SH;
    const s = sil.getContext('2d'); s.drawImage(raw, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = INK; s.fillRect(0, 0, SW, SH);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.drawImage(sil, x, y);
    g.drawImage(raw, 0, 0);
    if (cache.size > 1500) cache.clear();
    cache.set(key, c);
    return c;
  }

  function paint(g, L, dir, pose, f) {
    const r = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const shirt = L.color, shirtD = shade(shirt, -.22), shirtL = shade(shirt, .28), hairL = shade(L.hair, .22), skinD = shade(L.skin, -.16);
    const sit = pose === 'type' || pose === 'sit' || pose === 'sleep' || pose === 'phone' || pose === 'sitcup' || pose === 'talk-sit';
    const walk = pose === 'walk';
    const bob = walk && f % 2 ? -1 : (pose === 'sleep' && f % 2 ? 1 : 0);
    const by = 17 + bob; // 몸통 위쪽
    // 다리
    if (dir === 'right') {
      if (sit) { r(9, 25, 7, 3, L.pants); r(14, 27, 3, 2, '#2b2b33'); }
      else {
        const a = walk ? [[8, 13], [10, 10], [13, 8], [10, 10]][f] : [9, 11];
        r(a[1], 24, 3, 4, shade(L.pants, -.2)); r(a[1], 27, 4, 2, '#23232b');
        r(a[0], 24, 3, 4, L.pants); r(a[0], 27, 4, 2, '#2b2b33');
      }
    } else {
      const l = walk && f === 1 ? 1 : 0, rr = walk && f === 3 ? 1 : 0;
      const top = sit ? 25 : 24;
      r(8, top, 3, 4 - l, L.pants); r(13, top, 3, 4 - rr, L.pants);
      r(8, 27 - l, 3, 2, '#2b2b33'); r(13, 27 - rr, 3, 2, '#2b2b33');
      r(11, top, 2, 1, shade(L.pants, -.2));
    }
    // 몸통
    if (dir === 'right') {
      r(8, by, 8, 8, shirt); r(8, by, 2, 8, shirtD); r(13, by, 2, 1, shirtL);
      if (pose === 'type' || pose === 'talk-sit') { r(12, by + 3, 5, 2, shirtD); r(17, by + 3 + (f % 2), 2, 2, L.skin); }
      else if (pose === 'cup' || pose === 'sitcup' || pose === 'phone' || pose === 'read') { r(12, by + 3, 4, 2, shirtD); r(16, by + 2, 2, 2, L.skin); prop(r, pose, 17, by - 1); }
      else if (pose === 'swing') { const u = f % 2; r(12, by + 2 - u * 2, 5, 2, shirtD); r(17, by + 1 - u * 3, 2, 2, L.skin); r(18, by - 3 - u * 3, 3, 4, '#c8322b'); }
      else if (pose === 'water') { r(12, by + 3, 5, 2, shirtD); r(17, by + 2, 4, 4, '#5f8fc9'); r(21, by + 2, 2, 1, '#5f8fc9'); }
      else { const sw = walk ? [-2, 0, 2, 0][f] : 0; r(11 + sw, by + 2, 3, 5, shirtD); r(11 + sw, by + 7, 3, 1, L.skin); }
    } else {
      r(8, by, 8, 8, shirt); r(8, by + 6, 8, 2, shirtD);
      if (dir === 'down') { r(10, by, 1, 4, shirtL); r(13, by, 1, 4, shirtL); r(11, by + 4, 2, 3, '#fffdf5'); r(11, by + 4, 2, 1, INK); }
      if (pose === 'type') { const a = f % 2; if (dir === 'down') { r(6, by + 2, 2, 4, shirtD); r(16, by + 2, 2, 4, shirtD); r(8, by + 6 - a, 3, 2, L.skin); r(13, by + 5 + a, 3, 2, L.skin); } else { r(6, by + 1, 2, 4 - a, shirtD); r(16, by + 1, 2, 3 + a, shirtD); } }
      else if (pose === 'up') { r(5, by - 5, 2, 7, shirtD); r(17, by - 5, 2, 7, shirtD); r(5, by - 7 - f % 2, 2, 2, L.skin); r(17, by - 7 - f % 2, 2, 2, L.skin); }
      else if (pose === 'cup' || pose === 'sitcup' || pose === 'phone' || pose === 'read') { r(6, by + 2, 2, 4, shirtD); r(16, by + 2, 2, 4, shirtD); if (dir === 'down') { r(8, by + 5, 2, 2, L.skin); r(14, by + 5, 2, 2, L.skin); prop(r, pose, 10, by + 3); } }
      else if (pose === 'talk' || pose === 'talk-sit') { r(6, by + 2, 2, 4, shirtD); r(6, by + 6, 2, 2, L.skin); r(16, by + 1 - f % 2, 2, 4, shirtD); r(17, by - 1 - f % 2, 2, 2, L.skin); }
      else { const s = walk ? [0, 1, 0, -1][f] : 0; r(6, by + 1 + s, 2, 5, shirtD); r(16, by + 1 - s, 2, 5, shirtD); r(6, by + 6 + s, 2, 1, L.skin); r(16, by + 6 - s, 2, 1, L.skin); }
    }
    // 머리
    const hy = 5 + bob + (pose === 'sleep' ? 2 : 0), H = L.hair;
    if (L.style === 4 && dir !== 'down') r(dir === 'up' ? 6 : 5, hy + 6, dir === 'up' ? 12 : 5, 10, H);
    if (L.style === 4 && dir === 'down') { r(5, hy + 6, 2, 9, H); r(17, hy + 6, 2, 9, H); }
    r(6, hy + 1, 12, 11, L.skin); r(7, hy, 10, 13, L.skin);
    if (dir === 'down') {
      const closed = pose === 'sleep' || f === 9;
      r(7, hy + 11, 10, 1, skinD);
      if (closed) { r(8, hy + 8, 2, 1, INK); r(14, hy + 8, 2, 1, INK); } else { r(8, hy + 7, 2, 3, INK); r(14, hy + 7, 2, 3, INK); r(8, hy + 7, 1, 1, '#fff'); r(14, hy + 7, 1, 1, '#fff'); }
      r(7, hy + 10, 2, 1, '#f09a8c'); r(15, hy + 10, 2, 1, '#f09a8c');
      if (pose.startsWith('talk') && f % 2) r(11, hy + 10, 2, 2, '#8d3a3a'); else r(11, hy + 10, 2, 1, '#a35848');
      r(6, hy, 12, 4, H); r(7, hy - 1, 10, 2, H); r(8, hy, 5, 1, hairL);
      if (L.style === 0) { r(6, hy + 4, 1, 3, H); r(17, hy + 4, 1, 3, H); r(7, hy + 4, 4, 1, H); }
      if (L.style === 1) { r(5, hy + 2, 2, 10, H); r(17, hy + 2, 2, 10, H); r(7, hy + 4, 10, 1, H); }
      if (L.style === 2) { r(9, hy - 4, 6, 4, H); r(10, hy - 4, 2, 1, hairL); r(6, hy + 4, 2, 2, H); r(16, hy + 4, 2, 2, H); }
      if (L.style === 3) { for (const x of [6, 9, 12, 15]) r(x, hy - 3 + (x % 2), 2, 3, H); r(9, hy + 4, 2, 1, H); r(13, hy + 4, 2, 1, H); }
      if (L.style === 4) { r(5, hy + 1, 2, 7, H); r(17, hy + 1, 2, 7, H); r(13, hy + 4, 4, 1, H); }
      if (L.style === 5) { r(6, hy - 1, 12, 3, shirtD); r(5, hy + 2, 14, 2, shade(shirt, -.38)); r(6, hy + 4, 1, 3, H); r(17, hy + 4, 1, 3, H); }
      if (L.style === 6) { for (const x of [5, 8, 11, 14, 17]) r(x, hy - 2 + (x % 3), 3, 4, H); r(5, hy + 3, 2, 5, H); r(17, hy + 3, 2, 5, H); }
      if (L.acc === 'glasses') { g.strokeStyle = '#39394a'; g.lineWidth = 1; g.strokeRect(7.5, hy + 6.5, 4, 4); g.strokeRect(12.5, hy + 6.5, 4, 4); }
    } else if (dir === 'up') {
      r(6, hy, 12, 10, H); r(7, hy - 1, 10, 12, H); r(8, hy, 6, 1, hairL); r(9, hy + 12, 6, 1, L.skin);
      if (L.style === 1) r(5, hy + 2, 14, 10, H);
      if (L.style === 2) r(9, hy - 4, 6, 4, H);
      if (L.style === 3) for (const x of [6, 9, 12, 15]) r(x, hy - 3 + (x % 2), 2, 3, H);
      if (L.style === 5) { r(6, hy - 1, 12, 5, shirtD); r(10, hy + 3, 4, 1, L.skin); }
      if (L.style === 6) for (const x of [5, 8, 11, 14, 17]) r(x, hy - 2 + (x % 3), 3, 4, H);
    } else {
      if (pose === 'sleep') r(14, hy + 8, 2, 1, INK); else { r(14, hy + 7, 2, 3, INK); r(15, hy + 7, 1, 1, '#fff'); }
      r(15, hy + 10, 2, 1, '#f09a8c');
      if (pose.startsWith('talk') && f % 2) r(16, hy + 10, 2, 2, '#8d3a3a');
      r(6, hy, 12, 4, H); r(7, hy - 1, 10, 2, H); r(6, hy + 3, 4, 6, H); r(9, hy, 5, 1, hairL); r(10, hy + 7, 2, 3, skinD);
      if (L.style === 1) r(5, hy + 2, 5, 10, H);
      if (L.style === 2) r(4, hy - 2, 5, 5, H);
      if (L.style === 3) for (const x of [6, 9, 12, 15]) r(x, hy - 3 + (x % 2), 2, 3, H);
      if (L.style === 5) { r(6, hy - 1, 12, 4, shirtD); r(16, hy + 2, 5, 2, shade(shirt, -.38)); }
      if (L.style === 6) { for (const x of [5, 8, 11, 14]) r(x, hy - 2 + (x % 3), 4, 4, H); r(5, hy + 3, 4, 6, H); }
      if (L.acc === 'glasses') { g.strokeStyle = '#39394a'; g.lineWidth = 1; g.strokeRect(13.5, hy + 6.5, 4, 4); r(9, hy + 7, 4, 1, '#39394a'); }
    }
    if (L.acc === 'phones') { r(7, hy - 2, 10, 1, '#e9e9ee'); if (dir === 'right') r(9, hy + 5, 4, 5, '#e9e9ee'); else { r(4, hy + 5, 2, 5, '#e9e9ee'); r(18, hy + 5, 2, 5, '#e9e9ee'); r(5, hy - 1, 2, 6, '#c9c9d4'); r(17, hy - 1, 2, 6, '#c9c9d4'); } }
  }
  function prop(r, pose, x, y) {
    if (pose === 'cup' || pose === 'sitcup') { r(x, y, 4, 4, '#fff'); r(x, y, 4, 1, '#6d4a34'); r(x + 4, y + 1, 1, 2, '#ddd'); }
    if (pose === 'phone') { r(x, y, 3, 4, '#23232b'); r(x + 1, y, 1, 3, '#8fd0ff'); }
    if (pose === 'read') { r(x - 1, y, 6, 4, '#c8322b'); r(x, y, 4, 3, '#fff8e6'); r(x + 2, y, 1, 4, '#b9a98a'); }
  }

  /* ---------- 사무실 배경 ---------- */
  const W = 480, H = 288;
  const px = g => (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

  function background(company) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d'), r = px(g);
    // 바닥: 업무 구역은 카펫 타일, 휴게 구역은 원목, 회의실은 청록 카펫
    for (let y = 48; y < H; y += 16) for (let x = 0; x < W; x += 16) { const o = (x / 16 + y / 16) % 2; r(x, y, 16, 16, o ? '#b9c3cf' : '#b2bdca'); r(x, y, 16, 1, '#c3ccd6'); r(x + 5, y + 6, 1, 1, '#a7b3c1'); r(x + 11, y + 11, 1, 1, '#a7b3c1'); }
    const wood = (x0, y0, w, h) => { for (let y = 0; y < h; y += 8) { r(x0, y0 + y, w, 8, y / 8 % 2 ? '#dba873' : '#d6a16b'); r(x0, y0 + y, w, 1, '#c48e58'); for (let x = (y * 5) % 48; x < w; x += 48) r(x0 + x, y0 + y, 1, 8, '#c48e58'); for (let x = (y * 11 + 9) % 34; x < w - 6; x += 34) r(x0 + x, y0 + y + 4, 6, 1, '#cc9560'); } };
    wood(344, 48, 136, 240); wood(0, 160, 136, 128);
    for (let y = 48; y < 148; y += 8) for (let x = 0; x < 132; x += 8) r(x, y, 8, 8, (x + y) / 8 % 2 ? '#4f8e90' : '#4a8789');
    // 벽
    r(0, 0, W, 44, '#f2ead9'); r(0, 0, W, 4, '#d9cdb4'); r(0, 30, W, 14, '#e4d8bf'); r(0, 30, W, 1, '#cfc0a2'); r(0, 44, W, 4, '#8b6f52'); r(0, 47, W, 1, '#5f4a38');
    for (let y = 48; y < 52; y++) { g.fillStyle = `rgba(40,30,50,${.16 - (y - 48) * .04})`; g.fillRect(0, y, W, 1); }
    r(0, 0, 132, 44, '#cfe0dd'); r(0, 0, 132, 4, '#a9c4c0'); r(0, 30, 132, 14, '#b9d0cc'); r(0, 30, 132, 1, '#9db9b5'); r(0, 44, 132, 4, '#6f7f80');
    // 회의실 화이트보드
    r(20, 7, 88, 32, '#7b8a94'); r(22, 9, 84, 27, '#fcfdfd'); r(30, 37, 14, 2, '#c8322b'); r(47, 37, 10, 2, '#2447c9');
    g.strokeStyle = '#2447c9'; g.lineWidth = 1; g.strokeRect(27.5, 13.5, 18, 8); g.strokeRect(58.5, 13.5, 18, 8); g.strokeRect(58.5, 26.5, 18, 7); r(46, 17, 12, 1, '#2a2233'); r(67, 22, 1, 4, '#2a2233'); r(30, 17, 12, 1, '#7b8a94'); r(61, 17, 12, 1, '#7b8a94'); r(82, 14, 18, 1, '#c8322b'); r(82, 18, 14, 1, '#c8322b'); r(82, 22, 16, 1, '#c8322b'); r(27, 27, 22, 1, '#2f9e83'); r(27, 31, 16, 1, '#2f9e83');
    // 창틀 (하늘은 매 프레임 그린다)
    for (const x of [150, 210]) { r(x - 2, 5, 56, 35, '#fffaf0'); r(x - 4, 39, 60, 3, '#e8dcc4'); r(x - 4, 41, 60, 1, '#bfae8e'); }
    // 책장
    r(270, 6, 44, 42, '#7a5237'); r(272, 8, 40, 11, '#54371f'); r(272, 21, 40, 11, '#54371f'); r(272, 34, 40, 12, '#54371f');
    const bc = ['#c8322b', '#2447c9', '#e0a93b', '#2f9e83', '#f2ead9', '#7a5bb0', '#e07a4d'];
    for (let s = 0; s < 3; s++) for (let i = 0, x = 273; x < 308; i++) { const w = 2 + (i * 7 + s * 3) % 3, h = 7 + (i * 5 + s) % 4; r(x, 8 + s * 13 + 11 - h, w, h, bc[(i * 3 + s * 2) % 7]); r(x, 8 + s * 13 + 13 - h, w, 1, 'rgba(255,255,255,.45)'); x += w + ((i + s) % 5 === 4 ? 3 : 0); }
    // 출입문
    r(319, 4, 26, 44, '#5f4a38'); r(321, 6, 22, 42, '#3d7f7a'); r(323, 8, 18, 18, '#cfe9ee'); r(323, 8, 18, 2, '#eaf7f9'); r(339, 29, 2, 4, '#f3d26b'); r(323, 30, 14, 14, '#36716d');
    r(322, 48, 20, 5, '#7a6a5a'); r(323, 49, 18, 3, '#95826e');
    // 탕비실 벽: 선반과 시계
    r(356, 9, 52, 3, '#a87a4f'); for (const [i, k] of [[0, '#c8322b'], [1, '#fff'], [2, '#2447c9'], [3, '#e0a93b']].entries()) { r(360 + i * 11, 4, 6, 5, k[1]); r(366 + i * 11, 5, 1, 2, k[1]); }
    r(428, 6, 15, 15, '#2a2233'); r(429, 7, 13, 13, '#fffdf5');
    // 회사 이름판
    r(0, 0, 0, 0, '#000');
    // 러그와 매트
    r(372, 200, 82, 52, '#c8584a'); r(374, 202, 78, 48, '#e9d3a7'); r(377, 205, 72, 42, '#d86f5c'); for (let x = 380; x < 446; x += 10) { r(x, 208, 4, 4, '#e9d3a7'); r(x, 240, 4, 4, '#e9d3a7'); }
    r(8, 176, 112, 82, '#3f6f8f'); r(10, 178, 108, 78, '#4a7f9f');
    return c;
  }

  function sky(g, t, now) {
    const h = t; // 0~24 시각
    const mix = (a, b, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
    const S = [[0, '#141b3a', '#26305c'], [5, '#2a3566', '#5b5a8c'], [6.5, '#f0a47c', '#f8d7a0'], [8, '#8ec9ee', '#d8f0f8'], [16, '#7fc0ec', '#d4eef8'], [18, '#e8875f', '#f7c88a'], [19.5, '#39407a', '#8a6a94'], [21, '#141b3a', '#26305c'], [24, '#141b3a', '#26305c']];
    let i = 0; while (i < S.length - 2 && S[i + 1][0] <= h) i++;
    const k = (h - S[i][0]) / (S[i + 1][0] - S[i][0]), a = mix(S[i][1], S[i + 1][1], k), b = mix(S[i][2], S[i + 1][2], k);
    const night = h < 6 || h > 19;
    for (const x of [150, 210]) {
      const r = px(g); r(x, 7, 52, 14, a); r(x, 21, 52, 16, b);
      if (night) for (const [sx, sy] of [[6, 10], [18, 14], [33, 9], [44, 13]]) if (Math.sin(now / 700 + sx) > -.6) r(x + sx, sy, 1, 1, '#fff');
      if (!night) { const cx = ((now / 260 + (x === 210 ? 0 : 60)) % 90) - 20; g.save(); g.beginPath(); g.rect(x, 7, 52, 30); g.clip(); r(x + cx | 0, 13, 14, 3, 'rgba(255,255,255,.85)'); r((x + cx | 0) + 3, 11, 7, 2, 'rgba(255,255,255,.85)'); g.restore(); }
      const bc = night ? '#1d2347' : '#6f8fae', bl = night ? '#f6d878' : '#b9d0e0';
      for (const [bx, bw, bh] of [[0, 9, 12], [9, 7, 17], [17, 11, 9], [29, 8, 20], [38, 14, 13]]) { r(x + bx, 37 - bh, bw, bh, bc); for (let yy = 37 - bh + 2; yy < 35; yy += 4) for (let xx = bx + 1; xx < bx + bw - 1; xx += 3) if ((xx * 7 + yy * 3 + x) % 5 > 1) r(x + xx, yy, 1, 2, bl); }
      r(x + 25, 7, 2, 30, '#fffaf0'); r(x, 20, 52, 1, '#fffaf0');
    }
  }

  /* 가구: base(발 기준선)로 앞뒤를 정한다 */
  function desk(g, x, y, i, on, tint, now) { // 위아래 마주보는 책상 한 칸(32x32)
    const r = px(g);
    r(x, y, 32, 30, '#e8d5b0'); r(x, y, 32, 1, '#f7e9cc'); r(x, y + 14, 32, 2, '#8fa1b5'); r(x, y + 12, 32, 2, '#a9b9ca');
    r(x, y + 30, 32, 5, '#c7a878'); r(x, y + 30, 32, 1, '#a98a5c'); r(x + 31, y, 1, 35, '#cdb68c');
  }
  function monitorBack(g, x, y, on, tint) { const r = px(g); r(x + 14, y + 9, 4, 3, '#555a68'); r(x + 7, y, 18, 10, '#3b3f4c'); r(x + 7, y, 18, 1, '#565b6b'); r(x + 15, y + 4, 2, 2, on ? tint : '#6a6f7e'); r(x + 4, y + 11, 24, 1, 'rgba(60,40,40,.2)'); }
  function monitorFront(g, x, y, on, tint, now, seed) {
    const r = px(g); r(x + 14, y + 10, 4, 2, '#555a68'); r(x + 11, y + 12, 10, 1, '#555a68'); r(x + 6, y, 20, 11, '#2a2d38');
    if (!on) { r(x + 7, y + 1, 18, 9, '#4b5162'); r(x + 9, y + 2, 4, 1, '#6a7084'); return; }
    r(x + 7, y + 1, 18, 9, '#18243a'); const s = now / 260 | 0;
    for (let l = 0; l < 4; l++) { const n = (s + l + seed * 5) * 2654435761 >>> 0; r(x + 8 + n % 4, y + 2 + l * 2, 4 + (n >>> 5) % 9, 1, [tint, '#9fe0c8', '#f0d58a', '#d4dcf0'][(n >>> 9) % 4]); }
  }
  function deskStuff(g, x, y, i) { const r = px(g); const k = i % 5; if (k === 0) { r(x + 27, y + 2, 3, 4, '#fff'); r(x + 27, y + 2, 3, 1, '#6d4a34'); } if (k === 1) { r(x + 1, y + 3, 5, 6, '#fff'); r(x + 2, y + 4, 3, 1, '#9aa'); r(x + 2, y + 6, 3, 1, '#9aa'); } if (k === 2) { r(x + 27, y + 4, 4, 3, '#b5623f'); r(x + 26, y + 1, 2, 3, '#4f9a53'); r(x + 29, y, 2, 4, '#3f8546'); } if (k === 3) { r(x + 1, y + 3, 4, 4, '#f3d26b'); r(x + 2, y + 7, 4, 3, '#f0a0b0'); } if (k === 4) { r(x + 27, y + 1, 3, 7, '#c8322b'); r(x + 27, y + 3, 3, 1, '#fff'); } }
  function chair(g, x, y, c, up) { const r = px(g); r(x - 6, y - 5, 12, 4, shade(c, -.15)); r(x - 1, y - 1, 2, 3, '#555a68'); r(x - 5, y + 2, 10, 1, '#3b3f4c'); if (!up) { r(x - 6, y - 14, 12, 9, c); r(x - 5, y - 13, 10, 1, shade(c, .3)); } }
  function chairFront(g, x, y, c) { const r = px(g); r(x - 6, y - 11, 12, 10, c); r(x - 5, y - 10, 10, 1, shade(c, .3)); r(x - 1, y - 1, 2, 3, '#555a68'); r(x - 5, y + 2, 10, 1, '#3b3f4c'); }
  function plant(g, x, y, big) { const r = px(g); r(x - 5, y - 9, 10, 9, '#f7f3ea'); r(x - 5, y - 9, 10, 2, '#d9d0bf'); r(x - 4, y - 1, 8, 1, '#b9ae99'); const L = big ? [[-8, -22, 6, 5], [2, -23, 6, 6], [-4, -30, 7, 8], [-10, -16, 7, 4], [4, -16, 7, 4], [-2, -20, 5, 11]] : [[-6, -16, 5, 5], [1, -17, 5, 6], [-3, -21, 6, 8]]; L.forEach(([a, b, w, h], i) => { r(x + a, y + b, w, h, i % 2 ? '#3f8546' : '#58a35b'); r(x + a + 1, y + b, w - 3, 1, '#86c67c'); }); }
  function meetingTable(g) { const r = px(g); r(28, 78, 76, 30, '#8a5a3a'); r(28, 78, 76, 24, '#b87b4f'); r(28, 78, 76, 1, '#d79d6c'); r(30, 90, 72, 1, '#a96d43'); r(34, 108, 4, 5, '#5f3e28'); r(94, 108, 4, 5, '#5f3e28'); r(60, 84, 12, 8, '#fff'); r(62, 86, 8, 1, '#9aa'); r(62, 88, 6, 1, '#9aa'); r(42, 86, 4, 4, '#fff'); r(84, 88, 4, 4, '#fff'); r(76, 83, 5, 3, '#2447c9'); }
  function glassV(g, y0, y1) { const r = px(g); r(132, y0 - 26, 4, y1 - y0 + 26, 'rgba(214,240,245,.42)'); r(132, y0 - 26, 1, y1 - y0 + 26, '#6f8b96'); r(135, y0 - 26, 1, y1 - y0 + 26, '#6f8b96'); r(131, y0 - 27, 6, 2, '#55707c'); r(131, y1 - 2, 6, 3, '#55707c'); }
  function glassH(g) { const r = px(g); r(0, 132, 132, 26, 'rgba(214,240,245,.34)'); r(0, 131, 136, 2, '#55707c'); r(0, 157, 136, 3, '#55707c'); for (let x = 0; x < 136; x += 33) r(x, 132, 1, 26, '#6f8b96'); for (const x of [8, 41, 74, 107]) { g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, 136, 3, 14); g.fillRect(x + 5, 136, 1, 14); } }
  function pingpong(g) { const r = px(g); r(34, 226, 3, 8, '#3b3f4c'); r(94, 226, 3, 8, '#3b3f4c'); r(28, 200, 76, 28, '#1f5f86'); r(28, 200, 76, 24, '#2b7bab'); r(28, 200, 76, 1, '#fff'); r(28, 223, 76, 1, '#fff'); r(28, 200, 1, 24, '#fff'); r(103, 200, 1, 24, '#fff'); r(28, 211, 76, 1, '#cfe6f2'); r(65, 194, 2, 31, '#e9eef2'); r(65, 194, 2, 2, '#55707c'); }
  function counter(g, now) { const r = px(g); r(352, 38, 84, 26, '#5e7f86'); r(352, 38, 84, 8, '#f4efe4'); r(352, 46, 84, 1, '#c9bfa9'); for (let x = 354; x < 434; x += 20) { r(x, 49, 17, 13, '#6d9199'); r(x + 7, 51, 4, 1, '#d8e4e6'); } r(364, 22, 17, 20, '#30333e'); r(366, 24, 13, 5, '#50566a'); r(376, 25, 2, 2, now / 500 % 2 > 1 ? '#ff6a55' : '#7a2f2a'); r(368, 31, 9, 8, '#1c1e26'); r(370, 35, 4, 4, '#fff'); r(392, 40, 14, 4, '#b9c4c9'); r(398, 32, 2, 9, '#8d9aa1'); r(398, 32, 6, 2, '#8d9aa1'); r(412, 28, 20, 13, '#e9e9ee'); r(414, 30, 12, 9, '#30333e'); r(428, 31, 2, 2, '#2f9e83'); }
  function fridge(g) { const r = px(g); r(442, 18, 24, 46, '#dfe6ea'); r(442, 18, 24, 1, '#fff'); r(442, 33, 24, 1, '#9fb0b9'); r(445, 24, 2, 7, '#8fa1ab'); r(445, 37, 2, 12, '#8fa1ab'); r(465, 18, 1, 46, '#b9c6cd'); r(452, 38, 6, 5, '#f3d26b'); r(456, 45, 5, 5, '#f0a0b0'); r(442, 63, 24, 2, '#7c8b94'); }
  function cooler(g) { const r = px(g); r(468, 44, 10, 20, '#e9eef2'); r(469, 32, 8, 12, '#8fd0ff'); r(470, 33, 2, 9, '#d6f0ff'); r(470, 50, 3, 3, '#2447c9'); r(474, 50, 3, 3, '#c8322b'); }
  function roundTable(g) { const r = px(g); r(388, 98, 32, 14, '#c9b08a'); r(386, 100, 36, 10, '#fff8e6'); r(388, 98, 32, 14, '#fff8e6'); r(388, 112, 32, 2, '#c9b08a'); r(402, 114, 4, 10, '#8d9aa1'); r(396, 124, 16, 2, '#6c7a82'); r(400, 102, 7, 4, '#e07a4d'); r(401, 100, 5, 2, '#f3d26b'); }
  function stool(g, x, y) { const r = px(g); r(x - 5, y - 7, 10, 3, '#c8322b'); r(x - 1, y - 4, 2, 5, '#8d9aa1'); r(x - 4, y + 1, 8, 1, '#6c7a82'); }
  function sofa(g) { const r = px(g); r(368, 176, 74, 18, '#2c5d63'); r(368, 176, 74, 2, '#4a8a90'); r(366, 184, 8, 24, '#2c5d63'); r(436, 184, 8, 24, '#2c5d63'); r(366, 184, 8, 2, '#4a8a90'); r(436, 184, 8, 2, '#4a8a90'); r(374, 194, 62, 9, '#3f7d83'); r(374, 194, 62, 1, '#5a9ba0'); r(394, 194, 1, 9, '#2c5d63'); r(415, 194, 1, 9, '#2c5d63'); r(374, 203, 62, 5, '#234a4f'); r(376, 183, 11, 10, '#e0a93b'); r(376, 183, 11, 1, '#f3cf73'); }
  function lowTable(g) { const r = px(g); r(388, 226, 48, 14, '#b87b4f'); r(388, 226, 48, 1, '#d79d6c'); r(388, 240, 48, 3, '#7a4e30'); r(391, 243, 3, 4, '#5f3e28'); r(430, 243, 3, 4, '#5f3e28'); r(396, 230, 9, 6, '#fff'); r(397, 231, 7, 2, '#c8322b'); r(420, 229, 7, 7, '#fff'); r(421, 230, 5, 5, '#6d4a34'); }
  function bean(g, x, y, c) { const r = px(g); r(x - 9, y - 9, 18, 9, c); r(x - 7, y - 12, 14, 4, c); r(x - 6, y - 12, 9, 1, shade(c, .35)); r(x - 9, y - 2, 18, 2, shade(c, -.25)); }
  function arcade(g, on, now) { const r = px(g); r(456, 160, 20, 40, '#7a2f55'); r(456, 160, 20, 7, '#f3d26b'); r(459, 162, 14, 3, '#c8322b'); r(458, 169, 16, 12, '#15131f'); r(456, 183, 20, 5, '#a84a78'); r(460, 184, 2, 2, '#c8322b'); r(467, 184, 2, 2, '#8fd0ff'); r(471, 184, 2, 2, '#f3d26b'); r(458, 199, 16, 1, '#3d1a2c'); const t = now / 180 | 0; if (on) { r(460 + t % 12, 178, 3, 2, '#7ff0a8'); r(461 + (t * 5) % 11, 171 + t % 6, 1, 2, '#ffe07a'); } for (let i = 0; i < 4; i++) r(460 + i * 3 + (t >> 2) % 2, 171, 2, 2, on ? '#ff7a8a' : '#4b3a55'); }
  function printer(g, now) { const r = px(g); r(149, 262, 24, 18, '#dfe3e6'); r(149, 262, 24, 2, '#fff'); r(152, 258, 16, 5, '#3b3f4c'); r(153, 269, 16, 4, '#3b3f4c'); r(154, 270, 14, 5, '#fff'); r(170, 265, 2, 2, '#2f9e83'); r(149, 279, 24, 2, '#8b949b'); }
  function cabinets(g) { const r = px(g); for (const [i, c] of ['#c8584a', '#e9e9ee', '#2c5d63'].entries()) { const x = 178 + i * 17; r(x, 254, 16, 26, c); r(x, 254, 16, 2, shade(c, .3)); for (const y of [258, 265, 272]) { r(x + 1, y, 14, 6, shade(c, -.12)); r(x + 6, y + 2, 4, 1, '#fff'); } r(x, 279, 16, 2, shade(c, -.4)); } r(181, 245, 10, 9, '#c79a62'); r(181, 245, 10, 2, '#dcb47e'); r(185, 245, 2, 9, '#e9d3a7'); r(198, 248, 9, 6, '#fff'); r(199, 250, 7, 1, '#9aa'); r(214, 249, 11, 5, '#2447c9'); r(215, 246, 9, 3, '#e0a93b'); }
  function cat(g, x, y, dir, pose, f) {
    const raw = document.createElement('canvas'); // 작은 그림이라 바로 그린다
    const s = dir === 'left' ? -1 : 1, B = '#f0a65a', D = '#c97a34', Wt = '#fff6e6';
    g.save(); g.translate(x, y); g.scale(s, 1); const r = px(g);
    if (pose === 'sleep') { r(-7, -6, 13, 6, INK); r(-6, -7, 11, 6, B); r(-3, -7, 2, 3, D); r(1, -7, 2, 3, D); r(3, -5, 5, 4, B); r(4, -7, 1, 2, D); r(7, -7, 1, 2, D); r(5, -3, 1, 1, INK); r(-7, -2, 6, 2, D); }
    else { const l = pose === 'walk' ? f % 2 : 0; r(-6, -8, 11, 5, B); r(-4, -8, 2, 2, D); r(0, -8, 2, 2, D); r(-5 + l, -3, 2, 3, D); r(-2 - l, -3, 2, 3, B); r(1 + l, -3, 2, 3, D); r(3 - l, -3, 2, 3, B); r(3, -12, 7, 6, B); r(3, -14, 2, 2, D); r(8, -14, 2, 2, D); r(5, -10, 1, 2, INK); r(8, -10, 1, 2, INK); r(6, -8, 2, 1, Wt); r(-8, -12 + (f % 2), 2, 6, D); r(-7, -7, 2, 2, D); }
    g.restore();
  }
  function shadow(g, x, y, w = 14) { g.fillStyle = 'rgba(35,25,50,.22)'; g.fillRect(x - w / 2 | 0, y - 1, w, 3); g.fillRect((x - w / 2 | 0) + 1, y - 2, w - 2, 5); }

  function icon(g, x, y, kind, now) { // 머리 위 업무 아이콘(말풍선 14x12)
    const r = px(g); x |= 0; y |= 0;
    r(x - 8, y - 14, 16, 13, INK); r(x - 7, y - 15, 14, 15, INK); r(x - 7, y - 14, 14, 13, '#fffdf5'); r(x - 1, y, 3, 1, INK); r(x, y + 1, 1, 1, INK); r(x - 1, y - 1, 3, 1, '#fffdf5');
    const t = now / 260 | 0;
    if (kind === 'think') for (let i = 0; i < 3; i++) r(x - 5 + i * 4, y - 8 - (t % 3 === i ? 2 : 0), 2, 2, '#2447c9');
    if (kind === 'write') { for (let l = 0; l < 3; l++) r(x - 5, y - 11 + l * 3, l === 2 ? 2 + t % 6 : 9, 1, '#7b8a94'); r(x + 1 + t % 4, y - 8, 2, 4, '#c8322b'); }
    if (kind === 'read') { r(x - 5, y - 12, 7, 9, '#dfe8f5'); r(x - 4, y - 10, 5, 1, '#7b8a94'); r(x - 4, y - 8, 5, 1, '#7b8a94'); r(x + t % 3, y - 8, 4, 4, '#2447c9'); r(x + 1 + t % 3, y - 7, 2, 2, '#bfe0ff'); }
    if (kind === 'run') { r(x - 6, y - 13, 12, 11, '#1d2230'); r(x - 4, y - 10, 1, 1, '#7ff0a8'); r(x - 3, y - 9, 1, 1, '#7ff0a8'); r(x - 4, y - 8, 1, 1, '#7ff0a8'); if (t % 2) r(x - 1, y - 8, 4, 1, '#7ff0a8'); }
    if (kind === 'web') { r(x - 4, y - 12, 8, 9, '#2447c9'); r(x - 5, y - 11, 10, 7, '#2447c9'); r(x - 1 + t % 3 - 1, y - 12, 1, 9, '#bfe0ff'); r(x - 5, y - 8, 10, 1, '#bfe0ff'); }
    if (kind === 'ok') { r(x - 4, y - 8, 2, 2, '#2f9e83'); r(x - 2, y - 6, 2, 2, '#2f9e83'); r(x, y - 8, 2, 2, '#2f9e83'); r(x + 2, y - 10, 2, 2, '#2f9e83'); }
    if (kind === 'err') { r(x - 1, y - 12, 2, 6, '#c8322b'); r(x - 1, y - 5, 2, 2, '#c8322b'); }
    if (kind === 'term') { r(x - 6, y - 13, 12, 11, '#1d2230'); r(x - 4, y - 11, 5, 1, '#8fd0ff'); r(x - 4, y - 9, 7, 1, '#d4dcf0'); if (t % 2) r(x - 4, y - 6, 3, 2, '#d4dcf0'); }
  }

  window.Sprites = { W, H, FX, FY, SW, SH, INK, sprite, lookFor, shade, hash, background, sky, shadow, icon, cat, desk, monitorBack, monitorFront, deskStuff, chair, chairFront, plant, meetingTable, glassV, glassH, pingpong, counter, fridge, cooler, roundTable, stool, sofa, lowTable, bean, arcade, printer, cabinets, px };
})();
