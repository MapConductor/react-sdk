/**
 * Loads the polygons the Boston buildings page draws (the same bytes as the
 * web, Android and iOS samples, bundled under `assets/boston/`).
 *
 * - `downtown`: Overture building footprints of downtown in three nested areas.
 * - `buildings` / `parcels`: the whole city: Overture buildings, and Analyze
 *   Boston Parcels 2025 joined with the FY2026 Property Assessment land use.
 *
 * The files carry no ids: a polygon's id on the map is its index in the file.
 *
 * Binary layout, MCPG v2:
 *   'MCPG' u32 version=2 u32 count u8 fields u8 digits   (little-endian)
 *     fields: 1 = height, 2 = land use, 4 = area, 8 = name (what the file carries)
 *     digits: coordinates are integers of 10^-digits degree (buildings 6, parcels 5)
 *   per polygon, only the fields present, in this order:
 *     height    varint, 0 = unknown, else the height in 0.1 m plus 1
 *     land use  u8, the index in LAND_USES (family … unknown)
 *     area      u8, the smallest downtown area (0, 1 or 2) the building fits in
 *     name      varint byte length (0 = none), UTF-8
 *     varint ringCount, per ring: varint n, n x (svarint dLat, svarint dLng)
 *   varint is LEB128; svarint is a zigzag varint. Coordinates are differences
 *   from the previous vertex across the whole file. A ring's closing vertex is
 *   not stored; the reader closes the ring again.
 */
import { decodeUtf8, loadBinaryAsset, nextFrame } from '../../bulk/loadBinaryAsset';
import { flatBounds } from '../../bulk/viewport';

export type Dataset = 'downtown' | 'buildings' | 'parcels';

export interface Building {
  id: string;
  /** The smallest downtown area (0, 1 or 2) the building fits in; 0 for the city-wide sets. */
  l: number;
  h: number | null;
  n?: string;
  /** A parcel's land use, from the City of Boston's Property Assessment. */
  use?: LandUse;
  /** Rings as flat [lng, lat, lng, lat, ...]; the first is the outline, the rest holes. */
  rings: number[][];
  /** [minLng, minLat, maxLng, maxLat] of the outline, to find the polygons in view. */
  bounds: [number, number, number, number];
}

/** The land uses, in the order the file stores them (a land use is its index here). */
export const LAND_USES = [
  'family',
  'apartment',
  'condo',
  'mixed',
  'commercial',
  'industrial',
  'exempt',
  'vacant',
  'unknown',
] as const;

export type LandUse = (typeof LAND_USES)[number];

export interface BuildingsDoc {
  attribution: string;
  license: string;
  buildings: Building[];
}

const OVERTURE = {
  attribution:
    '© OpenStreetMap contributors, Esri Community Maps contributors, USGS, Microsoft — via Overture Maps Foundation',
  license: 'ODbL 1.0',
};

const SOURCES: Record<Dataset, { asset: number; attribution: string; license: string }> = {
  downtown: { asset: require('../../../../assets/boston/boston-downtown.bin'), ...OVERTURE },
  buildings: { asset: require('../../../../assets/boston/boston-city-buildings.bin'), ...OVERTURE },
  parcels: {
    asset: require('../../../../assets/boston/boston-city-parcels.bin'),
    attribution: 'City of Boston, Parcels 2025 and FY2026 Property Assessment (Analyze Boston)',
    license: 'ODC PDDL',
  },
};

export async function loadDataset(
  dataset: Dataset,
  onPhase: (phase: 'decode') => void = () => {}
): Promise<BuildingsDoc> {
  const source = SOURCES[dataset];
  const bytes = await loadBinaryAsset(source.asset);
  onPhase('decode');
  // Decoding blocks the JS thread; let the overlay show the new phase first.
  await nextFrame();
  return {
    attribution: source.attribution,
    license: source.license,
    buildings: decodeMcpg(bytes, dataset),
  };
}

const FIELD_HEIGHT = 1;
const FIELD_USE = 2;
const FIELD_AREA = 4;
const FIELD_NAME = 8;

/** Decodes an MCPG v2 file (see the top of this file); polygon `i` gets the id "<idPrefix>-<i>". */
export function decodeMcpg(bytes: Uint8Array, idPrefix: string): Building[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== 'MCPG' || view.getUint32(4, true) !== 2) throw new Error('not an MCPG v2 file');
  const count = view.getUint32(8, true);
  const fields = bytes[12];
  const scale = 10 ** bytes[13];
  let offset = 14;
  // Values stay below 2^31 here, so the shifts and the zigzag work on 32-bit ints.
  const varint = (): number => {
    let value = 0;
    let shift = 0;
    for (;;) {
      const b = bytes[offset++];
      value |= (b & 0x7f) << shift;
      if (b < 0x80) return value >>> 0;
      shift += 7;
    }
  };
  const svarint = (): number => {
    const v = varint();
    return (v >>> 1) ^ -(v & 1);
  };
  const buildings: Building[] = new Array(count);
  let lat = 0;
  let lng = 0;
  for (let i = 0; i < count; i++) {
    let h: number | null = null;
    let use: LandUse | undefined;
    let l = 0;
    let n: string | undefined;
    if (fields & FIELD_HEIGHT) {
      const height = varint();
      h = height === 0 ? null : (height - 1) / 10;
    }
    if (fields & FIELD_USE) use = LAND_USES[bytes[offset++]];
    if (fields & FIELD_AREA) l = bytes[offset++];
    if (fields & FIELD_NAME) {
      const length = varint();
      if (length > 0) n = decodeUtf8(bytes, offset, offset + length);
      offset += length;
    }
    const ringCount = varint();
    const rings: number[][] = new Array(ringCount);
    for (let r = 0; r < ringCount; r++) {
      const vertices = varint();
      // The closing vertex is not stored; it is the first one again.
      const ring = new Array<number>((vertices + 1) * 2);
      for (let v = 0; v < vertices; v++) {
        lat += svarint();
        lng += svarint();
        ring[v * 2] = lng / scale;
        ring[v * 2 + 1] = lat / scale;
      }
      ring[vertices * 2] = ring[0];
      ring[vertices * 2 + 1] = ring[1];
      rings[r] = ring;
    }
    buildings[i] = {
      id: `${idPrefix}-${i}`,
      l,
      h,
      n,
      use,
      rings,
      bounds: flatBounds(rings[0] ?? []),
    };
  }
  return buildings;
}
