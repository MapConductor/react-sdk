import { Asset } from 'expo-asset';

/**
 * Reads a bundled binary asset (`require('.../file.bin')`) into memory.
 *
 * expo-asset puts the file on disk (in a debug build it downloads it from
 * Metro first) and `fetch` reads the local file as a blob: RN's networking
 * hands non-http URIs with a blob response to the blob module on Android and
 * to the file handler on iOS. `arrayBuffer()` then goes through
 * FileReader.readAsArrayBuffer.
 */
export async function loadBinaryAsset(moduleId: number): Promise<Uint8Array> {
  const asset = Asset.fromModule(moduleId);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const response = await fetch(uri);
  // A file:// response may report status 0; only an HTTP error is an error.
  if (response.status >= 400) throw new Error(`${asset.name}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  // The readers view the bytes as 32-bit arrays, which need an aligned start.
  return bytes.byteOffset % 4 === 0 ? bytes : bytes.slice();
}

/** Resolves after the next frame, so a state change shows before blocking work. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

/**
 * UTF-8 to string. Hermes does not provide TextDecoder on every RN version,
 * and the names in the Boston files are short, so a plain decoder is enough.
 */
export function decodeUtf8(bytes: Uint8Array, start: number, end: number): string {
  const Decoder = (globalThis as { TextDecoder?: new () => { decode(b: Uint8Array): string } })
    .TextDecoder;
  if (Decoder) return new Decoder().decode(bytes.subarray(start, end));
  let out = '';
  let i = start;
  while (i < end) {
    const b = bytes[i++];
    let code: number;
    if (b < 0x80) code = b;
    else if (b < 0xe0) code = ((b & 0x1f) << 6) | (bytes[i++] & 0x3f);
    else if (b < 0xf0) code = ((b & 0x0f) << 12) | ((bytes[i++] & 0x3f) << 6) | (bytes[i++] & 0x3f);
    else {
      code =
        ((b & 0x07) << 18) |
        ((bytes[i++] & 0x3f) << 12) |
        ((bytes[i++] & 0x3f) << 6) |
        (bytes[i++] & 0x3f);
    }
    out += String.fromCodePoint(code);
  }
  return out;
}

/** 1234567 -> "1,234,567" without depending on Intl. */
export function formatCount(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}
