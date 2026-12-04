import { ReactNativeImageIcon } from '@mapconductor/js-sdk-react/native';

/**
 * 樹種ごとの色の点。同じ樹種の木は全部同じアイコンを共有する（14 万本に対して
 * 樹種は 100 程度）。
 *
 * web は canvas、android / ios はネイティブの描画で作るが、RN の JS には canvas が
 * 無い。ネイティブのデコーダは `data:image/...;base64,` を読めるので、ここで小さな
 * PNG を組み立てて data URI にして `ReactNativeImageIcon` に渡す。
 *
 * 見た目は web の `treeIcons.ts#createSpeciesIcons` と同じ: 直径 `sizeDp` の円を
 * 樹種色で塗り、半径 `sizeDp / 2 - 1` の上に幅 1 の rgba(0,0,0,0.43) の縁を引く。
 */

/** 何倍の解像度で焼くか。ネイティブは iconSize（dp / pt）に縮めて描く。 */
const PIXEL_SCALE = 3;

export function createSpeciesIcons(count: number, sizeDp = 10): ReactNativeImageIcon[] {
  return Array.from({ length: count }, (_unused, index) => {
    const uri = `data:image/png;base64,${encodeBase64(dotPng(speciesColour(index, count), sizeDp))}`;
    return new ReactNativeImageIcon(uri, {
      iconSize: sizeDp,
      anchor: { x: 0.5, y: 0.5 },
      infoAnchor: { x: 0.5, y: 0 },
    });
  });
}

type Rgb = [number, number, number];

/**
 * 黄金角で色相を回し、隣り合う添字が似た色にならないようにする。最後の要素は
 * 「その他」で灰色。android-sdk / ios-sdk / web の StreetTreeIcons と同じ色。
 */
function speciesColour(index: number, count: number): Rgb {
  if (index === count - 1) return [150, 150, 155];
  return hsvToRgb((index * 137.508) % 360, 0.7, 0.8);
}

function hsvToRgb(hue: number, saturation: number, value: number): Rgb {
  const sector = hue / 60;
  const chroma = value * saturation;
  const second = chroma * (1 - Math.abs((sector % 2) - 1));
  const [r, g, b] =
    sector < 1 ? [chroma, second, 0]
      : sector < 2 ? [second, chroma, 0]
        : sector < 3 ? [0, chroma, second]
          : sector < 4 ? [0, second, chroma]
            : sector < 5 ? [second, 0, chroma]
              : [chroma, 0, second];
  const base = value - chroma;
  const byte = (channel: number) => Math.round((channel + base) * 255);
  return [byte(r), byte(g), byte(b)];
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** 縁取り付きの円を RGBA で塗り、PNG にする（縁は 1 px 幅の画素被覆で近似）。 */
function dotPng(fill: Rgb, sizeDp: number): Uint8Array {
  const size = sizeDp * PIXEL_SCALE;
  const center = size / 2;
  const radius = (sizeDp / 2 - 1) * PIXEL_SCALE;
  const halfStroke = PIXEL_SCALE / 2;
  const strokeAlpha = 0.43;
  const rowBytes = size * 4 + 1;
  const raw = new Uint8Array(rowBytes * size);
  for (let y = 0; y < size; y++) {
    raw[y * rowBytes] = 0; // filter: none
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - center, y + 0.5 - center);
      const fillCoverage = clamp01(radius + 0.5 - distance);
      const strokeCoverage =
        clamp01(radius + halfStroke + 0.5 - distance) -
        clamp01(radius - halfStroke + 0.5 - distance);
      const sa = strokeAlpha * strokeCoverage;
      const fa = fillCoverage;
      const alpha = sa + fa * (1 - sa);
      const offset = y * rowBytes + 1 + x * 4;
      if (alpha > 0) {
        // 縁（黒）を塗りの上に重ねる。
        const weight = (fa * (1 - sa)) / alpha;
        raw[offset] = Math.round(fill[0] * weight);
        raw[offset + 1] = Math.round(fill[1] * weight);
        raw[offset + 2] = Math.round(fill[2] * weight);
      }
      raw[offset + 3] = Math.round(alpha * 255);
    }
  }
  return encodePng(size, size, raw);
}

// --- PNG（無圧縮 deflate）------------------------------------------------------

let crcTable: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < bytes.length; i++) {
    a = (a + bytes[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

/** zlib ストリーム。圧縮せず stored ブロックに詰める（画像が小さいので十分）。 */
function zlibStored(data: Uint8Array): Uint8Array {
  const blockCount = Math.max(1, Math.ceil(data.length / 0xffff));
  const out = new Uint8Array(2 + data.length + blockCount * 5 + 4);
  let at = 0;
  out[at++] = 0x78;
  out[at++] = 0x01;
  for (let block = 0; block < blockCount; block++) {
    const start = block * 0xffff;
    const length = Math.min(0xffff, data.length - start);
    out[at++] = block === blockCount - 1 ? 1 : 0;
    out[at++] = length & 0xff;
    out[at++] = length >>> 8;
    out[at++] = ~length & 0xff;
    out[at++] = (~length >>> 8) & 0xff;
    out.set(data.subarray(start, start + length), at);
    at += length;
  }
  const adler = adler32(data);
  out[at++] = adler >>> 24;
  out[at++] = (adler >>> 16) & 0xff;
  out[at++] = (adler >>> 8) & 0xff;
  out[at++] = adler & 0xff;
  return out;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

function encodePng(width: number, height: number, raw: Uint8Array): Uint8Array {
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', zlibStored(raw)),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += BASE64[a >> 2];
    out += BASE64[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? BASE64[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? BASE64[c & 63] : '=';
  }
  return out;
}
