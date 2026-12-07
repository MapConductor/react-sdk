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

/**
 * Firebase App Check proves to the proxy that requests come from this site.
 * All four values are public web configuration, not secrets. Without them
 * the page sends no token, which only a proxy run with `allowUnattested`
 * (the local policy) accepts.
 */
const APP_CHECK = {
    apiKey: import.meta.env.VITE_MC_FIREBASE_API_KEY as string | undefined,
    appId: import.meta.env.VITE_MC_FIREBASE_APP_ID as string | undefined,
    projectId: import.meta.env.VITE_MC_FIREBASE_PROJECT_ID as string | undefined,
    recaptchaSiteKey: import.meta.env.VITE_MC_RECAPTCHA_SITE_KEY as string | undefined,
};

let appCheck: Promise<import('firebase/app-check').AppCheck> | undefined;

/** An App Check token, or undefined when App Check is not configured. Firebase caches and refreshes it. */
async function appCheckToken(): Promise<string | undefined> {
    const { apiKey, appId, projectId, recaptchaSiteKey } = APP_CHECK;
    if (!apiKey || !appId || !projectId || !recaptchaSiteKey) return undefined;
    // Loaded on first use, so other pages never download Firebase.
    appCheck ??= Promise.all([import('firebase/app'), import('firebase/app-check')]).then(([firebase, check]) => {
        // On localhost reCAPTCHA cannot vouch for the page; a debug token
        // registered in the Firebase console stands in for it during development.
        const debugToken = import.meta.env.DEV ? (import.meta.env.VITE_MC_APPCHECK_DEBUG_TOKEN as string | undefined) : undefined;
        if (debugToken) (self as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string }).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
        const app = firebase.initializeApp({ apiKey, appId, projectId }, 'mapconductor-cloud');
        return check.initializeAppCheck(app, {
            provider: new check.ReCaptchaEnterpriseProvider(recaptchaSiteKey),
            isTokenAutoRefreshEnabled: true,
        });
    });
    const { getToken } = await import('firebase/app-check');
    return (await getToken(await appCheck)).token;
}

export async function queryCloud(body: object, signal: AbortSignal): Promise<QueryResult> {
    if (!CLOUD_ENDPOINT) throw new QueryError('no_endpoint', 'VITE_MC_CLOUD_ENDPOINT is not set');
    const token = await appCheckToken();
    const response = await fetch(`${CLOUD_ENDPOINT}/v1/query`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(token && { 'x-firebase-appcheck': token }) },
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
