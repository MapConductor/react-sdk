import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  WGS84Geodesic,
  createPolylineState,
  type PolylineState,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, Polyline } from '@mapconductor/js-sdk-react/native';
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
import {
  ROAD_CLASSES,
  ROADS_ATTRIBUTION,
  ROADS_LICENSE,
  loadRoads,
  type Road,
  type RoadClass,
} from './bostonRoadsData';
import { semibold } from 'src/pages/textStyles';

/**
 * The roads of Boston (about 55,000 polylines) on top of the real map:
 * Overture `transportation/segment`, cut at the city boundary.
 *
 * Bigger roads are drawn wider and on top. Tapping a road opens an InfoBubble
 * where it was tapped; tapping elsewhere closes it.
 *
 * Unlike the native and web samples this page does not hand every road to
 * the map: React Native has no <Polylines> and no PolylineTilingOptions, so
 * it draws the roads in view, bigger classes first, up to MAX_POLYLINES (see
 * bulk/viewport.ts).
 */
const MAX_POLYLINES = 2000;

/** How a road class is drawn: colour, width, zIndex (bigger roads on top). */
export const ROAD_STYLES: Record<RoadClass, { color: string; width: number; zIndex: number; label: string }> = {
  highway: { color: '#E8590C', width: 5, zIndex: 6, label: 'Highway' },
  primary: { color: '#F08C00', width: 4, zIndex: 5, label: 'Primary' },
  secondary: { color: '#FAB005', width: 3.5, zIndex: 4, label: 'Secondary' },
  tertiary: { color: '#FFD43B', width: 3, zIndex: 3, label: 'Tertiary' },
  local: { color: '#868E96', width: 2, zIndex: 2, label: 'Local' },
  service: { color: '#ADB5BD', width: 1.5, zIndex: 1, label: 'Service' },
  path: { color: '#74B816', width: 1, zIndex: 0, label: 'Path' },
};

const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 42.3555, longitude: -71.0605 }),
  zoom: 15,
});

/** What the last tap hit: a road, or nothing (`road` null). */
interface Tap {
  road: Road | null;
  point: GeoPoint | null;
}

function toPoints(path: readonly number[]): GeoPoint[] {
  const points: GeoPoint[] = [];
  for (let i = 0; i < path.length; i += 2) {
    points.push(GeoPoint.from({ longitude: path[i], latitude: path[i + 1] }));
  }
  return points;
}

/** The length of a road in metres: the sum of its segments' geodesic lengths. */
function roadLength(path: readonly number[]): number {
  const points = toPoints(path);
  let metres = 0;
  for (let i = 1; i < points.length; i++) {
    metres += WGS84Geodesic.computeDistanceBetween(points[i - 1], points[i]);
  }
  return metres;
}

function formatLength(metres: number): string {
  return metres >= 1000 ? `${(metres / 1000).toFixed(2)} km` : `${formatCount(metres)} m`;
}

export function BostonRoadsPage({ provider }: { provider: MapProvider }) {
  const [roads, setRoads] = useState<Road[] | null>(null);
  const [loading, setLoading] = useState<string | null>('Loading data…');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [timing, setTiming] = useState<{ load: number; decode: number } | null>(null);
  const [tap, setTap] = useState<Tap | null>(null);
  const [box, setBox] = useState<GeoBox>(() =>
    approximateBox(INIT_CAMERA.position, INIT_CAMERA.zoom)
  );

  useEffect(() => {
    let cancelled = false;
    const start = performance.now();
    let decodeStart = start;
    loadRoads(() => {
      if (cancelled) return;
      decodeStart = performance.now();
      setLoading('Reading the roads…');
    })
      .then((loaded) => {
        if (cancelled) return;
        const end = performance.now();
        setTiming({ load: decodeStart - start, decode: end - decodeStart });
        setRoads(loaded);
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
  }, []);

  const onTapRef = useRef((_road: Road | null, _point: GeoPoint | null) => {});
  onTapRef.current = (road, point) => setTap({ road, point });
  const onMapClick = useCallback((point: GeoPoint) => onTapRef.current(null, point), []);

  // Bigger classes first, then file order: zoomed out, the main roads are drawn.
  const order = useMemo(() => {
    if (!roads) return null;
    const indices = roads.map((_, i) => i);
    const rank = (road: Road) => ROAD_CLASSES.indexOf(road.cls);
    indices.sort((a, b) => rank(roads[a]) - rank(roads[b]) || a - b);
    return indices;
  }, [roads]);

  const selection = useMemo(() => {
    if (!roads || !order) return null;
    return pickInOrder(
      order,
      (i) => {
        const [minLng, minLat, maxLng, maxLat] = roads[i].bounds;
        return boxIntersects(box, minLng, minLat, maxLng, maxLat);
      },
      MAX_POLYLINES
    );
  }, [roads, order, box]);

  const statesRef = useRef(new Map<number, PolylineState>());
  const states = useMemo(() => {
    if (!roads || !selection) return [];
    const { states: list, byIndex } = reuseStates(statesRef.current, selection.picked, (i) => {
      const road = roads[i];
      const style = ROAD_STYLES[road.cls];
      return createPolylineState({
        id: road.id,
        points: toPoints(road.path),
        strokeColor: style.color,
        strokeWidth: style.width,
        zIndex: style.zIndex,
        onClick: (event) => onTapRef.current(road, event.clicked),
      });
    });
    statesRef.current = byIndex;
    return list;
  }, [roads, selection]);

  const counts = useMemo(() => {
    const byClass = Object.fromEntries(ROAD_CLASSES.map((c) => [c, 0])) as Record<RoadClass, number>;
    let vertices = 0;
    for (const road of roads ?? []) {
      byClass[road.cls]++;
      vertices += road.path.length / 2;
    }
    return { byClass, vertices };
  }, [roads]);

  const tapLength = useMemo(() => (tap?.road ? roadLength(tap.road.path) : null), [tap]);

  const handleCameraMoveEnd = useCallback((camera: MapCameraPosition) => {
    setBox((current) => cameraBox(camera) ?? current);
  }, []);

  const capped = selection != null && selection.matched > selection.picked.length;

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="boston-roads"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBright }}
        onMapClick={onMapClick}
        onCameraMoveEnd={handleCameraMoveEnd}
      >
        {states.map((state) => (
          <Polyline key={state.id} state={state} />
        ))}
        {tap?.road && tap.point && tapLength != null ? (
          <InfoBubble position={tap.point} contentPadding={8}>
            <RoadInfo road={tap.road} length={tapLength} />
          </InfoBubble>
        ) : null}
      </MapViewContainer>
      {capped ? (
        <MapNotice
          text={`Drawing ${formatCount(selection.picked.length)} of ${formatCount(selection.matched)} roads in view, bigger roads first. Zoom in to see them all.`}
        />
      ) : null}
      {loading ? <LoadingOverlay text={loading} /> : null}
      <View style={styles.controlPanel}>
        <Text style={styles.title}>Boston roads</Text>
        <RoadLegend counts={counts.byClass} />
        {loadError ? <Text style={styles.note}>{loadError}</Text> : null}
        <Text style={styles.note}>
          {roads
            ? `${formatCount(roads.length)} roads, ${formatCount(counts.vertices)} vertices`
            : '…'}
          {timing
            ? `\nload ${timing.load.toFixed(0)} ms, decode ${timing.decode.toFixed(0)} ms`
            : ''}
        </Text>
        {tap ? (
          <Text style={styles.note} numberOfLines={1}>
            {tap.road
              ? `${ROAD_STYLES[tap.road.cls].label}${tap.road.name ? ` · ${tap.road.name}` : ''}${
                  tapLength != null ? ` · ${formatLength(tapLength)}` : ''
                }`
              : 'No road here'}
          </Text>
        ) : null}
        <Text style={styles.attribution}>{`${ROADS_ATTRIBUTION} (${ROADS_LICENSE})`}</Text>
      </View>
    </View>
  );
}

function RoadLegend({ counts }: { counts: Record<RoadClass, number> }) {
  return (
    <View style={styles.legend}>
      {ROAD_CLASSES.map((cls) => {
        const style = ROAD_STYLES[cls];
        return (
          <View key={cls} style={styles.legendItem}>
            <View
              style={[
                styles.legendSwatch,
                {
                  height: Math.max(1, style.width),
                  borderRadius: style.width / 2,
                  backgroundColor: style.color,
                },
              ]}
            />
            <Text style={styles.legendLabel}>{style.label}</Text>
            {counts[cls] > 0 ? (
              <Text style={styles.legendCount}>{formatCount(counts[cls])}</Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** What a tapped road carries, shown in an InfoBubble where it was tapped. */
function RoadInfo({ road, length }: { road: Road; length: number }) {
  const rows: [string, string][] = [['Class', ROAD_STYLES[road.cls].label]];
  if (road.name) rows.push(['Name', road.name]);
  rows.push(['Length', formatLength(length)]);
  rows.push(['Points', String(road.path.length / 2)]);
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
    marginBottom: 6,
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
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
    gap: 6,
    paddingVertical: 1,
  },
  legendSwatch: {
    width: 18,
  },
  legendLabel: {
    color: '#111827',
    fontSize: 11,
  },
  legendCount: {
    color: '#64748b',
    fontSize: 11,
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
    minWidth: 56,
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
