// ちびオークの蛮族の王（案C4）— 三面図 orc/orc-sheet-c4.png から造形した、関節パーツ構造のパラメトリック・ボクセルモデル
//
// 設計空間（全高 100 単位）: x = 左右（+x がキャラの左 = 正面図で向かって右）、y = 奥行き（+ が正面、0 = 脚の軸）、z = 高さ（0 = 床）
// 格子の中心: x = 0（体の左右中心）、y = -4.5（マントと髪を含めた体の奥行き中心）。ターンテーブルはここを軸に回る。
//
// ポーズ: buildOrc(nz, { armL, armR, legL, legR, headPitch })。値はラジアン、省略時は 0（直立ニュートラル）。
//   armL/armR: 肩が支点。正 = 腕を前へ振る。{ swing, spread } を渡すと spread で腕を体の外へ開く（咆哮用の拡張）
//   legL/legR: 股関節が支点。正 = 脚を前へ振る（足が浮いた分だけ全身を下げて接地させる）
//   headPitch: 首が支点。正 = 顔を上げる、負 = うつむく（背中に垂れる髪は根元ほど頭に付いて回る）
//   L/R はキャラ自身の左右（armL = +x 側の腕 = 肩鎧の側）。
//
// 仕組み: パーツ（脚2・胴・マント・腕2・肩鎧・右肩の毛皮・頭）ごとに、ニュートラル姿勢の格子へボクセル化して
//   テクスチャまで塗り、ポーズ時は「世界の各ボクセル中心を逆変換してパーツの格子を引く」ことで合成する。
//   色はパーツの格子に焼き込まれているので、どう動かしても模様が付いて回る。
//   同じ nz のパーツ格子はキャッシュするので、2回目以降のポーズ変更は合成だけ（アニメーション用）。
//
// 2026-11-22 微修正：顔の正面の塗り（目を大きく・光の輪・眉の下端の光）／マント側面（前の縁を胴の後ろへ・裏地の帯・縦の毛束・裾の毛先）／
//   肩鎧だけ 3 倍の細かさの格子に焼く（ポーズで紋が崩れない。ニュートラルの出力は修正前と同一）。詳細は ORC_FIX_CHANGES.md
//
// ブラウザで v1（無印）/ v2（接尾辞2）/ v3（接尾辞3）と同じグローバルスコープに同居するため、
//   トップレベルの名前は ORC_LIB / buildOrc / ORC_POSES の3つだけ。中身はすべて関数スコープの中。
const ORC_LIB = (function () {
  'use strict';

  /* ================= パレット（設計図から採取。イラストの線と陰影で暗く出る分、中間〜明部の色を基準に置いた） ================= */
  const PALETTE = [null];
  const C = {};
  const def = (name, hex) => { C[name] = PALETTE.length; PALETTE.push(hex); };
  // 肌（深緑）
  def('skin', '#4c7752'); def('skinLt', '#5d8a5e'); def('skinHi', '#73a06c'); def('skinSh', '#3d6346'); def('skinDk', '#2f4f39'); def('skinLine', '#22392a');
  // 顔まわり
  def('stone', '#857d70'); def('stoneLt', '#a69e8e'); def('stoneDk', '#5f5950'); def('stoneLine', '#3e3933');
  def('eyeRim', '#d9561a'); def('eye', '#ff8f2a'); def('eyeCore', '#ffd45a'); def('eyeHot', '#fff5c8'); def('eyeGlow', '#86a046');
  def('scar', '#8f3b2e'); def('mouth', '#1c2a21');
  def('bone', '#ebe2c6'); def('boneSh', '#c9bb98'); def('boneDk', '#9d8e6c');
  // 髪（濃紺）
  def('hair', '#293652'); def('hairDk', '#19213a'); def('hairLt', '#3a4a6c'); def('hairHi', '#566a92'); def('hairDeep', '#10162a');
  // 赤茶の毛皮（マント・肩の毛皮）
  def('fur', '#7d3f30'); def('furDk', '#5e2c23'); def('furLt', '#955039'); def('furHi', '#ae6646'); def('furDeep', '#44201b');
  def('capeIn', '#4e2620'); def('capeInDk', '#351a17');
  // 生成りの毛皮（縁取り・腰布・ブーツ）
  def('tan', '#a68e75'); def('tanLt', '#c5af90'); def('tanHi', '#e0cdaa'); def('tanDk', '#7c6957'); def('tanDeep', '#5b4c3f');
  // 革
  def('lea', '#5e4434'); def('leaLt', '#795a43'); def('leaDk', '#3f2d23'); def('leaDeep', '#291d17'); def('leaStitch', '#a68863');
  // 金
  def('gold', '#cda253'); def('goldLt', '#eac571'); def('goldHi', '#fae6a4'); def('goldDk', '#936e34'); def('goldDeep', '#5c4422');
  // 鋼
  def('steel', '#7a7572'); def('steelLt', '#9b9692'); def('steelHi', '#c6c2bc'); def('steelDk', '#56514e'); def('steelDeep', '#383533');
  // 靴
  def('boot', '#5c4333'); def('bootLt', '#755740'); def('bootDk', '#3e2c21'); def('sole', '#2c211a');
  def('ink', '#1a1815');
  // 追加（2026-11-22・末尾に追加。既存の番号は変えない）：目のまわりに落ちる燃える光（肌の上の橙）
  def('eyeHalo', '#b8873a'); def('stoneGlow', '#bb8a58');   // 目の光を受けた岩眉の下端

  /* ================= 寸法 ================= */
  const DH = 100;                 // 全高（設計単位）
  const GY0 = -4.5;               // 格子の奥行き中心
  const HALF_X = 33.0, HALF_Y = 23.5;   // 格子の最小の半幅（肩鎧の角まで入る大きさ。ポーズではみ出した分だけ広げる）

  /* ================= 小道具（ベクトル・乱数） ================= */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
  const nrm = (a) => mul(a, 1 / (vlen(a) || 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sstep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrapA = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  const hash = (a, b, c, s) => {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x1b873593) ^ Math.imul(s | 0, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };
  const noise = (x, y, z, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const sm = (t) => t * t * (3 - 2 * t);
    const fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
    let r = 0;
    for (let c = 0; c < 8; c++) {
      const ox = c & 1, oy = (c >> 1) & 1, oz = (c >> 2) & 1;
      r += hash(xi + ox, yi + oy, zi + oz, s) * (ox ? fx : 1 - fx) * (oy ? fy : 1 - fy) * (oz ? fz : 1 - fz);
    }
    return r;
  };
  /* ギザギザ（毛先）: 位相 u（1 周期 = 歯 1 本）の三角歯。歯ごとに長さがばらつく。0..1 */
  const teeth = (u, seed) => {
    const i = Math.floor(u), f = u - i;
    return (1 - Math.abs(2 * f - 1)) * (0.45 + 0.55 * hash(i, seed, 3, 11));
  };

  /* ================= 形状の部品（すべて外接箱 bb を持つ。箱の外は評価しない） ================= */
  const shape = (f, bb) => { f.bb = bb; return f; };
  function ell(cx, cy, cz, rx, ry, rz, c) {
    return shape((x, y, z) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1 ? c : undefined),
      [cx - rx, cx + rx, cy - ry, cy + ry, cz - rz, cz + rz]);
  }
  /* 円錐カプセル（半径 r0 → r1）。flat なら両端を平らに切る */
  function cap(a, b, r0, r1, c, flat = false) {
    const v = sub(b, a), L2 = dot(v, v), R = Math.max(r0, r1);
    return shape((x, y, z) => {
      let t = ((x - a[0]) * v[0] + (y - a[1]) * v[1] + (z - a[2]) * v[2]) / L2;
      if (flat && (t < 0 || t > 1)) return undefined;
      t = clamp(t, 0, 1);
      const r = r0 + (r1 - r0) * t, dx = x - a[0] - v[0] * t, dy = y - a[1] - v[1] * t, dz = z - a[2] - v[2] * t;
      return dx * dx + dy * dy + dz * dz <= r * r ? c : undefined;
    }, [Math.min(a[0], b[0]) - R, Math.max(a[0], b[0]) + R, Math.min(a[1], b[1]) - R, Math.max(a[1], b[1]) + R, Math.min(a[2], b[2]) - R, Math.max(a[2], b[2]) + R]);
  }
  /* 主軸 u に直交化した座標系 [U, V, W]（W は hint に近い向き） */
  function frame(u, hint) {
    const U = nrm(u);
    const W = nrm(sub(hint, mul(U, dot(hint, U))));
    return [U, cross(W, U), W];
  }
  /* 向き付き超楕円体（角の丸い箱）。半径 a,b,h を U,V,W 方向に */
  function sbox(o, F, a, b, h, pw, c) {
    const [U, V, W] = F;
    const e = [0, 1, 2].map(i => Math.abs(U[i]) * a + Math.abs(V[i]) * b + Math.abs(W[i]) * h);
    return shape((x, y, z) => {
      const d = [x - o[0], y - o[1], z - o[2]];
      return Math.abs(dot(d, U) / a) ** pw + Math.abs(dot(d, V) / b) ** pw + Math.abs(dot(d, W) / h) ** pw <= 1 ? c : undefined;
    }, [o[0] - e[0], o[0] + e[0], o[1] - e[1], o[1] + e[1], o[2] - e[2], o[2] + e[2]]);
  }
  /* トーラス（輪）。axis は輪の軸 */
  function torus(o, axis, R, r, c) {
    const A = nrm(axis), E = R + r;
    return shape((x, y, z) => {
      const d = [x - o[0], y - o[1], z - o[2]], h = dot(d, A), p = Math.sqrt(Math.max(0, dot(d, d) - h * h));
      return (p - R) ** 2 + h * h <= r * r ? c : undefined;
    }, [o[0] - E, o[0] + E, o[1] - E, o[1] + E, o[2] - E, o[2] + E]);
  }
  /* 3次（または2次）ベジェ曲線。local(x,y,z) で最寄り点の t・中心からのずれ q・接線 tan を返す */
  function bezier(P, N = 16) {
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      const w = P.length === 4 ? [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t] : [u * u, 2 * u * t, t * t];
      pts.push([0, 1, 2].map(a => P.reduce((s, p, j) => s + w[j] * p[a], 0)));
    }
    const segs = [];
    for (let i = 0; i < N; i++) { const v = sub(pts[i + 1], pts[i]), L2 = dot(v, v) || 1e-9; segs.push({ a: pts[i], v, L2, u: mul(v, 1 / Math.sqrt(L2)) }); }
    const local = (x, y, z) => {
      let best = Infinity, bi = 0, bs = 0;
      for (let i = 0; i < N; i++) {
        const S = segs[i], a = S.a, v = S.v;
        let s = ((x - a[0]) * v[0] + (y - a[1]) * v[1] + (z - a[2]) * v[2]) / S.L2;
        s = s < 0 ? 0 : s > 1 ? 1 : s;
        const dx = x - a[0] - v[0] * s, dy = y - a[1] - v[1] * s, dz = z - a[2] - v[2] * s, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < best) { best = d2; bi = i; bs = s; }
      }
      const S = segs[bi], cp = [S.a[0] + S.v[0] * bs, S.a[1] + S.v[1] * bs, S.a[2] + S.v[2] * bs];
      return { t: (bi + bs) / N, d: Math.sqrt(best), q: [x - cp[0], y - cp[1], z - cp[2]], tan: S.u, cp };
    };
    const bbOf = (R) => {
      const bb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const p of pts) for (let a = 0; a < 3; a++) { bb[a * 2] = Math.min(bb[a * 2], p[a] - R); bb[a * 2 + 1] = Math.max(bb[a * 2 + 1], p[a] + R); }
      return bb;
    };
    return { pts, local, bbOf };
  }
  /* 曲線に沿った管（半径 r0 → r1 を t^pw で補間） */
  function tube(P, r0, r1, c, pw = 1) {
    const B = bezier(P);
    const f = shape((x, y, z) => { const l = B.local(x, y, z); return l.d <= r0 + (r1 - r0) * Math.pow(l.t, pw) ? c : undefined; }, B.bbOf(Math.max(r0, r1)));
    f.local = B.local;
    return f;
  }
  /* 平たい毛束（リボン）: 断面は幅 w・厚み th の楕円で、平らな面を center から外向きに向ける。先へ行くほど細く薄く */
  function ribbon(P, w0, th0, c, center, minTh, o = {}) {
    const B = bezier(P, 18);
    const w1 = o.w1 === undefined ? 0.3 : o.w1, pw = o.pw === undefined ? 0.85 : o.pw;
    const th1 = Math.max(minTh, o.th1 === undefined ? th0 * 0.55 : o.th1), thA = Math.max(minTh, th0);
    const cross2 = (x, y, z) => {
      const l = B.local(x, y, z);
      if (l.d > Math.max(w0, thA) + 0.01) return null;
      if (Math.abs(dot(l.q, l.tan)) > 0.45) return null;          // 両端の外側
      let n = sub(l.cp, center); n = nrm(sub(n, mul(l.tan, dot(n, l.tan))));
      const b = cross(l.tan, n);
      const w = w1 + (w0 - w1) * Math.pow(1 - l.t, pw), th = th1 + (thA - th1) * (1 - l.t);
      const s = dot(l.q, b) / w, h = dot(l.q, n) / th;
      return s * s + h * h <= 1 ? { t: l.t, s, h } : null;
    };
    const f = shape((x, y, z) => (cross2(x, y, z) ? c : undefined), B.bbOf(Math.max(w0, thA)));
    f.cross = cross2;
    return f;
  }
  /* 平たい葉形（耳）: base から dir へ伸びる。法線 nr 方向の厚み th */
  function leaf(base, dir, nr, len, wid, th, c) {
    const u = nrm(dir);
    let n = sub(nr, mul(u, dot(nr, u))); n = nrm(n);
    const w = cross(u, n), R = len + wid;
    return shape((x, y, z) => {
      const p = [x - base[0], y - base[1], z - base[2]], t = dot(p, u);
      if (t < 0 || t > len) return undefined;
      const s = dot(p, w), h = dot(p, n);
      const half = wid * Math.pow(Math.max(0, 1 - t / len), 0.85) * (t < len * 0.15 ? 0.75 + 0.25 * t / (len * 0.15) : 1);
      return Math.abs(s) <= half && Math.abs(h) <= th * (1 - 0.45 * t / len) ? c : undefined;
    }, [base[0] - R, base[0] + R, base[1] - R, base[1] + R, base[2] - R, base[2] + R]);
  }
  const custom = (bb, f) => shape(f, bb);
  const inE = (m, x, y, z) => ((x - m[0]) / m[3]) ** 2 + ((y - m[1]) / m[4]) ** 2 + ((z - m[2]) / m[5]) ** 2 <= 1;

  /* ================= 断面表 ================= */
  /* 胴（z, 半幅, 前端 y, 後端 y）。断面は角の丸い超楕円（指数 2.4）。設計図の正面・側面から実測 */
  const TORSO = [[26, 11.6, 9.0, -8.2], [31, 12.8, 11.0, -9.4], [35, 13.4, 12.6, -10.2], [39, 13.7, 13.9, -10.8],
    [43, 14.1, 14.4, -11.2], [47, 14.8, 14.8, -11.6], [51, 15.9, 15.0, -11.8], [54.5, 16.6, 14.4, -11.6],
    [57.5, 15.8, 12.6, -11.0], [60, 13.2, 10.2, -9.8], [62.5, 9.4, 7.6, -7.6]];
  const prof = (T, z) => {
    let a = T[0], b = T[T.length - 1];
    if (z <= a[0]) b = a; else if (z >= b[0]) a = b;
    else for (let i = 1; i < T.length; i++) if (z <= T[i][0]) { a = T[i - 1]; b = T[i]; break; }
    const t = b[0] === a[0] ? 0 : (z - a[0]) / (b[0] - a[0]);
    return a.map((v, i) => v + (b[i] - v) * t);
  };
  const torsoDim = (z) => { const [, rx, yF, yB] = prof(TORSO, z); return { rx, yc: (yF + yB) / 2, ry: (yF - yB) / 2 }; };
  const TP = 2.4;
  const torsoN = (x, y, z, grow) => { const d = torsoDim(z); return Math.abs(x / (d.rx + grow)) ** TP + Math.abs((y - d.yc) / (d.ry + grow)) ** TP; };
  /* 胴まわりの肉付き（胸・腹・僧帽筋）。ベルト・たすきは「これ＋grow」の外皮として作る */
  const PECS = [[7.2, 11.6, 53.6, 7.6, 4.4, 5.0], [-7.2, 11.6, 53.6, 7.6, 4.4, 5.0]];
  const BELLY = [0, 8.8, 43.5, 11.8, 6.8, 6.4];
  const bodyIn = (x, y, z, g) => torsoN(x, y, z, g) <= 1 || [...PECS, BELLY].some(m => inE([m[0], m[1], m[2], m[3] + g, m[4] + g, m[5] + g], x, y, z));

  /* マント（z, 中心 y, 半幅, 半奥行き, 前の切れ目 y）。背中側の C 字の殻 */
  const CAPE = [[6, -7.6, 24.4, 13.6, -8.4], [12, -7.4, 24.2, 13.8, -8.2], [22, -7.0, 23.6, 14.0, -7.8], [32, -6.6, 22.8, 14.0, -7.2],
    [42, -5.8, 22.0, 13.8, -6.2], [50, -5.0, 21.6, 13.5, -5.0], [58, -4.0, 21.4, 13.1, -2.5], [64, -3.2, 20.3, 12.3, 1.0], [70, -3.0, 17.0, 10.5, 4.0]];

  /* 頭まわりの基準 */
  const HC = [0, -2, 79];        // 髪の流れの中心
  const NECK = [0, 3, 63.5];     // 首の支点
  const HIP = (s) => [s * 8.5, 0.5, 31.5];
  const SHOULDER = (s) => [s * 19.8, 0.5, 54.5];

  /* 髪の外形（z, 半幅, 前端 y, 後端 y）。設計図の正面・背面の幅と側面の前後端から実測。
     たてがみの外形はこの面に毛束の先端を並べて作り、内側は一回り小さい芯で埋める */
  const HAIR_ENV = [[45.5, 1.5, -19.5, -20.6], [50, 6, -16, -21.0], [54, 10.5, -12.5, -22.8], [58, 15, -8.5, -23.6], [62, 17.2, -4.5, -24.4],
    [66, 19.6, -0.5, -25.0], [70, 21.0, 2.5, -25.2], [74, 21.0, 3.2, -24.4], [78, 21.0, 4.0, -24.4], [82, 21.0, 5.5, -25.0],
    [86, 20.2, 14.6, -20.6], [90, 15.6, 15.2, -17.4], [94, 11.4, 12.0, -11.6], [97, 7.2, 8.0, -6.2], [99, 2.0, 3.0, -2.0]];
  const HP = 2.3;    // 外形の断面（超楕円の指数）
  const hairEnv = (z) => { const [, W, F, Bk] = prof(HAIR_ENV, z); return { W, yc: (F + Bk) / 2, D: (F - Bk) / 2 }; };
  /* 方位 th（0 = 正面、+x 側が正）・高さ z の外形上の点。grow で外（+）・内（-）へずらす */
  const envPt = (th, z, grow = 0) => {
    const e = hairEnv(z), sn = Math.sin(th), cs = Math.cos(th);
    const W = Math.max(1, e.W + grow), D = Math.max(1, e.D + grow);
    return [W * Math.sign(sn) * Math.abs(sn) ** (2 / HP), e.yc + D * Math.sign(cs) * Math.abs(cs) ** (2 / HP), z];
  };
  const hairCoreIn = (x, y, z, shrink) => {
    if (z < 47 || z > 96.5) return false;
    const e = hairEnv(z), W = e.W - shrink, D = e.D - shrink;
    if (W <= 0.5 || D <= 0.5) return false;
    return Math.abs(x / W) ** HP + Math.abs((y - e.yc) / D) ** HP <= 1;
  };
  /* 顔の開口（前）と耳まわり〜こめかみ（横）。髪からだけくり抜く */
  const faceOpen = (x, y, z) => y > 2.5 && Math.abs(x) < 9.9 && z < 85.8 - 1.3 * Math.max(0, 1 - Math.abs(x) / 2.4);
  const sideOpen = (x, y, z) => z < 84 && y > 0.55 * (z - 72);
  /* 耳（左右）。耳の面より手前の髪はくり抜いて、正面からも横からも耳が髪の上に見えるようにする */
  const EARS = [1, -1].map(s => {
    const b = [s * 8.5, 4.0, 75.6], dir = [s * 6.6, -5.6, 5.6], u = nrm(dir), len = 10.6;
    let n = [s * 0.55, 0.8, 0.05]; n = nrm(sub(n, mul(u, dot(n, u))));
    return { s, b, dir, u, n, len, tip: add(b, mul(u, len)) };
  });
  const earOpen = (x, y, z) => EARS.some(E => {
    const p = sub([x, y, z], E.b), t = dot(p, E.u);
    if (t < -1 || t > E.len + 1.2) return false;
    const perp = vlen(sub(p, mul(E.u, clamp(t, 0, E.len))));
    return perp < 3.9 - 1.2 * clamp(t / E.len, 0, 1) && dot(p, E.n) > -0.8;
  });
  /* 横から見て耳と重なる位置（y, z）で、耳より外側（|x| が大きい）にある髪もくり抜く。側面図で耳が髪の上に見えるように */
  const earSide = (x, y, z) => EARS.some(E => {
    if (Math.sign(x) !== E.s) return false;
    const uy = E.u[1], uz = E.u[2], l2 = uy * uy + uz * uz;
    const t = clamp(((y - E.b[1]) * uy + (z - E.b[2]) * uz) / l2, 0, E.len);
    const ay = E.b[1] + uy * t, az = E.b[2] + uz * t, ax = E.b[0] + E.u[0] * t;
    const half = 2.9 * Math.pow(Math.max(0, 1 - t / E.len), 0.85) + 1.1;
    return Math.hypot(y - ay, z - az) < half && Math.abs(x) > Math.abs(ax) - 1.6;
  });
  const hairOpen = (x, y, z) => faceOpen(x, y, z) || sideOpen(x, y, z) || earOpen(x, y, z) || earSide(x, y, z);

  /* 毛束（3次ベジェ [根元, 制御1, 制御2, 先端], 半幅, 半厚み）。
     手で置く束：頭頂の逆立った毛・前髪。外形まわりの束は hairRings() で輪状に並べて作る */
  const LOCK_HAND = [
    // 額から頭頂を越えて後ろへ流れる太い束（上から見たときの毛流れ）
    [[-11, 6, 85], [-12, 5, 91], [-11, -3, 94.2], [-9.5, -12.5, 93.2], 4.0, 1.7],
    [[11, 6, 85], [12, 5, 91], [11, -3, 94.2], [9.5, -12.5, 93.2], 4.0, 1.7],
    [[-6, 9.5, 86.5], [-6.5, 12.5, 93.8], [-6, 2, 97.2], [-5, -10, 96.0], 4.2, 1.7],
    [[6, 9.5, 86.5], [6.5, 12.5, 93.8], [6, 2, 97.2], [5, -10, 96.0], 4.2, 1.7],
    [[0, 10.5, 87.5], [0, 14.0, 95.4], [0, 2.5, 99.2], [0.5, -10.5, 97.6], 4.4, 1.7],
    [[0.5, 5, 90], [-1.5, 6.5, 95.5], [-3.5, 5.5, 98.0], [-5.6, 3.0, 98.8], 4.6, 1.7],
    [[3, 4, 90], [4, 5, 95.2], [6, 4, 97.6], [8.6, 1.6, 98.0], 4.4, 1.7],
    [[-6, 0, 90], [-9, 1, 93.6], [-11.6, 0, 95.4], [-14.0, -2.5, 95.2], 4.2, 1.7],
    [[-2, 12.5, 86.5], [-3, 15.8, 88.6], [-4.2, 16.8, 91.2], [-6.4, 15.2, 93.6], 3.4, 1.5],
    [[2.5, 12.5, 86.5], [4, 15.8, 88.6], [5.2, 16.8, 91.0], [7.8, 15.0, 93.2], 3.4, 1.5],
    [[-6.5, 11, 86], [-9, 13.6, 87.8], [-12, 13, 89.8], [-15.0, 10, 91.4], 3.4, 1.5],
    [[6.5, 11, 86], [9, 13.6, 87.8], [12, 13, 89.8], [15.0, 10, 91.2], 3.4, 1.5],
  ];
  /* 輪状の毛束：[根元の高さ, 先端の高さ, 方位（度）, 半幅, 半厚み, 跳ね, 後ろへのねじれ（度）, 先端の張り出し] */
  const LOCK_RINGS = [
    [91.0, 86.0, [42, 74, 106, 138, 170], 4.4, 1.7, 3.0, 12, 1.6],
    [86.0, 79.0, [58, 88, 118, 148, 178], 4.8, 1.7, 3.4, 10, 1.7],
    [80.0, 71.5, [74, 102, 130, 158], 4.8, 1.7, 3.0, 8, 1.5],
    [74.0, 63.0, [92, 120, 148, 176], 4.6, 1.6, 2.2, 6, 1.3],
    [68.0, 54.5, [134, 160], 4.4, 1.6, 0.8, 3, 1.0],
    [64.0, 46.5, [168, 180], 3.6, 1.5, 0.0, 0, 0.6],
  ];
  function hairRings() {
    const out = [];
    for (const [zr, zt, ths, w, th, curl, twist, grow] of LOCK_RINGS) {
      const list = ths.flatMap(t => (t >= 179 || t === 0 ? [t] : [t, -t]));
      list.forEach((t, i) => {
        const a = t * Math.PI / 180, tw = twist * Math.PI / 180 * (t >= 0 ? 1 : -1);
        const jz = (hash(Math.round(t), Math.round(zr), 1, 301) - 0.5) * 2.2;          // 高さのばらつき
        const p0 = envPt(a, zr, -6), p3 = envPt(a + tw, zt + jz, grow);
        const out0 = nrm([p0[0], p0[1] + 2, 0]);
        const p1 = add(add(p0, mul(out0, 4.2)), [0, 0, 1.4]);
        const p2 = envPt(a + tw * 0.7, zt + jz - curl, grow - 0.6);
        out.push([p0, p1, p2, p3, w * (0.92 + 0.16 * hash(i, Math.round(zr), 2, 303)), th]);
      });
    }
    return out;
  }

  /* ================= パーツ定義 ================= */
  function makeParts(vox) {
    const parts = [];
    const minTh = 0.62 * vox;      // 毛束の半厚みの下限（ボクセル約 1.25 個分）

    /* ---- 脚（股関節が支点）：腿・ふくらはぎ・すねの毛皮・ブーツ・足首の毛皮・靴 ---- */
    for (const s of [1, -1]) {
      const S = [];
      S.push(ell(s * 8.8, 0.8, 29, 6.6, 6.6, 5.5, C.skin));
      S.push(cap([s * 8.8, 0.6, 29], [s * 10.2, 0.2, 20.5], 6.4, 5.4, C.skin));
      S.push(ell(s * 10.4, -1.2, 17.5, 5.0, 5.4, 4.6, C.skin));
      S.push(cap([s * 10.4, 0, 20], [s * 12, -1, 13], 5.0, 4.4, C.skin));
      /* ブーツの筒 */
      S.push(custom([s * 12.4 - 5, s * 12.4 + 5, -7, 4, 4.4, 12.6], (x, y, z) =>
        (z >= 4.4 && z <= 12.6 && ((x - s * 12.4) / 4.8) ** 2 + ((y + 1.4) / 5.2) ** 2 <= 1 ? C.boot : undefined)));
      /* 靴：甲・つま先・かかと */
      S.push(ell(s * 13.8, 1.4, 3.2, 6.6, 7.8, 3.4, C.boot));
      S.push(ell(s * 14.2, 5.0, 2.7, 6.0, 4.2, 2.8, C.boot));
      S.push(ell(s * 13.0, -3.8, 3.6, 5.2, 3.4, 3.6, C.boot));
      /* 毛皮の輪：すね（大）と足首（小）。上下の縁がギザギザ */
      S.push(furRing([s * 11.6, -1.1], 11.4, 18.4, 6.5, 6.8, C.tan, 23 + s));
      S.push(furRing([s * 12.5, -1.0], 5.0, 7.8, 5.9, 6.3, C.tan, 31 + s));
      parts.push({ name: s > 0 ? 'legL' : 'legR', side: s, pivot: HIP(s), shapes: S, kind: 'leg' });
    }

    /* ---- 胴（根元）：胴体・胸・腹・首・ベルト・バックル・毛皮の縁・たすき・牙の首飾り・腰布 ---- */
    {
      const S = [];
      S.push(ell(0, 0.6, 30.5, 13.2, 10, 6, C.leaDk));                       // 腰（腰布の下）
      S.push(custom([-17, 17, -12.5, 15.5, 26, 62.5], (x, y, z) => (torsoN(x, y, z, 0) <= 1 ? C.skin : undefined)));
      for (const m of PECS) S.push(ell(...m, C.skin));
      S.push(ell(...BELLY, C.skin));
      for (const s of [1, -1]) S.push(ell(s * 8, -2, 60.5, 7.5, 6.5, 4.2, C.skin));   // 僧帽筋
      S.push(cap([0, 1.5, 58], [0, 3.6, 66], 7.2, 6.6, C.skin));                       // 首
      /* たすき（+x の肩 → -x の腰。前も後ろも同じ傾いた面） */
      S.push(custom([-18, 18, -14, 18, 40, 62], (x, y, z) =>
        (Math.abs(z - (51.0 + 0.464 * x)) < 1.85 && bodyIn(x, y, z, 1.25) ? C.lea : undefined)));
      /* ベルト（腰布の上端を押さえる） */
      S.push(custom([-17, 17, -13, 17, 36.3, 42.7], (x, y, z) => (bodyIn(x, y, z, 1.4) ? C.lea : undefined)));
      /* ベルトの上の毛皮の縁（上端がギザギザ） */
      S.push(custom([-17, 17, -14, 18, 42.4, 47], (x, y, z) => {
        if (!bodyIn(x, y, z, 1.9)) return undefined;
        const a = Math.atan2(x, y - 1.5);
        return z <= 44.8 + 1.7 * teeth(a / (2 * Math.PI) * 34, 5) ? C.tan : undefined;
      }));
      /* 大きな丸い金のバックル */
      S.push(cap([0, 14.6, 39.6], [0, 16.5, 39.6], 4.8, 4.8, C.gold, true));
      /* たすきの金具（四角い枠） */
      S.push(sbox([5.8, 15.9, 54.4], frame([1, 0, 0.464], [0, 1, 0]), 1.8, 2.0, 0.75, 4, C.gold));
      /* 牙の首飾り：紐＋牙5本（真ん中が一番長い） */
      S.push(tube([[-8.6, 8.6, 61.6], [-4.6, 14.2, 57.4], [4.6, 14.2, 57.4], [8.6, 8.6, 61.6]], 0.5, 0.5, C.leaDk));
      [[-6.0, 0.8], [-3.0, 0.92], [0, 1.0], [3.1, 0.92], [6.1, 0.8]].forEach(([fx, sc]) => {
        const zc = 57.9 + 0.09 * fx * fx, yc = 13.2 - 0.12 * fx * fx;
        S.push(tube([[fx, yc + 0.3, zc], [fx * 1.02, yc + 1.5, zc - 2.4 * sc], [fx * 1.05, yc + 1.1, zc - 5.6 * sc]], 1.2 * sc, 0.16, C.bone, 1.2));
        S.push(ell(fx, yc + 0.2, zc + 0.4, 0.7, 0.7, 0.7, C.goldDk));
      });
      /* 腰布：腰まわりの裾広がりの筒（殻）。前の垂れは V 字で一番長く、パネルの間はスリット */
      S.push(custom([-18, 18, -16, 18, 17, 37.2], (x, y, z) => {
        const yc = 1.2, t = clamp((37 - z) / 17, 0, 1);
        const rx = lerp(14.7, 16.4, t), ry = lerp(13.6, 15.2, t);
        const dO = (x / rx) ** 2 + ((y - yc) / ry) ** 2, dI = (x / (rx - 1.7)) ** 2 + ((y - yc) / (ry - 1.7)) ** 2;
        if (dO > 1 || dI < 1 || z > 37) return undefined;
        const th = Math.atan2(x, y - yc), at = Math.abs(th);
        const hm = skirtHem(th);
        if (z < hm) return undefined;
        return C.lea;
      }));
      parts.push({ name: 'body', pivot: [0, 0, 0], shapes: S, kind: 'body' });
    }

    /* ---- マント（根元。脚を後ろへ振ると下の方だけ後ろへ逃げる）：C 字の殻＋襟の毛皮 ---- */
    {
      const S = [];
      S.push(custom([-26, 26, -23, 5, 5, 71], (x, y, z) => {
        if (z > 70) return undefined;
        const [, cy, rx, ry, cut] = prof(CAPE, z);
        const a = Math.atan2(x, -(y - cy));                   // 0 = 背中の真ん中
        /* 毛の房の起伏：縦に流れる筋で外周がわずかに波打つ。側面は毛束のふくらみ（capeLock）に置き換え、
           束の平均のふくらみぶん（0.9）だけ地の半径を下げて、正面・背面の輪郭の位置は保つ */
        const cl = capeLock(a, z);
        let rid = (1.1 * (noise(a * 6.5, z / 9, 0, 41) - 0.5) + 0.45 * Math.sin(a * 13 + noise(a * 3, z / 14, 0, 43) * 4)) * (1 - 0.6 * cl.w) + cl.off - 0.9 * cl.w;
        /* 背中の真ん中（真横から見たときの後ろの輪郭）はゆるく波打たせ、少しだけ内へ（設計図の側面より 1〜2 単位後ろへ出ていた） */
        rid += (1 - cl.w) * Math.max(0, Math.cos(a)) * capeBackWave(z);
        /* 側面の裾の近くは少し内へすぼめる（正面・背面から見た裾の角が四角く張らない。設計図の裾の幅 ±21〜22 に寄せる） */
        rid -= cl.w * 1.6 * sstep(22, 11, z);
        const ro = 1 + rid / Math.max(rx, ry);
        const dO = (x / (rx * ro)) ** 2 + ((y - cy) / (ry * ro)) ** 2;
        if (dO > 1) return undefined;
        const dI = (x / (rx - 2.2)) ** 2 + ((y - cy) / (ry - 2.2)) ** 2;
        if (dI < 1) return undefined;
        /* 前の切れ目（capeCutY：胴の後ろまで引いた縁。毛束でギザギザ） */
        if (y > capeCutY(x, z)) return undefined;
        /* 裾：背中の真ん中が V 字に一番長く、毛先は不揃い */
        const hem = capeHem(a);
        if (z < hem) return undefined;
        /* 内側（殻の内面から 0.8）は暗い裏地 */
        const dI2 = (x / (rx - 1.35)) ** 2 + ((y - cy) / (ry - 1.35)) ** 2;
        return dI2 < 1 ? C.capeIn : C.fur;
      }));
      /* 襟の毛皮（首の後ろ〜両肩を巻く太い輪。前は首の横まで） */
      S.push(custom([-20, 20, -16, 6, 57, 70], (x, y, z) => {
        if (y > 4.5) return undefined;
        const Rx = 13.6, Ry = 10.4, cy = -2.6, cz = 63.6;
        const rho = Math.sqrt((x / Rx) ** 2 + ((y - cy) / Ry) ** 2);
        const a = Math.atan2(x, -(y - cy));
        const dr = (rho - 1) * (Rx + Ry) / 2, r = 4.5 + 0.9 * (noise(a * 5, z / 3, 0, 51) - 0.5) + 0.8 * teeth(a / (2 * Math.PI) * 26, 53);
        return dr * dr + (z - cz) ** 2 * 1.15 <= r * r ? C.fur : undefined;
      }));
      parts.push({ name: 'cape', pivot: [0, 0, 0], shapes: S, kind: 'cape' });
    }

    /* ---- 腕（肩が支点）：肩の球・上腕・力こぶ・肘・前腕・革の巻き・鋼の腕当て・毛皮の縁・拳 ---- */
    for (const s of [1, -1]) {
      const S = [];
      const E = [s * 24.2, -4.4, 43.6], W = [s * 24.6, 0.4, 32.2];
      S.push(ell(s * 20.2, 0.4, 54.2, 6.5, 6.6, 6.5, C.skin));        // 肩（支点を中心にした球。どう回しても肩が外れない）
      S.push(cap([s * 20.8, 0, 52], E, 5.8, 5.0, C.skin));
      S.push(ell(s * 22.2, 1.4, 48.8, 4.6, 4.4, 5.4, C.skin));
      S.push(ell(...E, 4.9, 5.0, 4.6, C.skin));
      S.push(cap(E, W, 5.0, 5.3, C.skin));
      /* 前腕の革の巻き（肘側〜手首）と鋼の腕当て（外側〜正面を覆う板） */
      const ax = sub(W, E), L = vlen(ax), u = mul(ax, 1 / L);
      const e1 = nrm(sub([s, 0, 0], mul(u, u[0] * s)));
      const e2 = nrm(sub(sub([0, 1, 0], mul(u, u[1])), mul(e1, e1[1])));   // 正面（前腕の軸・外向きと直交化）
      const armLocal = (x, y, z) => {
        const p = [x - E[0], y - E[1], z - E[2]], t = dot(p, u) / L;
        const q = sub(p, mul(u, t * L));
        return { t, r: vlen(q), ang: Math.atan2(dot(q, e2), dot(q, e1)) };
      };
      S.push(custom([s * 24.4 - 8, s * 24.4 + 8, -12, 8, 29, 48], (x, y, z) => {
        const a = armLocal(x, y, z);
        if (a.t < 0.06 || a.t > 1.0) return undefined;
        const rr = lerp(5.6, 5.9, a.t);
        if (a.r > rr + 0.95) return undefined;
        const steelZone = a.ang > -1.05 && a.ang < 2.35 && a.t > 0.13 && a.t < 0.97;
        if (steelZone && a.r <= rr + 0.95) return C.steel;
        return a.r <= rr ? C.lea : undefined;
      }));
      /* 腕当ての肘側の毛皮 */
      S.push(custom([s * 24.4 - 9, s * 24.4 + 9, -13, 6, 38, 50], (x, y, z) => {
        const a = armLocal(x, y, z);
        if (a.t < -0.02 || a.t > 0.2) return undefined;
        const top = 0.035 - 0.07 * teeth((a.ang / (2 * Math.PI) + 0.5) * 19, 61 + s);
        if (a.t < top) return undefined;
        return a.r <= 6.6 + 0.6 * noise(a.ang * 3, a.t * 9, s, 63) ? C.tan : undefined;
      }));
      /* 拳：握った手の塊＋指の付け根の山＋親指 */
      S.push(ell(s * 24.6, 0.8, 28.4, 5.1, 5.6, 4.7, C.skin));
      for (let i = 0; i < 4; i++) S.push(ell(s * (22.6 + i * 1.35), 4.4 - 0.25 * Math.abs(i - 1.5), 26.6, 1.25, 1.55, 1.7, C.skin));
      S.push(cap([s * 21.6, 2.2, 29.8], [s * 22.0, 4.8, 27.6], 1.5, 1.3, C.skin));
      /* キャラの右腕（-x）：上腕の金の腕輪 */
      if (s < 0) {
        const ua = nrm(sub(E, [s * 20.8, 0, 52]));
        S.push(torus([s * 22.4, -1.6, 49.4], ua, 5.5, 0.8, C.gold));
        S.push(torus([s * 23.0, -2.4, 47.9], ua, 5.3, 0.5, C.gold));
      }
      parts.push({ name: s > 0 ? 'armL' : 'armR', side: s, pivot: SHOULDER(s), shapes: S, kind: 'arm', armLocal, foreLen: L });
    }

    /* ---- 肩鎧（キャラの左肩 = +x。腕の 45% だけ付いて回る）：丸いドーム＋張り出した金の縁＋裾広がりの下の板＋角 ---- */
    {
      const S = [];
      S.push(custom([9, 33, -18, 7, 51, 71], (x, y, z) => {
        if (z >= 55.8 && inE(PD_DOME, x, y, z)) return C.steel;
        if (z >= 55.6 && z <= 57.9 && inE([PD_DOME[0], PD_DOME[1], PD_DOME[2], PD_DOME[3] * 1.07, PD_DOME[4] * 1.07, PD_DOME[5] * 1.07], x, y, z)) return C.gold;   // 縁の張り出し
        return undefined;
      }));
      S.push(custom([11, 33, -19, 7, 51, 58], (x, y, z) => {
        if (z < PD_LAME[0] || z > PD_LAME[1] || x < 12.6) return undefined;
        const g = 1 + 0.036 * (PD_LAME[1] - z);
        return ((x - PD_LAME[2]) / (PD_LAME[4] * g)) ** 2 + ((y - PD_LAME[3]) / (PD_LAME[5] * g)) ** 2 <= 1 ? C.steel : undefined;
      }));
      for (const [b, t, r] of PAULDRON_SPIKES) S.push(cap(b, t, r, 0.15, C.bone));
      /* ss: 3 = この部品だけ 3 倍の細かさの格子に焼く（2026-11-22）。ポーズで回したときに紋・傷の細い線が崩れないように（下の voxelizePart 参照） */
      parts.push({ name: 'pauldron', pivot: SHOULDER(1), shapes: S, kind: 'cover', follow: 'armL', ss: 3 });
    }

    /* ---- キャラの右肩（-x）の毛皮（腕の 45% だけ付いて回る）：肩にかぶさる平たい毛皮＋外へ垂れる房 ---- */
    {
      const S = [];
      S.push(custom([-33, -11, -14, 10, 54, 72], (x, y, z) => {
        const m = [-21.4, -2.2, 63.2, 10.2, 10.6, 5.6];
        const dx = (x - m[0]) / m[3], dy = (y - m[1]) / m[4], dz = (z - m[2]) / m[5];
        const a = Math.atan2(dy, dx);
        const sag = 0.55 * Math.max(0, -dx - 0.2) ** 2;               // 外側ほど下へ垂れる
        const bump = 0.1 * (noise(a * 3, dz * 2, 0, 71) - 0.5) + 0.12 * teeth(a / (2 * Math.PI) * 15, 73) * sstep(0.1, -0.6, dz + sag);
        return dx * dx + dy * dy + (dz + sag) ** 2 <= (1 + bump) ** 2 ? C.fur : undefined;
      }));
      for (let i = 0; i < 14; i++) {
        const a = -1.25 + i * 0.27, h = hash(i, 7, 1, 77);
        const ca = Math.cos(a), sa = Math.sin(a);
        const base = [-21.4 - 9.0 * ca, -2.2 + 9.4 * sa, 59.4 - 1.6 * Math.max(0, ca) + 1.0 * h];
        const dir = nrm([-0.5 * ca, 0.35 * sa, -1]);
        S.push(cap(base, add(base, mul(dir, 3.6 + 2.8 * h)), 1.9, 0.2, C.fur));
      }
      parts.push({ name: 'furR', pivot: SHOULDER(-1), shapes: S, kind: 'cover', follow: 'armR' });
    }

    /* ---- 頭（首が支点）：頭蓋・顔・あご・頬・鼻・岩の眉・牙・耳・耳飾り・髪・三つ編み ---- */
    {
      const S = [];
      S.push(ell(0, 4.6, 79.5, 9.6, 10.6, 9.6, C.skin));          // 頭蓋
      S.push(ell(0, 9.6, 74.6, 9.2, 7.4, 8.4, C.skin));           // 顔
      for (const s of [1, -1]) S.push(ell(s * 5.2, 11.4, 72.8, 4.4, 4.8, 3.8, C.skin));   // 頬
      S.push(ell(0, 10.2, 67.6, 9.2, 6.8, 4.7, C.skin));          // 大きなあご
      S.push(ell(0, 13.6, 67.6, 7.4, 3.6, 3.3, C.skin));          // 下唇〜あご先
      S.push(ell(0, 15.7, 74.4, 3.2, 2.3, 2.3, C.skin));          // 鼻
      S.push(ell(0, 14.7, 76.8, 1.9, 1.7, 2.2, C.skin));          // 鼻すじ
      /* 岩のような眉骨（内側が下がった怒り眉） */
      for (const s of [1, -1]) S.push(sbox([s * 4.9, 14.9, 79.6], frame([s * 7.5, -1.8, 2.2], [0, 1, 0.1]), 4.4, 2.0, 2.2, 3, C.stone));
      /* 牙（下あごから上へ反る太い2本）＋小さい歯 */
      for (const s of [1, -1]) {
        S.push(tube([[s * 6.2, 14.2, 67.0], [s * 6.9, 16.3, 69.8], [s * 7.3, 17.2, 72.4], [s * 7.0, 16.9, 74.8]], 1.75, 0.18, C.bone, 1.1));
        S.push(cap([s * 3.5, 15.9, 68.7], [s * 3.6, 16.6, 70.6], 0.7, 0.15, C.bone));
        S.push(cap([s * 1.2, 16.6, 68.9], [s * 1.2, 17.0, 69.9], 0.5, 0.12, C.bone));
      }
      /* 髪：外形より一回り小さい芯（顔・耳まわりをくり抜く）＋平たい毛束（同じくくり抜く） */
      S.push(custom([-19, 19, -24, 15, 47, 96.5], (x, y, z) => (hairCoreIn(x, y, z, 3.0) && !hairOpen(x, y, z) ? C.hairDk : undefined)));
      for (const L of [...hairRings(), ...LOCK_HAND]) {
        const r = ribbon(L.slice(0, 4), L[4], L[5], C.hair, HC, minTh);
        const w = custom(r.bb, (x, y, z) => (hairOpen(x, y, z) ? undefined : r(x, y, z)));
        w.cross = r.cross;
        S.push(w);
      }
      /* 尖った耳（外・後ろ・上へ）と金の耳飾り。髪の後に置いて必ず見えるようにする */
      for (const E of EARS) {
        S.push(leaf(E.b, E.dir, E.n, E.len, 2.9, 0.95, C.skin));
        S.push(torus([E.s * 10.2, 1.4, 72.3], [1, 0, 0], 1.3, 0.48, C.gold));
      }
      { const E = EARS[0]; S.push(ell(...add(add(E.b, mul(E.u, 4.2)), mul(E.n, 0.9)), 0.75, 0.75, 0.75, C.gold)); }   // キャラの左耳だけ金の鋲（片耳のピアス）
      /* 三つ編み（顔の横から胸の前へ）：編み目の玉の連なり＋金の留め具＋先細りの毛先 */
      for (const s of [1, -1]) {
        const B = bezier([[s * 9.6, 6.4, 67.4], [s * 9.4, 9.6, 64.0], [s * 8.8, 11.6, 60.4], [s * 8.4, 12.4, 57.0]], 16);
        for (let i = 0; i <= 8; i++) {
          const p = B.pts[i * 2];
          S.push(ell(p[0] + (i % 2 ? 0.35 : -0.35) * s, p[1], p[2], 1.45, 1.45, 1.25, C.hair));
        }
        S.push(cap([s * 8.8, 11.7, 61.2], [s * 8.5, 12.3, 58.9], 1.75, 1.75, C.gold, true));
        S.push(tube([[s * 8.5, 12.4, 58.8], [s * 8.4, 12.9, 56.2], [s * 8.2, 13.0, 54.0], [s * 7.9, 12.6, 52.2]], 1.6, 0.2, C.hair));
      }
      parts.push({ name: 'head', pivot: NECK, shapes: S, kind: 'head' });
    }
    return parts;
  }

  /* 腰布の裾（方位 th: 0 = 正面）。前の垂れ（V 字）・前横・横後ろ・後ろの 4 枚、間はスリット */
  function skirtHem(th) {
    const at = Math.abs(th);
    const fringe = (u, sd) => 1.9 * teeth(u, sd);
    if (at < 0.42) return 18.2 + 9.4 * (at / 0.42) - fringe(at * 30, 81);
    if (at < 0.48) return 33;
    if (at < 1.27) return 26.6 - fringe(at * 26, 83);
    if (at < 1.33) return 32;
    if (at < 2.36) return 25.4 - fringe(at * 26, 85);
    if (at < 2.42) return 32;
    return 22.8 - fringe(at * 26, 87);
  }
  /* マントの側面の毛束（2026-11-22 追加。真横から見るとマントが平らな板に見えていたのを直す）。
     側面を方位方向に幅 LOCK_W（約 7 単位）の縦に長い毛束に分け、束ごとに中ほどを外へふくらませる（厚みが束ごとに変わる）。
     束の境は高さとともにゆるく波打ち、裾では束ごとにとがった毛先で終わる（capeHem）。
     描画は面の向きで陰影を付けないので、束の立体は色でも描く（TEX.cape）。
     方位 a（0 = 背中の真ん中）と高さ z から、外へのふくらみ off・束の中の位置 u（-1..1）・束の番号 i・重み w を返す。
     背中の真ん中（|a| < 0.35。V 字の毛並みのある所）は現行のまま（重み 0）、外ほど強い（|a| > 0.9 で 1）。
     切れ目を胴の後ろまで引いたので、真横から見えるのは |a| 0〜1.25 の範囲。その大部分に束が出るようにここから始める */
  const LOCK_W = 0.3, LOCK_A = 1.25;
  const lockCoord = (a, z) => {
    const ca = a / LOCK_W + 0.32 * Math.sin(z / 11 + a * 2.2);
    const i = Math.floor(ca);
    return { i, u: (ca - i) * 2 - 1 };
  };
  function capeLock(a, z) {
    const w = sstep(0.35, 0.9, Math.abs(a));
    const { i, u } = lockCoord(a, z);
    const off = w * LOCK_A * (0.75 + 0.5 * hash(i, 11, 0, 401)) * Math.pow(Math.max(0, 1 - u * u), 0.6);
    return { off, w, u, i };
  }
  /* マントの前の切れ目の y（これより前は無し）。縁は大きめの毛束でギザギザ。
     設計図の側面ではマントは胴の後ろに垂れていて、手前に胴の脇・ベルト・腰布が見える。現行は切れ目が胴の奥行きの中ほど（y -6〜-7）にあり、
     真横から見ると胴の脇を肩から裾まで覆う一枚の板になっていた。肩の下（z 47）から腰（z 30）までを 4 単位後ろへ引く。
     膝より下（z 20 未満）は現行の位置（設計図の側面でもマントの裾は脚のすぐ後ろまで来ている） */
  const capeCutBase = (z) => prof(CAPE, z)[4] - 0.9 - 4.0 * sstep(20, 30, z) * sstep(57, 47, z);
  const capeCutY = (x, z) => capeCutBase(z) + 2.4 * teeth(z / 2.3, 47) + 1.0 * (noise(z / 3, x / 4, 0, 49) - 0.5);
  /* 背中の真ん中の輪郭の波（-1.4〜0） */
  const capeBackWave = (z) => -0.7 + 1.4 * (noise(z / 6, 3.1, 0, 419) - 0.5);
  /* マントの裾（方位 a: 0 = 背中の真ん中）。真ん中が V 字に一番長い。
     側面（毛束のある所）は束ごとにとがった毛先で終わる（長さは束ごとに不揃い）。側面の裾は設計図どおり背中より高く（z 11〜15）、
     真横から見て裾が前へ向かって上がる（脚との間にすき間が開く）。背中の真ん中は現行のまま */
  function capeHem(a) {
    const at = Math.abs(a);
    const base = 9.0 + 3.4 * Math.min(1, at / 0.9) + 0.4 * Math.max(0, at - 1.2) - 2.6 * teeth(a * 8.5 + 0.5, 91) + 0.8 * (noise(a * 4, 0, 0, 93) - 0.5);
    const w = sstep(0.55, 1.2, at);
    if (w <= 0) return base;
    const { i, u } = lockCoord(a, 11);
    const side = 14.8 + 1.6 * (hash(i, 9, 0, 415) - 0.5) - 3.2 * Math.pow(1 - Math.abs(u), 1.4) * (0.55 + 0.45 * hash(i, 3, 0, 417));
    return lerp(base, side, w);
  }
  /* 毛皮の輪（すね・足首）：上下の縁が毛先でギザギザ、真ん中がわずかにふくらむ */
  function furRing(cxy, z0, z1, rx, ry, c, seed) {
    const [cx, cy] = cxy, R = Math.max(rx, ry) * 1.15;
    return custom([cx - R, cx + R, cy - R, cy + R, z0 - 2.2, z1 + 2.2], (x, y, z) => {
      const a = Math.atan2(x - cx, y - cy), u = a / (2 * Math.PI) * 17;
      const top = z1 + 1.7 * teeth(u + 0.3, seed), bot = z0 - 1.9 * teeth(u * 1.13 + 0.7, seed + 1);
      if (z > top || z < bot) return undefined;
      const mid = Math.sin(Math.PI * clamp((z - z0) / (z1 - z0), 0, 1));
      const g = 1 + 0.07 * mid + 0.05 * (noise(a * 5, z / 2, 0, seed) - 0.5);
      return ((x - cx) / (rx * g)) ** 2 + ((y - cy) / (ry * g)) ** 2 <= 1 ? c : undefined;
    });
  }
  /* 肩鎧の角 [根元, 先端, 根元の半径] */
  /* 肩鎧の寸法：ドーム [x, y, z, rx, ry, rz]、下の板 [z0, z1, x, y, rx, ry]（下へ行くほど広がる） */
  const PD_DOME = [20.0, -5.6, 60.2, 10.2, 11.0, 10.0];
  const PD_LAME = [51.4, 57.6, 20.8, -5.4, 8.9, 10.6];
  /* 肩鎧の角 [根元, 先端, 根元の半径]（設計図：頭頂の大きな1本＋前後の上向き2本＋外向き3本） */
  const PAULDRON_SPIKES = [
    [[21.4, -6.0, 68.6], [23.6, -6.6, 77.4], 2.9],
    [[24.8, 1.0, 65.6], [28.4, 4.4, 72.6], 2.3],
    [[23.4, -13.6, 64.8], [26.0, -19.6, 69.2], 2.3],
    [[29.2, -4.2, 61.0], [33.4, -3.8, 63.8], 2.0],
    [[28.6, 0.4, 54.8], [32.4, 2.4, 55.4], 1.6],
    [[27.0, -12.6, 55.0], [30.2, -16.4, 55.4], 1.6],
  ];

  /* ================= 格子（パーツごと） ================= */
  const lat = (k) => ({
    cx: (m) => (m + 0.5) / k, cy: (n) => GY0 + (n + 0.5) / k, cz: (l) => (l + 0.5) / k,
    ix: (x) => Math.round(x * k - 0.5), iy: (y) => Math.round((y - GY0) * k - 0.5), iz: (z) => Math.round(z * k - 0.5),
  });
  /* 部品の格子。P.ss（既定 1）倍の細かさで焼ける。ss が奇数なら細かい格子のセル中心の中に元の格子のセル中心がそのまま含まれる
     （細かい添字 j = ss*m + (ss-1)/2 が元の m）。塗りは「ss 個おきの近傍」で判定するので、細かい格子は
     元の格子を 1/ss ボクセルずつずらした ss^3 枚の重ね合わせになり、ずらしていない 1 枚は元の格子と完全に同じ。
     → ニュートラル（回さない）では合成の結果が元と 1 ボクセルも変わらず、回したときだけ最寄りの誤差が ±1/2 → ±1/(2ss) ボクセルに縮む */
  function voxelizePart(P, k) {
    const ss = P.ss || 1;
    k *= ss;
    const L = lat(k);
    P.L = L; P.kk = k;
    const bb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
    for (const s of P.shapes) for (let a = 0; a < 6; a++) bb[a] = a % 2 ? Math.max(bb[a], s.bb[a]) : Math.min(bb[a], s.bb[a]);
    P.m0 = Math.floor(bb[0] * k - 0.5); P.n0 = Math.floor((bb[2] - GY0) * k - 0.5); P.l0 = Math.max(0, Math.floor(bb[4] * k - 0.5));
    P.sx = Math.ceil(bb[1] * k - 0.5) - P.m0 + 1; P.sy = Math.ceil((bb[3] - GY0) * k - 0.5) - P.n0 + 1; P.sz = Math.ceil(bb[5] * k - 0.5) - P.l0 + 1;
    const g = new Uint8Array(P.sx * P.sy * P.sz);
    for (let l = 0; l < P.sz; l++) {
      const z = L.cz(l + P.l0);
      const layer = P.shapes.filter(s => z >= s.bb[4] && z <= s.bb[5]);
      if (!layer.length) continue;
      for (let n = 0; n < P.sy; n++) {
        const y = L.cy(n + P.n0);
        const row = layer.filter(s => y >= s.bb[2] && y <= s.bb[3]);
        if (!row.length) continue;
        for (let m = 0; m < P.sx; m++) {
          const x = L.cx(m + P.m0);
          let c = 0;
          for (const s of row) { if (x < s.bb[0] || x > s.bb[1]) continue; const r = s(x, y, z); if (r !== undefined) c = r; }
          g[(l * P.sy + n) * P.sx + m] = c;
        }
      }
    }
    P.grid = g;
    P.at = (m, n, l) => {
      m -= P.m0; n -= P.n0; l -= P.l0;
      return (m < 0 || n < 0 || l < 0 || m >= P.sx || n >= P.sy || l >= P.sz) ? 0 : P.grid[(l * P.sy + n) * P.sx + m];
    };
  }

  /* ================= テクスチャ（パーツの格子に焼き込む） =================
     表面から深さ 2 ボクセルまでの殻を、設計座標の「模様の場」で塗る。
     どの面が見えるかは姿勢で変わるので、ニュートラルで隠れている面（腕の下の胴など）も塗っておく。
     深さ 2 まで塗るのは、ポーズで回したときに最寄りのボクセルが 1 段内側に落ちても模様が抜けないようにするため。 */
  function paintPart(P, k, world) {
    if (!P.tex) return;
    /* 近傍は ss 個おき（細かい格子でも「1 ボクセル隣」の意味を元の格子と同じにする。voxelizePart 参照） */
    const ss = P.ss || 1, L = P.L, base = P.grid.slice(), { sx, sy, sz } = P;
    const I = (m, n, l) => (l * sy + n) * sx + m;
    const dX = ss, dY = ss * sx, dZ = ss * sx * sy;
    const dist = new Uint8Array(base.length).fill(255);
    let front = [];
    for (let l = 0; l < sz; l++) for (let n = 0; n < sy; n++) for (let m = 0; m < sx; m++) {
      const i = I(m, n, l);
      if (!base[i]) { dist[i] = 0; continue; }
      if (m < ss || n < ss || l < ss || m >= sx - ss || n >= sy - ss || l >= sz - ss ||
        !base[i - dX] || !base[i + dX] || !base[i - dY] || !base[i + dY] || !base[i - dZ] || !base[i + dZ]) { dist[i] = 1; front.push(i); }
    }
    for (let d = 2; d <= 2; d++) {
      const next = [];
      for (const i of front) {
        for (const j of [i - dX, i + dX, i - dY, i + dY, i - dZ, i + dZ]) if (j >= 0 && j < base.length && dist[j] === 255 && base[j]) { dist[j] = d; next.push(j); }
      }
      front = next;
    }
    const B = (m, n, l) => (m < 0 || n < 0 || l < 0 || m >= sx || n >= sy || l >= sz) ? 0 : base[I(m, n, l)];
    const T = { k, vox: 1 / k, B: null, W: world, dist: 0 };
    for (let l = 0; l < sz; l++) for (let n = 0; n < sy; n++) for (let m = 0; m < sx; m++) {
      const i = I(m, n, l), d = dist[i];
      if (d === 0 || d === 255) continue;
      T.m = m; T.n = n; T.l = l; T.dist = d;
      T.x = L.cx(m + P.m0); T.y = L.cy(n + P.n0); T.z = L.cz(l + P.l0); T.col = base[i];
      T.B = (dm, dn, dl) => B(m + dm * ss, n + dn * ss, l + dl * ss);
      const c = P.tex(T);
      if (c !== undefined) P.grid[i] = c;
    }
    /* くぼみ（AO）と角の照り：ニュートラルの合成で、表面の周り 52 点（2 距離 × 26 方向）の埋まり具合を見る。
       平らな面で約 5 割。深いくぼみ（脇・あごの下・ベルトの際・毛束の奥）は 1〜2 段暗く、とがった角は金属だけ 1 段明るく */
    const L2 = P.L;
    for (let l = 0; l < sz; l++) for (let n = 0; n < sy; n++) for (let m = 0; m < sx; m++) {
      const i = I(m, n, l);
      if (dist[i] !== 1) continue;
      const col = P.grid[i], dk = AO_DARK[col], lt = EDGE_LIGHT[col];
      if (dk === undefined && lt === undefined) continue;
      const x = L2.cx(m + P.m0), y = L2.cy(n + P.n0), z = L2.cz(l + P.l0);
      let occ = 0;
      for (const d of AO_DIRS) for (const r of [1.4, 2.8]) if (world.at(x + d[0] * r, y + d[1] * r, z + d[2] * r)[0]) occ++;
      const f = occ / (AO_DIRS.length * 2);
      if (dk !== undefined && f > 0.66) P.grid[i] = f > 0.76 && AO_DARK[dk] !== undefined ? AO_DARK[dk] : dk;
      else if (lt !== undefined && f < 0.3) P.grid[i] = lt;
    }
  }
  const AO_DIRS = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a || b || c) AO_DIRS.push(nrm([a, b, c]));
  /* 1 段暗い色（くぼみ用）と 1 段明るい色（角の照り用） */
  const AO_DARK = {}, EDGE_LIGHT = {};
  [['skinHi', 'skinLt'], ['skinLt', 'skin'], ['skin', 'skinSh'], ['skinSh', 'skinDk'], ['skinDk', 'skinLine'],
    ['hairHi', 'hairLt'], ['hairLt', 'hair'], ['hair', 'hairDk'], ['hairDk', 'hairDeep'],
    ['furHi', 'furLt'], ['furLt', 'fur'], ['fur', 'furDk'], ['furDk', 'furDeep'], ['capeIn', 'capeInDk'],
    ['tanHi', 'tanLt'], ['tanLt', 'tan'], ['tan', 'tanDk'], ['tanDk', 'tanDeep'],
    ['leaLt', 'lea'], ['lea', 'leaDk'], ['leaDk', 'leaDeep'], ['bootLt', 'boot'], ['boot', 'bootDk'],
    ['steelHi', 'steelLt'], ['steelLt', 'steel'], ['steel', 'steelDk'], ['steelDk', 'steelDeep'],
    ['goldLt', 'gold'], ['gold', 'goldDk'], ['goldDk', 'goldDeep'], ['bone', 'boneSh'], ['boneSh', 'boneDk'],
    ['stoneLt', 'stone'], ['stone', 'stoneDk']].forEach(([a, b]) => { AO_DARK[C[a]] = C[b]; });
  [['steel', 'steelLt'], ['steelLt', 'steelHi'], ['steelDk', 'steel'], ['gold', 'goldLt'], ['goldLt', 'goldHi'], ['goldDk', 'gold'],
    ['bone', 'bone'], ['boneSh', 'bone'], ['stone', 'stoneLt'], ['lea', 'leaLt'], ['boot', 'bootLt']].forEach(([a, b]) => { EDGE_LIGHT[C[a]] = C[b]; });

  /* ================= 姿勢（変換） ================= */
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const mm = (A, B) => { const R = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return R; };
  const mv = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
  const mtv = (A, v) => [A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2], A[2] * v[0] + A[5] * v[1] + A[8] * v[2]];
  const rigid = (pivot, R, T) => ({
    fwd: (p) => add(add(pivot, mv(R, sub(p, pivot))), T),
    inv: (p) => add(pivot, mtv(R, sub(sub(p, T), pivot))),
  });
  const limb = (v) => (typeof v === 'number' ? { swing: v, spread: 0 } : { swing: (v && v.swing) || 0, spread: (v && v.spread) || 0 });
  function xforms(pose, T) {
    const X = {};
    const armR = (s, a, f = 1) => mm(Rx(a.swing * f), Ry(-s * a.spread * f));
    const aL = limb(pose.armL), aR = limb(pose.armR);
    X.armL = rigid(SHOULDER(1), armR(1, aL), T);
    X.armR = rigid(SHOULDER(-1), armR(-1, aR), T);
    X.pauldron = rigid(SHOULDER(1), armR(1, aL, 0.45), T);
    X.furR = rigid(SHOULDER(-1), armR(-1, aR, 0.45), T);
    X.legL = rigid(HIP(1), Rx(pose.legL || 0), T);
    X.legR = rigid(HIP(-1), Rx(pose.legR || 0), T);
    X.body = rigid([0, 0, 0], Rx(0), T);
    /* マント：脚を後ろへ振ったぶん、下の方だけ後ろへ逃がす（せん断。z は変わらないので逆変換は厳密） */
    const back = Math.max(0, -(pose.legL || 0), -(pose.legR || 0)) * 9;
    const g = (z) => (z < 40 ? Math.pow((40 - z) / 34, 1.3) : 0);
    X.cape = { fwd: (p) => [p[0] + T[0], p[1] - back * g(p[2]) + T[1], p[2] + T[2]], inv: (p) => { const z = p[2] - T[2]; return [p[0] - T[0], p[1] - T[1] + back * g(z), z]; } };
    /* 頭：首を支点に回す。背中へ垂れる髪は根元ほど頭に付いて回る（z 50→63 で 0→1 に重みが増える） */
    const hp = pose.headPitch || 0, w = (z) => sstep(50, 63, z);
    X.head = {
      fwd: (p) => add(add(NECK, mv(Rx(hp * w(p[2])), sub(p, NECK))), T),
      inv: (p) => {
        const r = sub(sub(p, T), NECK);
        let q = add(NECK, mtv(Rx(hp), r));
        for (let it = 0; it < 4; it++) q = add(NECK, mtv(Rx(hp * w(q[2])), r));
        return q;
      },
    };
    return X;
  }

  /* ================= 合成 ================= */
  function compose(prep, pose, withOwner) {
    const { k, parts } = prep, L = lat(k), nz = Math.round(DH * k);
    /* 接地：足が浮いた（沈んだ）ぶんだけ全身を上下させる */
    let T = [0, 0, 0];
    {
      const X0 = xforms(pose, [0, 0, 0]);
      let minZ = Infinity;
      for (const P of parts) {
        if (P.kind !== 'leg') continue;
        const f = X0[P.name].fwd, PL = P.L;
        for (let l = 0; l < Math.min(P.sz, Math.ceil(9 * P.kk)); l++) for (let n = 0; n < P.sy; n++) for (let m = 0; m < P.sx; m++) {
          if (!P.grid[(l * P.sy + n) * P.sx + m]) continue;
          minZ = Math.min(minZ, f([PL.cx(m + P.m0), PL.cy(n + P.n0), PL.cz(l + P.l0)])[2]);
        }
      }
      T = [0, 0, 0.5 / k - minZ];
    }
    const X = xforms(pose, T);
    /* ポーズ後の外接箱（パーツの箱の 8 隅を変換。頭の髪の重み付き回転ぶんは余白で吸収） */
    let hx = HALF_X, hyN = HALF_Y, hyP = HALF_Y, maxZ = 0;
    const boxes = parts.map(P => {
      const PL = P.L, h = 0.5 / P.kk;
      const x0 = PL.cx(P.m0) - h, x1 = PL.cx(P.m0 + P.sx - 1) + h, y0 = PL.cy(P.n0) - h, y1 = PL.cy(P.n0 + P.sy - 1) + h, z0 = PL.cz(P.l0) - h, z1 = PL.cz(P.l0 + P.sz - 1) + h;
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const cx of [x0, x1]) for (const cy of [y0, y1]) for (const cz of [z0, z1]) {
        const p = X[P.name].fwd([cx, cy, cz]);
        for (let a = 0; a < 3; a++) { b[a * 2] = Math.min(b[a * 2], p[a]); b[a * 2 + 1] = Math.max(b[a * 2 + 1], p[a]); }
      }
      const pad = P.kind === 'head' || P.kind === 'cape' ? 3 : 1;
      for (let a = 0; a < 3; a++) { b[a * 2] -= pad; b[a * 2 + 1] += pad; }
      hx = Math.max(hx, -b[0], b[1]); hyN = Math.max(hyN, GY0 - b[2]); hyP = Math.max(hyP, b[3] - GY0); maxZ = Math.max(maxZ, b[5]);
      return b;
    });
    const NX = 2 * Math.ceil(hx * k), NY = 2 * Math.ceil(Math.max(hyN, hyP) * k);
    const M0 = -NX / 2, N0 = -NY / 2;
    const out = new Uint8Array(NX * NY * nz), own = withOwner ? new Uint8Array(NX * NY * nz) : null;
    parts.forEach((P, pi) => {
      const b = boxes[pi], inv = X[P.name].inv, PL = P.L;
      const ma = Math.max(M0, Math.floor(b[0] * k - 0.5)), mb = Math.min(M0 + NX - 1, Math.ceil(b[1] * k - 0.5));
      const na = Math.max(N0, Math.floor((b[2] - GY0) * k - 0.5)), nb = Math.min(N0 + NY - 1, Math.ceil((b[3] - GY0) * k - 0.5));
      const la = Math.max(0, Math.floor(b[4] * k - 0.5)), lb = Math.min(nz - 1, Math.ceil(b[5] * k - 0.5));
      for (let l = la; l <= lb; l++) for (let n = na; n <= nb; n++) for (let m = ma; m <= mb; m++) {
        const q = inv([L.cx(m), L.cy(n), L.cz(l)]);
        const c = P.at(PL.ix(q[0]), PL.iy(q[1]), PL.iz(q[2]));     // 部品の格子（細かい格子なら細かい添字）の最寄り
        if (!c) continue;
        const i = (l * NY + (n - N0)) * NX + (m - M0);
        out[i] = c; if (own) own[i] = pi + 1;
      }
    });
    /* 実際に埋まった範囲で、中心を保ったまま切り詰める（ニュートラルの大きさより小さくはしない） */
    let ex = Math.ceil(HALF_X * k), ey = Math.ceil(HALF_Y * k);
    for (let l = 0; l < nz; l++) for (let n = 0; n < NY; n++) for (let m = 0; m < NX; m++) {
      if (!out[(l * NY + n) * NX + m]) continue;
      ex = Math.max(ex, m + M0 + 1, -(m + M0)); ey = Math.max(ey, n + N0 + 1, -(n + N0));
    }
    const nx = 2 * ex, ny = 2 * ey, data = new Uint8Array(nx * ny * nz), owner = own ? new Uint8Array(nx * ny * nz) : null;
    let count = 0;
    for (let l = 0; l < nz; l++) for (let n = 0; n < ny; n++) for (let m = 0; m < nx; m++) {
      const sm = m - ex - M0, sn = n - ey - N0;
      if (sm < 0 || sn < 0 || sm >= NX || sn >= NY) continue;
      const c = out[(l * NY + sn) * NX + sm];
      if (!c) continue;
      const i = (l * ny + n) * nx + m;
      data[i] = c; if (owner) owner[i] = own[(l * NY + sn) * NX + sm]; count++;
    }
    return { nx, ny, nz, data, owner, count, ex, ey };
  }

  /* ================= 組み立て ================= */
  const cache = new Map();
  function prepare(nzTarget) {
    if (cache.has(nzTarget)) return cache.get(nzTarget);
    const k = nzTarget / DH;
    const parts = makeParts(1 / k);
    for (const P of parts) { voxelizePart(P, k); P.tex = TEX[P.kind] ? TEX[P.kind](P) : null; }
    const prep = { k, parts };
    /* テクスチャの文脈：ニュートラルの合成（他パーツとの接触の影などに使う） */
    const W0 = compose(prep, {}, true), L = lat(k);
    const world = {
      at: (x, y, z) => {
        const m = L.ix(x) + W0.ex, n = L.iy(y) + W0.ey, l = L.iz(z);
        if (m < 0 || n < 0 || l < 0 || m >= W0.nx || n >= W0.ny || l >= W0.nz) return [0, 0];
        const i = (l * W0.ny + n) * W0.nx + m;
        return [W0.data[i], W0.owner[i] ? parts[W0.owner[i] - 1].name : ''];
      },
    };
    for (const P of parts) paintPart(P, k, world);
    cache.set(nzTarget, prep);
    return prep;
  }

  /* ================= テクスチャ工程（パーツの種類ごと） =================
     どれも「ニュートラル姿勢の設計座標で評価する模様の場」。T.B は自パーツの塗る前の格子の近傍、
     T.W.at はニュートラルの合成（他パーツとの接触の影に使う）。戻り値 undefined は「塗らない」。 */
  const TEX = {};
  const FURP = { base: C.fur, lt: C.furLt, hi: C.furHi, dk: C.furDk, deep: C.furDeep };
  const TANP = { base: C.tan, lt: C.tanLt, hi: C.tanHi, dk: C.tanDk, deep: C.tanDeep };
  const segD = (px, pz, x0, z0, x1, z1) => {
    const vx = x1 - x0, vz = z1 - z0, t = clamp(((px - x0) * vx + (pz - z0) * vz) / (vx * vx + vz * vz), 0, 1);
    return Math.hypot(px - x0 - vx * t, pz - z0 - vz * t);
  };
  /* 毛皮：縦に流れる房（大きなムラ）＋細い毛筋。下向きの毛先は暗く、上向きの面は明るく */
  function furTex(T, F, seed, flow = 7, soft = false) {
    const { x, y, z } = T;
    if (!T.B(0, 0, -1)) return hash(Math.round(x * T.k), Math.round(y * T.k), 0, seed) > 0.4 ? F.dk : F.deep;   // 毛先
    const n = noise(x / 1.6, y / 1.6, z / flow, seed);              // 房（縦に長いムラ）
    const f = noise(x / 0.85, y / 0.85, z / (flow * 0.7), seed + 1);  // 毛筋
    if (soft) {                                                    // 生成りの毛皮：明るい毛筋が主で、暗い斑は控えめ
      if (n > 0.64) return f > 0.5 ? F.hi : F.lt;
      if (n < 0.24 && f < 0.45) return F.dk;
      if (f > 0.7) return F.lt;
      return F.base;
    }
    if (n > 0.66) return f > 0.55 ? F.hi : F.lt;
    if (n < 0.28) return f < 0.4 ? F.deep : F.dk;
    if (f > 0.72) return F.lt;
    if (f < 0.24) return F.dk;
    return F.base;
  }
  /* 金：上向きは明るく、下向きは暗く */
  const goldShade = (T) => (!T.B(0, 0, 1) ? C.goldLt : !T.B(0, 0, -1) ? C.goldDk : undefined);

  /* ---- 頭：目・口・鼻・傷・眉の岩肌・耳・牙・髪の毛流れ・三つ編み ---- */
  TEX.head = (P) => {
    const locks = P.shapes.filter(s => s.cross);
    /* 毛束：片側の縁は深い影（重なりの下）、反対側は細い暗線。上寄りに太いつやの帯、中にさらに明るい芯 */
    function lockTex(c, i) {
      if (c.s > 0.8) return C.hairDeep;
      if (c.s < -0.88) return C.hairDk;
      if (c.t < 0.06) return C.hairDk;
      const s0 = -0.28 + 0.12 * Math.sin(i * 2.3), d = Math.abs(c.s - s0);
      if (c.t > 0.1 && c.t < 0.78 && d < 0.3) return d < 0.11 && c.t > 0.2 && c.t < 0.6 ? C.hairHi : C.hairLt;
      if (c.t > 0.9 && c.s < 0.3) return C.hairLt;
      return undefined;
    }
    /* 芯（毛束のすき間から見える奥）：暗めの地に、上から下へ流れる毛筋 */
    function massTex(x, y, z) {
      const th = Math.atan2(x, y + 2), tw = th + 0.004 * (90 - z) * Math.sign(th);
      const u = tw / (2 * Math.PI) * 30, f = u - Math.floor(u);
      if (f < 0.2) return C.hairDeep;
      if (f > 0.45 && f < 0.7) return C.hair;
      return C.hairDk;
    }
    let k0 = 1;
    return (T) => {
      k0 = T.k;
      const { x, y, z, col } = T, ax = Math.abs(x), s = x < 0 ? -1 : 1;
      if (col === C.skin) {
        /* 燃える吊り目（内側が下がる）＋まわりに落ちる光。
           見下ろしでは目の上側が岩眉に隠れるので、下側へ大きめに取る（上 1.05・下 1.5）。
           光は 2 段：目の縁のすぐ外に橙（eyeHalo）、その外に黄緑の照り返し（eyeGlow）。眉の下の影はこの光が上書きする */
        if (y > 10.5) {
          const u = ax - 4.6, v = z - 76.3 - 0.22 * u;
          const e = (u / 2.8) ** 2 + (v / (v > 0 ? 1.05 : 1.5)) ** 2;
          if (e <= 1) return e < 0.16 ? C.eyeHot : e < 0.46 ? C.eyeCore : e < 0.8 ? C.eye : C.eyeRim;
          if (e <= 1.55 && v > -2.1) return C.eyeHalo;
          if (e <= 2.5 && v > -2.6) return C.eyeGlow;
        }
        /* 傷：キャラの左の眉から頬へ走る大きな傷、反対の頬とあごに小さな傷 */
        if (y > 7 && (segD(x, z, 2.4, 83.6, 7.9, 70.6) < 0.5 || segD(x, z, -7.4, 71.6, -5.6, 69.4) < 0.38 || segD(x, z, 2.0, 66.8, 3.0, 64.6) < 0.36)) return C.scar;
        if (y > 12.4 && ax < 5.9) {
          const zm = 69.95 - 0.035 * x * x;                       // への字の口
          if (Math.abs(z - zm) < 0.48) return C.mouth;
          if (z < zm - 0.48 && z > zm - 1.5) return C.skinLt;    // 下唇
        }
        if (y > 14.6 && (Math.abs(x) - 1.35) ** 2 + (z - 73.15) ** 2 < 0.62 ** 2) return C.skinLine;   // 鼻の穴
        if (y > 12 && ax < 1.7 && z > 79.2 && z < 82.4 && Math.abs(ax - 0.75) < 0.36) return C.skinDk;  // 眉間のしわ
        /* 耳：内側のくぼみと縁 */
        for (const E of EARS) {
          if (E.s !== s || ax < 8.4) continue;
          const p = sub([x, y, z], E.b), t = dot(p, E.u);
          if (t < 0.4 || t > E.len) continue;
          const perp = vlen(sub(p, mul(E.u, t)));
          if (perp > 3.2) continue;
          if (t > 1.2 && t < 7.2 && perp < 1.3 && dot(sub(p, mul(E.u, t)), E.n) > 0) return C.skinSh;   // 耳の内側のくぼみ
          if (t > 8.4) return C.skinLt;
          return undefined;
        }
        const up = T.B(0, 0, 1);
        if (up === C.hair || up === C.stone) return C.skinSh;     // 髪・眉の下に落ちる影
        if (!T.B(0, 0, -1) && z < 66.5) return C.skinSh;          // あごの下
        if (ax > 8.0 && y > 6 && z < 75) return C.skinSh;          // 顔の横は少し沈める（7.2 → 8.0：顔の幅を細く見せない）
        /* 顔の正面の面を持ち上げる（見下ろしの正面で顔が暗く沈まないように）：
           額の中央・頬骨・鼻すじ・あご先はいちばん明るく、ほかの正面は一段明るく。鼻の脇（ほうれい線）だけ地のまま残して立体を保つ */
        if (y > 8.5 && z > 63.8 && z < 86 && ax < 7.6) {
          if (ax > 1.9 && ax < 3.6 && z > 69.8 && z < 73.6) return undefined;
          if (z < 71.2 && ax > 4.6 && z > 66.6) return undefined;                  // あごの横（下あごの張り）も地のまま
          if ((((ax - 5.2) / 2.4) ** 2 + ((z - 73.3) / 0.95) ** 2 <= 1) ||
            (ax < 1.3 && z > 74.6 && z < 79.4) ||
            (z > 82.4 && ax < 4.2) ||
            ((ax / 3.4) ** 2 + ((z - 65.4) / 1.0) ** 2 <= 1)) return C.skinHi;
          return C.skinLt;
        }
        return undefined;
      }
      if (col === C.stone) {
        if (y > 7 && segD(x, z, 2.4, 83.6, 7.9, 70.6) < 0.5) return C.scar;
        /* 岩のひびは細く少なめに（黒い斑点で眉が重く暗く見えていた）。下端の暗い縁は残して肌と切り分ける */
        /* 目の真上の下端は目の光を受けて橙に照る（見下ろしで目の上側が眉に隠れても、光る帯として目が大きく読める） */
        if (y > 13.2 && Math.abs(ax - 4.7) < 2.9 && T.B(0, 0, -1) !== C.stone) return C.stoneGlow;
        if (Math.abs(noise(x / 1.7, y / 1.7, z / 1.7, 111) - 0.5) < 0.03) return C.stoneLine;
        if (!T.B(0, 0, 1)) return C.stoneLt;
        if (!T.B(0, 0, -1)) return C.stoneDk;
        return noise(x / 2, y / 2, z / 2, 113) > 0.55 ? C.stoneLt : undefined;
      }
      if (col === C.bone) {
        if (z < 69.3) return C.boneSh;
        if (z > 73.6) return C.boneSh;
        return T.B(0, 1, 0) ? C.boneSh : undefined;
      }
      if (col === C.gold) {
        if (z < 62) return Math.floor(z * 1.7) % 2 ? C.goldLt : C.goldDk;   // 三つ編みの留め具の溝
        return goldShade(T);
      }
      if (col === C.hair || col === C.hairDk) {
        const below = T.B(0, 0, -1);
        if (below && below !== C.hair && below !== C.hairDk && below !== C.gold) return C.hairDeep;     // 顔・耳に触れる下端の影
        /* 三つ編み：斜めの編み目 */
        if (y > 5 && z < 67.8 && ax > 6.4 && ax < 11.6) {
          if (z < 58.9) return Math.abs(Math.sin(z * 2.4 + ax)) > 0.8 ? C.hairLt : undefined;
          const v = (z * 1.3 + (y - 9) * 0.9 * (Math.round(z * 1.3) % 2 ? 1 : -1)) % 1;
          return v < 0.3 ? C.hairDk : v > 0.7 ? C.hairLt : undefined;
        }
        for (let i = locks.length - 1; i >= 0; i--) {
          const L = locks[i], b = L.bb;
          if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue;
          const c = L.cross(x, y, z);
          if (c) return lockTex(c, i);
        }
        return col === C.hairDk ? massTex(x, y, z) : undefined;
      }
      return undefined;
    };
  };

  /* ---- 胴：筋肉の線・接触の影・ベルト（縁・縫い目・鋲）・たすき・バックルの紋・毛皮の縁・牙・腰布 ---- */
  TEX.body = () => (T) => {
    const { x, y, z, col } = T, ax = Math.abs(x);
    const sashD = Math.abs(z - (51.0 + 0.464 * x));
    if (col === C.skin) {
      const up = T.B(0, 0, 1);
      if (up && up !== C.skin) return C.skinSh;                     // 首飾り・たすき・毛皮の下
      const ov = T.W.at(x, y, z + 2.0);
      if (ov[1] === 'head') return z > 57 ? C.skinDk : C.skinSh;     // あご・髪の下（首）
      if (ov[1] === 'cape' || ov[1] === 'furR' || ov[1] === 'pauldron') return C.skinSh;
      if (y > 6) {
        for (const m of PECS) {                                     // 胸の下の縁
          const d = Math.sqrt(((x - m[0]) / (m[3] + 0.6)) ** 2 + ((z - m[2]) / (m[5] + 0.6)) ** 2);
          if (z < m[2] - 1.2 && Math.abs(x - m[0]) < m[3] * 0.92 && Math.abs(d - 1) < 0.09) return C.skinLine;
        }
        if (ax < 0.5 && z > 46.5 && z < 57.5) return C.skinDk;        // 胸骨
        if (z > 45.6 && z < 50.6 && ax < 6.4 && (Math.abs(z - 48.4) < 0.38 || Math.abs(ax - 3.3) < 0.34)) return C.skinDk;   // 腹筋
        if (ax > 10.6 && z > 44.5 && z < 52 && ((z - 44.5) - (ax - 10.6) * 1.3 + 30) % 2.6 < 0.5) return C.skinDk;     // 脇腹
        for (const m of PECS) if (Math.hypot(x - m[0] * 0.95, z - 55.6) < 2.0 && y > 14) return C.skinLt;               // 胸の張り
      }
      return undefined;
    }
    if (col === C.lea) {
      if (z < 37.2 && !bodyIn(x, y, z, 1.45)) {                     // 腰布
        const yc = 1.2, t = clamp((37 - z) / 17, 0, 1), rx = lerp(14.7, 16.4, t), ry = lerp(13.6, 15.2, t);
        const dO = (x / rx) ** 2 + ((y - yc) / ry) ** 2;
        if (dO < 0.84) return C.leaDeep;                            // 裏側（スリットからのぞく）
        const th = Math.atan2(x, y - yc), at = Math.abs(th), hm = skirtHem(th);
        if (z < hm + 3.3 || z > 34.2) return furTex(T, TANP, 141, 4.2, true);   // 裾と上端の生成りの毛皮
        const fold = Math.sin(th * 17 + 3.0 * noise(th * 3, z / 5, 0, 143)), wr = noise(th * 9, z / 1.6, 0, 145);
        if (at < 0.42) return fold > 0.82 ? C.leaDeep : wr > 0.7 ? C.lea : C.leaDk;   // 前の垂れは濃い革
        return fold > 0.85 ? C.leaDk : wr > 0.72 ? C.leaLt : undefined;
      }
      if (z >= 36.3 && z <= 42.7 && sashD > 1.9) {                // ベルト
        const th = Math.atan2(x, y - 1.5);
        for (const sx of [6.6, 9.8, 12.4]) for (const sg of [1, -1]) if (Math.hypot(x - sg * sx, z - 39.5) < 0.95 && y > 5) return Math.hypot(x - sg * sx, z - 39.8) < 0.45 ? C.goldHi : C.gold;
        if (y < 5 && Math.hypot(((th + 7) % 0.5) * 14 - 3.5, z - 39.5) < 0.9) return C.gold;
        if (z < 37.0 || z > 42.0) return C.leaDk;
        if ((Math.abs(z - 37.55) < 0.3 || Math.abs(z - 41.45) < 0.3) && Math.round(th * 15 * T.k) % 2 === 0) return C.leaStitch;
        return noise(x / 1.6, y / 1.6, z / 1.6, 151) > 0.66 ? C.leaLt : undefined;
      }
      if (z > 40) {                                                 // たすき
        if (sashD > 1.25) return C.leaDk;
        const along = x * 0.906 + (z - 51) * 0.42;
        if (y > 4 && sashD < 0.75 && Math.abs(((along + 60) % 4.4) - 2.2) < 0.62) return C.gold;   // 鋲
        if (sashD < 0.3 && x < 3 && Math.round(along * T.k) % 2 === 0) return C.leaStitch;
        return noise(x / 1.6, y / 1.6, z / 1.6, 153) > 0.68 ? C.leaLt : undefined;
      }
      return undefined;
    }
    if (col === C.gold) {
      if (y > 14 && z > 34 && z < 45 && ax < 5.2) {                 // 丸いバックル：縁＋渦の紋＋舌
        const r = Math.hypot(x, z - 39.6), a = Math.atan2(z - 39.6, x);
        if (r > 4.25) return C.goldDk;
        if (r > 3.55) return C.goldLt;
        if (y < 16.0) return undefined;
        const sp = 0.9 + 2.4 * (((a + Math.PI * 1.25) / (2 * Math.PI)) % 1);
        if (Math.abs(r - sp) < 0.42 && r > 0.8) return C.goldDeep;
        if (Math.abs(z - 39.6) < 0.5 && x < -0.6 && x > -3.2) return C.goldDeep;
        if (x + (z - 39.6) > 2.2) return C.goldHi;
        return undefined;
      }
      if (z > 52 && z < 57.5 && x > 3) {                           // たすきの金具（四角い枠の穴）
        if (Math.abs(x - 5.8) < 0.9 && Math.abs(z - 54.4 - 0.464 * (x - 5.8)) < 1.0 && y > 16.2) return C.leaDeep;
        return goldShade(T);
      }
      return C.goldDk;                                              // 首飾りの玉
    }
    if (col === C.tan) return furTex(T, TANP, 161, 3.6, true);
    if (col === C.bone) return z > 56.6 + 0.09 * x * x ? C.boneSh : (T.B(0, 1, 0) ? C.boneSh : undefined);
    return undefined;
  };

  /* ---- マント：毛皮の房と毛筋、背中の V 字の流れ、髪の下の影、裏地のひだ ---- */
  TEX.cape = () => (T) => {
    const { x, y, z, col } = T;
    if (col === C.capeIn) {
      const [, cy] = prof(CAPE, z), a = Math.atan2(x, -(y - cy));
      const band = Math.sin(a * 9 + 3 * noise(a * 2, z / 10, 0, 131));
      return band > 0.55 ? C.capeInDk : undefined;
    }
    if (col === C.fur) {
      const ov = T.W.at(x, y, z + 1.6);
      if (ov[1] === 'head') return C.furDeep;                       // 髪の下に落ちる影
      const [, cy] = prof(CAPE, Math.min(z, 70)), a = Math.atan2(x, -(y - cy)), at = Math.abs(a);
      /* 前の縁：切れ目のまわり約 3 単位は裏地がのぞく暗い臙脂の帯（設計図の正面・側面で縁に見える裏地）。
         帯より前へ飛び出した毛束の先は毛皮のまま。襟（z 57 以上）にはかけない */
      if (z < 56 && Math.abs(x) > 12) {
        const cb = capeCutBase(z);
        if (y > cb - 1.9 && y < cb + 1.1) return noise(x / 1.2, y / 1.2, z / 3.5, 421) > 0.62 ? C.capeInDk : C.capeIn;
      }
      if (y < cy && at < 1.0) {                                     // 背中の毛並みの V 字
        for (const z0 of [36.5, 43]) if (Math.abs(z - (z0 + 12.5 * at)) < 0.55 + 0.25 * noise(a * 6, z, 0, 133)) return C.furDk;
      }
      /* 側面の毛束：束の中ほどに明るい面、反対側は一段沈め、束の分かれ目は暗い線、裾に近い毛先は暗く。
         切り替えは束単位でまだらに（背中の真ん中の塗りは現行のまま） */
      const lk = capeLock(a, Math.min(z, 70));
      if (lk.w > 0.3 && hash(lk.i, 0, 0, 405) < lk.w * 1.5) {
        const su = lk.u * (a < 0 ? -1 : 1), ag = Math.abs(lk.u);
        if (!T.B(0, 0, -1)) return hash(Math.round(x * T.k), Math.round(y * T.k), 0, 409) > 0.35 ? C.furDeep : C.furDk;   // 毛先の下
        if (ag > 0.86) return C.furDeep;                                                       // 束の分かれ目
        const f = noise(x / 0.8, y / 0.8, z / 3.2, 407);                                       // 細い毛筋（控えめ）
        if (z < capeHem(a) + 2.4) return f > 0.7 ? C.fur : C.furDk;                            // 毛先へ向かって暗く
        if (ag > 0.68) return f > 0.72 ? C.fur : C.furDk;
        if (su > -0.62 && su < 0.02) return f > 0.52 ? C.furHi : C.furLt;                      // 束の明るい面
        if (su > 0.3) return f > 0.7 ? C.furLt : C.fur;
        return f < 0.2 ? C.furDk : f > 0.78 ? C.furLt : C.fur;
      }
      return furTex(T, FURP, 135, 11);
    }
    return undefined;
  };

  /* ---- 腕：筋肉の線・拳の指・接触の影・鋼の腕当て（縁・溝・傷・鋲）・革の巻き・毛皮・金の腕輪 ---- */
  TEX.arm = (P) => (T) => {
    const { x, y, z, col } = T, s = P.side, ax = Math.abs(x);
    if (col === C.skin) {
      const ov = T.W.at(x, y, z + 1.8);
      if (ov[1] === 'pauldron' || ov[1] === 'furR' || ov[1] === 'cape') return C.skinSh;
      const up = T.B(0, 0, 1);
      if (up && up !== C.skin) return C.skinSh;
      if (z < 33.5) {                                               // 拳
        for (let i = 0; i < 3; i++) { const bx = 22.6 + 1.35 * i + 0.675; if (Math.abs(ax - bx) < 0.33 && y > 2.6 && z < 28.4) return C.skinLine; }
        if (y > 3.0 && z > 27.0 && z < 28.6 && !T.B(0, 1, 0)) return C.skinLt;     // 指の付け根の山
        if (Math.abs(z - 25.6) < 0.3 && y > 2.2 && ax > 22 && ax < 27) return C.skinDk;   // 指の第二関節
        if (!T.B(0, 0, -1)) return C.skinSh;
      }
      if (z > 46 && z < 52 && y > 1.4 && Math.abs(z - (49.2 + 0.4 * (y - 1.4))) < 0.36) return C.skinDk;   // 力こぶの縁
      return undefined;
    }
    if (col === C.steel) {
      const a = P.armLocal(x, y, z), u = a.t * P.foreLen, v = a.ang * 6.2;
      if (a.t < 0.16 || a.t > 0.94 || a.ang < -0.88 || a.ang > 2.18) return (a.t < 0.145 || a.t > 0.955 || a.ang < -0.98 || a.ang > 2.28) ? C.steelDk : C.steelLt;   // 縁の返し
      if (Math.abs(a.t - 0.24) < 0.022 || Math.abs(a.t - 0.86) < 0.022 || Math.abs(a.ang + 0.62) < 0.1 || Math.abs(a.ang - 1.92) < 0.1) return C.steelDk;  // 内側の溝
      for (const [tt, aa] of [[0.2, -0.78], [0.2, 2.08], [0.9, -0.78], [0.9, 2.08]]) if (Math.hypot((a.t - tt) * P.foreLen, (a.ang - aa) * 6.2) < 0.75) return C.steelHi;   // 鋲
      const sc = ((u * 0.9 + v * 0.7) % 3.9 + 3.9) % 3.9, cell = Math.floor((u * 0.9 + v * 0.7) / 3.9);
      if (Math.abs(sc - 1.9) < 0.28 && hash(cell, Math.floor(v / 2.5), s, 171) > 0.55 && Math.abs(u - 6.5 - (hash(cell, 3, s, 173) - 0.5) * 6) < 1.8) return hash(cell, 2, s, 175) > 0.5 ? C.steelHi : C.steelDeep;   // 傷
      if (a.ang > 0.2 && a.ang < 1.0) return C.steelLt;                // 正面の照り
      return undefined;
    }
    if (col === C.lea) {
      const a = P.armLocal(x, y, z), u = a.t * P.foreLen;
      if (((u + a.ang * 1.2) % 2.4 + 2.4) % 2.4 < 0.55) return C.leaDk;   // 斜めの巻き
      if (Math.abs(a.ang - 2.75) < 0.25 && Math.abs(((u + 60) % 3.3) - 1.65) < 0.55) return C.gold;  // 内側の留め鋲
      return undefined;
    }
    if (col === C.tan) return furTex(T, TANP, 181 + s, 3.4, true);
    if (col === C.gold) return hash(Math.round(Math.atan2(z - 49, y + 1.5) * 6), s, 0, 183) > 0.7 ? C.goldDk : goldShade(T);
    return undefined;
  };

  /* ---- 肩鎧：金の縁・上の金の輪・鋼の帯の金の紋（四角い渦と三角）・鋲・傷・角の金の座 ---- */
  /* ---- 右肩の毛皮：毛皮の房 ---- */
  TEX.cover = (P) => {
    if (P.name === 'furR') return (T) => (T.col === C.fur ? furTex(T, FURP, 191, 4.0) : undefined);
    /* 紋：方位の弧長 w（単位）と高さ v で決まる 2D の模様。セルごとに「四角い渦」と「三角」を交互に置く */
    const glyph = (w, v, H) => {
      const cw = 5.2, ci = Math.floor(w / cw), cu = w - ci * cw - cw / 2, cv = v - H / 2, lw = 0.36;
      if (((ci % 2) + 2) % 2 === 0) {
        const h = Math.min(2.0, H / 2 - 0.3), e = Math.max(Math.abs(cu), Math.abs(cv));
        if (Math.abs(e - h) < lw && !(cu > 0.6 && Math.abs(cv) < h * 0.5 && cv > -0.3)) return true;    // 外の角（右に口）
        if (Math.abs(cv) < lw && cu > -0.2 && cu < h) return true;                                       // 内に巻く横棒
        if (Math.abs(cu - h * 0.0 + 0.2) < lw && cv > -0.4 && cv < 0.6 * h && cv > -lw) return false;
        return false;
      }
      const h = Math.min(1.9, H / 2 - 0.3);
      const yy = cv + h * 0.55, half = h * 1.1 * (1 - (yy + 0.0) / (h * 1.6));
      if (yy < -lw * 0.6 || yy > h * 1.6) return false;
      if (Math.abs(yy) < lw && Math.abs(cu) < h * 1.1) return true;
      if (Math.abs(Math.abs(cu) - half) < lw * 1.1 && yy >= 0) return true;
      return false;
    };
    return (T) => {
      const { x, y, z, col } = T;
      if (col === C.bone) {
        let best = null;
        for (const [b, t, r] of PAULDRON_SPIKES) {
          const v = sub(t, b), L = vlen(v), tt = dot(sub([x, y, z], b), v) / (L * L);
          const d = vlen(sub(sub([x, y, z], b), mul(v, clamp(tt, 0, 1))));
          if (!best || d < best.d) best = { d, tt, r };
        }
        if (best.tt < 0.16) return best.tt < 0.08 ? C.goldDk : C.goldLt;   // 角の金の座
        if (best.tt > 0.78) return C.boneDk;
        return best.tt < 0.4 || T.B(0, 0, 1) ? C.boneSh : undefined;
      }
      if (col === C.gold) return z < 56.3 ? C.goldDk : !T.B(0, 0, 1) ? C.goldLt : C.gold;
      if (col !== C.steel) return undefined;
      if (z <= PD_LAME[1] && z < 55.8) {                            // 下の板：金の裾・鋲・上端の影
        if (z < 52.9) return z < 52.1 ? C.goldDk : C.goldLt;
        if (z > 55.0) return C.steelDeep;
        const a = Math.atan2(y - PD_LAME[3], x - PD_LAME[2]), w = a * 10.5;
        if (Math.abs(z - 54.0) < 0.7 && Math.abs(((w + 80) % 3.2) - 1.6) < 0.62) return C.steelHi;
        return !T.B(0, 0, 1) ? C.steelLt : undefined;
      }
      if (z < 58.4) return C.goldDk;                                // 縁の下の影
      const a = Math.atan2(y - PD_DOME[1], x - PD_DOME[0]), w = (a + Math.PI) * 10.0;
      /* 外側の正面寄りに大きな「四角い渦」、その前後に三角の紋 */
      const ga = wrapA(a - 0.62) * 10.2, gv = z - 62.6;
      if (Math.abs(ga) < 3.6 && Math.abs(gv) < 3.6) {
        const e = Math.max(Math.abs(ga), Math.abs(gv)), lw = 0.42;
        if (Math.abs(e - 3.1) < lw && !(ga > 0.8 && gv > -0.6 && gv < 1.6)) return C.gold;   // 外枠（右上が口）
        if (Math.abs(gv - 0.3) < lw && ga > -0.8 && ga < 3.1) return C.gold;                  // 内へ巻く横棒
        if (Math.abs(ga + 0.8) < lw && gv > -1.6 && gv < 0.3) return C.gold;
        if (Math.abs(gv + 1.6) < lw && ga > -0.8 && ga < 1.4) return C.gold;
        if (e < 3.1 + lw) return C.steelDk;
      }
      for (const ta of [-0.9, 2.1, 3.3]) {
        const tu = wrapA(a - ta) * 10.2, tv = z - 61.0;
        if (Math.abs(tu) < 2.6 && tv > -0.5 && tv < 3.6) {
          const half = 2.2 * (1 - tv / 3.4);
          if ((Math.abs(tv) < 0.4 && Math.abs(tu) < 2.2) || (Math.abs(Math.abs(tu) - half) < 0.45 && tv > 0 && tv < 3.4)) return C.gold;
        }
      }
      const cell = Math.floor((w + z * 0.6) / 3.1);
      if (Math.abs(((w + z * 0.6) % 3.1 + 3.1) % 3.1 - 1.5) < 0.2 && hash(cell, Math.floor(z / 2.2), 0, 197) > 0.8) return C.steelDk;  // 傷
      /* 球面の向きで照り（段ごとの縞を出さない）：上〜外前方が明るく、頂の手前に鈍い光 */
      const nx_ = (x - PD_DOME[0]) / PD_DOME[3] ** 2, ny_ = (y - PD_DOME[1]) / PD_DOME[4] ** 2, nz_ = (z - PD_DOME[2]) / PD_DOME[5] ** 2, nl = Math.hypot(nx_, ny_, nz_);
      const li = (nx_ * 0.25 + ny_ * 0.55 + nz_ * 0.8) / nl;
      if (li > 0.94) return C.steelHi;
      if (li > 0.74) return C.steelLt;
      if (li < 0.05) return C.steelDk;
      return undefined;
    };
  };

  /* ---- 脚：膝の筋・腰布の下の影・毛皮の房・ブーツの巻き革・靴底・甲のしわ・つま先の照り ---- */
  TEX.leg = (P) => (T) => {
    const { x, y, z, col } = T, s = P.side;
    if (col === C.skin) {
      const ov = T.W.at(x, y, z + 1.6);
      if (ov[1] === 'body') return C.skinDk;                         // 腰布の下
      if (ov[1] === 'body' || T.W.at(x, y, z + 3.2)[1] === 'body') return C.skinSh;
      const lx = (x - s * 10.3) * s;
      if (y > 1 && z > 17.5 && z < 25 && (Math.abs((z - 21.2) - 0.9 * lx) < 0.36 || Math.abs((z - 21.2) + 0.9 * lx) < 0.36)) return C.skinDk;   // 膝の X の筋
      return undefined;
    }
    if (col === C.tan) return furTex(T, TANP, 201 + s, 3.6, true);
    if (col === C.boot) {
      if (z < 1.15) return C.sole;
      if (z < 1.9 && !T.B(0, 1, 0) + !T.B(1, 0, 0) + !T.B(-1, 0, 0) + !T.B(0, -1, 0)) return C.sole;
      if (z > 4.2 && z < 12.8) {                                    // 筒の巻き革（交差する帯）
        const lx = (x - s * 12.4) * s, w = z + 0.42 * lx;
        if (((w % 2.7) + 2.7) % 2.7 < 0.55 || (((z - 0.42 * lx) % 3.4) + 3.4) % 3.4 < 0.45) return C.bootDk;
        return noise(x / 1.5, y / 1.5, z / 1.5, 211) > 0.66 ? C.bootLt : undefined;
      }
      if (z > 4.0 && y > -1) return C.bootDk;                       // 足首の毛皮の下の影
      if (y > 2.2 && z > 3.4 && (Math.abs(y - 3.3) < 0.32 || Math.abs(y - 5.3) < 0.32)) return C.bootDk;   // 甲のしわ
      if (y > 6.4 && !T.B(0, 0, 1)) return C.bootLt;                // つま先の照り
      if (!T.B(0, 0, 1)) return C.bootLt;
      return undefined;
    }
    return undefined;
  };

  function build(nzTarget = 96, pose) {
    const prep = prepare(nzTarget);
    const R = compose(prep, pose || {}, false);
    return { name: 'ちびオークの蛮族の王（案C4・関節パーツ構造）', nx: R.nx, ny: R.ny, nz: R.nz, palette: PALETTE, data: R.data, voxelCount: R.count };
  }

  /* 検証用の3ポーズ（ニュートラル／歩行の中間／咆哮） */
  const POSES = {
    neutral: {},
    walk: { armL: 0.42, armR: -0.42, legL: -0.4, legR: 0.4, headPitch: -0.05 },
    roar: { armL: { swing: 0.25, spread: 1.05 }, armR: { swing: 0.25, spread: 1.05 }, legL: 0, legR: 0, headPitch: 0.3 },
  };
  return { build, PALETTE, POSES, C, DH, GY0 };
})();
const ORC_POSES = ORC_LIB.POSES;
function buildOrc(nzTarget = 96, pose) { return ORC_LIB.build(nzTarget, pose); }

if (typeof module !== 'undefined' && module.exports) module.exports = { buildOrc, ORC_LIB, ORC_POSES };
