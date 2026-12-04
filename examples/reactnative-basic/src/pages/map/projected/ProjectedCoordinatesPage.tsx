import React, { useCallback, useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  ColorDefaultIcon,
  GeoPoint,
  MapCameraPosition,
  MarkerAnimation,
  Spherical,
  createMarkerState,
  type MapCoordinateSystem,
  type MapViewHolder,
  type MarkerState,
} from '@mapconductor/js-sdk-core';
import { Marker } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import { MapViewContainer } from '../../MapViewContainer';
import type { CommonMapViewState, MapProvider } from '../../../providers/types';

/**
 * web の `examples/basic/src/pages/map/projected/ProjectedCoordinatesPage.tsx`、
 * android / ios の ProjectedCoordinatesPage と同じ内容。カメラも揃えてあるので
 * 並べて数値を突き合わせられる。
 *
 * RN のホルダー（ReactNativeMapViewHolder）は投影をネイティブに問い合わせず、
 * 既定の EPSG:3857（WebMercator）で計算する。座標系の表示もそれを反映する。
 */
const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 35.681236, longitude: 139.767125, altitude: 0 }),
  zoom: 12,
  bearing: 0,
  tilt: 0,
});

const UNAVAILABLE = 'Unavailable';

type Holder = MapViewHolder<unknown, unknown>;

let dropCount = 0;

/**
 * タップした地点（赤）と、その投影座標を緯度経度へ戻した地点（青・小）に落とすマーカー。
 * 投影と逆投影が合っていれば、青は赤のピン先に重なる。タップのたびに新しい id に
 * するので Drop がそのつど再生される。青は zIndex 1 で赤より手前に描く。
 */
function dropMarkers(tapped: GeoPoint, holder: Holder | null): MarkerState[] {
  dropCount += 1;
  const markers = [
    createMarkerState({
      id: `projected-tapped-${dropCount}`,
      position: tapped,
      icon: new ColorDefaultIcon({ fillColor: '#e53935', label: 'T' }),
      animation: MarkerAnimation.Drop,
    }),
  ];
  const projected = holder?.toProjectedPoint(tapped) ?? null;
  const back = projected && holder ? holder.fromProjectedPoint(projected) : null;
  if (back) {
    markers.push(
      createMarkerState({
        id: `projected-back-${dropCount}`,
        position: back,
        icon: new ColorDefaultIcon({ fillColor: '#1e88e5', label: 'P', iconSize: 28 }),
        animation: MarkerAnimation.Drop,
        zIndex: 1,
      })
    );
  }
  return markers;
}

function formatSystem(system: MapCoordinateSystem): string {
  return `${system.code ?? '(engine-defined)'} (${system.unit})`;
}

function formatPoint(point: GeoPoint | null): string {
  return point ? point.toUrlValue(6) : UNAVAILABLE;
}

/**
 * 1 地点ぶん: 緯度経度、投影座標（地図エンジンの座標系での x / y。画面座標ではない）、
 * その x / y を緯度経度へ戻した値と元の地点とのずれ。
 */
function ProjectionLines({
  label,
  point,
  holder,
}: {
  label: string;
  point: GeoPoint | null;
  holder: Holder | null;
}) {
  const projected = point && holder ? holder.toProjectedPoint(point) : null;
  const back = projected && holder ? holder.fromProjectedPoint(projected) : null;
  const error = point && back ? Spherical.computeDistanceBetween(point, back) : null;
  return (
    <>
      <Text style={styles.line} selectable>
        {label}: {formatPoint(point)}
      </Text>
      <Text style={styles.line} selectable>
        {'  '}Projected:{' '}
        {projected ? `x=${projected.x.toFixed(2)}, y=${projected.y.toFixed(2)}` : UNAVAILABLE}
      </Text>
      <Text style={styles.line} selectable>
        {'  '}Back: {formatPoint(back)}
        {error !== null ? ` (error ${error.toFixed(3)} m)` : ''}
      </Text>
    </>
  );
}

export function ProjectedCoordinatesPage({ provider }: { provider: MapProvider }) {
  const [mapState, setMapState] = useState<CommonMapViewState | null>(null);
  const [center, setCenter] = useState<GeoPoint | null>(null);
  const [tapped, setTapped] = useState<GeoPoint | null>(null);
  // ホルダは地図が出来てから付く。描画のたびに読むと付いた後に描き直しが起きず
  // 取り残されるので、地図の通知で取り直して state に持つ。
  const [holder, setHolder] = useState<Holder | null>(null);
  const [markers, setMarkers] = useState<MarkerState[]>([]);

  // プロバイダを切り替えるとビューが作り直されるので、前のビューの値を捨てる。
  useEffect(() => {
    setHolder(null);
    setCenter(null);
    setTapped(null);
    setMarkers([]);
  }, [provider]);

  // 開いた直後にカメライベントを送らないエンジンがあるので、ホルダが付くまで
  // state から初期値を取り直す。
  useEffect(() => {
    if (!mapState || holder) return;
    const timer = setInterval(() => {
      const attached = mapState.getMapViewHolder();
      if (!attached) return;
      setHolder(attached);
      setCenter((current) => current ?? mapState.cameraPosition.position);
    }, 300);
    return () => clearInterval(timer);
  }, [mapState, holder]);

  const refresh = useCallback(
    (camera: MapCameraPosition) => {
      setHolder(mapState?.getMapViewHolder() ?? null);
      setCenter(camera.position);
    },
    [mapState]
  );

  const handleMapClick = useCallback(
    (point: GeoPoint) => {
      const current = mapState?.getMapViewHolder() ?? null;
      setHolder(current);
      setTapped(point);
      setMarkers(dropMarkers(point, current));
    },
    [mapState]
  );

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="map-projected"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBright }}
        onStateReady={setMapState}
        onCameraMove={refresh}
        onCameraMoveEnd={refresh}
        onMapClick={handleMapClick}
      >
        {markers.map((marker) => (
          <Marker key={marker.id} state={marker} />
        ))}
      </MapViewContainer>

      <View style={styles.controlPanel}>
        <Text style={styles.controlPanelTitle}>Projected Coordinates</Text>
        <ScrollView style={styles.lines}>
          <Text style={styles.note}>Tap the map to project the tapped point.</Text>
          <Text style={styles.note}>
            Markers: red T = tapped, blue P = back from the projected point.
          </Text>
          <Text style={styles.line}>
            Coordinate system: {holder ? formatSystem(holder.coordinateSystem) : UNAVAILABLE}
          </Text>
          <ProjectionLines label="Center" point={center} holder={holder} />
          <ProjectionLines label="Tapped" point={tapped} holder={holder} />
        </ScrollView>
      </View>
    </View>
  );
}

const MONOSPACE = Platform.select({ ios: 'Courier', default: 'monospace' });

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
    maxWidth: 420,
    maxHeight: 300,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  controlPanelTitle: {
    marginBottom: 8,
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },
  lines: {
    flexGrow: 0,
  },
  note: {
    marginBottom: 4,
    color: '#475569',
    fontSize: 13,
    lineHeight: 18,
  },
  line: {
    color: '#111827',
    fontSize: 12,
    lineHeight: 17,
    fontFamily: MONOSPACE,
  },
});
