/**
 * The little of the MapConductor cloud query protocol this page needs.
 *
 * The proxy (MapConductor/cloud-sdk, examples/cloudrun-for-bigquery) holds
 * the BigQuery credentials and the policy; the page only says which cells,
 * which taxon and which period. Requests are filters in MapLibre's expression
 * form, so nothing here is BigQuery-specific.
 */

/** Where the proxy runs. `npm run local` in the cloud-sdk example serves 8080. */
export const CLOUD_ENDPOINT: string | undefined =
    (import.meta.env.VITE_MC_CLOUD_ENDPOINT as string | undefined) ??
    (import.meta.env.DEV ? 'http://localhost:8080' : undefined);

export type BBox = [number, number, number, number];

export interface CellFeature {
    type: 'Feature';
    id?: string;
    properties: Record<string, unknown>;
    geometry: { type: string; coordinates: unknown } | null;
}

export interface QueryResult {
    features: CellFeature[];
    truncated: boolean;
    stats?: { bytesProcessed?: number; bytesBilled?: number };
    aggregate?: { approximate: string[]; spatial: 'cells' | 'exact' };
}

export class QueryError extends Error {
    readonly code: string;

    constructor(code: string, message: string) {
        super(message);
        this.code = code;
    }
}

export async function queryCloud(body: object, signal: AbortSignal): Promise<QueryResult> {
    if (!CLOUD_ENDPOINT) throw new QueryError('no_endpoint', 'VITE_MC_CLOUD_ENDPOINT is not set');
    const response = await fetch(`${CLOUD_ENDPOINT}/v1/query`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
        signal,
    });
    const json = await response.json();
    if (!response.ok) throw new QueryError(json?.error?.code ?? 'error', json?.error?.message ?? `HTTP ${response.status}`);
    return json as QueryResult;
}

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** The rectangle a geohash names, as [west, south, east, north]. */
export function geohashBounds(hash: string): BBox {
    let west = -180, east = 180, south = -90, north = 90;
    let lon = true;
    for (const ch of hash) {
        const value = BASE32.indexOf(ch);
        for (let bit = 4; bit >= 0; bit--) {
            const on = (value >> bit) & 1;
            if (lon) {
                const mid = (west + east) / 2;
                if (on) west = mid; else east = mid;
            } else {
                const mid = (south + north) / 2;
                if (on) south = mid; else north = mid;
            }
            lon = !lon;
        }
    }
    return [west, south, east, north];
}

/** Width of a geohash cell in degrees: each character adds five bits, longitude first. */
function geohashCellWidth(precision: number): number {
    return 360 / 2 ** Math.ceil((precision * 5) / 2);
}

/**
 * The geohash precision whose cells come closest to `targetPx` wide at this
 * zoom (256 px tiles). Widths step by 4× or 8×, so cells land within about a
 * factor of three of the target.
 */
export function geohashPrecisionForZoom(zoom: number, min: number, max: number, targetPx = 40): number {
    const degreesPerPx = 360 / 256 / 2 ** zoom;
    let best = min;
    let bestError = Infinity;
    for (let p = min; p <= max; p++) {
        const error = Math.abs(Math.log(geohashCellWidth(p) / degreesPerPx / targetPx));
        if (error < bestError) {
            best = p;
            bestError = error;
        }
    }
    return best;
}
