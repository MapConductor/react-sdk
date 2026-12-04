import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  createPolygonState,
  type PolygonState,
} from '@mapconductor/js-sdk-core';
import { Polygon } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import type { MapProvider } from '../../../providers/types';
import { MapViewContainer } from '../../MapViewContainer';
import { semibold } from 'src/pages/textStyles';

const COLUMNS = 10;
const SPACING = 0.004;
const ORIGIN = { latitude: 35.6895, longitude: 139.6917 };
const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: ORIGIN.latitude - 0.006, longitude: ORIGIN.longitude + 0.018 }),
  zoom: 14,
});
const PALETTE = [
  'rgba(66, 133, 244, 0.4)',
  'rgba(234, 67, 53, 0.4)',
  'rgba(251, 188, 5, 0.4)',
  'rgba(52, 168, 83, 0.4)',
];
const TAPPED = 'rgba(156, 39, 176, 0.8)';

function hexagon(center: { latitude: number; longitude: number }, radius: number): GeoPoint[] {
  return Array.from({ length: 7 }, (_, i) => {
    const angle = (Math.PI / 3) * i;
    return GeoPoint.from({
      latitude: center.latitude + radius * Math.sin(angle),
      longitude: center.longitude + radius * Math.cos(angle),
    });
  });
}

function buildRow(row: number, paletteIndex: number): PolygonState[] {
  return Array.from({ length: COLUMNS }, (_, column) => {
    const center = {
      latitude: ORIGIN.latitude - row * SPACING,
      longitude: ORIGIN.longitude + column * SPACING + (row % 2 === 1 ? SPACING / 2 : 0),
    };
    return createPolygonState({
      id: `hex-${row}-${column}`,
      points: hexagon(center, SPACING * 0.45),
      strokeColor: '#444444',
      strokeWidth: 1,
      fillColor: PALETTE[(paletteIndex + row + column) % PALETTE.length],
      onClick: (event) => {
        event.state.fillColor = TAPPED;
      },
    });
  });
}

function buildStates(rows: number, paletteIndex: number): PolygonState[] {
  return Array.from({ length: rows }, (_, row) => buildRow(row, paletteIndex)).flat();
}

/**
 * A grid of hexagons. The native and web samples register it with one
 * Polygons(states); React Native has no <Polygons>, so each hexagon is a
 * <Polygon state> keyed by its id. A new state with the same id (Recolor)
 * replaces the old one in place.
 */
export function PolygonsPage({ provider }: { provider: MapProvider }) {
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [states, setStates] = useState(() => buildStates(3, 0));
  const rows = states.length / COLUMNS;

  const addRow = () => setStates((prev) => [...prev, ...buildRow(rows, paletteIndex)]);
  const removeRow = () => setStates((prev) => prev.slice(0, Math.max(0, prev.length - COLUMNS)));
  // New state objects with the same ids: the map must update them in place, not add.
  const recolor = () => {
    const next = (paletteIndex + 1) % PALETTE.length;
    setPaletteIndex(next);
    setStates(buildStates(rows, next));
  };

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="polygons"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBright }}
      >
        {states.map((state) => (
          <Polygon key={state.id} state={state} />
        ))}
      </MapViewContainer>
      <View style={styles.buttonRow}>
        <ActionButton label="−" onPress={removeRow} />
        <ActionButton label="+" onPress={addRow} />
        <ActionButton label="Recolor" onPress={recolor} />
      </View>
      <View style={styles.controlPanel}>
        <Text style={styles.title}>Polygons ({states.length})</Text>
        <Text style={styles.note}>
          A grid of hexagons, one {'<Polygon state>'} each (React Native has no{' '}
          {'<Polygons>'}). + / − add or remove a row, Recolor replaces every state with a new
          fill, and tapping a hexagon changes its own fill in place.
        </Text>
      </View>
    </View>
  );
}

function ActionButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={onPress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </TouchableOpacity>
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
  buttonRow: {
    position: 'absolute',
    top: 16,
    left: 16,
    flexDirection: 'row',
    gap: 8,
  },
  button: {
    minWidth: 44,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#2563eb',
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    ...semibold,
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
