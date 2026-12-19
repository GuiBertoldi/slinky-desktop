'use strict';
// Gera build/icon.ico (16 a 256 px) e build/icon.png sem dependencias externas.
// Desenho: um dachshund (cachorro salsicha) simpatico e tecnologico, com um olho azul e o outro castanho.
// Cada tamanho e desenhado do zero com suavizacao de bordas (supersampling), para ficar nitido tambem pequeno.
const zlib = require('zlib'), fs = require('fs'), path = require('path');

const PAPER = [247, 243, 235], INK = [22, 18, 16], BLUE = [64, 156, 255], BROWN = [112, 64, 30], TEAL = [111, 208, 223];
const EAR = [124, 70, 42], HEAD = [200, 120, 72], MUZZLE = [233, 184, 140], TONGUE = [240, 118, 136], EAR_IN = [152, 92, 58], BLUSH = [232, 130, 118];

// ---- formas (coordenadas num quadro de 256 x 256) ----
const inRect = (x, y, x0, y0, x1, y1, r) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r), cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const segDist = (x, y, x1, y1, x2, y2) => {
  const dx = x2 - x1, dy = y2 - y1; let t = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy);
  t = Math.max(0, Math.min(1, t)); return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
};
const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Cor de um ponto do desenho, ou null se for transparente.
// Dachshund simpatico visto de frente: cabeca redonda, olhos grandes (um azul e outro castanho), bochechas coradas,
// sorriso com a lingua de fora, orelhas compridas e trilhas de circuito (a parte "tecnologica") nas orelhas e na testa.
function sample(x, y, detail, bold) {
  if (!inRect(x, y, 10, 10, 246, 246, 58)) return null;
  let c = mix([44, 41, 38], [20, 19, 17], (y - 10) / 236); // fundo carvao com leve degrade
  const mx = (v) => 256 - v; // espelho, para o lado direito

  // orelhas (atras da cabeca), com a parte de dentro mais clara
  const earD = (X) => segDist(x, y, X(70), 92, X(54), 184);
  if (earD((v) => v) < 25 || earD(mx) < 25) c = EAR;
  if (detail && (earD((v) => v) < 12 || earD(mx) < 12) && y > 112) c = EAR_IN;
  // cabeca e focinho
  if (inEllipse(x, y, 128, 118, 63, 63)) c = HEAD;
  if (inRect(x, y, 96, 130, 160, 208, 30)) c = MUZZLE;
  // bochechas coradas
  if (detail && (inEllipse(x, y, 79, 146, 13, 8) || inEllipse(x, y, 177, 146, 13, 8))) c = BLUSH;

  // olhos grandes: esquerdo azul, direito castanho (heterocromia)
  const rs = bold ? 22 : 20, ri = bold ? 16 : 14, ey = 110;
  for (const [ex, iris] of bold ? [[88, BLUE], [168, BROWN]] : [[94, BLUE], [162, BROWN]]) { // pequenos: olhos mais afastados
    const d = Math.hypot(x - ex, y - ey);
    if (d < rs + 2.5) c = INK;
    if (d < rs) c = PAPER;
    if (d < ri) c = iris;
    if (!bold && d < ri * 0.5) c = INK; // sem pupila nos tamanhos pequenos
    if (detail) {
      if (Math.hypot(x - (ex - 5), y - (ey - 5)) < 4.6) c = [255, 255, 255];
      if (Math.hypot(x - (ex + 5), y - (ey + 6)) < 2.2) c = [255, 255, 255];
    }
  }
  // nariz
  if (inEllipse(x, y, 128, 143, 17, 12.5)) c = INK;
  if (detail && inEllipse(x, y, 122, 139, 6, 3.4)) c = [110, 98, 92];
  // sorriso com a lingua de fora
  const smile = (X) => 167 - ((X - 128) / 22) ** 2 * 8.5; // y da curva: o centro e o ponto mais baixo (as pontas sobem = sorriso)
  const dx = Math.abs(x - 128);
  if (detail && dx < 12 && y > smile(x) && inEllipse(x, y, 128, smile(128) + 9, 11.5, 16)) c = TONGUE;
  if (detail && dx < 1.4 && y > smile(128) + 3 && y < smile(128) + 17) c = [196, 78, 98]; // vinco da lingua
  if (segDist(x, y, 128, 155, 128, smile(128)) < 2.5 || (dx < 24 && Math.abs(y - smile(x)) < (bold ? 3.4 : 2.6))) c = INK;

  // circuitos
  if (detail) {
    const t = 3.2;
    const circ = (X) => {
      if (segDist(x, y, X(62), 100, X(62), 150) < t / 2 + 0.3 || segDist(x, y, X(62), 150, X(73), 161) < t / 2 + 0.3 || segDist(x, y, X(62), 124, X(76), 124) < t / 2 + 0.3) return true;
      return Math.hypot(x - X(73), y - 161) < 5 || Math.hypot(x - X(76), y - 124) < 4;
    };
    if (circ((v) => v) || circ(mx)) c = TEAL;
    if (segDist(x, y, 128, 60, 128, 84) < t / 2 + 0.3 || segDist(x, y, 128, 72, 142, 72) < t / 2 + 0.3 || Math.hypot(x - 128, y - 60) < 5 || Math.hypot(x - 142, y - 72) < 4) c = TEAL;
  }
  return c;
}

function render(N) {
  const px = Buffer.alloc(N * N * 4), ss = N <= 32 ? 8 : 4, detail = N >= 48, bold = N <= 24, k = 256 / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
      const c = sample((x + (sx + 0.5) / ss) * k, (y + (sy + 0.5) / ss) * k, detail, bold);
      if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
    }
    const i = (y * N + x) * 4;
    if (a) { px[i] = Math.round(r / a); px[i + 1] = Math.round(g / a); px[i + 2] = Math.round(b / a); px[i + 3] = Math.round(255 * a / (ss * ss)); }
  }
  return px;
}

// ---- PNG e ICO ----
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
function png(N, px) {
  const raw = Buffer.alloc((N * 4 + 1) * N);
  for (let y = 0; y < N; y++) { raw[y * (N * 4 + 1)] = 0; px.copy(raw, y * (N * 4 + 1) + 1, y * N * 4, (y + 1) * N * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = sizes.map((n) => ({ n, data: png(n, render(n)) }));
const head = Buffer.alloc(6); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const dir = images.map(({ n, data }) => {
  const e = Buffer.alloc(16);
  e[0] = n >= 256 ? 0 : n; e[1] = n >= 256 ? 0 : n; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(data.length, 8); e.writeUInt32LE(offset, 12); offset += data.length; return e;
});
const out = path.join(__dirname, '..', 'build');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'icon.ico'), Buffer.concat([head, ...dir, ...images.map((i) => i.data)]));
fs.writeFileSync(path.join(out, 'icon.png'), images[images.length - 1].data);
if (process.env.PREVIEW_DIR) { // versao ampliada (sem suavizar) dos tamanhos pequenos, so para conferir
  for (const n of [16, 32]) { const px = render(n), Z = 256 / n, big = Buffer.alloc(256 * 256 * 4);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) px.copy(big, (y * 256 + x) * 4, (Math.floor(y / Z) * n + Math.floor(x / Z)) * 4, (Math.floor(y / Z) * n + Math.floor(x / Z)) * 4 + 4);
    fs.writeFileSync(path.join(process.env.PREVIEW_DIR, `zoom-${n}.png`), png(256, big)); }
}
if (process.env.PREVIEW_DIR) for (const i of images) fs.writeFileSync(path.join(process.env.PREVIEW_DIR, `icon-${i.n}.png`), i.data);
console.log('icone ok:', sizes.join(', '), 'px');
