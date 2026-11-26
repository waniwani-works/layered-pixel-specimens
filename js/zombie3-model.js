// 縫い目ゾンビっ子 v3 — 三面図A（設計図ハイブリッド工程）から造形し直したモデル
// 設計空間: x 0..52（右が +x = キャラ左）, y 0..46（大きいほど正面）, z 0..100（全高＝芽の先まで）
// 基準: CX3 = 体の左右中心、CY3 = 脚の中心（奥行き）。部品は (CX3 + x, CY3 + y, z) の相対座標で書く。
// 実測（設計図A、全高 100 単位 = 約11.3px）: 靴 0-13.3 / 短パン裾 15 / シャツ裾 20-26（裂け目） / 襟 50.5
//   / あご 55 / 発光目の中心 (x -7.6, z 67.2) / 眼帯の中心 (x +7.5, z 66.7) / 髪頂 92 / 芽 100
//   側面: 顔の前端 +22.5、前髪 +26、後ろ髪 -14、靴 -5.5〜+15.6（頭が足より前に出た猫背気味の立ち姿）
const PALETTE3 = [
  null,
  '#c3e3bb',     // 1 肌
  '#a2c997',     // 2 肌影（指のすき間・耳のくぼみ）
  '#4f436d',     // 3 髪
  '#685c8a',     // 4 髪のつや
  '#9356b0',     // 5 シャツ明
  '#683882',     // 6 シャツ暗
  '#97857a',     // 7 背中のつぎはぎ
  '#857670',     // 8 短パン
  '#a3483f',     // 9 靴
  '#7a3630',     // 10 靴底
  '#e8e6cf',     // 11 骨
  '#aebbc6',     // 12 ボルト
  '#f6ee2a',     // 13 発光目
  '#fdffd2',     // 14 発光目の芯
  '#2b2433',     // 15 墨（縫い目・×・目の縁）
  '#8b8a73',     // 16 眼帯
  '#7ec03a',     // 17 芽の葉
  '#4a3f2e',     // 18 芽の茎
  '#6f6260',     // 19 短パンのつぎはぎ
  '#ffffff',     // 20 目の光（ハイライト）
  '#8a7d1c',     // 21 瞳
  '#d9eba2',     // 22 発光目のまわりの照り返し（肌）
  '#77765f',     // 23 眼帯の縁
  /* ---- テクスチャ工程の色 ---- */
  '#3a2f55',     // 24 髪：毛束の分かれ目（暗）
  '#5b4f7c',     // 25 髪：毛流れの筋（弱い明）
  '#894fa5',     // 26 シャツ明：色ムラ
  '#5f3279',     // 27 シャツ暗：色ムラ
  '#7d4699',     // 28 シャツ中間：縞のにじみ／明部の折り目影／暗部の稜線
  '#4f2766',     // 29 シャツ深い影：裾・袖口の擦り切れ、内側、暗部の折り目
  '#a068be',     // 30 シャツ明部の稜線（折り目の山）
  '#86766c',     // 31 背中のつぎはぎ：ムラ（暗）
  '#a8968a',     // 32 背中のつぎはぎ：擦れ（明）
  '#6b5f5a',     // 33 短パン：汚れ・裾の擦り切れ・影
  '#9a8a83',     // 34 短パン：擦れ（明）
  '#86392f',     // 35 靴：泥汚れ・しわ
  '#b6594d',     // 36 靴：つま先の擦れ（明）
  '#b5d9ac',     // 37 肌：ごく弱い影
  '#cdeac5',     // 38 肌：ごく弱い明
  '#d6d3bb',     // 39 骨：関節の玉（ごく弱い影）
  '#b3ae98',     // 40 骨：すき間・溝
  '#f5f3e4',     // 41 骨：骨幹の稜線（ごく弱い明）
  '#5f6a73',     // 42 ボルト：ナットの穴
  '#909eaa',     // 43 ボルト：ねじ山の溝
  '#5d9a2c',     // 44 芽：葉脈
];
const DW3 = 52, DD3 = 46, DH3 = 100;
const CX3 = 26, CY3 = 17;

/* ===== 部品（全部、外接箱 bb を持つ。箱の外は評価しない） ===== */
const box3 = (f, bb) => { f.bb = bb; return f; };
function ell3(cx, cy, cz, rx, ry, rz, c) {
  cx += CX3; cy += CY3;
  return box3((x, y, z) => (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1) ? c : undefined,
    [cx - rx, cx + rx, cy - ry, cy + ry, cz - rz, cz + rz]);
}
/* 円錐カプセル：半径 r0 → r1。flat なら両端を平らに切る */
function cone3(x0, y0, z0, x1, y1, z1, r0, r1, c, flat = false) {
  x0 += CX3; x1 += CX3; y0 += CY3; y1 += CY3;
  const vx = x1 - x0, vy = y1 - y0, vz = z1 - z0, L2 = vx * vx + vy * vy + vz * vz, R = Math.max(r0, r1);
  return box3((x, y, z) => {
    let t = ((x - x0) * vx + (y - y0) * vy + (z - z0) * vz) / L2;
    if (flat && (t < 0 || t > 1)) return undefined;
    t = Math.max(0, Math.min(1, t));
    const r = r0 + (r1 - r0) * t, dx = x - x0 - vx * t, dy = y - y0 - vy * t, dz = z - z0 - vz * t;
    return dx * dx + dy * dy + dz * dz <= r * r ? c : undefined;
  }, [Math.min(x0, x1) - R, Math.max(x0, x1) + R, Math.min(y0, y1) - R, Math.max(y0, y1) + R, Math.min(z0, z1) - R, Math.max(z0, z1) + R]);
}
/* 二次ベジェ曲線に沿った管。半径は r0 → r1 を t^pow で補間（髪の毛束は先細り、茎はほぼ一定）
   .local(x,y,z) で「最寄りの曲線上の t・接線・中心からのずれ」を返す（テクスチャ工程用） */
function bez3(p0, p1, p2, r0, r1, c, pow = 1) {
  const P = [p0, p1, p2].map(p => [p[0] + CX3, p[1] + CY3, p[2]]);
  const N = 12, pts = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t;
    pts.push([a * P[0][0] + b * P[1][0] + d * P[2][0], a * P[0][1] + b * P[1][1] + d * P[2][1], a * P[0][2] + b * P[1][2] + d * P[2][2]]);
  }
  const R = Math.max(r0, r1);
  const bb = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  for (const p of pts) for (let a = 0; a < 3; a++) { bb[a * 2] = Math.min(bb[a * 2], p[a] - R); bb[a * 2 + 1] = Math.max(bb[a * 2 + 1], p[a] + R); }
  const local = (x, y, z) => {
    let best = Infinity, bt = 0, bi = 0, bs = 0;
    for (let i = 0; i < N; i++) {
      const a = pts[i], b = pts[i + 1];
      const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2], L2 = vx * vx + vy * vy + vz * vz;
      let s = ((x - a[0]) * vx + (y - a[1]) * vy + (z - a[2]) * vz) / L2;
      s = Math.max(0, Math.min(1, s));
      const dx = x - a[0] - vx * s, dy = y - a[1] - vy * s, dz = z - a[2] - vz * s, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < best) { best = d2; bi = i; bs = s; }
    }
    bt = (bi + bs) / N;
    const a = pts[bi], b = pts[bi + 1];
    const tl = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const tan = [(b[0] - a[0]) / tl, (b[1] - a[1]) / tl, (b[2] - a[2]) / tl];
    const cpt = [a[0] + (b[0] - a[0]) * bs, a[1] + (b[1] - a[1]) * bs, a[2] + (b[2] - a[2]) * bs];
    return { t: bt, d: Math.sqrt(best), r: r0 + (r1 - r0) * Math.pow(bt, pow), tan, q: [x - cpt[0], y - cpt[1], z - cpt[2]] };
  };
  const f = box3((x, y, z) => { const l = local(x, y, z); return l.d <= l.r ? c : undefined; }, bb);
  f.local = local;
  return f;
}
/* 葉：base から dir 方向へ伸びる平たいしずく形（法線 nrm 方向の厚み th） */
function leaf3(base, dir, nrm, len, wid, th, c) {
  const B = [base[0] + CX3, base[1] + CY3, base[2]];
  const nl = Math.hypot(...dir), u = dir.map(v => v / nl);
  let n = nrm.map(v => v); const nd = n[0] * u[0] + n[1] * u[1] + n[2] * u[2];
  n = [n[0] - u[0] * nd, n[1] - u[1] * nd, n[2] - u[2] * nd]; const nn = Math.hypot(...n); n = n.map(v => v / nn);
  const w = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
  const R = len + wid;
  return box3((x, y, z) => {
    const px = x - B[0], py = y - B[1], pz = z - B[2];
    const t = px * u[0] + py * u[1] + pz * u[2];
    if (t < 0 || t > len) return undefined;
    const s = px * w[0] + py * w[1] + pz * w[2], h = px * n[0] + py * n[1] + pz * n[2];
    const half = wid * Math.pow(Math.sin(Math.PI * Math.min(1, t / len * 0.92 + 0.04)), 0.75);
    return Math.abs(s) <= half && Math.abs(h) <= th ? c : undefined;
  }, [B[0] - R, B[0] + R, B[1] - R, B[1] + R, B[2] - R, B[2] + R]);
}
/* 六角ナット：x 方向の軸（x0〜x1）、外接半径 R、上下が平らな向き */
function hexNut3(x0, x1, cy, cz, R, c) {
  x0 += CX3; x1 += CX3; cy += CY3;
  const a = Math.sqrt(3) / 2 * R;
  return box3((x, y, z) => {
    if (x < Math.min(x0, x1) || x > Math.max(x0, x1)) return undefined;
    const dy = Math.abs(y - cy), dz = Math.abs(z - cz);
    return dz <= a && Math.sqrt(3) / 2 * dy + 0.5 * dz <= a ? c : undefined;
  }, [Math.min(x0, x1), Math.max(x0, x1), cy - R, cy + R, cz - R, cz + R]);
}

/* ===== 縞（設計図の実測：暗い帯 3.3・明るい帯 4.5、周期 7.8。暗い帯は z 26.1 / 33.9 / 41.7 から） ===== */
const stripe3 = (z) => ((((z - 26.1) % 7.8) + 7.8) % 7.8) < 3.3 ? 6 : 5;

/* ===== シャツの断面表（z, 半幅 rx, 前端 yF, 後端 yB）。設計図の正面・側面から実測 ===== */
const SHIRT3 = {
  prof: [[19.5, 13.3, 11.6, -9.6], [27, 13.1, 11.3, -9.6], [33, 12.9, 10.7, -9.5], [38, 12.8, 10.0, -8.4],
    [41.5, 12.7, 9.0, -6.6], [45, 12.4, 8.4, -5.7], [47, 11.8, 8.0, -5.2], [48.8, 10.6, 7.6, -4.8], [50.2, 8.2, 7.2, -4.2], [51.2, 4.5, 6.5, -3.0]],
  /* 裾の大きな裂け目：方位（正面 0、+x 側が正）・深さ・幅 */
  tears: [[-0.42, 4.3, 0.2], [0.1, 3.2, 0.17], [0.42, 4.6, 0.22], [0.95, 3.4, 0.2], [1.55, 3.9, 0.2], [2.25, 3.2, 0.18],
    [2.85, 4.2, 0.2], [-2.6, 3.6, 0.2], [-1.95, 4.4, 0.2], [-1.25, 3.0, 0.18]],
};
function shirtDim3(z) {
  const P = SHIRT3.prof;
  let a = P[0], b = P[P.length - 1];
  if (z <= a[0]) b = a; else if (z >= b[0]) a = b;
  else for (let i = 1; i < P.length; i++) if (z <= P[i][0]) { a = P[i - 1]; b = P[i]; break; }
  const t = b[0] === a[0] ? 0 : (z - a[0]) / (b[0] - a[0]);
  const rx = a[1] + (b[1] - a[1]) * t, yF = a[2] + (b[2] - a[2]) * t, yB = a[3] + (b[3] - a[3]) * t;
  return { rx, yc: (yF + yB) / 2, ry: (yF - yB) / 2 };
}
/* 裾の高さ（方位 al の関数）：細かいギザ＋大きな裂け目 */
function hemZ3(al) {
  const u = (al / (2 * Math.PI) * 17 + 0.3) % 1, tooth = Math.abs(((u + 1) % 1) - 0.5) * 2;
  let h = 20.2 + 1.6 * tooth;
  for (const [a, dep, w] of SHIRT3.tears) {
    const d = Math.abs(Math.atan2(Math.sin(al - a), Math.cos(al - a)));
    if (d < w) h = Math.max(h, 21 + dep * (1 - d / w));
  }
  return h;
}

/* ===== 髪の部品表（造形とテクスチャ工程で共有） =====
   mass: 塊 [x, y, z, rx, ry, rz]。顔の開口（前）と耳まわり（横）は塊からだけくり抜く。
   locks: 毛束 [根元, 先端, 根元の太さ, ふくらみ]。根元は塊に埋め、頭の外向きに弧を描いて先端へ。 */
const HAIR3 = {
  center: [0, 6, 72],
  mass: [[0, 4.2, 75.5, 19.8, 18.6, 16.5], [-16.3, -4.5, 67.5, 5.3, 6.6, 8.2], [16.3, -4.5, 67.5, 5.3, 6.6, 8.2], [0, -3.6, 64.5, 15.5, 7.6, 8.2]],
  faceOpen: (x, y, z) => y > 9.5 && (x / 14.6) ** 2 + ((z - 63.5) / 14.5) ** 2 <= 1,
  /* 横の生え際：耳の上（z71）から前へ行くほど上がる（設計図の側面） */
  sideOpen: (x, y, z) => y > -1.6 && z < 71 + 0.22 * Math.max(0, y - 2),
  locks: [
    // 前髪（額にかかる房。真ん中やや左で分かれて額がのぞく。先端は目の上の縁で止め、顔の面に沿わせる）
    [[-6, 15.5, 85], [-10.8, 17.6, 74.6], 4.3, 1.3], [[-12, 12, 82], [-14.2, 14.8, 70.8], 3.6, 1.2],
    [[-2.6, 17, 86], [-4.4, 21.9, 77.6], 3.0, 1.2], [[1.2, 17, 86], [1.8, 23.0, 71.8], 3.4, 1.4],
    [[6.5, 16, 85.5], [8.6, 20.2, 74.4], 3.9, 1.3], [[11.5, 13.5, 83], [14.0, 15.8, 70.0], 3.5, 1.2],
    // こめかみ（耳の前に垂れる房）
    [[-15, 5, 77], [-16.6, 7.4, 66.6], 2.8, 1.2], [[15, 5, 77], [16.4, 7.2, 67.2], 2.8, 1.2],
    // 頭頂（ほつれた毛）
    [[-2, 5, 87], [-7.5, 3, 93.4], 2.8, 1.6], [[2, 3, 87], [8.2, 1, 92.6], 2.8, 1.6],
    [[-8, 9, 85], [-14.5, 11, 89.6], 3, 1.8], [[8, 10, 85], [14.8, 13, 88], 3, 1.8], [[1, 12, 87], [3.5, 18, 91], 2.8, 1.6],
    // 輪郭（正面から見える左右の跳ね）
    [[-15, 0, 84], [-23.4, -1, 80.2], 3.2, 1.6], [[-16, -2, 77], [-23.6, -3, 72.4], 3.2, 1.6],
    [[-17, -5, 70], [-22.2, -6, 64.4], 3.0, 1.4], [[-15, -6, 66], [-18.6, -6.5, 59.4], 2.8, 1.2],
    [[15, 1, 85], [22.6, 0, 82], 3.2, 1.6], [[16.5, -1, 77], [24.0, -2, 73.6], 3.2, 1.6],
    [[17, -5, 69], [21.6, -5, 63.4], 3.0, 1.4], [[15, -6, 65.5], [18.2, -7, 59.6], 2.8, 1.2],
    // 後ろ（側面の輪郭で後ろへ流れる房）
    [[-4, -8, 86], [-6, -15.2, 89.2], 3.2, 1.6], [[4, -9, 84], [6, -17, 85.6], 3.2, 1.6],
    [[-6, -11, 79], [-8, -18.4, 77.6], 3.2, 1.6], [[6, -12, 76], [7.6, -18, 71.6], 3.2, 1.6],
    [[-3, -11, 71], [-5, -16, 65], 3.0, 1.4], [[12, -9, 80], [16.2, -14.4, 77], 3.0, 1.4], [[-12, -9, 81], [-16.6, -14, 79], 3.0, 1.4],
    // 襟足（下向き）
    [[-11, -6, 63], [-12.6, -7, 57.4], 2.8, 1], [[-5, -8, 62], [-5.6, -9.2, 55.4], 2.8, 1], [[1, -8.5, 62], [1.6, -9.6, 55], 2.8, 1],
    [[7, -8, 62.5], [8.2, -9, 56], 2.8, 1], [[12, -6, 63.5], [13.6, -6.6, 58], 2.8, 1],
  ],
};
/* 毛束1本：根元と先端の中点を、頭の中心から外向きに bulge だけ押し出した点を制御点にする */
function hairLock3([p0, p2, r0, bulge]) {
  const m = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2, (p0[2] + p2[2]) / 2];
  const o = [m[0] - HAIR3.center[0], m[1] - HAIR3.center[1], m[2] - HAIR3.center[2]], ol = Math.hypot(...o) || 1;
  const p1 = [m[0] + o[0] / ol * bulge, m[1] + o[1] / ol * bulge, m[2] + o[2] / ol * bulge];
  const f = bez3(p0, p1, p2, r0, 0.35, 3, 0.9);
  f.r0 = r0;
  return f;
}

/* 体の部品表（造形とテクスチャ工程で共有する値だけ） */
const BODY3 = {
  /* 袖 [肩側, 袖口側, 太さ(肩), 太さ(袖口), 裂けの深さ, 歯の数, 位相] */
  sleeves: [[[-9.2, 1.2, 46.8], [-16.4, 0.6, 35.6], 4.6, 5.7, 0.2, 7, 0.1], [[9.2, 1.2, 46.8], [13.8, 1.0, 40.6], 4.6, 5.1, 0.42, 6, 0.55]],
  /* 骨の玉（肩の骨頭・肘の二つ山・手根） */
  boneKnobs: [[13.8, 0.9, 38.9, 1.7, 1.6, 1.5], [14.4, 1.2, 39.9, 1.3, 1.3, 1.2], [16.8, 0.5, 29.1, 1.25, 1.2, 1.2], [18.3, 0.6, 29.4, 1.2, 1.15, 1.15], [17.8, 0.7, 27.3, 1.7, 1.3, 1.1]],
  /* つぎはぎ（設計図の位置）：背中は右肩寄りの上部、短パンは右脚の正面・外寄り [x0, x1, z0, z1] */
  backPatch: [-7.6, 0.2, 37.4, 44.8], shortsPatch: [6.4, 12.0, 18.2, 23.4],
};

function buildShapes3() {
  const S = [];
  /* ---- 靴（大きく丸い。つま先が前へ張り出し、足首に折り返し） ---- */
  for (const s of [-1, 1]) {
    const sx = s * 10.6;
    S.push(ell3(sx, 4.9, 1.2, 8.4, 10.7, 1.9, 10));                 // 靴底
    S.push(ell3(sx, 7.6, 4.9, 8.2, 8.3, 5.0, 9));                   // つま先
    S.push(ell3(sx - s * 0.4, 0.2, 6.2, 7.0, 6.2, 6.2, 9));         // かかと〜足首
    S.push(ell3(sx - s * 0.8, 0.6, 11.4, 4.9, 4.9, 1.8, 9));        // 足首の折り返し
  }
  /* ---- 脚（細い） ---- */
  for (const s of [-1, 1]) S.push(cone3(s * 8.0, 0.6, 9, s * 7.8, 0.8, 22, 2.4, 2.4, 1));
  /* ---- 短パン（裾は裂けたギザギザ） ---- */
  S.push(ell3(0, 1, 23, 12.3, 6.4, 4.6, 8));
  for (const s of [-1, 1]) {
    const x0 = s * 7.2, x1 = s * 8.0;
    S.push(box3((x, y, z) => {
      x -= CX3; y -= CY3;
      if (z < 13.5 || z > 24) return undefined;
      const t = (24 - z) / 10.5, cx = x0 + (x1 - x0) * t, rx = 5.3 + 0.6 * t, ry = 6.2 + 0.4 * t;
      const al = Math.atan2(x - cx, y - 1);
      const u = ((al / (2 * Math.PI) * 9 + (s > 0 ? 0.25 : 0.6)) % 1 + 1) % 1;
      const hem = 14.2 + 2.6 * Math.abs(u - 0.5) * 2 * (0.6 + 0.4 * Math.abs(Math.sin(al * 3 + s)));
      if (z < hem) return undefined;
      return ((x - cx) / rx) ** 2 + ((y - 1) / ry) ** 2 <= 1 ? 8 : undefined;
    }, [CX3 + s * 7.6 - 6.5, CX3 + s * 7.6 + 6.5, CY3 - 6, CY3 + 8, 13.5, 24]));
  }
  /* ---- 胸元の肌（襟の V 字の裂け目から見える） ---- */
  S.push(ell3(0, 3.2, 46.5, 7, 4.6, 4.5, 1));
  /* ---- シャツ本体（Aライン、下半分は中空の筒＝裂け目から短パンが見える） ---- */
  S.push(box3((x, y, z) => {
    x -= CX3; y -= CY3;
    if (z < 19.5 || z > 51.2) return undefined;
    const { rx, yc, ry } = shirtDim3(z);
    const d = Math.sqrt((x / rx) ** 2 + ((y - yc) / ry) ** 2);
    if (d > 1) return undefined;
    const al = Math.atan2(x, y - yc);
    if (z < hemZ3(al)) return undefined;
    if (z < 31 && d < 1 - 1.7 / Math.min(rx, ry)) return undefined;
    /* 襟の V 字の裂け目（正面） */
    if (z > 46.6 && y > yc + ry * 0.55 && Math.abs(x) < (z - 46.6) * 0.75) return undefined;
    return stripe3(z);
  }, [CX3 - 13.4, CX3 + 13.4, CY3 - 9.7, CY3 + 11.7, 19.5, 51.2]));
  /* ---- 袖（広がる筒。端は裂けてギザギザ、先の方は中空） ---- */
  const sleeve = (p0, p1, r0, r1, rag, teeth, phase) => {
    const A = [p0[0] + CX3, p0[1] + CY3, p0[2]], Bp = [p1[0] + CX3, p1[1] + CY3, p1[2]];
    const v = [Bp[0] - A[0], Bp[1] - A[1], Bp[2] - A[2]], L = Math.hypot(...v), u = v.map(q => q / L);
    let e1 = [u[1] * 0 - u[2] * 1, u[2] * 0 - u[0] * 0, u[0] * 1 - u[1] * 0]; const el = Math.hypot(...e1); e1 = e1.map(q => q / el);
    const e2 = [u[1] * e1[2] - u[2] * e1[1], u[2] * e1[0] - u[0] * e1[2], u[0] * e1[1] - u[1] * e1[0]];
    const R = Math.max(r0, r1);
    return box3((x, y, z) => {
      const px = x - A[0], py = y - A[1], pz = z - A[2];
      const t = (px * u[0] + py * u[1] + pz * u[2]) / L;
      if (t < 0 || t > 1) return undefined;
      const qx = px - u[0] * t * L, qy = py - u[1] * t * L, qz = pz - u[2] * t * L;
      const dist = Math.hypot(qx, qy, qz), r = r0 + (r1 - r0) * t;
      if (dist > r) return undefined;
      const ang = Math.atan2(qx * e2[0] + qy * e2[1] + qz * e2[2], qx * e1[0] + qy * e1[1] + qz * e1[2]);
      const w = ((ang / (2 * Math.PI) * teeth + phase) % 1 + 1) % 1;
      const tEnd = 1 - rag * Math.abs(w - 0.5) * 2 * (0.55 + 0.45 * Math.abs(Math.sin(ang * 2.3 + phase * 7)));
      if (t > tEnd) return undefined;
      if (t > 0.5 && dist < r - 1.5) return undefined;
      return stripe3(z);
    }, [Math.min(A[0], Bp[0]) - R, Math.max(A[0], Bp[0]) + R, Math.min(A[1], Bp[1]) - R, Math.max(A[1], Bp[1]) + R, Math.min(A[2], Bp[2]) - R, Math.max(A[2], Bp[2]) + R]);
  };
  for (const p of BODY3.sleeves) S.push(sleeve(...p));   // 左袖（肌の腕）・右袖（骨の腕。短く裂けている）
  /* ---- 左腕（肌）と手：手のひら＋指4本＋親指 ---- */
  S.push(cone3(-11.6, 1.2, 44.5, -16.2, 0.3, 33.5, 2.3, 2.15, 1));
  S.push(cone3(-16.2, 0.3, 33.5, -16.0, 0.5, 27.5, 2.15, 2.3, 1));
  S.push(ell3(-15.9, 0.8, 25.4, 2.7, 3.3, 3.0, 1));
  /* 指：手のひらの下から3本（設計図の正面と同じ本数。真ん中が長い）。
     根元は寄せ、先は扇形に開いて、96層でも指先の間が1ボクセルあく */
  const FING = [[-1.9, -0.35, 19.9], [0, 0, 18.8], [1.9, 0.3, 19.7]];
  for (const [dy, dx, tz] of FING) S.push(cone3(-15.9 + dx * 0.3, 0.8 + dy, 23.4, -15.6 + dx, 0.8 + dy * 1.5, tz, 1.0, 0.85, 1));
  S.push(cone3(-14.8, 3.2, 25.4, -14.1, 4.6, 22.8, 0.95, 0.8, 1));
  /* ---- 右腕（骨）：肩の骨頭→長い骨→二つ山の関節→手根→指骨4本＋親指 ---- */
  S.push(cone3(14.0, 0.9, 38.0, 17.4, 0.6, 29.8, 1.0, 0.9, 11));
  for (const b of BODY3.boneKnobs) S.push(ell3(...b, 11));
  const BF = [[15.6, 19.7], [17.3, 18.5], [19.0, 18.7], [20.6, 19.9]];
  BF.forEach(([tx, tz], i) => {
    const rx = 16.8 + i * 0.75, mx = (rx + tx) / 2 + (tx - rx) * 0.15, mz = 23.6;
    S.push(cone3(rx, 0.7, 26.6, mx, 0.9, mz, 0.55, 0.5, 11));
    S.push(ell3(mx, 0.9, mz, 0.62, 0.62, 0.62, 11));
    S.push(cone3(mx, 0.9, mz, tx, 1.5, tz, 0.5, 0.45, 11));
  });
  S.push(cone3(16.6, 1.2, 26.6, 15.4, 1.9, 24.4, 0.55, 0.5, 11));
  S.push(cone3(15.4, 1.9, 24.4, 14.7, 2.4, 22.6, 0.5, 0.45, 11));
  /* ---- 首とボルト ---- */
  S.push(cone3(0, 2.3, 46, 0, 5.4, 58, 3.3, 3.1, 1));
  for (const s of [-1, 1]) {
    S.push(cone3(s * 2.4, 4.1, 53.8, s * 7.2, 4.1, 53.8, 0.95, 0.95, 12, true));
    S.push(hexNut3(s * 6.9, s * 8.6, 4.1, 53.8, 1.75, 12));
  }
  /* ---- 頭（大きな丸い頭蓋＋前へ出たあご） ---- */
  S.push(ell3(0, 8.0, 70, 15.5, 15, 13.2, 1));
  S.push(ell3(0, 12.5, 61.2, 12.2, 9.6, 6.2, 1));
  /* ---- 髪：塊（顔の開口と耳まわりをくり抜く）＋毛束 ---- */
  for (const m of HAIR3.mass) {
    const e = ell3(...m, 3);
    S.push(box3((x, y, z) => {
      const r = e(x, y, z);
      if (r === undefined) return undefined;
      const lx = x - CX3, ly = y - CY3;
      return HAIR3.faceOpen(lx, ly, z) || HAIR3.sideOpen(lx, ly, z) ? undefined : r;
    }, e.bb));
  }
  for (const L of HAIR3.locks) S.push(hairLock3(L));
  /* ---- 耳（くぼみ付き。髪の後に置いて必ず見える） ---- */
  for (const s of [-1, 1]) {
    const outer = ell3(s * 16.3, 1.0, 65.6, 2.9, 2.5, 4.3, 1), cup = ell3(s * 18.2, 1.3, 65.9, 1.5, 1.4, 2.7, 1);
    S.push(box3((x, y, z) => (outer(x, y, z) !== undefined && cup(x, y, z) === undefined) ? 1 : undefined, outer.bb));
  }
  /* ---- 芽：曲がった茎＋葉2枚 ---- */
  S.push(bez3([1.4, 6, 88.5], [1.0, 6, 93], [2.5, 6, 96.6], 0.75, 0.6, 18));
  S.push(leaf3([2.5, 6, 96.6], [-3.6, 0, 2.2], [0, 0.75, 0.66], 4.6, 1.8, 0.6, 17));
  S.push(leaf3([2.5, 6, 96.6], [3.8, 0, 2.6], [0, 0.75, 0.66], 4.8, 1.9, 0.6, 17));
  return S;
}

function buildZombie3(nzTarget = 96) {
  const k = nzTarget / DH3;
  const nx = Math.round(DW3 * k), ny = Math.round(DD3 * k), nz = Math.round(DH3 * k);
  const data = new Uint8Array(nx * ny * nz);
  const shapes = buildShapes3();
  const idx = (x, y, z) => z * nx * ny + y * nx + x;
  for (let z = 0; z < nz; z++) {
    const dz = (z + 0.5) / k;
    const layer = shapes.filter(s => dz >= s.bb[4] && dz <= s.bb[5]);
    for (let y = 0; y < ny; y++) {
      const dy = (y + 0.5) / k;
      const row = layer.filter(s => dy >= s.bb[2] && dy <= s.bb[3]);
      for (let x = 0; x < nx; x++) {
        const dx = (x + 0.5) / k;
        let c = 0;
        for (const s of row) { if (dx < s.bb[0] || dx > s.bb[1]) continue; const r = s(dx, dy, dz); if (r !== undefined) c = r; }
        data[idx(x, y, z)] = c;
      }
    }
  }

  /* ===== 表面ペイント（v2 と同じ実表面走査方式） =====
     surfScan：1本の列を外側から走査し、最初に当たった targets のボクセルを塗る。
     dir: '+y' 正面から / '-y' 背面から / '+x' '-x' 側面から / '+z' 真上から
     (u, v) は列のボクセル座標：±y → (x, z)、±x → (y, z)、+z → (x, y)
     c: 色番号、または (vx, vy, vz, 今の色) => 新しい色（undefined なら塗らない）
     opaque: true なら targets 以外に当たった時点で止まる（隠れた面を塗らない） */
  /* depth > 1 なら、最初に当たった面から奥へ連続する targets を depth 個まで同じ模様で塗る
     （顔の横のように急な面では、隣の列との段差の側壁が斜めから見えるため。最初の1個は必ず実表面） */
  function surfScan(dir, u, v, c, targets, opaque, depth = 1) {
    const axis = dir[1], neg = dir[0] === '-';
    const len = axis === 'x' ? nx : axis === 'y' ? ny : nz;
    let painted = 0;
    for (let s = 0; s < len; s++) {
      const w = neg ? s : len - 1 - s;
      const x = axis === 'x' ? w : u;
      const y = axis === 'y' ? w : (axis === 'x' ? u : v);
      const z = axis === 'z' ? w : v;
      const i = idx(x, y, z), col = data[i];
      if (!col) { if (painted) return true; continue; }
      if (targets.includes(col)) {
        const nc = typeof c === 'function' ? c(x, y, z, col) : c;
        if (nc !== undefined) data[i] = nc;
        if (++painted >= depth) return true;
        continue;
      }
      if (painted || opaque) return painted > 0;
    }
    return painted > 0;
  }
  /* 範囲内の全列を走査して、当たった実ボクセルの設計座標で模様の場 fn を評価して塗る */
  const D = (v) => (v + 0.5) / k;
  function surfField(dir, u0, u1, v0, v1, fn, targets, opaque, depth = 1) {
    const vi = (d) => Math.round(d * k - 0.5);
    for (let v = Math.max(0, vi(v0)); v <= vi(v1); v++) for (let u = Math.max(0, vi(u0)); u <= vi(u1); u++) {
      if ((dir[1] === 'z' ? (u >= nx || v >= ny) : dir[1] === 'x' ? (u >= ny || v >= nz) : (u >= nx || v >= nz))) continue;
      surfScan(dir, u, v, (x, y, z, col) => fn(D(x) - CX3, D(y) - CY3, D(z), col, x, y, z), targets, opaque, depth);
    }
  }
  /* 線幅は「ボクセル約1.3個分」（1未満だと段差で点線に崩れる） */
  const LW = 1.3 / k;

  /* ---- 顔：発光目（向かって左）・×の縫い目入り眼帯（向かって右）・縫い口 ---- */
  const SKIN = [1, 2];
  const EYE = [-7.6, 67.2], PATCH = [7.5, 66.7];
  /* ×はボクセル格子の上で引く（45°の線は格子に合わせないと太って潰れる）。腕の長さは解像度に比例 */
  const pcx = Math.round((CX3 + PATCH[0]) * k - 0.5), pcz = Math.round(PATCH[1] * k - 0.5), arm = Math.max(4, Math.round(3.9 * k));
  const crossInk = (vx, vz) => {
    const a = vx - pcx, b = vz - pcz;
    if (Math.abs(a) === Math.abs(b) && Math.abs(a) <= arm) return true;          // ×の本体
    /* 縫い目：各腕の中ほどを横切る短い糸（腕と直交する1ボクセル） */
    const m = arm - 1;
    for (const [sa, sb] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const ca = sa * m, cb = sb * m;
      if ((a === ca + 1 && b === cb - sb * sa) || (a === ca - 1 && b === cb + sb * sa)) return true;
    }
    return false;
  };
  surfField('+y', CX3 - 14, CX3 + 14, 54, 74, (x, y, z, col, vx, vy, vz) => {
    /* 発光目：照り返し → 墨の縁 → 黄 → 明るい芯 → 瞳 → 光 */
    const de = Math.hypot(x - EYE[0], (z - EYE[1]) * 1.03);
    if (de < 6.2) {
      if (Math.hypot(x - (EYE[0] + 1.5), z - (EYE[1] + 1.5)) < 0.75 + 0.3 / k) return 20;
      if (Math.hypot(x - (EYE[0] - 0.4), z - (EYE[1] - 0.3)) < 0.75 + 0.3 / k) return 21;
      if (de < 2.2) return 14;
      if (de < 4.0) return 13;
      if (de < 4.0 + LW) return 15;
      if (de < 5.4 + 0.5 * Math.sin(Math.atan2(z - EYE[1], x - EYE[0]) * 3)) return 22;
    }
    /* 眼帯：灰色の円＋縁＋×の縫い目（対角線2本と、その腕を横切る短い縫い目） */
    const px = x - PATCH[0], pz = z - PATCH[1], dp = Math.hypot(px, pz);
    if (dp < 4.95) {
      if (crossInk(vx, vz)) return 15;
      return dp > 4.95 - LW * 0.8 ? 23 : 16;
    }
    /* 縫い口：横の糸＋縦の縫い目（縦はボクセル2列おき＝どの解像度でも潰れない最小ピッチ） */
    const mz = 59.6 + 0.25 * Math.cos(x / 7);
    if (x > -6.9 && x < 6.6) {
      if (Math.abs(z - mz) < LW * 0.5) return 15;
      const c0 = Math.round((CX3 - 6.2) * k - 0.5);
      if (Math.abs(z - mz) < 1.25 && (vx - c0) % 2 === 0 && x < 6.0) return 15;
    }
    return undefined;
  }, [...SKIN, 13, 14, 15, 16, 20, 21, 22, 23], false, Math.max(2, Math.round(3 * k)));
  /* ===== テクスチャ工程（v2 の方式を移植：設計座標の模様の場を、実表面ボクセルの中心で評価） ===== */
  const base = data.slice();
  const B = (x, y, z) => (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) ? 0 : base[idx(x, y, z)];
  const hash = (a, b, c, s) => {
    let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x1b873593) ^ Math.imul(s | 0, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  };
  const sm = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, z, s) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = sm(x - xi), fy = sm(y - yi), fz = sm(z - zi);
    let r = 0;
    for (let c = 0; c < 8; c++) {
      const ox = c & 1, oy = (c >> 1) & 1, oz = (c >> 2) & 1;
      r += hash(xi + ox, yi + oy, zi + oz, s) * (ox ? fx : 1 - fx) * (oy ? fy : 1 - fy) * (oz ? fz : 1 - fz);
    }
    return r;
  };
  const inE = (m, x, y, z) => ((x - m[0]) / m[3]) ** 2 + ((y - m[1]) / m[4]) ** 2 + ((z - m[2]) / m[5]) ** 2 <= 1;
  const wrapA = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
  /* 全表面（正面・背面・左右・真上の5方向から見える面）を opaque 走査で塗る */
  function surfPaintAll(targets, fn) {
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { surfScan('+y', x, z, fn, targets, true); surfScan('-y', x, z, fn, targets, true); }
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { surfScan('+x', y, z, fn, targets, true); surfScan('-x', y, z, fn, targets, true); }
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) surfScan('+z', x, y, fn, targets, true);
  }

  /* ---- 髪：塊は頭頂から放射する毛流れ（上段・下段の2段の束）、毛束は外側の稜線に溝 ---- */
  const LOCKS = HAIR3.locks.map(hairLock3);
  const inMass = (x, y, z) => HAIR3.mass.some(m => inE(m, x, y, z)) && !HAIR3.faceOpen(x, y, z) && !HAIR3.sideOpen(x, y, z);
  const HC = HAIR3.center;
  function lockTex(L, x, y, z) {
    const l = L.local(x + CX3, y + CY3, z);
    if (l.d > l.r) return null;
    if (l.d < 0.3) return 3;
    const cp = [x - l.q[0] - HC[0], y - l.q[1] - HC[1], z - l.q[2] - HC[2]];
    const od = cp[0] * l.tan[0] + cp[1] * l.tan[1] + cp[2] * l.tan[2];
    let o = [cp[0] - l.tan[0] * od, cp[1] - l.tan[1] * od, cp[2] - l.tan[2] * od]; const ol = Math.hypot(...o) || 1; o = o.map(v => v / ol);
    const q = l.q, ql = l.d;
    const cs = (q[0] * o[0] + q[1] * o[1] + q[2] * o[2]) / ql;
    const cr = [o[1] * q[2] - o[2] * q[1], o[2] * q[0] - o[0] * q[2], o[0] * q[1] - o[1] * q[0]];
    const sn = (cr[0] * l.tan[0] + cr[1] * l.tan[1] + cr[2] * l.tan[2]) / ql;
    const arc = ql * Math.atan2(sn, cs), tf = l.t;
    const w = LW * (tf < 0.6 ? 1 : Math.max(0.3, 1 - (tf - 0.6) / 0.35));
    if (L.r0 >= 3 && tf > 0.12 && tf < 0.85 && Math.abs(arc) < w / 2) return 24;
    return 3;
  }
  const PZ = 1 / Math.hypot(0.05, 0.08, 1), PXv = 0.05 * PZ, PYv = 0.08 * PZ;
  const NCL = 9, SP = 2 * Math.PI / NCL;
  const strokeW = (phi, p0, p1, w) => {
    if (phi < p0 || phi > p1) return 0;
    const e = Math.min(phi - p0, p1 - phi) / 0.2;
    return w * (e >= 1 ? 1 : 0.3 + 0.7 * e);
  };
  function massTex(x, y, z) {
    const dx = x - HC[0], dy = y - HC[1], dz = z - HC[2];
    const h = dx * PXv + dy * PYv + dz * PZ;
    const ax = dx - PXv * h, ay = dy - PYv * h, az = dz - PZ * h;
    const rh = Math.hypot(ax, ay, az), phi = Math.atan2(rh, h), th = Math.atan2(ax, ay);
    const tw = th + 0.16 * phi + 0.07 * Math.sin(2.4 * phi + 2 * th) + 0.04 * Math.sin(5.3 * phi + 3 * th + 1);
    const i0 = Math.floor(tw / SP);
    let out = 3;
    for (let i = i0 - 1; i <= i0 + 2; i++) {
      const ii = ((i % NCL) + NCL) % NCL, hj = (n) => hash(ii, n, 0, 7);
      const tA = (i + 0.35 * (hj(1) - 0.5)) * SP, pA0 = 0.25 + 0.25 * hj(2), pA1 = 0.95 + 0.3 * hj(3);
      const hook = phi > pA1 - 0.3 ? (hj(4) > 0.5 ? 1 : -1) * 0.5 * SP * ((phi - (pA1 - 0.3)) / 0.3) ** 2 : 0;
      const dA = rh * (tw - tA - hook), wA = strokeW(phi, pA0, pA1, LW);
      if (wA && Math.abs(dA) < wA / 2) return 24;
      if (wA && dA > wA / 2 && dA < wA / 2 + LW * 0.9 && phi < pA1 - 0.15) out = 25;
      const tB = (i + 0.5 + 0.35 * (hj(5) - 0.5)) * SP, pB0 = 0.85 + 0.3 * hj(6), pB1 = hj(7) > 0.7 ? 3.5 : pB0 + 0.45 + 0.3 * hj(10);
      const dB = rh * (tw - tB), wB = strokeW(phi, pB0, pB1, LW);
      if (wB && Math.abs(dB) < wB / 2) return 24;
      const tH = tA + SP * (0.45 + 0.2 * hj(8)), pc = 0.5 + 0.2 * hj(9);
      const wH = strokeW(phi, pc - 0.16, pc + 0.16, LW * 0.9);
      if (wH && Math.abs(rh * (tw - tH)) < wH / 2) out = 4;
    }
    return out;
  }
  function hairTex(vx, vy, vz, x, y, z) {
    /* 髪が顔・首・服に触れる下端は1段沈める（接地の影） */
    const below = B(vx, vy, vz - 1);
    if (below && below !== 3 && below !== 17 && below !== 18) return 24;
    if (!inMass(x, y, z)) for (const L of LOCKS) { const r = lockTex(L, x, y, z); if (r !== null) return r; }
    return massTex(x, y, z);
  }

  /* ---- シャツ：縞のにじみ・色ムラ・裾からの縦じわ・脇のしわ・擦り切れた裾と袖口・内側の影 ---- */
  const isShirt = (c) => c === 5 || c === 6;
  const SLV = BODY3.sleeves.map(([p0, p1, r0, r1]) => {
    const v = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.hypot(...v);
    return { p0, u: v.map(q => q / L), L, r0, r1 };
  });
  const sleeveAt = (x, y, z) => {
    for (const s of SLV) {
      const px = x - s.p0[0], py = y - s.p0[1], pz = z - s.p0[2];
      const t = (px * s.u[0] + py * s.u[1] + pz * s.u[2]) / s.L;
      if (t < -0.05 || t > 1.05) continue;
      const d = Math.hypot(px - s.u[0] * t * s.L, py - s.u[1] * t * s.L, pz - s.u[2] * t * s.L), r = s.r0 + (s.r1 - s.r0) * t;
      if (d <= r + 0.6) return { t, inner: d < r - 1.0 };
    }
    return null;
  };
  const FOLDS = Array.from({ length: 11 }, (_, j) => ({
    a: (j + 0.6 * (hash(j, 1, 0, 3) - 0.5)) * 2 * Math.PI / 11, len: 6 + 7 * hash(j, 2, 0, 3),
    slant: (hash(j, 3, 0, 3) - 0.5) * 0.5, side: hash(j, 4, 0, 3) > 0.5 ? 1 : -1,
  }));
  const PIT = [];
  for (const s of [-1, 1]) PIT.push([s * 11.4, 45.6, s * 7.0, 40.2], [s * 11.2, 43.0, s * 8.4, 38.6]);
  const segDist = (px, pz, [x0, z0, x1, z1]) => {
    const vx = x1 - x0, vz = z1 - z0;
    const t = Math.max(0, Math.min(1, ((px - x0) * vx + (pz - z0) * vz) / (vx * vx + vz * vz)));
    return [Math.hypot(px - x0 - vx * t, pz - z0 - vz * t), t];
  };
  function shirtTex(vx, vy, vz, x, y, z) {
    const sl = sleeveAt(x, y, z);
    const { rx, yc, ry } = shirtDim3(z);
    const al = Math.atan2(x, y - yc), R = Math.hypot(x, y - yc);
    /* 内側（裂け目・袖口からのぞく布の裏）は暗く */
    if (sl ? sl.inner : (Math.sqrt((x / rx) ** 2 + ((y - yc) / ry) ** 2) < 1 - 1.0 / Math.min(rx, ry))) return 29;
    const zw = z + 0.45 * Math.sin(3 * al + 0.6) + 0.3 * Math.sin(7 * al + 1.3 + 0.25 * z);
    const ph = (((zw - 26.1) % 7.8) + 7.8) % 7.8, light = ph >= 3.3;
    const db = Math.min(Math.abs(ph), Math.abs(ph - 3.3), Math.abs(7.8 - ph));
    const edge1 = !isShirt(B(vx, vy, vz - 1)), edge2 = !isShirt(B(vx, vy, vz - 2));
    const thread = hash(Math.floor(al * R * k), sl ? 9 : 1, 0, 5);
    if (edge1) return 29;
    if (edge2 && thread > 0.62) return light ? 28 : 29;
    /* 襟ぐり：首まわりの上面を暗く */
    if (!sl && z > 47 && !isShirt(B(vx, vy, vz + 1)) && Math.hypot(x, y - 3.4) < 5.6) return 29;
    if (db < 0.5 / k && noise(al * 2.2, zw / 1.7, 0, 13) > 0.42) return 28;
    let shade = 0;
    if (!sl) {
      for (const f of FOLDS) {
        const hh = z - 21;
        if (hh < 0 || hh > f.len) continue;
        const arc = R * wrapA(al - f.a - f.slant * hh / f.len) * f.side, w = LW * (1.5 - 0.9 * hh / f.len);
        if (Math.abs(arc) < w / 2) { shade = -1; break; }
        if (arc > w / 2 && arc < w / 2 + LW * 0.9 && hh < f.len * 0.8) shade = 1;
      }
      if (!shade && z > 37) for (const sg of PIT) { const [d, t] = segDist(x, z, sg); if (d < LW * (0.6 - 0.25 * t)) { shade = -1; break; } }
    }
    if (shade < 0) return light ? 28 : 29;
    if (shade > 0) return light ? 30 : 28;
    if (noise(x / 4.5, y / 4.5, z / 3.6, 11) > 0.66) return light ? 26 : 27;
    return light ? 5 : 6;
  }
  /* ---- 短パン：裂けた裾の擦り切れ、シャツの裾の影、股の奥、汚れと擦れ（設計図の明暗2トーン寄り） ---- */
  const isTop = (c) => c === 5 || c === 6;
  function shortsTex(vx, vy, vz, x, y, z) {
    const s = x < 0 ? -1 : 1, al = Math.atan2(x - s * 7.6, y - 1);
    const col = hash(Math.floor(al * 5.8 * k), s + 3, 0, 19);
    if (B(vx, vy, vz - 1) !== 8) return 33;
    if (B(vx, vy, vz - 2) !== 8 && col > 0.5) return 33;
    if (isTop(B(vx, vy, vz + 1)) || isTop(B(vx, vy, vz + 2))) return 33;
    if (Math.abs(x) < 3.5 && z < 21) return 33;
    const low = Math.max(0, Math.min(1, (19.5 - z) / 4.5));
    if (noise(x / 3.4, y / 3.4, z / 2.8, 21) + 0.35 * low > 0.84) return 33;
    if (noise(x / 3.2, y / 3.2, z / 3.2, 23) > 0.68) return 34;
    return 8;
  }
  /* ---- 靴：履き口の穴、折り返しの下のしわ、底まわりの泥（不揃いな縁）、甲のしわ、つま先の擦れ ---- */
  function shoeTex(vx, vy, vz, x, y, z) {
    const s = x < 0 ? -1 : 1, sx = s * 10.6;
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]]) if (B(vx + a, vy + b, vz + c) === 1) return 10;
    const rc = Math.hypot(x - (sx - s * 0.8), y - 0.6);
    if (z > 9.2 && z < 9.2 + LW * 0.9 && rc < 6.2) return 35;
    if (z < 2.9 + 2.2 * noise(x / 3.2, y / 3.2, 0, 31)) return 35;
    const lx = (x - sx) / 8.2, ly = (y - 7.6) / 8.3;
    if (z > 7.2 && Math.abs(lx) < 0.62) for (const c of [0.1, 0.32]) if (Math.abs(y - (7.6 + 8.3 * (c + 0.14 * lx * lx))) < LW * 0.45) return 35;
    if (ly > 0.35 && z > 4.5 && noise(x / 3, y / 3, z / 3, 33) > 0.6) return 36;
    return 9;
  }
  /* ---- 肌：布・髪の下に落ちる影、あごの下、耳のくぼみ、額をわずかに明るく（ごく弱く） ---- */
  const EARCUP = [-1, 1].map(s => [s * 18.2, 1.3, 65.9, 1.5, 1.4, 2.7]);
  function skinTex(vx, vy, vz, x, y, z) {
    for (const c of EARCUP) if (inE([c[0], c[1], c[2], c[3] + 0.9, c[4] + 0.9, c[5] + 0.9], x, y, z)) return 2;
    const over = (c) => c === 3 || c === 5 || c === 6 || c === 8;
    if (over(B(vx, vy, vz + 1)) || over(B(vx, vy, vz + 2))) return 37;
    if (z > 49 && z < 57.2 && Math.hypot(x, y - 3.8) < 4.4) return z > 54 ? 37 : undefined;
    if (z > 54) {
      const g = z + 2.2 * (noise(x / 4, y / 4, z / 4, 41) - 0.5);
      if (g > 75.5) return 38;
      if (g < 57) return 37;
      return undefined;
    }
    if (z < 10.8) return 37;
    return undefined;
  }
  /* ---- 骨：玉（関節）はわずかに沈め、骨幹の外側正面にわずかな稜線 ---- */
  function boneTex(x, y, z) {
    for (const b of BODY3.boneKnobs) if (inE([b[0], b[1], b[2], b[3] + 0.3, b[4] + 0.3, b[5] + 0.3], x, y, z)) return 39;
    if (z < 26.6) return z > 23 && z < 24.3 ? 39 : undefined;  // 指の付け根の玉
    const ax = x - (14.0 + (17.4 - 14.0) * (38 - z) / 8.2), ay = y - 0.75;
    if (z > 30 && z < 37.5 && (ax * 0.55 + ay * 0.85) / (Math.hypot(ax, ay) || 1) > 0.75) return 41;
    return undefined;
  }
  /* ---- ボルト：ナットの穴、ねじ山の溝 ---- */
  function boltTex(vx, vy, vz, x, y, z) {
    const ax = Math.abs(x);
    if (ax > 8.2 && Math.hypot(y - 4.1, z - 53.8) < 0.7 + 0.35 / k) return 42;
    if (ax > 3.4 && ax < 6.8 && vx % 2 === 0) return 43;
    return undefined;
  }
  /* ---- 芽：葉の中心に葉脈 ---- */
  function leafTex(x, y, z) {
    for (const [dx, dz] of [[-3.6, 2.2], [3.8, 2.6]]) {
      const L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      const px = x - 2.5, pz = z - 96.6, t = px * ux + pz * uz, s = -px * uz + pz * ux;
      if (t > 0.6 && t < L * 0.95 && Math.abs(s) < 0.45 / k + 0.05) return 44;
    }
    return undefined;
  }
  const texel = (vx, vy, vz, col) => {
    const x = D(vx) - CX3, y = D(vy) - CY3, z = D(vz);
    switch (col) {
      case 3: return hairTex(vx, vy, vz, x, y, z);
      case 5: case 6: return shirtTex(vx, vy, vz, x, y, z);
      case 8: return shortsTex(vx, vy, vz, x, y, z);
      case 9: return shoeTex(vx, vy, vz, x, y, z);
      case 1: return skinTex(vx, vy, vz, x, y, z);
      case 11: return boneTex(x, y, z);
      case 12: return boltTex(vx, vy, vz, x, y, z);
      case 17: return leafTex(x, y, z);
      default: return undefined;
    }
  };
  surfPaintAll([1, 3, 5, 6, 8, 9, 11, 12, 17], texel);

  /* ===== つぎはぎと縫い目（テクスチャの後に上描き） ===== */
  const SHIRT_ALL = [5, 6, 26, 27, 28, 29, 30], SHORTS_ALL = [8, 33, 34];
  /* 布：ムラ付きで塗る（背中は背面から、短パンは正面から。曲面の側壁まで depth で塗る） */
  const [bx0, bx1, bz0, bz1] = BODY3.backPatch;
  surfField('-y', CX3 + bx0, CX3 + bx1, bz0, bz1, (x, y, z) => {
    const n = noise(x / 2.6, y / 2.6, z / 2.6, 17);
    return n > 0.66 ? 31 : n < 0.25 ? 32 : 7;
  }, SHIRT_ALL, true, 2);
  const [sx0, sx1, sz0, sz1] = BODY3.shortsPatch;
  surfField('+y', CX3 + sx0, CX3 + sx1, sz0, sz1, () => 19, SHORTS_ALL, true, Math.max(2, Math.round(3 * k)));
  /* 縫い目：縁をまたぐ短い糸を、ボクセル2個おきに（どの解像度でも最小ピッチで細かく） */
  function stitchRect([x0d, x1d, z0d, z1d], dir, targets) {
    const vi = (d) => Math.round(d * k - 0.5);
    const xa = vi(CX3 + x0d), xb = vi(CX3 + x1d), za = vi(z0d), zb = vi(z1d);
    const tick = (u, v) => surfScan(dir, u, v, 15, targets, true);
    for (let u = xa + 1; u <= xb - 1; u += 2) for (let o = 0; o <= 1; o++) { tick(u, za - o); tick(u, zb + o); }
    for (let v = za + 2; v <= zb - 2; v += 2) for (let o = 0; o <= 1; o++) { tick(xa - o, v); tick(xb + o, v); }
  }
  stitchRect(BODY3.backPatch, '-y', [7, 31, 32, ...SHIRT_ALL]);
  stitchRect(BODY3.shortsPatch, '+y', [19, ...SHORTS_ALL]);
  /* シャツの小さな穴（設計図：骨の腕側の肩口の巻いた裂け目、右脇の菱形の穴） */
  const hole = (dir, cu, cz, ru, rz, targets) => surfField(dir, cu - ru - 1, cu + ru + 1, cz - rz - 1, cz + rz + 1, (x, y, z) => {
    const u = dir[1] === 'x' ? y : x;
    const d = Math.abs(u - (dir[1] === 'x' ? cu - CY3 : cu - CX3)) / ru + Math.abs(z - cz) / rz;
    return d < 0.55 ? 15 : d < 1 ? 29 : undefined;
  }, targets, true, 2);
  hole('+y', CX3 + 11.6, 44.6, 1.1, 1.6, SHIRT_ALL);
  hole('-x', CY3 - 1.0, 38.6, 1.0, 1.7, SHIRT_ALL);
  hole('-y', CX3 + 8.0, 33.2, 0.9, 1.4, SHIRT_ALL);

  let count = 0;
  for (let i = 0; i < data.length; i++) if (data[i]) count++;
  return { name: '縫い目ゾンビっ子 v3（設計図A・造形し直し）', nx, ny, nz, palette: PALETTE3, data, voxelCount: count };
}

if (typeof module !== 'undefined' && module.exports) module.exports = { buildZombie3, PALETTE3 };
