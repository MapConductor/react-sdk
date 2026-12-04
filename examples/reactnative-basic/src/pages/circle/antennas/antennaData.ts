/**
 * The cells of `assets/antennas/us-antennas.bin` (the same bytes as the web,
 * Android and iOS samples): OpenCellID, MCC 310-314.
 *
 * Layout: 'MCCE' u32 count, then per cell (little-endian)
 *   i32 latitude * 1e5 · i32 longitude * 1e5 · f32 range (m) · u32 carrier * 1000 + MNC
 *
 * The records stay packed, as on Android (AntennaTable): 723,800 JS objects
 * would cost far more than the 11.6 MB file. Typed arrays read in the
 * platform's byte order, which is little-endian on every RN target.
 */
export interface AntennaTable {
  count: number;
  latitude(index: number): number;
  longitude(index: number): number;
  /** 0 AT&T, 1 T-Mobile / Sprint, 2 Verizon, 3 others. */
  carriers: Uint8Array;
}

const MAGIC = 0x4d434345; // 'MCCE'

export function decodeAntennas(bytes: Uint8Array): AntennaTable {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 8 || view.getUint32(0, false) !== MAGIC) {
    throw new Error('Invalid antenna file');
  }
  const count = view.getUint32(4, true);
  if (bytes.byteLength !== 8 + count * 16) throw new Error('Truncated antenna file');
  const ints = new Int32Array(bytes.buffer, bytes.byteOffset + 8, count * 4);
  const floats = new Float32Array(bytes.buffer, bytes.byteOffset + 8, count * 4);
  const codes = new Uint32Array(bytes.buffer, bytes.byteOffset + 8, count * 4);
  const carriers = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const p = i * 4;
    const latitude = ints[p] / 100000;
    const longitude = ints[p + 1] / 100000;
    const radius = floats[p + 2];
    const carrier = Math.floor(codes[p + 3] / 1000);
    if (
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180 ||
      !(radius > 0 && radius <= 100000) ||
      carrier > 3
    ) {
      throw new Error('Invalid antenna record');
    }
    carriers[i] = carrier;
  }
  return {
    count,
    latitude: (index) => ints[index * 4] / 100000,
    longitude: (index) => ints[index * 4 + 1] / 100000,
    carriers,
  };
}

/**
 * Every index once, in a fixed pseudo-random order. Taking the first N of
 * this order that are in view gives an even sample of what is in view, and
 * the same cells stay picked while the view changes a little.
 */
export function shuffledOrder(count: number, seed = 0x5eed): Int32Array {
  const order = new Int32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  let s = seed >>> 0;
  const random = () => {
    // mulberry32
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = order[i];
    order[i] = order[j];
    order[j] = tmp;
  }
  return order;
}
