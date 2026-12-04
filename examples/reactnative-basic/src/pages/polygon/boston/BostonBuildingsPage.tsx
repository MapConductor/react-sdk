import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  Spherical,
  createPolygonState,
  type PolygonState,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, Polygon } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import type { MapProvider } from '../../../providers/types';
import { MapViewContainer } from '../../MapViewContainer';
import { LoadingOverlay, MapNotice } from '../../bulk/BulkOverlays';
import { formatCount } from '../../bulk/loadBinaryAsset';
import {
  approximateBox,
  boxIntersects,
  cameraBox,
  pickInOrder,
  reuseStates,
  type GeoBox,
} from '../../bulk/viewport';
import { loadDataset, type Building, type BuildingsDoc, type Dataset, type LandUse } from './bostonData';
import { semibold } from 'src/pages/textStyles';

/**
 * Polygons of Boston on top of the real map.
 *
 * - Downtown: Overture building footprints in three nested areas around
 *   Downtown Crossing — 0.8 x 1.1 km, 1.6 x 2.2 km and 3.2 x 4.4 km — each
 *   building tagged with the smallest one that holds it.
 * - City buildings / city parcels: the whole city (about 100,000 polygons each).
 *
 * Tapping a polygon highlights it and names it; tapping elsewhere says nothing
 * was hit.
 *
 * Unlike the native and web samples this page does not hand every polygon to
 * the map: React Native has no <Polygons>, so it draws the polygons in view,
 * biggest first, up to MAX_POLYGONS (see bulk/viewport.ts).
 */
const MAX_POLYGONS = 1500;

const DATASETS: { key: Dataset; label: string }[] = [
  { key: 'downtown', label: 'Downtown' },
  { key: 'buildings', label: 'City buildings' },
  { key: 'parcels', label: 'City parcels' },
];

const AREAS = [
  { level: 0, label: '0.8 × 1.1 km' },
  { level: 1, label: '1.6 × 2.2 km' },
  { level: 2, label: '3.2 × 4.4 km' },
] as const;

const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 42.35545, longitude: -71.0605 }),
  zoom: 16,
});
const TAPPED = 'rgba(37, 99, 235, 0.85)';

/** Land use of a parcel (Property Assessment `LU`, grouped) and how it is drawn. */
const LAND_USE_STYLES: Record<LandUse, { fill: string; label: string }> = {
  family: { fill: 'rgba(250, 204, 21, 0.55)', label: '1–3 family' },
  apartment: { fill: 'rgba(249, 115, 22, 0.55)', label: 'Apartments' },
  condo: { fill: 'rgba(236, 72, 153, 0.5)', label: 'Condominium' },
  mixed: { fill: 'rgba(168, 85, 247, 0.5)', label: 'Residential + commercial' },
  commercial: { fill: 'rgba(239, 68, 68, 0.55)', label: 'Commercial' },
  industrial: { fill: 'rgba(100, 116, 139, 0.6)', label: 'Industrial' },
  exempt: { fill: 'rgba(59, 130, 246, 0.5)', label: 'Exempt (public, institutions)' },
  vacant: { fill: 'rgba(34, 197, 94, 0.45)', label: 'Vacant land' },
  unknown: { fill: 'rgba(148, 163, 184, 0.35)', label: 'No assessment (roads, islands)' },
};

/** What the last tap hit: a building, or nothing (`building` null). */
interface Tap {
  building: Building | null;
  point: GeoPoint | null;
}

// Parcels: by land use (Property Assessment). Buildings: darker for taller,
// grey when the height is unknown.
function fillFor(dataset: Dataset, building: Building): string {
  if (dataset === 'parcels') return LAND_USE_STYLES[building.use ?? 'unknown'].fill;
  const height = building.h;
  if (height == null) return 'rgba(148, 163, 184, 0.6)';
  if (height < 15) return 'rgba(254, 240, 138, 0.7)';
  if (height < 30) return 'rgba(253, 186, 116, 0.7)';
  if (height < 60) return 'rgba(249, 115, 22, 0.7)';
  if (height < 120) return 'rgba(220, 38, 38, 0.7)';
  return 'rgba(127, 29, 29, 0.75)';
}

function toPoints(ring: readonly number[]): GeoPoint[] {
  const points: GeoPoint[] = [];
  for (let i = 0; i < ring.length; i += 2) {
    points.push(GeoPoint.from({ longitude: ring[i], latitude: ring[i + 1] }));
  }
  return points;
}

/** The area of a polygon in square metres: its outline less its holes. */
function areaSquareMetres(building: Building): number {
  const areas = building.rings.map((ring) => Spherical.computeArea(toPoints(ring)));
  return areas.slice(1).reduce((rest, hole) => rest - hole, areas[0] ?? 0);
}

/** "1,234 m²", or hectares from 10,000 m² up. */
function formatArea(squareMetres: number): string {
  return squareMetres >= 10_000
    ? `${(squareMetres / 10_000).toFixed(2)} ha`
    : `${formatCount(squareMetres)} m²`;
}

export function BostonBuildingsPage({ provider }: { provider: MapProvider }) {
  const docsRef = useRef(new Map<Dataset, BuildingsDoc>());
  const [dataset, setDataset] = useState<Dataset>('downtown');
  const [doc, setDoc] = useState<BuildingsDoc | null>(null);
  const [area, setArea] = useState(0);
  const [loading, setLoading] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [timing, setTiming] = useState<{ load: number; decode: number } | null>(null);
  const [tap, setTap] = useState<Tap | null>(null);
  const [box, setBox] = useState<GeoBox>(() =>
    approximateBox(INIT_CAMERA.position, INIT_CAMERA.zoom)
  );
  const highlightedRef = useRef<{ state: PolygonState; fill: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setTap(null);
    setLoadError(null);
    highlightedRef.current = null;
    const cached = docsRef.current.get(dataset);
    if (cached) {
      setDoc(cached);
      return;
    }
    setDoc(null);
    setTiming(null);
    setLoading('Loading data…');
    const start = performance.now();
    let decodeStart = start;
    loadDataset(dataset, () => {
      if (cancelled) return;
      decodeStart = performance.now();
      setLoading('Reading the polygons…');
    })
      .then((loaded) => {
        if (cancelled) return;
        setTiming({ load: decodeStart - start, decode: performance.now() - decodeStart });
        docsRef.current.set(dataset, loaded);
        setDoc(loaded);
        setLoading(null);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoading(null);
        setLoadError(String(error));
      });
    return () => {
      cancelled = true;
    };
  }, [dataset]);

  // Moves the highlight to `state` (or clears it) and records the tap.
  const onTap = (state: PolygonState | null, building: Building | null, point: GeoPoint | null) => {
    const previous = highlightedRef.current;
    if (previous) previous.state.fillColor = previous.fill;
    highlightedRef.current = state ? { state, fill: state.fillColor } : null;
    if (state) state.fillColor = TAPPED;
    setTap({ building, point });
  };
  const onTapRef = useRef(onTap);
  onTapRef.current = onTap;
  const onMapClick = useCallback((point: GeoPoint) => onTapRef.current(null, null, point), []);

  // Biggest outlines first: zoomed out, the large buildings and parcels are drawn.
  const order = useMemo(() => {
    if (!doc) return null;
    const size = doc.buildings.map(({ bounds: [w, s, e, n] }) => (e - w) * (n - s));
    const indices = doc.buildings.map((_, i) => i);
    indices.sort((a, b) => size[b] - size[a] || a - b);
    return indices;
  }, [doc]);

  // Every polygon of the dataset and area, and how many vertices they have.
  const totals = useMemo(() => {
    if (!doc) return null;
    let polygons = 0;
    let vertices = 0;
    for (const building of doc.buildings) {
      if (building.l > area) continue;
      polygons++;
      for (const ring of building.rings) vertices += ring.length / 2;
    }
    return { polygons, vertices };
  }, [doc, area]);

  const selection = useMemo(() => {
    if (!doc || !order) return null;
    return pickInOrder(
      order,
      (i) => {
        const building = doc.buildings[i];
        if (building.l > area) return false;
        const [minLng, minLat, maxLng, maxLat] = building.bounds;
        return boxIntersects(box, minLng, minLat, maxLng, maxLat);
      },
      MAX_POLYGONS
    );
  }, [doc, order, area, box]);

  const statesRef = useRef<{ doc: BuildingsDoc | null; byIndex: Map<number, PolygonState> }>({
    doc: null,
    byIndex: new Map(),
  });
  const states = useMemo(() => {
    if (!doc || !selection) return [];
    const previous = statesRef.current.doc === doc ? statesRef.current.byIndex : new Map();
    const { states: list, byIndex } = reuseStates(previous, selection.picked, (i) => {
      const building = doc.buildings[i];
      const [outer, ...holes] = building.rings;
      return createPolygonState({
        id: building.id,
        points: toPoints(outer),
        holes: holes.map(toPoints),
        strokeColor: dataset === 'parcels' ? 'rgba(71, 85, 105, 0.7)' : 'rgba(68, 64, 60, 0.8)',
        strokeWidth: 1,
        fillColor: fillFor(dataset, building),
        extra: building.id,
        onClick: (event) => onTapRef.current(event.state, building, event.clicked),
      });
    });
    statesRef.current = { doc, byIndex };
    return list;
    // `dataset` changes only together with `doc`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, selection]);

  const handleCameraMoveEnd = useCallback((camera: MapCameraPosition) => {
    setBox((current) => cameraBox(camera) ?? current);
  }, []);

  const capped = selection != null && selection.matched > selection.picked.length;

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="boston-buildings"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBright }}
        onMapClick={onMapClick}
        onCameraMoveEnd={handleCameraMoveEnd}
      >
        {states.map((state) => (
          <Polygon key={state.id} state={state} />
        ))}
        {tap?.building && tap.point ? (
          <InfoBubble position={tap.point} contentPadding={8}>
            <PolygonInfo building={tap.building} />
          </InfoBubble>
        ) : null}
      </MapViewContainer>
      {capped ? (
        <MapNotice
          text={`Drawing ${formatCount(selection.picked.length)} of ${formatCount(selection.matched)} polygons in view, biggest first. Zoom in to see them all.`}
        />
      ) : null}
      {loading ? <LoadingOverlay text={loading} /> : null}
      <View style={styles.controlPanel}>
        <Text style={styles.title}>Boston buildings</Text>
        <ButtonRow
          items={DATASETS.map((d) => ({ key: d.key, label: d.label }))}
          selected={dataset}
          onSelect={(key) => setDataset(key as Dataset)}
        />
        {dataset === 'downtown' ? (
          <ButtonRow
            items={AREAS.map((a) => ({ key: String(a.level), label: a.label }))}
            selected={String(area)}
            onSelect={(key) => setArea(Number(key))}
          />
        ) : null}
        {loadError ? <Text style={styles.note}>{loadError}</Text> : null}
        {dataset === 'parcels' ? <LandUseLegend /> : null}
        <Text style={styles.note}>
          {totals
            ? `${formatCount(totals.polygons)} polygons, ${formatCount(totals.vertices)} vertices`
            : '…'}
          {timing
            ? `\nload ${timing.load.toFixed(0)} ms, decode ${timing.decode.toFixed(0)} ms`
            : ''}
        </Text>
        {tap ? (
          <Text style={styles.note} numberOfLines={1}>
            {tap.building?.use
              ? `Parcel · ${LAND_USE_STYLES[tap.building.use].label} · ${formatArea(areaSquareMetres(tap.building))}`
              : tap.building
                ? `${tap.building.n ?? 'Building'} · ${
                    tap.building.h == null ? 'height unknown' : `${tap.building.h} m`
                  } · ${formatArea(areaSquareMetres(tap.building))}`
                : 'No building here'}
          </Text>
        ) : null}
        <Text style={styles.attribution}>{doc ? `${doc.attribution} (${doc.license})` : ''}</Text>
      </View>
    </View>
  );
}

function ButtonRow({
  items,
  selected,
  onSelect,
}: {
  items: { key: string; label: string }[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  return (
    <View style={styles.buttonRow}>
      {items.map((item) => {
        const active = item.key === selected;
        return (
          <TouchableOpacity
            key={item.key}
            style={[styles.button, active ? styles.buttonActive : null]}
            onPress={() => onSelect(item.key)}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
          >
            <Text style={[styles.buttonText, active ? styles.buttonTextActive : null]} numberOfLines={1}>
              {item.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function LandUseLegend() {
  return (
    <View style={styles.legend}>
      {Object.entries(LAND_USE_STYLES).map(([key, style]) => (
        <View key={key} style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: style.fill }]} />
          <Text style={styles.legendLabel} numberOfLines={1}>
            {style.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** What a tapped polygon carries, shown in an InfoBubble at the tap. */
function PolygonInfo({ building }: { building: Building }) {
  const rows: [string, string][] = [];
  if (building.use) {
    rows.push(['Land use', LAND_USE_STYLES[building.use].label]);
  } else {
    if (building.n) rows.push(['Name', building.n]);
    rows.push(['Height', building.h == null ? 'unknown' : `${building.h} m`]);
  }
  rows.push(['Area', formatArea(areaSquareMetres(building))]);
  const vertices = building.rings.reduce((n, r) => n + r.length / 2, 0);
  rows.push([
    'Vertices',
    String(vertices) + (building.rings.length > 1 ? ` (holes ${building.rings.length - 1})` : ''),
  ]);
  return (
    <View>
      {rows.map(([key, value]) => (
        <View key={key} style={styles.infoRow}>
          <Text style={styles.infoKey}>{key}</Text>
          <Text style={styles.infoValue}>{value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  controlPanel: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 20,
    maxWidth: 380,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  title: {
    marginBottom: 8,
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 6,
    backgroundColor: '#e2e8f0',
  },
  buttonActive: {
    backgroundColor: '#2563eb',
  },
  buttonText: {
    color: '#0f172a',
    fontSize: 12,
    ...semibold,
  },
  buttonTextActive: {
    color: '#FFFFFF',
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 6,
  },
  legendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 1,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 2,
    borderWidth: 1,
    borderColor: 'rgba(71, 85, 105, 0.5)',
  },
  legendLabel: {
    flexShrink: 1,
    color: '#111827',
    fontSize: 10,
  },
  note: {
    marginTop: 2,
    color: '#475569',
    fontSize: 12,
  },
  attribution: {
    marginTop: 4,
    color: '#64748b',
    fontSize: 10,
  },
  infoRow: {
    flexDirection: 'row',
  },
  infoKey: {
    minWidth: 64,
    paddingRight: 10,
    color: '#475569',
    fontSize: 12,
    ...semibold,
  },
  infoValue: {
    color: '#0f172a',
    fontSize: 12,
  },
});
