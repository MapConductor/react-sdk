import React, { useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import {
  ColorDefaultIcon,
  createGeoPoint,
  createMapCameraPosition,
  createMarkerState,
  type MarkerLabelPosition,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, Markers } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import { MapViewContainer } from '../../MapViewContainer';
import type { MapProvider } from '../../../providers/types';

/**
 * web / android / ios の MarkerLabelPositionPage と同じ配置。
 * 信州大学（松本キャンパス）周辺に 3 × 3 で並べ、それぞれ違う labelPosition を付ける。
 */
const CENTER = { latitude: 36.2526, longitude: 137.9828 };
const INIT_CAMERA = createMapCameraPosition({
  position: createGeoPoint(CENTER),
  zoom: 15,
});
const STEP = { latitude: 0.004, longitude: 0.007 };

const POSITIONS: MarkerLabelPosition[][] = [
  ['left top', 'center top', 'right top'],
  ['left center', 'center center', 'right center'],
  ['left bottom', 'center bottom', 'right bottom'],
];

export function MarkerLabelPositionPage({ provider }: { provider: MapProvider }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const markers = useMemo(
    () =>
      POSITIONS.flatMap((row, rowIndex) =>
        row.map((labelPosition, columnIndex) =>
          createMarkerState({
            id: labelPosition,
            position: createGeoPoint({
              latitude: CENTER.latitude + (1 - rowIndex) * STEP.latitude,
              longitude: CENTER.longitude + (columnIndex - 1) * STEP.longitude,
            }),
            icon: new ColorDefaultIcon({
              label: labelPosition === 'center center' ? '信' : '信州大学',
              labelPosition,
              debug: true,
            }),
            extra: labelPosition,
            clickable: true,
            onClick: (state) => setSelectedId(state.id),
          })
        )
      ),
    []
  );
  const selected = markers.find((marker) => marker.id === selectedId);

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="marker-label-position"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBrightJa }}
        onMapClick={() => setSelectedId(null)}
      >
        <Markers states={markers} />
        {selected ? (
          <InfoBubble
            key={selected.id}
            marker={selected}
            bubbleColor="#ffffff"
            borderColor="#000000"
          >
            <Text
              style={styles.code}
              accessibilityLabel={`InfoBubble ${selected.extra as string}`}
            >
              labelPosition: "{selected.extra as string}"
            </Text>
          </InfoBubble>
        ) : null}
      </MapViewContainer>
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
  code: {
    color: '#111827',
    fontSize: 13,
    fontFamily: MONOSPACE,
  },
});
