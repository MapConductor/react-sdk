import type { GeoPoint, MapCameraPosition } from '@mapconductor/js-sdk-core';

/**
 * Why the big-data pages draw only what is in view, and only up to a cap.
 *
 * The native samples and the web sample hand the whole list to one
 * `<Circles>` / `<Polylines>` / `<Polygons>`. React Native has no such
 * component (js-sdk-react index.native.ts exports `Circle`, `Polyline` and
 * `Polygon` only; `Markers` is the only bulk one), so every shape is its own
 * element. Each element adds itself to the map's collector, and the collector
 * hands the map the *whole* collection every 100 adds (ADD_MAX_BATCH in
 * js-sdk-core's OverlayCollector). Over the bridge that is a full
 * `composition*` command each time, so N shapes cost about N^2 / 200 shapes
 * serialised: 2,000 shapes are about 21,000, 55,000 roads would be about
 * 15 million, 723,800 cells about 2.6 billion.
 *
 * So the pages keep every record in JS, pick the ones in the visible region
 * when the camera stops, and draw at most a fixed number of them, telling the
 * user on the map when there are more.
 */
export interface GeoBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

/** The visible region's bounds, or null when the map has not reported them. */
export function cameraBox(camera: MapCameraPosition): GeoBox | null {
  const bounds = camera.visibleRegion?.bounds;
  const sw = bounds?.southWest;
  const ne = bounds?.northEast;
  if (!bounds || bounds.isEmpty || !sw || !ne) return null;
  return { west: sw.longitude, south: sw.latitude, east: ne.longitude, north: ne.latitude };
}

/**
 * A guess at the region a phone shows at `zoom` around `center` (about
 * 420 x 800 points), used until the map reports its real visible region.
 */
export function approximateBox(center: GeoPoint, zoom: number): GeoBox {
  const degreesPerPoint = 360 / (256 * 2 ** zoom);
  const halfWidth = 210 * degreesPerPoint;
  const halfHeight = 400 * degreesPerPoint * Math.cos((center.latitude * Math.PI) / 180);
  return {
    west: center.longitude - halfWidth,
    south: Math.max(-90, center.latitude - halfHeight),
    east: center.longitude + halfWidth,
    north: Math.min(90, center.latitude + halfHeight),
  };
}

export function boxContains(box: GeoBox, latitude: number, longitude: number): boolean {
  if (latitude < box.south || latitude > box.north) return false;
  if (box.west <= box.east) return longitude >= box.west && longitude <= box.east;
  return longitude >= box.west || longitude <= box.east; // across the antimeridian
}

export function boxIntersects(
  box: GeoBox,
  minLng: number,
  minLat: number,
  maxLng: number,
  maxLat: number
): boolean {
  if (maxLat < box.south || minLat > box.north) return false;
  if (box.west <= box.east) return maxLng >= box.west && minLng <= box.east;
  return maxLng >= box.west || minLng <= box.east;
}

/** [minLng, minLat, maxLng, maxLat] of a flat [lng, lat, lng, lat, ...] array. */
export function flatBounds(flat: readonly number[]): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (let i = 0; i < flat.length; i += 2) {
    const lng = flat[i];
    const lat = flat[i + 1];
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return [minLng, minLat, maxLng, maxLat];
}

/**
 * Walks `order` (record indices, most wanted first) and keeps the first `cap`
 * that `accept` takes; `matched` counts every accepted one. The kept indices
 * come back in ascending order so a small camera move keeps the same
 * elements mounted.
 */
export function pickInOrder(
  order: ArrayLike<number>,
  accept: (index: number) => boolean,
  cap: number
): { picked: number[]; matched: number } {
  const picked: number[] = [];
  let matched = 0;
  for (let k = 0; k < order.length; k++) {
    const index = order[k];
    if (!accept(index)) continue;
    matched++;
    if (picked.length < cap) picked.push(index);
  }
  picked.sort((a, b) => a - b);
  return { picked, matched };
}

/**
 * Reuses the state of every index that stays picked, so React keeps those
 * elements (and the map keeps those shapes) and only the difference moves.
 */
export function reuseStates<S>(
  previous: Map<number, S>,
  picked: readonly number[],
  create: (index: number) => S
): { states: S[]; byIndex: Map<number, S> } {
  const byIndex = new Map<number, S>();
  const states = picked.map((index) => {
    const state = previous.get(index) ?? create(index);
    byIndex.set(index, state);
    return state;
  });
  return { states, byIndex };
}
