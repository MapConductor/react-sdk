import { Platform } from 'react-native';

/**
 * The little of the MapConductor cloud query protocol the GBIF page needs.
 * Same protocol as examples/basic/src/pages/cloud/gbifQuery.ts and the
 * iOS / android CloudQuery.
 *
 * The proxy (MapConductor/cloud-sdk, examples/cloudrun-for-bigquery) holds
 * the BigQuery credentials and the policy; the page only says which cells,
 * which taxon and which period.
 *
 * Every value comes from `.env.local` (git-ignored). Expo inlines
 * `process.env.EXPO_PUBLIC_*` at bundle time, and only when it is spelled
 * out literally, so each one is read by name below.
 */

/** Where the proxy runs, e.g. `http://<host-ip>:8080` for `npm run local` in cloud-sdk. */
export const CLOUD_ENDPOINT: string | undefined = nonEmpty(process.env.EXPO_PUBLIC_MC_CLOUD_ENDPOINT);

/**
 * Firebase App Check.
 *
 * The proxy accepts a request only with an App Check token whose app ID is in
 * its `FIREBASE_APP_IDS`, unless it runs with `allowUnattested` (the local
 * policy). Web uses reCAPTCHA Enterprise and the native samples App Attest /
 * Play Integrity; neither is reachable from plain React Native JS without a
 * native Firebase module, which this example does not carry.
 *
 * What works without one is App Check's **debug provider**: a debug token
 * registered in the Firebase console for an app is exchanged over REST for a
 * real App Check token. Development builds only (`__DEV__`).
 */
const FIREBASE = {
  apiKey: nonEmpty(process.env.EXPO_PUBLIC_MC_FIREBASE_API_KEY),
  projectId: nonEmpty(process.env.EXPO_PUBLIC_MC_FIREBASE_PROJECT_ID),
  // Firebase app IDs are per platform.
  appId: nonEmpty(
    Platform.OS === 'ios'
      ? process.env.EXPO_PUBLIC_MC_FIREBASE_IOS_APP_ID
      : process.env.EXPO_PUBLIC_MC_FIREBASE_ANDROID_APP_ID,
  ),
};

const DEBUG_TOKEN: string | undefined = __DEV__
  ? nonEmpty(process.env.EXPO_PUBLIC_MC_APPCHECK_DEBUG_TOKEN)
  : undefined;

/** How requests will be attested, for the page to say. */
export type AttestationMode = 'debug-token' | 'none';

export const ATTESTATION_MODE: AttestationMode =
  FIREBASE.apiKey && FIREBASE.projectId && FIREBASE.appId && DEBUG_TOKEN ? 'debug-token' : 'none';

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

let cachedToken: { token: string; expiresAt: number } | null = null;
let pendingToken: Promise<string> | null = null;

/**
 * Exchanges the registered debug token for an App Check token — the same
 * request the Firebase JS SDK's debug provider makes. Cached until five
 * minutes before it expires.
 */
async function appCheckToken(): Promise<string | undefined> {
  if (ATTESTATION_MODE !== 'debug-token') return undefined;
  if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.token;
  pendingToken ??= (async () => {
    const { apiKey, projectId, appId } = FIREBASE;
    const url =
      `https://content-firebaseappcheck.googleapis.com/v1/projects/${projectId}` +
      `/apps/${appId}:exchangeDebugToken?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ debug_token: DEBUG_TOKEN }),
    });
    const json = (await response.json().catch(() => ({}))) as {
      token?: string;
      ttl?: string;
      error?: { message?: string };
    };
    if (!response.ok || !json.token) {
      throw new QueryError('app_check', json.error?.message ?? `App Check HTTP ${response.status}`);
    }
    const ttlSeconds = Number.parseFloat(json.ttl ?? '3600') || 3600;
    cachedToken = { token: json.token, expiresAt: Date.now() + Math.max(60, ttlSeconds - 300) * 1000 };
    return json.token;
  })().finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

export async function queryCloud(body: object, signal: AbortSignal): Promise<QueryResult> {
  if (!CLOUD_ENDPOINT) throw new QueryError('no_endpoint', 'EXPO_PUBLIC_MC_CLOUD_ENDPOINT is not set');
  const token = await appCheckToken();
  const response = await fetch(`${CLOUD_ENDPOINT}/v1/query`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { 'x-firebase-appcheck': token } : {}) },
    body: JSON.stringify(body),
    signal,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    throw new QueryError(json?.error?.code ?? 'error', json?.error?.message ?? `HTTP ${response.status}`);
  }
  return json as QueryResult;
}

const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

/** The rectangle a geohash names, as [west, south, east, north]. */
export function geohashBounds(hash: string): BBox {
  let west = -180;
  let east = 180;
  let south = -90;
  let north = 90;
  let lon = true;
  for (const ch of hash) {
    const value = BASE32.indexOf(ch);
    for (let bit = 4; bit >= 0; bit--) {
      const on = (value >> bit) & 1;
      if (lon) {
        const mid = (west + east) / 2;
        if (on) west = mid;
        else east = mid;
      } else {
        const mid = (south + north) / 2;
        if (on) south = mid;
        else north = mid;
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
 * zoom (256 px tiles). Widths step by 4x or 8x, so cells land within about a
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

function nonEmpty(value: string | undefined): string | undefined {
  return value && value.trim() ? value.trim() : undefined;
}
