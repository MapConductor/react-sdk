import { Asset } from 'expo-asset';

/**
 * 東京都の街路樹 144,183 本（東京都オープンデータ）。
 *
 * web の `examples/basic/src/pages/marker/streettree/streetTreeData.ts` と同じ
 * パック形式を読む。android-sdk / ios-sdk / web と同じバイト列
 * （`assets/streettree/tokyo-trees.bin`）。
 */
export interface StreetTree {
  // MarkerState.extra は Serializable（index signature が要る）。
  [key: string]: unknown;
  latitude: number;
  longitude: number;
  species: string;
  speciesIndex: number;
  /** 樹高（m）。 */
  heightM: number;
  /** 幹周（cm）。 */
  girthCm: number;
  ward: string;
  roadName: string;
}

export interface StreetTreeData {
  trees: StreetTree[];
  /** アイコンの色の添字になる樹種表。最後の要素は「その他」。 */
  species: string[];
}

const STREET_TREE_ASSET = require('../../../../assets/streettree/tokyo-trees.bin') as number;

/** 先頭 4 バイトが magic、続く 1 バイトが版（長さでだけ確かめる）。 */
const MAGIC = 'TREE';
const HEADER_BYTES = 5;

/** lat, lon, species, height, girth, ward, road. */
const RECORD_BYTES = 20;

/**
 * Hermes の版によっては TextDecoder が無いので、無ければ自前で UTF-8 を読む。
 * 読むのは文字列表（樹種・区・路線名）だけで、木の本数ぶんは呼ばない。
 */
function createUtf8Decoder(): (bytes: Uint8Array) => string {
  const NativeDecoder = (globalThis as { TextDecoder?: new () => { decode(input: Uint8Array): string } })
    .TextDecoder;
  if (NativeDecoder) {
    const decoder = new NativeDecoder();
    return (bytes) => decoder.decode(bytes);
  }
  return (bytes) => {
    let result = '';
    let index = 0;
    while (index < bytes.length) {
      const first = bytes[index++];
      let codePoint: number;
      if (first < 0x80) {
        codePoint = first;
      } else if (first < 0xe0) {
        codePoint = ((first & 0x1f) << 6) | (bytes[index++] & 0x3f);
      } else if (first < 0xf0) {
        codePoint =
          ((first & 0x0f) << 12) | ((bytes[index++] & 0x3f) << 6) | (bytes[index++] & 0x3f);
      } else {
        codePoint =
          ((first & 0x07) << 18) |
          ((bytes[index++] & 0x3f) << 12) |
          ((bytes[index++] & 0x3f) << 6) |
          (bytes[index++] & 0x3f);
      }
      result += String.fromCodePoint(codePoint);
    }
    return result;
  };
}

/** magic、文字列表 3 つ、木 1 本ごとの固定長レコード。すべてリトルエンディアン。 */
export function decodeStreetTrees(buffer: ArrayBuffer): StreetTreeData {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const utf8 = createUtf8Decoder();
  let at = HEADER_BYTES;

  const magic = utf8(bytes.subarray(0, MAGIC.length));
  if (magic !== MAGIC) throw new Error('unexpected street tree asset format');

  const table = (): string[] => {
    const count = view.getUint32(at, true);
    at += 4;
    const names: string[] = new Array(count);
    for (let index = 0; index < count; index++) {
      const length = view.getUint16(at, true);
      at += 2;
      names[index] = utf8(bytes.subarray(at, at + length));
      at += length;
    }
    return names;
  };

  const species = table();
  const wards = table();
  const roads = table();

  const count = view.getUint32(at, true);
  at += 4;
  const trees: StreetTree[] = new Array(count);
  for (let index = 0; index < count; index++) {
    const speciesIndex = view.getUint16(at + 8, true);
    trees[index] = {
      latitude: view.getFloat32(at, true),
      longitude: view.getFloat32(at + 4, true),
      speciesIndex,
      species: species[speciesIndex],
      heightM: view.getFloat32(at + 10, true),
      girthCm: view.getUint16(at + 14, true),
      ward: wards[view.getUint16(at + 16, true)],
      roadName: roads[view.getUint16(at + 18, true)],
    };
    at += RECORD_BYTES;
  }
  return { trees, species };
}

/**
 * 同梱の `tokyo-trees.bin` を端末上のファイルにしてから読む。
 * Metro が配る http URL のままでなく expo-asset で落とした file:// を fetch する。
 */
export async function loadStreetTrees(): Promise<StreetTreeData> {
  const asset = Asset.fromModule(STREET_TREE_ASSET);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const response = await fetch(uri);
  // file:// の応答は status が 0 になることがあるので、ok ではなく 0 / 2xx で見る。
  if (response.status !== 0 && (response.status < 200 || response.status >= 300)) {
    throw new Error(`HTTP ${response.status}`);
  }
  return decodeStreetTrees(await response.arrayBuffer());
}
