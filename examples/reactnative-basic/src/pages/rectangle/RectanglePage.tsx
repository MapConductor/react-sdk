import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import {
  ColorDefaultIcon,
  GeoPoint,
  MapCameraPosition,
  createGeoRectBounds,
  createMarkerState,
  createRectangleState,
  type MarkerState,
  type RectangleState,
} from '@mapconductor/js-sdk-core';
import { Marker, Rectangle, Rectangles } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import type { MapProvider } from '../../providers/types';
import { MapViewContainer } from '../MapViewContainer';

const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 35.6812, longitude: 139.7671 }),
  zoom: 14,
});

const SW = GeoPoint.from({ latitude: 35.6745, longitude: 139.758 });
const NE = GeoPoint.from({ latitude: 35.6855, longitude: 139.772 });

const GRID_SIZE = 10;
const STEP = 0.0012;
const CELL_OFF = 'rgba(37, 99, 235, 0.2)';
const CELL_ON = 'rgba(37, 99, 235, 0.8)';

const at = (latitude: number, longitude: number) => GeoPoint.from({ latitude, longitude });

/** The bounds spanned by two corners, whichever way round they are. */
function spanOf(a: GeoPoint, b: GeoPoint) {
  return createGeoRectBounds({
    southWest: at(Math.min(a.latitude, b.latitude), Math.min(a.longitude, b.longitude)),
    northEast: at(Math.max(a.latitude, b.latitude), Math.max(a.longitude, b.longitude)),
  });
}

/**
 * Rectangles around Tokyo Station, as on web and in the native samples.
 *
 * The orange rectangle follows its two corner markers: dragging one assigns
 * new bounds to the same RectangleState, which reshapes it in place. The grid
 * to the east is one <Rectangles> of 100 cells; tapping a cell toggles its
 * fill.
 */
export function RectanglePage({ provider }: { provider: MapProvider }) {
  const [message, setMessage] = useState('drag SW/NE, or tap a cell of the grid');

  const area = useMemo(
    () =>
      createRectangleState({
        bounds: spanOf(SW, NE),
        id: 'area',
        strokeColor: '#ea580c',
        strokeWidth: 3,
        fillColor: 'rgba(234, 88, 12, 0.2)',
        onClick: (event) =>
          setMessage(
            `area tapped at ${event.clicked.latitude.toFixed(4)}, ${event.clicked.longitude.toFixed(4)}`
          ),
      }),
    []
  );

  const [swMarker, neMarker] = useMemo(() => {
    const corners: MarkerState[] = [];
    const cornerMoved = (dragged: MarkerState) => {
      const other = corners.find((marker) => marker !== dragged);
      if (!other) return;
      area.bounds = spanOf(dragged.position, other.position);
    };
    const corner = (id: string, label: string, color: string, position: GeoPoint) =>
      createMarkerState({
        id,
        position,
        icon: new ColorDefaultIcon({ fillColor: color, label, labelTextColor: '#ffffff' }),
        draggable: true,
        clickable: false,
        onDrag: cornerMoved,
        onDragEnd: cornerMoved,
      });
    corners.push(corner('rect-sw', 'SW', '#1d4ed8', SW), corner('rect-ne', 'NE', '#b91c1c', NE));
    return corners;
  }, [area]);

  const grid = useMemo<RectangleState[]>(
    () =>
      Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => {
        const row = Math.floor(i / GRID_SIZE);
        const col = i % GRID_SIZE;
        const south = 35.67 + row * STEP;
        const west = 139.776 + col * STEP;
        return createRectangleState({
          bounds: createGeoRectBounds({
            southWest: at(south, west),
            northEast: at(south + STEP * 0.9, west + STEP * 0.9),
          }),
          id: `cell-${row}-${col}`,
          strokeColor: '#1e3a8a',
          strokeWidth: 1,
          fillColor: CELL_OFF,
          onClick: (event) => {
            const cell = event.state;
            cell.fillColor = cell.fillColor === CELL_ON ? CELL_OFF : CELL_ON;
            setMessage(`cell ${cell.id} ${cell.fillColor === CELL_ON ? 'on' : 'off'}`);
          },
        });
      }),
    []
  );

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="rectangle"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBright }}
      >
        <Rectangles states={grid} />
        <Rectangle state={area} />
        <Marker state={swMarker} />
        <Marker state={neMarker} />
      </MapViewContainer>
      <View style={styles.controlPanel}>
        <Text style={styles.title}>Rectangle</Text>
        <Text style={styles.note} testID="rectangleMessage">
          {message}
        </Text>
      </View>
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
  note: {
    color: '#475569',
    fontSize: 13,
  },
});
