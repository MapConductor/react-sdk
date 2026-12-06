import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  createGeoRectBounds,
  createMarkerState,
  createPolygonState,
  type GeoPointInterface,
  type MarkerState,
} from '@mapconductor/js-sdk-core';
import { Marker, Polygon } from '@mapconductor/js-sdk-react/native';

import { MapViewContainer } from '../../MapViewContainer';
import { useMapStateRef } from '../../../providers/useMapStateRef';
import type { MapProvider } from '../../../providers/types';

/**
 * The same page as Android's FitBoundsMapPage and iOS's FitBoundsMapPage: drag
 * the marker to draw a range, and dropping it fits the map to that range.
 */
const INITIAL_POSITION = GeoPoint.from({ latitude: 35.68, longitude: 139.76, altitude: 0 });

const INIT_CAMERA = MapCameraPosition.from({
  position: INITIAL_POSITION,
  zoom: 10,
  bearing: 0,
  tilt: 0,
});

/** How long the range stays on the map after the drop, as on Android and iOS. */
const RANGE_HIDE_DELAY_MS = 1500;

const RANGE_STROKE = '#ff0000';
const RANGE_FILL = 'rgba(255, 0, 0, 0.3)';

function rectangle(a: GeoPointInterface, b: GeoPointInterface) {
  const minLat = Math.min(a.latitude, b.latitude);
  const maxLat = Math.max(a.latitude, b.latitude);
  const minLng = Math.min(a.longitude, b.longitude);
  const maxLng = Math.max(a.longitude, b.longitude);
  return [
    GeoPoint.from({ latitude: minLat, longitude: minLng }),
    GeoPoint.from({ latitude: minLat, longitude: maxLng }),
    GeoPoint.from({ latitude: maxLat, longitude: maxLng }),
    GeoPoint.from({ latitude: maxLat, longitude: minLng }),
  ];
}

function bounds(a: GeoPointInterface, b: GeoPointInterface) {
  return createGeoRectBounds({
    southWest: GeoPoint.from({
      latitude: Math.min(a.latitude, b.latitude),
      longitude: Math.min(a.longitude, b.longitude),
    }),
    northEast: GeoPoint.from({
      latitude: Math.max(a.latitude, b.latitude),
      longitude: Math.max(a.longitude, b.longitude),
    }),
  });
}

export function FitBoundsPage({ provider }: { provider: MapProvider }) {
  const { stateRef, onStateReady } = useMapStateRef();
  const dragStart = useRef<GeoPointInterface | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Kept on the map and hidden (no stroke, no fill) between drags, as on iOS, so
  // that a drag only changes it in place.
  const [rangePolygon] = useState(() =>
    createPolygonState({
      id: 'fitbounds_polygon',
      points: rectangle(INITIAL_POSITION, INITIAL_POSITION),
      strokeColor: 'transparent',
      strokeWidth: 0,
      fillColor: 'transparent',
      geodesic: false,
    })
  );

  const showRange = (from: GeoPointInterface, to: GeoPointInterface) => {
    rangePolygon.points = rectangle(from, to);
    rangePolygon.strokeColor = RANGE_STROKE;
    rangePolygon.strokeWidth = 2;
    rangePolygon.fillColor = RANGE_FILL;
  };

  const hideRange = () => {
    rangePolygon.strokeColor = 'transparent';
    rangePolygon.strokeWidth = 0;
    rangePolygon.fillColor = 'transparent';
  };

  const [marker] = useState(() =>
    createMarkerState({
      id: 'fitbounds_marker',
      position: INITIAL_POSITION,
      draggable: true,
      onDragStart: (state: MarkerState) => {
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = null;
        dragStart.current = state.position;
      },
      onDrag: (state: MarkerState) => {
        const start = dragStart.current;
        if (start) showRange(start, state.position);
      },
      onDragEnd: (state: MarkerState) => {
        const start = dragStart.current;
        if (!start) return;
        dragStart.current = null;
        stateRef.current?.fitBounds(bounds(start, state.position), 0);
        hideTimer.current = setTimeout(() => {
          hideTimer.current = null;
          hideRange();
        }, RANGE_HIDE_DELAY_MS);
      },
    })
  );

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    []
  );

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="fit-bounds"
        style={styles.map}
        onStateReady={onStateReady}
      >
        <Marker state={marker} />
        <Polygon state={rangePolygon} />
      </MapViewContainer>

      <View style={styles.controlPanel}>
        <Text style={styles.title}>Fit Bounds</Text>
        <Text style={styles.note}>
          マーカーをドラッグして範囲を指定し、ドロップすると fitBounds で地図が移動します。
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mapContainer: { flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' },
  map: { flex: 1 },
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
  title: { marginBottom: 8, color: '#111827', fontSize: 16, fontWeight: '700' },
  note: { color: '#475569', fontSize: 13, lineHeight: 18 },
});
