// 冥鳴ひまり（設計シート三面図＋ファン版立ち絵準拠）— 標本 #3 v2.1。関節パーツ構造のパラメトリック・ボクセルモデル
//
// v2.1（2026-11-24 顔微修正）: 顔まわりだけを変更。API・リグ・パレット既存 70 色・スカート/腕/髪の外形は v2 のまま。
//   F1 目を縦長に大きく（faceField）／F2 頬脇の房を目〜顎の帯だけ 1 ボクセル後退＋頬のふくらみ（faceWinBand・CHEEK）／
//   F3 チーク（blush＋末尾追加色 blushLt）／F4 口を 1 色 1 行の一文字に／F5 ビーズを 1 ボクセルの暗い粒に。詳細は HIMARI_FACE_CHANGES.md
//
// 設計空間（全高 100 単位）: x = 左右（+x がキャラの左 = 正面図で向かって右）、y = 奥行き（+ が正面、0 = 体の軸）、z = 高さ（0 = 床＝靴底）
// 格子の中心: x = 0、y = 0（体の軸）。ターンテーブルはここを軸に回る。
// 造形の正本:
//   1. シルエット・プロポーション: 設計シート三面図（himari-sheet-final.png: FRONT / SIDE / BACK）
//   2. 細部・質感・配色: ファン版立ち絵（himari-tachie.png / himari-face-zoom.png）
//
// ポーズ: buildHimari(nz, pose)。pose のキー（省略時 0 = 直立の腕組み）:
//   headPitch / headYaw / headRoll : 首が支点。pitch 正 = 顔を上げる、yaw 正 = キャラの左（+x）を向く、roll 正 = 頭頂がキャラの左へ傾く
//   bodyYaw / bodyRoll            : 腰（z 50）が支点の上半身のひねり・左右の傾き（腕・頭・髪が付いて回る）。正 = キャラの左へ
//   bob                           : 上半身の上下動（設計単位）。スカートは裾高を保ったまま伸縮する
//   skirt: { x, y }               : 裾の揺れ（設計単位）。腰で 0、裾で最大のせん断
//   tailL / tailR                 : ツインテールの振り（結び目が支点、ラジアン）。正 = 毛先がキャラの左（+x）へ
//   armL / armR                   : 肩が支点の微調整（ラジアン、または { swing, spread }）。0 = 腕組み
//   legL / legR                   : 股関節（スカート内部）が支点の脚振り（ラジアン）。歩行時に足元が交互に前後する
//   L/R はキャラ自身の左右（armL・tailL・legL = +x 側）。
//   歩行の 1 周期は HIMARI_LIB.walkPose(phase)（phase 0〜1。0 と 0.5 はニュートラルと一致）。HIMARI_POSES.walk = walkPose(0.25)。
//
// ブラウザで他モデルと同じグローバルスコープに同居するため、トップレベルの名前は HIMARI_LIB / HIMARI_POSES / buildHimari の 3 つだけ。
const HIMARI_LIB = (function () {
  'use strict';

  /* ================= パレット（既存 60 色の番号と意味を凍結し、v2 追加色は末尾 61 番以降にのみ追加） ================= */
  const PALETTE = [null];
  const C = {};
  const def = (name, hex) => { C[name] = PALETTE.length; PALETTE.push(hex); };
  // 1..6: 肌（色白）
  def('skinLt', '#fcefe6'); def('skin', '#f6e0d2'); def('skinSh', '#ecc9b9'); def('skinDk', '#dba996'); def('blush', '#f2bcae'); def('mouth', '#c0707a');
  // 7..14: 目（紫）
  def('lash', '#3a2630'); def('eyeDk', '#4b2f88'); def('eye', '#7a4fd0'); def('eyeLt', '#9a6fe0'); def('eyeHi', '#cbb7f4'); def('pupil', '#2a1a50');
  def('eyeWhite', '#fdfaf7'); def('glint', '#ffffff');
  // 15..24: 髪（アッシュブラウン）と内側の淡ラベンダー
  def('hairHi', '#b8b09f'); def('hairLt', '#a29a87'); def('hair', '#8f8672'); def('hairSh', '#7a6a52'); def('hairDk', '#5f5241'); def('hairDeep', '#463b2f');
  def('lavHi', '#d3cee3'); def('lav', '#b9b3cc'); def('lavSh', '#9f99b5'); def('lavDk', '#837d9b');
  // 25..34: 花飾り（青紫）・白い小花・ビーズ
  def('petalHi', '#958af0'); def('petalLt', '#6a5ae0'); def('petal', '#4a3fd8'); def('petalDk', '#3127a8'); def('petalDeep', '#1f196e');
  def('blossom', '#f7f5ee'); def('blossomSh', '#d9d7cf'); def('blossomC', '#e6d27a');
  def('bead', '#2b2327'); def('beadHi', '#8c8089');
  // 35..43: ドレス（黒）・リボン（青みの黒）
  def('dressHi', '#504a4d'); def('dressLt', '#3d383b'); def('dress', '#2e2a2c'); def('dressDk', '#1c1a1e'); def('dressDeep', '#121015'); def('skirtIn', '#18151a');
  def('ribbonHi', '#6e6a77'); def('ribbon', '#3b3742'); def('ribbonDk', '#221f27');
  // 44..49: ブラウス・ケープ（生成り）
  def('blouseLt', '#f9faf0'); def('blouse', '#eef0dc'); def('blouseSh', '#d9dac6'); def('blouseDk', '#bebdab'); def('sheer', '#eadbd0'); def('sheerSh', '#d8c6bb');
  // 50..54: ペチコート（白い裏地）
  def('pettiLt', '#fbfdfc'); def('petti', '#edf2f0'); def('pettiSh', '#d1dad9'); def('pettiDk', '#aebcbe'); def('pettiBlue', '#c5d7dc');
  // 55..60: 長手袋（v1 互換色）とレース
  def('gloveLt', '#978b8c'); def('glove', '#7a6e6f'); def('gloveSh', '#645a5c'); def('gloveLine', '#483f42'); def('lace', '#241f22'); def('laceHi', '#4b4348');
  // 61..69: v2 追加色（末尾追加）— 黒ボディス(#1c1a1e/#2e2a2c)から輪郭が立ち、かつ白飛びしないチャコール手袋＋靴・白タイツ
  def('glove2Hi', '#8b7e84'); def('glove2Lt', '#776a70'); def('glove2', '#64585e'); def('glove2Sh', '#50464b'); def('glove2Dk', '#352e32');
  def('shoeHi', '#4c464a'); def('shoe', '#262125'); def('shoeSole', '#141115'); def('sock', '#f3f5f6'); def('sockSh', '#d3dadb');
  // 71: v2.1（顔微修正）追加色（末尾追加）— チークの縁の淡いピンク
  def('blushLt', '#f7d3c6');

  /* ================= 寸法（設計シート三面図準拠・全幅 0.49 以下厳守） ================= */
  const DH = 100;
  const GY0 = 0;
  const HALF_X = 24.0, HALF_Y = 23.0;     // nz=120 で nx=58, ny=56（幅 0.483 <= 0.49 かつ 奥行き < 幅）
  const WAIST = [0, 0.4, 50.0];           // 上半身・スカートの支点（シート実測：最小ウエスト z=50）
  const NECK = [0, 0.5, 75.2];            // 首の支点
  const SHOULDER = (s) => [s * 8.6, 0.8, 68.4];
  const TIE = (s) => [s * 12.8, -4.8, 89.8];   // ツインテールの結び目（側頭部やや後ろ、頭頂より低く下へ流れる）
  const HIP = (s) => [s * 4.2, -0.4, 26.0];    // 脚の支点（中空スカートの内側）

  /* ================= 小道具 ================= */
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
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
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
  const prof = (T, z) => {
    let a = T[0], b = T[T.length - 1];
    if (T[0][0] > T[T.length - 1][0]) { if (z >= a[0]) b = a; else if (z <= b[0]) a = b; else for (let i = 1; i < T.length; i++) if (z >= T[i][0]) { a = T[i - 1]; b = T[i]; break; } }
    else if (z <= a[0]) b = a; else if (z >= b[0]) a = b;
    else for (let i = 1; i < T.length; i++) if (z <= T[i][0]) { a = T[i - 1]; b = T[i]; break; }
    const t = b[0] === a[0] ? 0 : (z - a[0]) / (b[0] - a[0]);
    return a.map((v, i) => v + (b[i] - v) * t);
  };
  const ellR = (rx, ry, az) => 1 / Math.sqrt((Math.sin(az) / rx) ** 2 + (Math.cos(az) / ry) ** 2);

  /* ================= 形状の部品 ================= */
  const shape = (f, bb) => { f.bb = bb; return f; };
  const custom = (bb, f) => shape(f, bb);
  function ell(cx, cy, cz, rx, ry, rz, c) {
    return shape((x, y, z) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1 ? c : undefined),
      [cx - rx, cx + rx, cy - ry, cy + ry, cz - rz, cz + rz]);
  }
  const inE = (m, x, y, z) => ((x - m[0]) / m[3]) ** 2 + ((y - m[1]) / m[4]) ** 2 + ((z - m[2]) / m[5]) ** 2 <= 1;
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
  function frame(u, hint) {
    const U = nrm(u);
    const W = nrm(sub(hint, mul(U, dot(hint, U))));
    return [U, cross(W, U), W];
  }
  function sbox(o, F, a, b, h, pw, c) {
    const [U, V, W] = F;
    const e = [0, 1, 2].map(i => Math.abs(U[i]) * a + Math.abs(V[i]) * b + Math.abs(W[i]) * h);
    return shape((x, y, z) => {
      const d = [x - o[0], y - o[1], z - o[2]];
      return Math.abs(dot(d, U) / a) ** pw + Math.abs(dot(d, V) / b) ** pw + Math.abs(dot(d, W) / h) ** pw <= 1 ? c : undefined;
    }, [o[0] - e[0], o[0] + e[0], o[1] - e[1], o[1] + e[1], o[2] - e[2], o[2] + e[2]]);
  }

  /* ================= 曲線と平たい毛束（リボン状） ================= */
  function polyline(pts) {
    const N = pts.length - 1, segs = [];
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
      return { i: bi, s: bs, t: (bi + bs) / N, d: Math.sqrt(best), q: [x - cp[0], y - cp[1], z - cp[2]], tan: S.u, cp };
    };
    const bbOf = (R) => {
      const bb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const p of pts) for (let a = 0; a < 3; a++) { bb[a * 2] = Math.min(bb[a * 2], p[a] - R); bb[a * 2 + 1] = Math.max(bb[a * 2 + 1], p[a] + R); }
      return bb;
    };
    return { pts, N, local, bbOf };
  }
  function catmull(Cp, per = 5) {
    const out = [], n = Cp.length, at = (i) => Cp[clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let j = 0; j < per; j++) {
        const t = j / per, t2 = t * t, t3 = t2 * t;
        out.push([0, 1, 2].map(a => 0.5 * (2 * p1[a] + (-p0[a] + p2[a]) * t + (2 * p0[a] - 5 * p1[a] + 4 * p2[a] - p3[a]) * t2 + (-p0[a] + 3 * p1[a] - 3 * p2[a] + p3[a]) * t3)));
      }
    }
    out.push(Cp[n - 1].slice());
    return out;
  }
  function strand(pts, nf, wf, thf, c, minTh, info) {
    const B = polyline(pts), N = B.N;
    const NS = pts.map((p, i) => nrm(nf(p, i / N))), WS = pts.map((p, i) => wf(i / N)), TS = pts.map((p, i) => Math.max(minTh, thf(i / N)));
    const R = Math.max(...WS, ...TS);
    const cross2 = (x, y, z) => {
      const l = B.local(x, y, z), i = l.i, s = l.s;
      const w = WS[i] + (WS[i + 1] - WS[i]) * s, th = TS[i] + (TS[i + 1] - TS[i]) * s;
      if (l.d > Math.max(w, th) + 0.01) return null;
      if (Math.abs(dot(l.q, l.tan)) > 0.45) return null;
      let n = lerp3(NS[i], NS[i + 1], s);
      n = nrm(sub(n, mul(l.tan, dot(n, l.tan))));
      const b = cross(l.tan, n);
      const su = dot(l.q, b) / w, h = dot(l.q, n) / th;
      return su * su + h * h <= 1 ? { t: l.t, s: su, h, n, tan: l.tan } : null;
    };
    const f = shape((x, y, z) => (cross2(x, y, z) ? c : undefined), B.bbOf(R));
    f.cross = cross2; f.info = info || {};
    return f;
  }

  /* ================= 頭まわりの基準（設計シート実測 z: 花頂 100、頭頂 99.1、目 83.2、あご 75.8） ================= */
  const SKULL = [0, -0.3, 87.6, 9.7, 9.9, 9.9];
  const FACE = [0, 2.8, 82.4, 8.2, 6.9, 5.7];
  const CHIN = [0, 5.2, 78.6, 4.3, 4.0, 2.7];
  const CAP = [0, -0.9, 88.6, 10.9, 11.1, 10.5];
  // v2.1 顔窓：頬の下半分のふくらみ（左右）。ラボ俯瞰で頬が髪・内側ラベンダーに埋もれないよう、目の外下〜あごの面を少し前へ起こす。
  // FACE と同じ高さ帯（z 77〜81.5）・y <= 6.4 に収まり、正面・側面・背面のどの外形にも出ない
  const CHEEK = (s) => [s * 5.0, 3.0, 79.4, 2.5, 3.4, 2.05];
  const faceOpen = (x, y, z) => z < 90.0 && ((y > 0.8 && Math.abs(x) < 8.5) || y > 4.1);
  const ySurfE = (m, x, z) => { const q = 1 - ((x - m[0]) / m[3]) ** 2 - ((z - m[2]) / m[5]) ** 2; return q > 0 ? m[1] + m[4] * Math.sqrt(q) : -Infinity; };
  const headSurfY = (x, z) => { const y = Math.max(ySurfE(SKULL, x, z), ySurfE(FACE, x, z), z >= 90.0 ? ySurfE(CAP, x, z) : -Infinity); return y === -Infinity ? CAP[1] : y; };
  const ellPoint = (m, d) => { d = nrm(d); const p = [m[0] + m[3] * d[0], m[1] + m[4] * d[1], m[2] + m[5] * d[2]]; return { p, n: nrm([(p[0] - m[0]) / m[3] ** 2, (p[1] - m[1]) / m[4] ** 2, (p[2] - m[2]) / m[5] ** 2]) }; };

  /* 前髪：目の上で止め、目と目の間だけ 1 本長く */
  const BANGS = [
    [-5.7, -8.4, 85.0, 2.35], [-3.9, -6.1, 87.4, 2.45], [-2.1, -3.6, 87.1, 2.35], [-0.3, -0.8, 83.2, 1.95],
    [1.0, 1.5, 86.8, 2.35], [2.5, 3.9, 87.5, 2.45], [4.0, 6.1, 87.2, 2.45], [5.7, 8.5, 85.1, 2.35],
  ];
  function bangPath([xr, xt, zt]) {
    const pts = [], zr = CAP[2] + CAP[5] * Math.sqrt(Math.max(0.05, 1 - (xr / CAP[3]) ** 2 - 0.04)) - 0.8;
    for (let i = 0; i <= 22; i++) {
      const t = i / 22, x = lerp(xr, xt, Math.pow(t, 1.35)), z = lerp(zr, zt, Math.pow(t, 1.1));
      const lift = 0.1 + 1.45 * sstep(0, 0.35, t) - 0.55 * sstep(0.55, 1, t);
      pts.push([x, headSurfY(x, z) + lift, z]);
    }
    return pts;
  }

  /* 横の垂れ髪と後ろ髪（背面シートの隙間ない面＋V字レイヤー毛先） */
  const faceWinBand = (z) => sstep(74.6, 77.0, z) * sstep(85.6, 83.6, z);   // 目〜顎の帯で 1、帯の外で 0（v2.1 顔窓）
  const SIDE_LOCKS = [
    { C: [[7.9, 4.7, 90.8], [9.3, 4.3, 85.5], [9.1, 4.6, 80.0], [7.7, 5.5, 74.2], [6.5, 6.7, 68.4], [5.6, 7.3, 62.8]], w: 1.95, th: 0.92, front: true },
    { C: [[9.6, 0.3, 90.4], [11.4, -0.8, 84.5], [12.0, -2.0, 78.2], [13.0, -3.2, 72.5], [13.7, -4.0, 67.2], [13.2, -4.5, 62.2]], w: 2.55, th: 1.05 },
    { C: [[9.0, -4.8, 91.2], [11.0, -6.6, 84.8], [11.8, -7.8, 78.2], [12.6, -8.8, 71.5], [12.8, -9.2, 65.5], [12.0, -9.4, 60.5]], w: 2.7, th: 1.1 },
  ];
  const BACK_LOCKS = [
    [-8.4, -10.0, -10.5, 60.8, 2.75],
    [-6.0,  -7.0,  -7.3, 59.2, 2.85],
    [-3.6,  -4.1,  -3.8, 57.4, 2.85],
    [-1.2,  -1.3,  -0.9, 55.4, 2.85],
    [ 1.2,   1.3,   0.9, 55.4, 2.85],
    [ 3.6,   4.1,   3.8, 57.4, 2.85],
    [ 6.0,   7.0,   7.3, 59.2, 2.85],
    [ 8.4,  10.0,  10.5, 60.8, 2.75],
  ];
  const backPath = ([xr, xm, xt, zt], i) => {
    const ph = 1.7 * i;
    return catmull([
      [xr, -7.8, 94.0],
      [lerp(xr, xm, 0.5), -11.3, 87.0],
      [xm, -11.1, 79.2],
      [lerp(xm, xt, 0.5) + 0.28 * Math.sin(ph), -10.5, 71.5],
      [lerp(xm, xt, 0.85), -10.0, lerp(71.5, zt, 0.58)],
      [xt, -9.6, zt],
    ], 5);
  };

  /* ツインテール（D1 改修）：単独で飛び出す枝を作らず、体の側面〜やや後ろ（y=-4.0〜-14.2）を滑らかに流れる外側メイン S 字リボン束と
     内側の淡ラベンダー S 字リボン束（毛先 z≈51.5）の 2 系統に統一し、全 8 角度でまとまりのある波打ちリボンとして読ませる */
  const TAIL_STRANDS = [
    // 0a, 0b: 外側メインの S 字リボン（z89→z69 で外＋やや後ろへ広がり、z69→z57 で内側へ優美にカール）
    {
      C: [[12.5, -4.0, 90.2], [14.8, -5.8, 85.4], [17.5, -8.4, 79.4], [21.0, -11.8, 73.2], [21.8, -13.8, 68.0], [19.8, -12.6, 62.6], [17.0, -11.0, 57.2]],
      w0: 2.55, wMid: 2.35, w1: 0.42, th0: 1.25, th1: 0.68, nDir: [0.35, 0.93, 0.06], lavMode: 'none',
    },
    {
      C: [[12.0, -4.8, 89.8], [14.2, -6.8, 84.8], [16.8, -9.6, 78.8], [20.2, -13.0, 72.6], [21.0, -14.8, 67.4], [19.0, -13.6, 62.0], [16.4, -11.8, 56.8]],
      w0: 2.35, wMid: 2.15, w1: 0.40, th0: 1.15, th1: 0.65, nDir: [0.45, 0.89, 0.05], lavMode: 'under',
    },
    // 1a, 1b: 内側・下段の淡ラベンダー S 字リボン（肩との間に涙型の抜けを作り、腰上 z≈51.5 まで届く）
    {
      C: [[11.6, -5.0, 89.4], [13.0, -6.4, 83.4], [14.1, -7.8, 77.0], [15.6, -9.4, 70.6], [16.8, -10.6, 64.4], [15.4, -9.8, 58.0], [13.5, -8.8, 51.8]],
      w0: 2.30, wMid: 2.00, w1: 0.38, th0: 1.12, th1: 0.60, nDir: [0.42, 0.90, 0.05], lavMode: 'tip',
    },
    {
      C: [[11.2, -5.8, 89.0], [12.4, -7.2, 82.8], [13.4, -8.6, 76.4], [14.8, -10.2, 70.0], [15.8, -11.4, 63.8], [14.5, -10.5, 57.4], [12.8, -9.4, 51.4]],
      w0: 2.10, wMid: 1.80, w1: 0.36, th0: 1.02, th1: 0.56, nDir: [0.52, 0.85, 0.05], lavMode: 'all',
    },
  ];

  /* ================= 体の断面表（シート三面図の直線的 A ラインに厳密追従） ================= */
  const BODICE = [
    [48.2, 7.8, 7.6, -5.2],
    [50.5, 7.6, 7.8, -5.0],
    [54.0, 7.9, 8.2, -5.1],
    [58.0, 8.3, 8.4, -5.3],
    [62.0, 8.3, 7.8, -5.5],
    [66.0, 7.3, 6.2, -5.2],
    [70.0, 5.0, 4.4, -4.0],
  ];
  const BP = 2.3;
  const bodiceN = (x, y, z, g) => { const [, rx, yF, yB] = prof(BODICE, z); const yc = (yF + yB) / 2, ry = (yF - yB) / 2; return Math.abs(x / (rx + g)) ** BP + Math.abs((y - yc) / (ry + g)) ** BP; };

  const CAPE = [
    [59.8, 14.2, 8.0, -7.5],
    [62.0, 14.1, 7.8, -7.4],
    [64.5, 13.4, 7.4, -7.1],
    [67.0, 12.1, 6.8, -6.6],
    [69.5, 10.1, 6.0, -5.8],
    [71.5,  7.2, 5.0, -4.6],
    [73.5,  4.3, 4.1, -3.4],
  ];
  const CAPE_HEM = 60.0;
  const capeHem = (az) => CAPE_HEM + 0.68 * (1 - Math.abs(Math.sin(az * 10)));
  const capeBump = (az, z) => 0.42 * sstep(CAPE_HEM + 2.2, CAPE_HEM + 0.2, z) + 0.24 * sstep(CAPE_HEM + 2.2, CAPE_HEM + 0.4, z) * Math.sin(az * 20);

  /* A ライン・スカート（D3・D4 改修）：ドーム膨らみを排し、ウエスト z=50 から z=12.5 までシート実測幅（<=0.49）に追従し、奥行きは幅より浅く保つ */
  const SKIRT = [
    [50.4,  8.8,  9.0,  -5.5],
    [47.0, 11.0, 10.6,  -8.0],
    [42.0, 14.3, 13.0, -11.4],
    [36.0, 17.4, 15.5, -15.0],
    [30.0, 20.2, 17.8, -18.2],
    [24.0, 22.6, 19.9, -20.8],
    [18.0, 24.0, 21.4, -22.6],
    [12.5, 24.1, 22.0, -23.4],
    [10.0, 23.5, 21.5, -21.8],
    [ 8.0, 21.4, 19.6, -17.8],
    [ 6.2, 15.2, 14.0, -11.8],
    [ 5.1,  8.8,  8.5,  -7.5],
  ];
  const SK_TOP = 50.4, SK_TB = 1.8, SK_GAP = 0.2, SK_TP = 1.7;
  const foldPh = (az, z) => 6 * az + 0.55 * Math.sin(z / 10 + az * 2) + 1.5 * (noise(az * 2.0 + 5, z / 15, 0, 811) - 0.5);
  const skirtRip = (az, z) => sstep(46, 20, z) * sstep(5.4, 11.5, z) * (0.22 * Math.sin(foldPh(az, z)) + 0.12 * Math.sin(4 * az + 1.1));
  const SLITS = [[0.52, 32.5, 4.2], [-0.52, 32.5, 4.2]];
  const slitHW = (sl, z) => sl[2] * Math.pow(clamp((sl[1] - z) / (sl[1] - 8.2), 0, 1), 0.80);
  const skirtHemZ = (az) => 8.2 + 2.5 * Math.sin(az) ** 2 + 0.3 * Math.sin(10 * az);
  const SK_BOWS = [[1.48, 35.5], [-1.48, 35.5]];

  /* 腕組み（D2 改修）：ケープの庇に隠れないよう前腕を胸の前（y=+8.6〜+11.2）へしっかり出し（SIDE ビューの胸前の厚みにも一致）、
     急角度（約 25°）の明確な X 交差を作る。
     armR（右腕 -x→+x）は奥側で右肘から左上腕へ急上昇し、armL（左腕 +x→-x）は手前側で左肘から右上腕へ交差する */
  const ARMS = {
    armR: { s: -1, S: [-8.6, 0.8, 68.4], E: [-8.8, 6.2, 51.8], W: [ 6.2,  8.8, 58.9], H: [ 9.9, 6.0, 60.4] },
    armL: { s:  1, S: [ 8.6, 0.8, 68.4], E: [ 8.8, 6.6, 51.4], W: [-6.0, 11.0, 58.0], H: [-9.6, 6.8, 59.0] },
  };

  /* ================= パーツ定義 ================= */
  function makeParts(vox) {
    const parts = [];
    const minTh = 0.62 * vox;

    /* ---- 脚・靴（白いタイツ＋黒いメリージェーン靴、床 z=0 に接地） ---- */
    for (const s of [1, -1]) {
      const S = [];
      const cx = s * 4.2;
      S.push(cap([cx, -0.4, 26.0], [cx, -0.5, 2.8], 2.1, 1.5, C.sock));
      S.push(custom([cx - 3.1, cx + 3.1, -5.0, 7.6, 0, 4.7], (x, y, z) => {
        if (z < 0 || z > 4.5) return undefined;
        const u = (y - 1.3) / 5.8; // -1(heel=-4.5) .. +1(toe=+7.1)
        if (u < -1.0 || u > 1.02) return undefined;
        const rx = 2.68 * Math.sqrt(Math.max(0, 1 - 0.55 * u * u)) * (u < -0.3 ? 0.92 : 1.0);
        if (Math.abs(x - cx) > rx) return undefined;
        if (z < 0.75 && y > -0.7 && y < 1.6) return undefined;
        const topZ = u > 0.22 ? 2.75 * Math.sqrt(Math.max(0, 1 - ((u - 0.22) / 0.8) ** 2)) + 0.9 : 4.1 - 0.45 * Math.max(0, u + 0.3);
        if (z > topZ) return undefined;
        const inOpening = y > 0.6 && y < 3.9 && z > 1.85 && Math.abs(x - cx) < rx - 0.65;
        const isStrap = y > 1.2 && y < 2.05 && z > 2.05;
        if (inOpening && !isStrap) return C.sock;
        return z < 0.95 ? C.shoeSole : C.shoe;
      }));
      parts.push({ name: s > 0 ? 'legL' : 'legR', side: s, pivot: HIP(s), shapes: S, kind: 'leg', ss: 3, cx });
    }

    /* ---- スカート（腰が支点）：純粋な A ライン黒スカート＋前 2 本の白プリーツスリット＋裾フリル裏地＋側面黒リボン ---- */
    {
      const S = [];
      S.push(custom([-24.3, 24.3, -26.0, 24.5, 4.9, SK_TOP + 0.2], (x, y, z) => {
        if (z > SK_TOP || z < 5.1) return undefined;
        const [, rx, yF, yB] = prof(SKIRT, z);
        const yc = (yF + yB) / 2, ry = (yF - yB) / 2;
        const dy = y - yc, r = Math.hypot(x, dy), az = Math.atan2(x, dy);
        const rho = ellR(rx, ry, az);
        const dr = r - rho;
        if (dr > 0.85) return undefined;
        const rip = skirtRip(az, z), hemZ = skirtHemZ(az);
        let inSlit = false, slitPleat = 0;
        for (const sl of SLITS) {
          const hw = slitHW(sl, z);
          if (hw > 0) {
            const da = Math.abs(wrapA(az - sl[0])) * rho;
            if (da < hw) { inSlit = true; slitPleat = 0.22 * Math.sin((az - sl[0]) * rho * 2.4); break; }
          }
        }
        if (!inSlit && z >= hemZ && z <= SK_TOP && dr <= rip && dr >= -SK_TB + Math.min(0, rip) && Math.abs(x) <= 24.12) {
          return dr < -SK_TB + 0.65 + Math.min(0, rip) ? C.skirtIn : C.dress;
        }
        const pin = -SK_TB - SK_GAP - SK_TP;
        const baseOut = -SK_TB - SK_GAP + Math.min(0, rip) * 0.5;
        const isHemFrill = z < hemZ + 0.5;
        const frill = isHemFrill ? (0.32 + 0.26 * Math.abs(Math.sin(az * rho / 1.8))) * sstep(hemZ + 0.8, hemZ - 1.6, z) : 0;
        const fz0 = 5.15 + 0.4 * (1 - Math.abs(Math.sin(az * rho / 1.8 + 0.7)));
        const pOut = inSlit ? (-0.28 + slitPleat) : isHemFrill ? Math.max(baseOut, frill) : baseOut;
        if (z < 46.5 && z >= fz0 && dr >= pin && dr <= pOut && Math.abs(x) <= 24.12) {
          return dr < pin + 0.65 ? C.skirtIn : C.petti;
        }
        return undefined;
      }));
      for (const [az, zc] of SK_BOWS) {
        const [, rx, yF, yB] = prof(SKIRT, zc), yc = (yF + yB) / 2, ry = (yF - yB) / 2;
        const rho = ellR(rx, ry, az) + Math.max(0, skirtRip(az, zc));
        const p = [rho * Math.sin(az), yc + rho * Math.cos(az), zc];
        const Wn = nrm([Math.sin(az), Math.cos(az), 0.34]), Uh = nrm([Math.cos(az), -Math.sin(az), 0]), Vu = nrm(cross(Wn, Uh));
        for (const sg of [1, -1]) {
          const Ul = nrm(add(mul(Uh, sg), mul(Vu, 0.28)));
          S.push(sbox(add(add(p, mul(Ul, 1.45)), mul(Wn, 0.42)), frame(Ul, Vu), 1.45, 0.65, 1.0, 2.2, C.ribbon));
          const t0 = add(add(p, mul(Wn, 0.48)), mul(Vu, -0.25)), t1 = add(add(add(p, mul(Wn, 0.7)), mul(Vu, -2.9)), mul(Uh, sg * 0.95));
          S.push(cap(t0, t1, 0.48, 0.38, C.ribbon));
        }
        S.push(ell(...add(p, mul(Wn, 0.7)), 0.72, 0.72, 0.72, C.ribbon));
      }
      parts.push({ name: 'skirt', pivot: WAIST, shapes: S, kind: 'skirt' });
    }

    /* ---- 胴（腰が支点）：黒ボディス・胸元レースアップ・生成りフリルケープ・黒襟・胸元大リボン・背面コルセットリボン ---- */
    {
      const S = [];
      S.push(custom([-9.5, 9.5, -7, 9.5, 48.0, 71.5], (x, y, z) => (bodiceN(x, y, z, 0) <= 1 ? (z < 62.6 ? C.dress : C.blouse) : undefined)));
      S.push(custom([-8.5, 8.5, 0, 9.5, 61.4, 63.8], (x, y, z) => (y > 2.0 && bodiceN(x, y, z, 0.32 + 0.22 * Math.abs(Math.sin(x * 2.4))) <= 1 && bodiceN(x, y, z, 0) > 0.8 ? C.blouseLt : undefined)));
      S.push(custom([-9.5, 9.5, -7, 9.5, 48.4, 51.4], (x, y, z) => (bodiceN(x, y, z, 0.35) <= 1 ? C.dress : undefined)));
      S.push(cap([0, 0.5, 69.8], [0, 0.9, 78.0], 2.35, 2.25, C.skin));
      S.push(custom([-15.0, 15.0, -8.5, 9.0, CAPE_HEM - 0.3, 74.0], (x, y, z) => {
        if (z > 73.5) return undefined;
        const [, rx, yF, yB] = prof(CAPE, z);
        const yc = (yF + yB) / 2, ry = (yF - yB) / 2;
        const dy = y - yc, az = Math.atan2(x, dy);
        if (z < capeHem(az)) return undefined;
        const r = Math.hypot(x, dy), rho = ellR(rx, ry, az) + capeBump(az, z);
        if (r > rho) return undefined;
        if (dy > 1.5 && z < 62.5 && Math.abs(x) < 3.8 * (1 - (z - CAPE_HEM) / 2.7)) return undefined;
        if (dy > 2.5 && z >= 64.0 && z <= 67.8 && Math.abs(x) < 1.55) {
          const zx = (z - 65.9) * 0.85;
          if (Math.abs(Math.abs(x) - Math.abs(zx)) < 0.42) return C.dressDeep;
          return C.blouseLt;
        }
        return C.blouse;
      }));
      S.push(custom([-3.6, 3.6, -2.8, 5.0, 71.5, 74.2], (x, y, z) => (z >= 71.6 && z <= 74.1 && Math.hypot(x, (y - 0.8) * 0.95) <= 3.05 ? C.dress : undefined)));
      for (const sg of [1, -1]) {
        const Ul = nrm([sg, -0.18, 0.22]);
        S.push(sbox([sg * 2.15, 6.4, 70.4], frame(Ul, [0, 0, 1]), 2.05, 0.78, 1.35, 2.2, C.dress));
        S.push(cap([sg * 0.6, 6.7, 69.8], [sg * 2.4, 7.2, 66.6], 0.82, 0.55, C.dress));
      }
      S.push(ell(0, 7.0, 70.4, 0.95, 0.85, 0.95, C.ribbon));
      for (const sg of [1, -1]) {
        S.push(sbox([sg * 1.3, -5.6, 51.4], frame([sg, 0, 0.18], [0, 0, 1]), 1.25, 0.55, 0.78, 2.2, C.ribbon));
        S.push(cap([sg * 0.3, -5.7, 51.0], [sg * 1.1, -5.9, 48.2], 0.45, 0.35, C.ribbon));
      }
      S.push(ell(0, -5.8, 51.4, 0.65, 0.55, 0.65, C.ribbon));
      parts.push({ name: 'body', pivot: WAIST, shapes: S, kind: 'body', ss: 3 });
    }

    /* ---- 腕（肩が支点。基準姿勢＝明確な X 交差の腕組み） ---- */
    for (const name of ['armR', 'armL']) {
      const A = ARMS[name], S = [];
      const ua = sub(A.E, A.S), uL = vlen(ua), uu = mul(ua, 1 / uL);
      const baseGlove = name === 'armL' ? C.glove2 : C.glove2Sh;
      S.push(ell(...A.S, 2.0, 2.0, 2.0, C.skin));
      const upper = (x, y, z) => {
        const p = sub([x, y, z], A.S), t = dot(p, uu) / uL;
        if (t < 0 || t > 1) return null;
        const q = sub(p, mul(uu, t * uL));
        return { t, r: vlen(q), rr: lerp(1.92, 1.56, t), q };
      };
      S.push(cap(A.S, A.E, 1.92, 1.56, C.skin));
      S.push(ell(...A.E, 1.6, 1.6, 1.6, C.skin));
      const fa0 = sub(A.W, A.E), fL0 = vlen(fa0), fu0 = mul(fa0, 1 / fL0), fe10 = nrm(sub([0, 1, 0], mul(fu0, fu0[1])));
      S.push(custom([Math.min(A.E[0], A.W[0]) - 2.4, Math.max(A.E[0], A.W[0]) + 2.4, Math.min(A.E[1], A.W[1]) - 2.4, Math.max(A.E[1], A.W[1]) + 2.4, Math.min(A.E[2], A.W[2]) - 2.4, Math.max(A.E[2], A.W[2]) + 2.4], (x, y, z) => {
        const p = sub([x, y, z], A.E), t = dot(p, fu0) / fL0;
        if (t < 0.03 || t > 1) return undefined;
        const q = sub(p, mul(fu0, t * fL0)), r = vlen(q), rr = lerp(1.42, 1.15, t);
        const ang = Math.atan2(dot(q, cross(fu0, fe10)), dot(q, fe10));
        const lt = 0.05 + 0.028 * (1 - Math.abs(Math.sin(ang * 4.5)));
        if (t > lt && t < 0.155 && r <= rr + 0.34) return C.lace;
        return t >= 0.12 && r <= rr ? baseGlove : undefined;
      }));
      const hd = sub(A.H, A.W);
      S.push(sbox(lerp3(A.W, A.H, 0.5), frame(hd, [0, 0, 1]), vlen(hd) / 2 + 0.28, 0.94, 1.38, 2.4, baseGlove));
      const fe2 = cross(fu0, fe10);
      const armLocal = (x, y, z) => {
        const p = sub([x, y, z], A.E), t = dot(p, fu0) / fL0, q = sub(p, mul(fu0, t * fL0));
        return { t, r: vlen(q), ang: Math.atan2(dot(q, fe2), dot(q, fe10)) };
      };
      parts.push({ name, side: A.s, pivot: A.S, shapes: S, kind: 'arm', ss: 3, A, upper, armLocal, foreLen: fL0, handDir: nrm(hd), baseGlove });
    }

    /* ---- 垂れ髪（首が支点）：頬脇の房・肩脇の房・隙間ない背面ロングヘア・首後ろの淡ラベンダー内髪 ---- */
    {
      const S = [];
      const outward = (p) => [p[0], p[1] - 0.5, 0];
      for (const L of SIDE_LOCKS) for (const sg of [1, -1]) {
        let pts = catmull(L.C.map(p => [p[0] * sg, p[1], p[2]]), 5);
        let wScale = () => 1;
        if (L.front) {
          // F2 顔窓（v2.1）：目〜顎の高さ（z≈76〜84）だけ頬脇の房を 1 ボクセル後ろへ引き、幅も 15% 薄くする。
          // 帯の外（前髪際より上・首より下）は v2 と完全に同じ曲線のまま。どの視点でも外形の内側で収まる
          pts = pts.map(p => { const b = faceWinBand(p[2]); return [p[0] + sg * 0.15 * b, p[1] - vox * b, p[2]]; });
          const zs = pts.map(p => p[2]);
          wScale = (t) => 1 - 0.15 * faceWinBand(zs[Math.round(t * (zs.length - 1))]);
        }
        const nfn = L.front ? (() => [sg * 0.55, 0.83, 0.08]) : outward;
        S.push(strand(pts, nfn, (t) => lerp(L.w, 0.38, Math.pow(t, 1.45)) * (t < 0.08 ? 0.8 + 2.5 * t : 1) * wScale(t), (t) => lerp(L.th, 0.58, t), C.hair, minTh, { side: sg, front: !!L.front }));
      }
      BACK_LOCKS.forEach((B, i) => {
        // t < 0.8 まで十分な幅を保って縦の隙間割れを防ぎ、毛先（t=0.8..1.0）でシャープな V 字房に絞る
        const wf = (t) => (t < 0.78 ? lerp(B[4], B[4] * 0.72, t / 0.78) : lerp(B[4] * 0.72, 0.42, (t - 0.78) / 0.22));
        S.push(strand(backPath(B, i), (p) => [p[0] * 0.22, -1, 0.05], wf, (t) => lerp(1.1, 0.65, t), C.hair, minTh, { back: true, idx: i }));
      });
      S.push(ell(0, -4.6, 75.0, 9.8, 4.1, 10.0, C.lav));
      parts.push({ name: 'hairDown', pivot: NECK, shapes: S, kind: 'hairDown' });
    }

    /* ---- 頭（首が支点） ---- */
    {
      const S = [];
      S.push(ell(...SKULL, C.skin));
      S.push(ell(...FACE, C.skin));
      S.push(ell(...CHIN, C.skin));
      S.push(custom([CAP[0] - CAP[3], CAP[0] + CAP[3], CAP[1] - CAP[4], CAP[1] + CAP[4], CAP[2] - CAP[5], CAP[2] + CAP[5]],
        (x, y, z) => (inE(CAP, x, y, z) && !faceOpen(x, y, z) ? C.hair : undefined)));
      for (const sg of [-1, 1]) S.push(ell(...CHEEK(sg), C.skin));   // v2.1 頬のふくらみ（S[3] = CAP の位置は変えない）
      const HC = [0, -0.3, 88.0];
      BANGS.forEach((B, i) => S.push(strand(bangPath(B), (p) => sub(p, HC), (t) => lerp(B[3], 0.35, Math.pow(t, 1.25)), (t) => lerp(1.0, 0.58, t), C.hair, minTh, { bang: i })));
      const hairShapes = S.filter(s => s.cross || s === S[3]);
      const surfY = (x, z) => { for (let y = 16; y > -6; y -= 0.08) for (const s of hairShapes) { const b = s.bb; if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue; if (s(x, y, z) !== undefined) return y; } return null; };
      const surfX = (s, y, z) => { for (let r = 14; r > 4; r -= 0.08) { const x = s * r; for (const sh of hairShapes) { const b = sh.bb; if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue; if (sh(x, y, z) !== undefined) return x; } } return null; };
      /* 青紫のバラ飾り（頭頂 z=100 にぴたりと一致） */
      const FLO = (() => { const e = ellPoint(CAP, [-0.66, 0.50, 0.68]); return { o: add(e.p, [0.0, 0.35, 0.95]), F: frame(e.n, [0.22, 0.15, 1]), R: 4.2 }; })();
      const flLocal = (x, y, z) => { const p = [x - FLO.o[0], y - FLO.o[1], z - FLO.o[2]]; const a = dot(p, FLO.F[1]), b = dot(p, FLO.F[2]); return { h: dot(p, FLO.F[0]), r: Math.hypot(a, b), th: Math.atan2(b, a) }; };
      S.push(custom([FLO.o[0] - 6.2, FLO.o[0] + 6.2, FLO.o[1] - 6.2, FLO.o[1] + 6.2, FLO.o[2] - 6.2, DH], (x, y, z) => {
        const L = flLocal(x, y, z), Rf = FLO.R * (1 + 0.09 * Math.cos(5 * L.th + 0.4));
        if (L.r > Rf || L.h < -1.1) return undefined;
        return L.h <= 0.5 + 2.55 * Math.sqrt(Math.max(0, 1 - (L.r / Rf) ** 2)) ? C.petal : undefined;
      }));
      /* 白い小花 */
      const BLO = (() => { const x = -5.5, z = 92.3, y = surfY(x, z); const o = [x, (y === null ? 8.3 : y) + 0.25, z]; return { o, F: frame(nrm(sub(o, HC)), [0, 0, 1]) }; })();
      const blLocal = (x, y, z) => { const p = [x - BLO.o[0], y - BLO.o[1], z - BLO.o[2]]; const a = dot(p, BLO.F[1]), b = dot(p, BLO.F[2]); const c = Math.SQRT1_2; return { h: dot(p, BLO.F[0]), a: c * (a + b), b: c * (b - a) }; };
      S.push(custom([BLO.o[0] - 2.4, BLO.o[0] + 2.4, BLO.o[1] - 2.4, BLO.o[1] + 2.4, BLO.o[2] - 2.4, BLO.o[2] + 2.4], (x, y, z) => {
        const L = blLocal(x, y, z);
        if (L.h < -0.9 || L.h > 0.8) return undefined;
        const pa = Math.abs(L.a), pb = Math.abs(L.b);
        return ((pa < 1.7 && pb < 0.58 + 0.24 * (1 - pa / 1.7)) || (pb < 1.7 && pa < 0.58 + 0.24 * (1 - pb / 1.7))) ? C.blossom : undefined;
      }));
      /* ビーズチェーン（正面＋側面回り込み）
         v2.1 F5：経路（P3 の弧と側面の回り込み点）は v2 のまま、珠を「合成格子 1 ボクセル」の小さく暗い粒にした。
         珠の中心を格子の列・行にスナップし、隣の珠と必ず 1 ボクセル以上あけて置くので、v2 のような 2 ボクセルの黒ダッシュにならない。
         珠は髪の最前面ボクセルのすぐ外側に 1 粒ずつ載せ、髪面に沿って弧を描く */
      const P3 = [[-3.4, 95.5], [2.2, 92.3], [8.9, 92.8]];
      const zc = (x) => { let s = 0; for (let i = 0; i < 3; i++) { let w = P3[i][1]; for (let j = 0; j < 3; j++) if (j !== i) w *= (x - P3[j][0]) / (P3[i][0] - P3[j][0]); s += w; } return s; };
      const kq = 1 / vox, cell = (v) => Math.round(v * kq - 0.5), ctr = (i) => (i + 0.5) / kq;
      // 珠は髪の最前面ボクセルのすぐ外側の 1 ボクセルに載せる（髪の上に乗る粒）。半径 0.62 ボクセル＝頭パーツの 3×3×3 細分格子を
      // 角まで満たし、次の格子点（2 細分先）には届かない大きさ。直立では必ず 1 ボクセル、歩行で頭が回っても欠けずに 1 粒で残る
      const BEAD_R = 0.62 * vox;
      const BEADS = [], placed = [];
      // 隣接判定：3D で 1 ボクセル以上あけるのに加え、正面の珠どうし・正面と側面の珠は正面投影（x-z）で、
      // 同じ側の側面の珠どうしは側面投影（y-z）でも 1 ボクセル以上あける（見る向きによって 2 粒がつながって見えないように）
      const farEnough = (c, side) => placed.every(q => {
        const dx = Math.abs(q[0] - c[0]), dy = Math.abs(q[1] - c[1]), dz = Math.abs(q[2] - c[2]);
        if (Math.max(dx, dy, dz) < 2) return false;
        if (side && q[3] === side) return Math.max(dy, dz) >= 2;
        if (side && q[3] === 0 && dy >= 3) return true;     // 側面の珠と正面の珠は奥行きが十分離れていれば可
        return Math.max(dx, dz) >= 2;
      });
      for (let x = P3[0][0]; x <= P3[2][0] + 1e-6; x += 0.02) {
        const z = zc(x), cx = cell(x), cz = cell(z), xs = ctr(cx), zs = ctr(cz);
        const ys = surfY(xs, zs);
        if (ys === null) continue;
        const cy = Math.floor(ys * kq - 0.5);
        if (!farEnough([cx, cy, cz], 0)) continue;
        placed.push([cx, cy, cz, 0]);
        BEADS.push([xs, ctr(cy + 1), zs, BEAD_R, false]);
      }
      for (const [yy, zz] of [[4.2, 93.8], [2.0, 92.4], [-0.4, 91.5], [-2.8, 91.1], [-4.8, 91.2]]) {
        for (const sg of [1, -1]) {
          if (sg < 0 && yy > 2.5) continue;
          const cy = cell(yy), cz = cell(zz), ys = ctr(cy), zs = ctr(cz);
          const xsf = surfX(sg, ys, zs);
          if (xsf === null) continue;
          const cx = sg > 0 ? Math.floor(xsf * kq - 0.5) : Math.ceil(xsf * kq - 0.5);
          if (!farEnough([cx, cy, cz], sg)) continue;
          placed.push([cx, cy, cz, sg]);
          BEADS.push([ctr(cx + sg), ys, zs, BEAD_R, false]);
        }
      }
      for (const b of BEADS) S.push(ell(b[0], b[1], b[2], b[3], b[3], b[3], C.bead));
      parts.push({ name: 'head', pivot: NECK, shapes: S, kind: 'head', ss: 3, FLO, flLocal, BLO, blLocal, BEADS });
    }

    /* ---- ツインテール（結び目が支点）：まとまりのある 2 系統の S 字波打ちリボン ---- */
    for (const s of [1, -1]) {
      const S = [];
      // 結び目の丸み（シート FRONT/BACK の z=87..92 の優美な肩ライン）
      S.push(ell(s * 12.6, -4.6, 89.8, 2.3, 2.4, 2.4, C.hair));
      TAIL_STRANDS.forEach((TS, k) => {
        const pts = catmull(TS.C.map(p => [Math.min(22.5, p[0]) * s, p[1], p[2]]), 6);
        const nd = [TS.nDir[0] * s, TS.nDir[1], TS.nDir[2]];
        const wf = (t) => (t < 0.06 ? lerp(1.7, TS.w0, t / 0.06) : t < 0.55 ? lerp(TS.w0, TS.wMid, (t - 0.06) / 0.49) : lerp(TS.wMid, TS.w1, Math.pow((t - 0.55) / 0.45, 1.2)));
        const f = strand(pts, () => nd, wf, (t) => lerp(TS.th0, TS.th1, t), C.hair, minTh, { k, side: s, lavMode: TS.lavMode });
        S.push(f);
      });
      parts.push({ name: s > 0 ? 'tailL' : 'tailR', side: s, pivot: TIE(s), shapes: S, kind: 'tail' });
    }
    return parts;
  }

  /* ================= 格子（パーツごと） ================= */
  const lat = (k) => ({
    cx: (m) => (m + 0.5) / k, cy: (n) => GY0 + (n + 0.5) / k, cz: (l) => (l + 0.5) / k,
    ix: (x) => Math.round(x * k - 0.5), iy: (y) => Math.round((y - GY0) * k - 0.5), iz: (z) => Math.round(z * k - 0.5),
  });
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

  /* ================= テクスチャ焼き込み＋AO ================= */
  function paintPart(P, k, world) {
    if (!P.tex) return;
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
      for (const i of front) for (const j of [i - dX, i + dX, i - dY, i + dY, i - dZ, i + dZ]) if (j >= 0 && j < base.length && dist[j] === 255 && base[j]) { dist[j] = d; next.push(j); }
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
    if (P.post) P.post(P, k);
    for (let l = 0; l < sz; l++) for (let n = 0; n < sy; n++) for (let m = 0; m < sx; m++) {
      const i = I(m, n, l);
      if (dist[i] !== 1) continue;
      const col = P.grid[i], dk = AO_DARK[col];
      if (dk === undefined) continue;
      const x = L.cx(m + P.m0), y = L.cy(n + P.n0), z = L.cz(l + P.l0);
      let occ = 0;
      for (const d of AO_DIRS) for (const r of [1.4, 2.8]) if (world.at(x + d[0] * r, y + d[1] * r, z + d[2] * r)[0]) occ++;
      const f = occ / (AO_DIRS.length * 2);
      if (f > 0.66) P.grid[i] = f > 0.78 && AO_DARK[dk] !== undefined ? AO_DARK[dk] : dk;
    }
  }
  const AO_DIRS = [];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) if (a || b || c) AO_DIRS.push(nrm([a, b, c]));
  const AO_DARK = {};
  [['skinLt', 'skin'], ['skin', 'skinSh'], ['skinSh', 'skinDk'],
    ['hairHi', 'hairLt'], ['hairLt', 'hair'], ['hair', 'hairSh'], ['hairSh', 'hairDk'], ['hairDk', 'hairDeep'],
    ['lavHi', 'lav'], ['lav', 'lavSh'], ['lavSh', 'lavDk'],
    ['dressHi', 'dressLt'], ['dressLt', 'dress'], ['dress', 'dressDk'], ['dressDk', 'dressDeep'], ['ribbon', 'ribbonDk'],
    ['blouseLt', 'blouse'], ['blouse', 'blouseSh'], ['blouseSh', 'blouseDk'], ['sheer', 'sheerSh'],
    ['pettiLt', 'petti'], ['petti', 'pettiSh'], ['pettiSh', 'pettiDk'], ['pettiBlue', 'pettiDk'],
    ['petalLt', 'petal'], ['petal', 'petalDk'],
    ['glove2Hi', 'glove2Lt'], ['glove2Lt', 'glove2'], ['glove2', 'glove2Sh'], ['glove2Sh', 'glove2Dk'],
    ['sock', 'sockSh'], ['shoeHi', 'shoe']].forEach(([a, b]) => { AO_DARK[C[a]] = C[b]; });

  /* ================= 姿勢（変換） ================= */
  const Rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const Ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
  const Rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const mm = (A, B) => { const R = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return R; };
  const mv = (A, v) => [A[0] * v[0] + A[1] * v[1] + A[2] * v[2], A[3] * v[0] + A[4] * v[1] + A[5] * v[2], A[6] * v[0] + A[7] * v[1] + A[8] * v[2]];
  const mtv = (A, v) => [A[0] * v[0] + A[3] * v[1] + A[6] * v[2], A[1] * v[0] + A[4] * v[1] + A[7] * v[2], A[2] * v[0] + A[5] * v[1] + A[8] * v[2]];
  const rigid = (pivot, R, T = [0, 0, 0]) => ({
    fwd: (p) => add(add(pivot, mv(R, sub(p, pivot))), T),
    inv: (p) => add(pivot, mtv(R, sub(sub(p, T), pivot))),
  });
  const chain = (outer, inner) => ({ fwd: (p) => outer.fwd(inner.fwd(p)), inv: (p) => inner.inv(outer.inv(p)) });
  const limb = (v) => (typeof v === 'number' ? { swing: v, spread: 0 } : { swing: (v && v.swing) || 0, spread: (v && v.spread) || 0 });
  const headR = (pose, w = 1) => mm(Rz(-(pose.headYaw || 0) * w), mm(Rx((pose.headPitch || 0) * w), Ry((pose.headRoll || 0) * w)));
  function skirtXform(pose) {
    const bob = pose.bob || 0, yaw = -(pose.bodyYaw || 0), sk = pose.skirt || {}, sx = sk.x || 0, sy = sk.y || 0;
    const ZT = WAIST[2], ZB = 5.0, span = ZT - ZB, sc = (span + bob) / span, cx = WAIST[0], cy = WAIST[1];
    const g = (z) => (z < ZT ? Math.pow(clamp((ZT - z) / span, 0, 1), 1.35) : 0);
    const wy = (z) => lerp(0.35, 1, clamp((z - ZB) / span, 0, 1));
    return {
      fwd: (p) => {
        const z = p[2], a = yaw * wy(z), c = Math.cos(a), s = Math.sin(a), x0 = p[0] - cx, y0 = p[1] - cy;
        const zz = z <= ZB ? z : z <= ZT ? ZB + (z - ZB) * sc : z + bob;
        return [cx + c * x0 - s * y0 + sx * g(z), cy + s * x0 + c * y0 + sy * g(z), zz];
      },
      inv: (q) => {
        const z = q[2] <= ZB ? q[2] : q[2] <= ZB + span * sc ? ZB + (q[2] - ZB) / sc : q[2] - bob;
        const x0 = q[0] - sx * g(z) - cx, y0 = q[1] - sy * g(z) - cy, a = yaw * wy(z), c = Math.cos(a), s = Math.sin(a);
        return [cx + c * x0 + s * y0, cy - s * x0 + c * y0, z];
      },
    };
  }
  function xforms(pose) {
    const X = {};
    const body = rigid(WAIST, mm(Rz(-(pose.bodyYaw || 0)), Ry(pose.bodyRoll || 0)), [0, 0, pose.bob || 0]);
    X.body = body;
    X.skirt = skirtXform(pose);
    const legX = (s, ang) => {
      const a = ang || 0;
      const lift = Math.max(0, 5.6 * Math.sin(Math.abs(a)));
      return rigid(HIP(s), Rx(-a), [0, 0, lift]);
    };
    X.legL = legX(1, pose.legL);
    X.legR = legX(-1, pose.legR);
    const armRot = (s, v) => { const a = limb(v); return mm(Rx(a.swing), Ry(-s * a.spread)); };
    X.armL = chain(body, rigid(SHOULDER(1), armRot(1, pose.armL)));
    X.armR = chain(body, rigid(SHOULDER(-1), armRot(-1, pose.armR)));
    const HR = headR(pose);
    const head = chain(body, rigid(NECK, HR));
    X.head = head;
    const wz = (z) => 0.35 + 0.65 * sstep(56, 82, z);
    X.hairDown = chain(body, {
      fwd: (p) => add(NECK, mv(headR(pose, wz(p[2])), sub(p, NECK))),
      inv: (p) => {
        const r = sub(p, NECK);
        let q = add(NECK, mtv(HR, r));
        for (let it = 0; it < 4; it++) q = add(NECK, mtv(headR(pose, wz(q[2])), r));
        return q;
      },
    });
    X.tailL = chain(head, rigid(TIE(1), Ry(-(pose.tailL || 0))));
    X.tailR = chain(head, rigid(TIE(-1), Ry(-(pose.tailR || 0))));
    return X;
  }

  /* ================= 合成 ================= */
  function compose(prep, pose, withOwner) {
    const { k, parts } = prep, L = lat(k), nz = Math.round(DH * k);
    const X = xforms(pose);
    let hx = HALF_X, hyN = HALF_Y, hyP = HALF_Y;
    const boxes = parts.map(P => {
      const PL = P.L, h = 0.5 / P.kk;
      const x0 = PL.cx(P.m0) - h, x1 = PL.cx(P.m0 + P.sx - 1) + h, y0 = PL.cy(P.n0) - h, y1 = PL.cy(P.n0 + P.sy - 1) + h, z0 = PL.cz(P.l0) - h, z1 = PL.cz(P.l0 + P.sz - 1) + h;
      const b = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
      for (const cx of [x0, x1]) for (const cy of [y0, y1]) for (const cz of [z0, z1]) {
        const p = X[P.name].fwd([cx, cy, cz]);
        for (let a = 0; a < 3; a++) { b[a * 2] = Math.min(b[a * 2], p[a]); b[a * 2 + 1] = Math.max(b[a * 2 + 1], p[a]); }
      }
      const pad = P.kind === 'hairDown' || P.kind === 'skirt' ? 3 : 1;
      for (let a = 0; a < 3; a++) { b[a * 2] -= pad; b[a * 2 + 1] += pad; }
      hx = Math.max(hx, -b[0], b[1]); hyN = Math.max(hyN, GY0 - b[2]); hyP = Math.max(hyP, b[3] - GY0);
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
        const c = P.at(PL.ix(q[0]), PL.iy(q[1]), PL.iz(q[2]));
        if (!c) continue;
        const i = (l * NY + (n - N0)) * NX + (m - M0);
        out[i] = c; if (own) own[i] = pi + 1;
      }
    });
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
    for (const P of parts) { voxelizePart(P, k); P.tex = TEX[P.kind] ? TEX[P.kind](P, k) : null; P.post = POST[P.kind] ? POST[P.kind](P) : null; }
    const prep = { k, parts };
    const W0 = compose(prep, {}, true), L = lat(k);
    const world = {
      at: (x, y, z) => {
        const m = L.ix(x) + W0.ex, n = L.iy(y) + W0.ey, l = L.iz(z);
        if (m < 0 || n < 0 || l < 0 || m >= W0.nx || n >= W0.ny || l >= W0.nz) return [0, ''];
        const i = (l * W0.ny + n) * W0.nx + m;
        return [W0.data[i], W0.owner[i] ? parts[W0.owner[i] - 1].name : ''];
      },
    };
    for (const P of parts) paintPart(P, k, world);
    cache.set(nzTarget, prep);
    return prep;
  }

  /* ================= テクスチャ工程 ================= */
  const TEX = {}, POST = {};
  const HAIRSET = new Set([C.hair, C.lav]);
  const isHair = (c) => HAIRSET.has(c);

  function lockTex(c, seed, lav) {
    const P = lav ? [C.lavHi, C.lav, C.lavSh, C.lavDk] : [C.hairHi, C.hairLt, C.hairSh, C.hairDk];
    if (c.s > 0.82) return c.t > 0.15 ? P[3] : P[2];
    const s0 = -0.2 + 0.2 * Math.sin(seed * 2.3), d = Math.abs(c.s - s0);
    if (c.t > 0.1 && c.t < 0.62 && d < 0.27) return d < 0.1 && c.t > 0.18 && c.t < 0.48 ? P[0] : P[1];
    if (c.t > 0.88) return P[2];
    return lav ? C.lav : undefined;
  }

  TEX.leg = (P) => (T) => {
    const { x, y, z, col } = T;
    if (col === C.sock) {
      if (z > 4.8) return C.sockSh;
      return y < -1.4 ? C.sockSh : undefined;
    }
    if (col === C.shoe) {
      if (y > 3.6 && z > 1.7 && Math.abs(x - P.cx) < 1.35) return C.shoeHi;
      if (!T.B(0, 0, 1) && y > 1.2 && y < 2.1) return C.shoeHi;
      return undefined;
    }
    return undefined;
  };

  TEX.head = (P, k) => {
    const locks = P.shapes.filter(s => s.cross);
    const LW = 1.3 / k, NS = 26, SP = 2 * Math.PI / NS;
    function capTex(x, y, z) {
      const dx = x - CAP[0], dy = y - CAP[1], dz = z - (CAP[2] + 2.5);
      const rh = Math.hypot(dx, dy), phi = Math.atan2(rh, dz), th = Math.atan2(dx, dy);
      const tw = th + 0.1 * Math.sin(phi * 2.6 + th * 3), i0 = Math.round(tw / SP), darc = rh * (tw - i0 * SP);
      if (phi > 0.55 && Math.abs(darc) < LW * 0.5) return C.hairSh;
      if (phi > 0.98 && phi < 1.22 && Math.abs(Math.sin(th * 13 + phi * 4)) > 0.3) {
        if (Math.abs(darc) < LW * 1.1) return C.hairLt;
        return phi > 1.04 && phi < 1.16 ? C.hairHi : C.hairLt;
      }
      if (phi > 0.55 && Math.abs(darc) > SP * rh * 0.32 && Math.abs(darc) < SP * rh * 0.42) return C.hairLt;
      return undefined;
    }
    return (T) => {
      const { x, y, z, col } = T, ax = Math.abs(x);
      if (col === C.skin) {
        const up = T.B(0, 0, 1), up2 = T.B(0, 0, 2);
        if (isHair(up) || isHair(up2)) return C.skinSh;
        if (z > 89.0) return C.skinSh;
        const ov = T.W.at(x, y + 0.9, z + 0.9)[1];
        if (ov === 'hairDown') return C.skinSh;
        if (!T.B(0, 0, -1) && z < 77.4) return C.skinSh;   // v2.1：影はあご下の輪郭 1 段だけにして頬下を明るく残す（v2 は z<78.8）
        if (y > 4.2 && z > 76.8 && ax < 7.4) return C.skinLt;
        return undefined;
      }
      if (col === C.hair) {
        const below = T.B(0, 0, -1);
        if (below && !isHair(below) && below !== C.bead && below !== C.petal && below !== C.blossom) return C.hairDk;
        for (let i = locks.length - 1; i >= 0; i--) {
          const Lk = locks[i], b = Lk.bb;
          if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue;
          const c = Lk.cross(x, y, z);
          if (c) return lockTex(c, Lk.info.bang || i, false);
        }
        if (z < 89.0 && y > -2.0 && ax > 8.2) { const inner = T.B(-Math.sign(x), 0, 0); if (!inner || inner === C.skin) return z < 84.5 ? C.lav : C.lavSh; }
        return capTex(x, y, z);
      }
      if (col === C.petal) {
        const L = P.flLocal(x, y, z), Rf = P.FLO.R * (1 + 0.09 * Math.cos(5 * L.th + 0.4)), rr = L.r / Rf;
        if (rr < 0.16) return C.petalDeep;
        const ring = Math.min(3, Math.floor((1 - rr) * 3.6)), fr = (1 - rr) * 3.6 - ring;
        const pu = (L.th + ring * 0.7 + 0.25 * Math.sin(rr * 9)) / (2 * Math.PI) * (5 - Math.min(ring, 2)), pf = pu - Math.floor(pu);
        if (pf < 0.11 || pf > 0.93) return ring >= 2 ? C.petalDeep : C.petalDk;
        if (fr > 0.72) return ring >= 2 ? C.petalDk : C.petal;
        if (fr < 0.3) return ring === 0 ? C.petalHi : C.petalLt;
        return ring === 0 ? C.petalLt : undefined;
      }
      if (col === C.blossom) {
        const L = P.blLocal(x, y, z);
        if (Math.hypot(L.a, L.b) < 0.52) return C.blossomC;
        return L.h < -0.1 ? C.blossomSh : undefined;
      }
      if (col === C.bead) return undefined;   // v2.1 F5：1 ボクセルの珠は暗いまま（ハイライトを載せない）
      return undefined;
    };
  };

  /* 顔の surfPaint（v2.1 顔微修正）
     F1 目：前髪際のすぐ下（上まつげ 1 ボクセル）から縦長の楕円で大きく下へ。上が濃く下が明るい紫の 4 段グラデーション、
            瞳孔 1×2、白ハイライト 2 ボクセル（両目とも同じ向き＝画面左上）、下側に小さな反射 1 ボクセル
     F3 チーク：目の外下に淡いピンクの 1 塊（芯 blush＋縁 blushLt）。点在させない
     F4 口：低め中央に mouth 1 色・1 行 2 ボクセルの一文字だけ（縁取り色なし）
     どの要素も格子解像度 k に合わせた列・行の帯で判定し、96／120 層とも左右対称・1 塊になるようにしている */
  const EYE_X = 4.3, EYE_TOP = 87.0, EYE_BOT = 79.3, EYE_RX = 2.05;
  const BLUSH_X = 6.0, BLUSH_Z = 79.4;
  const MOUTH_Z = 78.7;
  const SKINSET = new Set([C.skin, C.skinLt, C.skinSh, C.skinDk]);
  const snapX = (x, k) => (Math.round(x * k - 0.5) + 0.5) / k;  // 合成格子の列中心へスナップ
  function faceField(x, z, k) {
    const v1 = 1 / k, lashTh = 0.95 * v1;   // 上まつげ帯：120 層で z≈86.25 行、96 層で z≈86.98 行の 1 行だけに当たる
    const irisTop = EYE_TOP - lashTh, span = irisTop - EYE_BOT;
    for (const s of [-1, 1]) {
      const cx = s * EYE_X, dx = x - cx, xe = s * dx;   // xe > 0 が目尻側
      if (Math.abs(dx) > EYE_RX + 1.2 || z < EYE_BOT - 0.6 || z > EYE_TOP + 0.6) continue;
      // 上まつげ：1 ボクセル厚の帯。目尻だけ 1 段下まで跳ねさせる
      if (z > irisTop && z <= EYE_TOP && xe > -EYE_RX - 0.05 && xe < EYE_RX + 0.55) return C.lash;
      if (z > irisTop - lashTh && z <= irisTop && xe > EYE_RX * 0.8 && xe < EYE_RX + 0.75) return C.lash;
      if (z > irisTop || z < EYE_BOT) continue;
      const f = (irisTop - z) / span;                    // 0 = 虹彩の上端, 1 = 下端
      const hw = f < 0.45 ? EYE_RX : EYE_RX * Math.sqrt(Math.max(0, 1 - ((f - 0.45) / 0.55) ** 2));
      if (Math.abs(dx) > hw) continue;
      const pcx = snapX(cx, k);                          // 瞳孔の列（左右の目で鏡像になる）
      if (Math.abs(x - (pcx - v1)) < 0.5 * v1 && f >= 0.14 && f < 0.4) return C.glint;
      if (Math.abs(x - pcx) < 0.5 * v1 && f >= 0.27 && f < 0.55) return C.pupil;
      if (Math.abs(x - (pcx + v1)) < 0.5 * v1 && f >= 0.66 && f < 0.8) return C.eyeHi;
      return f < 0.25 ? C.eyeDk : f < 0.62 ? C.eye : f < 0.87 ? C.eyeLt : C.eyeHi;
    }
    for (const s of [-1, 1]) {
      const bx = (x - s * BLUSH_X) / 1.0, bz = (z - BLUSH_Z) / 0.72;
      if (bx * bx + bz * bz <= 1) return C.blush;
      const rx = (x - s * BLUSH_X) / 1.9, rz = (z - BLUSH_Z) / 1.4;
      if (rx * rx + rz * rz <= 1) return C.blushLt;
    }
    if (Math.abs(x) < 0.9 && Math.abs(z - MOUTH_Z) < 0.5 * v1) return C.mouth;
    return undefined;
  }
  POST.head = (P) => (P2, k) => {
    const ss = P.ss || 1, L = P.L, { sx, sy, sz } = P, g = P.grid, depth = 2 * ss;
    for (let l = 0; l < sz; l++) {
      const z = L.cz(l + P.l0);
      if (z < 75.8 || z > 88.5) continue;
      for (let m = 0; m < sx; m++) {
        const x = L.cx(m + P.m0);
        if (Math.abs(x) > 8.5) continue;
        let painted = 0;
        for (let n = sy - 1; n >= 0; n--) {
          const i = (l * sy + n) * sx + m, c = g[i];
          if (!c) { if (painted) break; continue; }
          if (!SKINSET.has(c)) break;
          const f = faceField(x, z, k);
          if (f !== undefined) g[i] = f;
          if (++painted >= depth) break;
        }
      }
    }
  };

  TEX.hairDown = (P) => {
    const locks = P.shapes.filter(s => s.cross);
    return (T) => {
      const { x, y, z, col } = T;
      if (col === C.lav) {
        if (!T.B(0, 0, -1)) return C.lavSh;
        return noise(x / 0.9, y / 2, z / 3, 701) > 0.62 ? C.lavSh : undefined;
      }
      if (col !== C.hair) return undefined;
      for (let i = locks.length - 1; i >= 0; i--) {
        const Lk = locks[i], b = Lk.bb;
        if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue;
        const c = Lk.cross(x, y, z);
        if (!c) continue;
        const inner = !Lk.info.back && !Lk.info.front && c.h < -0.18 && z < 84;
        const below = T.W.at(x, y, z - 1.2);
        if (below[0] && below[1] !== 'hairDown' && below[1] !== 'head') return inner ? C.lavDk : C.hairDk;
        return lockTex(c, i * 1.7, inner);
      }
      return undefined;
    };
  };

  TEX.tail = (P) => {
    const locks = P.shapes.filter(s => s.cross);
    return (T) => {
      const { x, y, z, col } = T;
      if (col !== C.hair) return undefined;
      for (let i = locks.length - 1; i >= 0; i--) {
        const Lk = locks[i], b = Lk.bb;
        if (x < b[0] || x > b[1] || y < b[2] || y > b[3] || z < b[4] || z > b[5]) continue;
        const c = Lk.cross(x, y, z);
        if (!c) continue;
        const mode = Lk.info.lavMode;
        const lav = mode === 'all' || (mode === 'tip' && (c.t > 0.42 || c.h < -0.05)) || (mode === 'under' && c.h < -0.20 && c.t > 0.30);
        return lockTex(c, Lk.info.k * 2.1 + 0.5, lav);
      }
      return z < 88.8 ? C.hairSh : undefined;
    };
  };

  TEX.body = (P, k) => {
    const LW = 1.3 / k;
    return (T) => {
      const { x, y, z, col } = T, ax = Math.abs(x);
      if (col === C.blouse) {
        const [, rx, yF, yB] = prof(CAPE, clamp(z, CAPE_HEM, 73.5));
        const yc = (yF + yB) / 2, ry = (yF - yB) / 2, dy = y - yc, az = Math.atan2(x, dy);
        const hem = capeHem(az);
        if (T.B(0, 0, 1) === C.dress && z > 65) return C.blouseSh;
        if (z < hem + 1.8) {
          if (!T.B(0, 0, -1)) return C.blouseSh;
          const arc = az * ellR(rx, ry, az), pl = ((arc / 1.2) % 1 + 1) % 1;
          return pl < 0.32 ? C.blouseSh : C.blouseLt;
        }
        if (z < hem + 1.8 + LW * 0.75) return C.blouseDk;
        const r = Math.hypot(x, dy) || 1, ix = x - x / r * 1.5, iy = y - dy / r * 1.5;
        const under = T.W.at(ix, iy, z);
        if ((under[1] === 'armL' || under[1] === 'armR') && z < 66.5) return noise(x / 2, y / 2, z / 2, 721) > 0.58 ? C.sheerSh : C.sheer;
        const fold = Math.sin(az * 9 + 0.65 * Math.sin(z / 3.2 + az));
        if (fold > 0.78 && z < 69.5) return C.blouseSh;
        if (fold < -0.85 && z < 69.5) return C.blouseLt;
        return undefined;
      }
      if (col === C.dress) {
        if (z > 66.2 && z < 72.8 && y > 5.0) {
          if (!T.B(0, 0, 1)) return C.ribbonHi;
          if (!T.B(0, 0, -1)) return C.dressDeep;
          return C.ribbon;
        }
        if (z > 71.2 && z < 74.2) return !T.B(0, 0, 1) ? C.dressHi : Math.abs(z - 72.8) < LW * 0.4 ? C.dressDk : undefined;
        if (y < -3.0 && z > 52.0 && z < 60.2 && ax < 2.8) {
          if (Math.abs(ax - 2.35) < LW * 0.45) return C.dressHi;
          const u = ((z - 52.2) / 2.2) % 1, xNorm = ax / 2.1;
          if (Math.abs(xNorm - Math.abs(2 * u - 1)) < 0.24) return C.ribbonHi;
          return C.dressDeep;
        }
        // 腕組みの背後にあたる胸腹面を一段深く締め、X 交差する手袋の輪郭をくっきり浮かび上がらせる（D2）
        if (y > 4.0 && z > 50.8 && z < 60.8) return C.dressDk;
        if (z < 51.5 && bodiceN(x, y, z, 0.16) > 1) {
          if (!T.B(0, 0, 1) || !T.B(0, 0, -1)) return C.dressDk;
          return Math.abs(z - 50.0) < LW * 0.45 ? C.dressLt : undefined;
        }
        const ov = T.W.at(x, y, z + 1.4)[1];
        if (ov === 'body' && T.W.at(x, y, z + 1.4)[0] === C.blouse) return C.dressDk;
        const g = hash(Math.round(x * k), Math.round(y * k), Math.round(z * k), 731);
        return g > 0.9 ? C.dressLt : g < 0.06 ? C.dressDk : undefined;
      }
      if (col === C.ribbon) {
        if (!T.B(0, 0, 1)) return C.ribbonHi;
        if (!T.B(0, 0, -1)) return C.ribbonDk;
        return undefined;
      }
      if (col === C.skin) {
        const ov = T.W.at(x, y, z + 1.6)[1];
        if (ov === 'head' || ov === 'hairDown') return z > 74.5 ? C.skinDk : C.skinSh;
        return C.skinSh;
      }
      return undefined;
    };
  };

  /* ---- 腕（D2 改修：X 交差する 2 本の前腕の明度分離＋交差境界のくっきりした暗線＋ダイヤ柄） ---- */
  TEX.arm = (P, k) => {
    const LW = 1.3 / k, D = 4.6;
    const isFrontArm = P.name === 'armL';
    const other = isFrontArm ? 'armR' : 'armL';
    return (T) => {
      const { x, y, z, col } = T, A = P.A;
      if (col === C.skin) {
        const ov = T.W.at(x, y, z + 1.5)[1];
        if (ov === 'body') return C.skinSh;
        const u = P.upper(x, y, z);
        if (u && dot(u.q, [-P.side, 0, 0]) > 0.55 * u.r) return C.skinSh;
        return y > 2.5 ? C.skinLt : undefined;
      }
      if (col === C.lace) {
        const a = P.armLocal(x, y, z);
        return (Math.floor((a.ang + Math.PI) / (2 * Math.PI) * 12) % 2 === 0) && a.t > 0.08 ? C.laceHi : C.dressDeep;
      }
      if (col === C.glove2 || col === C.glove2Sh) {
        const a = P.armLocal(x, y, z);
        let u, v, onHand = false;
        if (a.t >= -0.05 && a.t <= 1.0) { u = a.t * P.foreLen; v = a.ang * 1.6; }
        else { const ph = sub([x, y, z], A.W); u = P.foreLen + dot(ph, P.handDir); v = z * 1.4; onHand = a.t > 1; }
        if (onHand && u - P.foreLen > 1.1) {
          const fz = (z - (A.H[2] - 1.35)) / 0.72;
          if (Math.abs(fz - Math.round(fz)) < 0.19 && fz > 0.5 && fz < 3.4) return C.dressDeep;
        }
        // 2 本の前腕が接する境界に太く途切れない暗線を入れる
        for (const [ox, oy, oz] of [[0, 0, -1.4], [0, 0, 1.4], [0, 1.5, 0], [0, -1.5, 0], [1.2, 0, 0], [-1.2, 0, 0], [0, 1.8, -0.9]]) {
          if (T.W.at(x + ox, y + oy, z + oz)[1] === other) return C.dressDeep;
        }
        if (!isFrontArm && (T.W.at(x, y + 2.6, z)[1] === other || T.W.at(x, y + 2.2, z - 0.9)[1] === other)) return C.glove2Dk;
        if (!T.B(0, 0, -1)) return isFrontArm ? C.glove2Dk : C.dressDeep;
        if (!T.B(0, 0, 1)) return isFrontArm ? C.glove2Hi : C.glove2Lt;
        const p1 = (((u + v) / D) % 1 + 1) % 1, p2 = (((u - v) / D) % 1 + 1) % 1;
        if (!onHand && (p1 < LW / D * 0.8 || p2 < LW / D * 0.8)) return isFrontArm ? C.glove2Sh : C.glove2Dk;
        return isFrontArm && y > 9.0 ? C.glove2Lt : undefined;
      }
      return undefined;
    };
  };

  /* ---- スカート（落ち着いたマット黒のドレープ＋くっきり明るい前白スリット） ---- */
  TEX.skirt = (P, k) => {
    const LW = 1.3 / k;
    return (T) => {
      const { x, y, z, col } = T;
      const [, rx, yF, yB] = prof(SKIRT, clamp(z, 5.1, SK_TOP));
      const yc = (yF + yB) / 2, ry = (yF - yB) / 2, dy = y - yc, az = Math.atan2(x, dy), rho = ellR(rx, ry, az);
      if (col === C.dress) {
        const hemZ = skirtHemZ(az);
        if (!T.B(0, 0, -1) || z < hemZ + 0.9) return C.dressDeep;
        for (const sl of SLITS) {
          const hw = slitHW(sl, z + 0.8), dd = Math.abs(wrapA(az - sl[0])) * rho - hw;
          if (hw > 0 && dd >= -0.3 && dd < LW * 1.0) return C.dressDeep;
          if (hw > 0 && dd >= LW * 1.0 && dd < LW * 1.8) return C.dressLt;
        }
        const w = sstep(47, 28, z), sv = Math.sin(foldPh(az, z)) + 0.25 * (noise(az * 6, z / 7, 0, 815) - 0.5);
        if (w > 0.25 && sv > 0.91) return C.dressLt;
        if (w > 0.25 && sv < -0.86) return C.dressDk;
        if (z > 47.0 && Math.abs(Math.sin(az * 14)) < 0.12) return C.dressDk;
        const g = hash(Math.round(x * k), Math.round(y * k), Math.round(z * k), 741);
        return g > 0.93 ? C.dressLt : g < 0.05 ? C.dressDk : undefined;
      }
      if (col === C.petti) {
        const hemZ = skirtHemZ(az);
        if (z < hemZ + 0.5) {
          if (!T.B(0, 0, -1)) return C.pettiSh;
          const pl = ((az * rho / 1.8 / Math.PI) % 1 + 1) % 1;
          if (pl < 0.22 || pl > 0.9) return C.pettiSh;
          return z > hemZ - 0.5 ? C.pettiSh : pl > 0.38 && pl < 0.72 ? C.pettiLt : C.petti;
        }
        for (const sl of SLITS) {
          const hw = slitHW(sl, z);
          if (hw > 0 && Math.abs(wrapA(az - sl[0])) * rho < hw + 1.2) {
            if (z > sl[1] - 2.6) return C.pettiSh;
            const u = ((az - sl[0]) * rho / 1.45 % 1 + 1) % 1;
            if (u < 0.20) return C.pettiSh;
            return u > 0.42 && u < 0.80 ? C.pettiLt : C.petti;
          }
        }
        return C.pettiSh;
      }
      if (col === C.ribbon) {
        if (!T.B(0, 0, 1)) return C.ribbonHi;
        if (!T.B(0, 0, -1)) return C.ribbonDk;
        return undefined;
      }
      return undefined;
    };
  };

  function build(nzTarget = 120, pose) {
    const prep = prepare(nzTarget);
    const R = compose(prep, pose || {}, false);
    return { name: '冥鳴ひまり v2.1（顔微修正・設計シート準拠・関節パーツ構造）', nx: R.nx, ny: R.ny, nz: R.nz, palette: PALETTE, data: R.data, voxelCount: R.count };
  }

  function walkPose(phase) {
    const a = 2 * Math.PI * phase, s1 = Math.sin(a), s2 = s1 * s1;
    return {
      bob: 0.65 * s2, bodyYaw: 0.05 * s1, bodyRoll: 0.035 * s1,
      skirt: { x: -1.5 * s1, y: 0.8 * s2 },
      headPitch: -0.03 * s2, headYaw: -0.04 * s1, headRoll: -0.045 * s1,
      tailL: -0.085 * s1, tailR: -0.085 * s1,
      legL: 0.16 * s1, legR: -0.16 * s1,
    };
  }
  const POSES = { neutral: {}, walk: walkPose(0.25) };
  return { build, walkPose, PALETTE, POSES, C, DH, GY0 };
})();
const HIMARI_POSES = HIMARI_LIB.POSES;
function buildHimari(nzTarget = 120, pose) { return HIMARI_LIB.build(nzTarget, pose); }

if (typeof module !== 'undefined' && module.exports) module.exports = { buildHimari, HIMARI_LIB, HIMARI_POSES };
