import React, { useCallback, useState } from 'react';
import { Platform, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';

import {
  createGeoPoint,
  createGeoRectBounds,
  createMapCameraPosition,
  createPolygonState,
  type CameraRestriction,
  type MapCameraPosition,
} from '@mapconductor/js-sdk-core';
import { Polygon } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import { MapViewContainer } from '../../MapViewContainer';
import { useMapStateRef } from '../../../providers/useMapStateRef';
import type { MapProvider } from '../../../providers/types';
import { semibold } from 'src/pages/textStyles';

/**
 * web の CameraRestrictionPage / android の CameraRestrictionMapPage /
 * ios の CameraRestrictionPage と同一仕様: 許可矩形（東京駅周辺）を赤いポリゴンで
 * 可視化し、ボタンで「許可されない場所」への移動を要求する。ネイティブに制限 API を
 * 持つプロバイダは移動自体を拒否し、クランプ方式のプロバイダは動いた後で引き戻される。
 * どちらでも最終的に読み出しが制限内に収まっていれば正しい。
 */
const SOUTH = 35.63;
const WEST = 139.7;
const NORTH = 35.75;
const EAST = 139.85;
const MIN_ZOOM = 12;
const MAX_ZOOM = 16;

const START = { latitude: 35.681236, longitude: 139.767125 };
const INIT_CAMERA = createMapCameraPosition({
  position: createGeoPoint(START),
  zoom: 14,
});

const RESTRICTION: CameraRestriction = {
  bounds: createGeoRectBounds({
    southWest: createGeoPoint({ latitude: SOUTH, longitude: WEST }),
    northEast: createGeoPoint({ latitude: NORTH, longitude: EAST }),
  }),
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
};

const BOUNDS_POLYGON = createPolygonState({
  id: 'camera-restriction-bounds',
  points: [
    createGeoPoint({ latitude: SOUTH, longitude: WEST }),
    createGeoPoint({ latitude: SOUTH, longitude: EAST }),
    createGeoPoint({ latitude: NORTH, longitude: EAST }),
    createGeoPoint({ latitude: NORTH, longitude: WEST }),
  ],
  strokeColor: '#ff0000',
  strokeWidth: 3,
  fillColor: 'rgba(255, 0, 0, 0.1)',
  geodesic: false,
});

const LIMITS_TEXT =
  `limits lat ${SOUTH.toFixed(2)}..${NORTH.toFixed(2)} ` +
  `lng ${WEST.toFixed(2)}..${EAST.toFixed(2)} zoom ${MIN_ZOOM}..${MAX_ZOOM}`;

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={styles.actionButton}
      activeOpacity={0.75}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={styles.actionButtonText} numberOfLines={1}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}

export function CameraRestrictionPage({ provider }: { provider: MapProvider }) {
  const [enabled, setEnabled] = useState(true);
  const [cameraText, setCameraText] = useState('?');
  const { stateRef, onStateReady } = useMapStateRef();

  const onCamera = useCallback((camera: MapCameraPosition) => {
    const { latitude, longitude } = camera.position;
    setCameraText(`${latitude.toFixed(5)},${longitude.toFixed(5)},${camera.zoom.toFixed(2)}`);
  }, []);

  const moveCamera = useCallback(
    (latitude: number, longitude: number, zoom: number) => {
      stateRef.current?.moveCameraTo(
        createMapCameraPosition({
          position: createGeoPoint({ latitude, longitude }),
          zoom,
        })
      );
    },
    [stateRef]
  );

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="camera-restriction"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBright }}
        cameraRestriction={enabled ? RESTRICTION : null}
        onStateReady={onStateReady}
        onCameraMove={onCamera}
        onCameraMoveEnd={onCamera}
      >
        <Polygon state={BOUNDS_POLYGON} />
      </MapViewContainer>

      <View style={styles.controlPanel}>
        <Text style={styles.controlPanelTitle}>Camera Restriction</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>restriction</Text>
          <Switch
            value={enabled}
            onValueChange={setEnabled}
            accessibilityLabel="restrictionToggle"
          />
        </View>
        <View style={styles.buttonGrid}>
          {/* 矩形の北東よりさらに外側へ。 */}
          <ActionButton
            label="Move outside"
            onPress={() => moveCamera(36.2, 140.4, stateRef.current?.cameraPosition.zoom ?? 14)}
          />
          <ActionButton
            label="Zoom > max"
            onPress={() => moveCamera(START.latitude, START.longitude, 20)}
          />
          <ActionButton
            label="Zoom < min"
            onPress={() => moveCamera(START.latitude, START.longitude, 8)}
          />
          <ActionButton
            label="Reset"
            onPress={() => moveCamera(START.latitude, START.longitude, 14)}
          />
        </View>
        <Text style={styles.readout} accessibilityLabel="cameraReadout" selectable>
          {cameraText}
        </Text>
        <Text style={styles.limits}>{LIMITS_TEXT}</Text>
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
    maxWidth: 360,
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  rowLabel: {
    color: '#1f2937',
    fontSize: 14,
    ...semibold,
  },
  buttonGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  actionButton: {
    width: '48%',
    minHeight: 32,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 4,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  actionButtonText: {
    color: '#1f2937',
    fontSize: 14,
  },
  readout: {
    color: '#111827',
    fontSize: 12,
    fontFamily: MONOSPACE,
  },
  limits: {
    marginTop: 2,
    color: '#6b7280',
    fontSize: 12,
  },
});
