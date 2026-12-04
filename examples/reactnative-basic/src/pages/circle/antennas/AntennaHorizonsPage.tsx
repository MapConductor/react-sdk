import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  createCircleState,
  type CircleEvent,
  type CircleState,
} from '@mapconductor/js-sdk-core';
import { Circles, InfoBubble } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import type { MapProvider } from '../../../providers/types';
import { MapViewContainer } from '../../MapViewContainer';
import { DrawingOverlay, LoadingOverlay } from '../../bulk/BulkOverlays';
import { formatCount, loadBinaryAsset, nextFrame } from '../../bulk/loadBinaryAsset';
import { decodeAntennas, type AntennaTable } from './antennaData';
import { semibold } from 'src/pages/textStyles';

const ANTENNAS_ASSET = require('../../../../assets/antennas/us-antennas.bin');

const CARRIERS = ['AT&T', 'T-Mobile / Sprint', 'Verizon', 'Others'];
const COLORS = ['37,99,235', '219,39,119', '217,119,6', '100,116,139'];
const STROKE_COLORS = COLORS.map((color) => `rgba(${color},0.35)`);
const FILL_COLORS = COLORS.map((color) => `rgba(${color},0.65)`);
// Drawn for this sample in the carrier's circle colour (not the carriers' logos); the
// web, Android and iOS samples ship the same drawing (PNGs rendered from their SVG).
const CARRIER_ICONS = [
  require('../../../../assets/antennas/carrier-att.png'),
  require('../../../../assets/antennas/carrier-tmobile.png'),
  require('../../../../assets/antennas/carrier-verizon.png'),
  require('../../../../assets/antennas/carrier-others.png'),
];

const US_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 39, longitude: -98 }),
  zoom: 4,
});
const ALASKA_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 64, longitude: -150 }),
  zoom: 5,
});

export function AntennaHorizonsPage({ provider }: { provider: MapProvider }) {
  const [table, setTable] = useState<AntennaTable | null>(null);
  const [allStates, setAllStates] = useState<CircleState[]>([]);
  const [loading, setLoading] = useState<string | null>('Loading OpenCellID data…');
  const [error, setError] = useState('');
  const [carriers, setCarriers] = useState([true, true, true, true]);
  const [alaska, setAlaska] = useState(false);
  const [tap, setTap] = useState<number | null>(null);
  // [added, total] between onAddStart and onAddEnd, as the Android sample keeps it.
  const [adding, setAdding] = useState<[number, number] | null>(null);
  const camera = alaska ? ALASKA_CAMERA : US_CAMERA;

  const onCellClickRef = useRef((_index: number) => {});
  onCellClickRef.current = (index) => setTap(index);
  const onCellClick = useCallback((event: CircleEvent) => {
    const id = event.state.extra;
    if (typeof id === 'string' && id.startsWith('asr-')) onCellClickRef.current(Number(id.slice(4)));
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const bytes = await loadBinaryAsset(ANTENNAS_ASSET);
      if (cancelled) return;
      setLoading('Reading the cells…');
      await nextFrame();
      const decoded = decodeAntennas(bytes);
      if (cancelled) return;
      setLoading('Preparing the cells…');
      await nextFrame();
      // Every cell, as the Android and iOS samples do: one <Circles> takes them
      // all and the bridge sends them in acknowledged batches.
      const states = new Array<CircleState>(decoded.count);
      for (let i = 0; i < decoded.count; i++) {
        const carrier = decoded.carriers[i];
        const id = `asr-${i}`;
        states[i] = createCircleState({
          id,
          center: GeoPoint.from({ latitude: decoded.latitude(i), longitude: decoded.longitude(i) }),
          radiusMeters: 500,
          geodesic: true,
          zIndex: i,
          fillColor: FILL_COLORS[carrier],
          strokeColor: STROKE_COLORS[carrier],
          strokeWidth: 0.5,
          extra: id,
          onClick: onCellClick,
        });
      }
      if (cancelled) return;
      setTable(decoded);
      setAllStates(states);
      setLoading(null);
    })().catch((e: unknown) => {
      if (cancelled) return;
      setLoading(null);
      setError(String(e));
    });
    return () => {
      cancelled = true;
    };
  }, [onCellClick]);

  // Cells of the selected carriers in total (what the native card counts).
  const selectedCount = useMemo(() => {
    if (!table) return 0;
    let n = 0;
    for (let i = 0; i < table.count; i++) if (carriers[table.carriers[i]]) n++;
    return n;
  }, [table, carriers]);

  // The selected carriers' cells, all of them (what the native samples draw).
  const states = useMemo(() => {
    if (!table) return [];
    if (carriers.every(Boolean)) return allStates;
    return allStates.filter((_, i) => carriers[table.carriers[i]]);
  }, [table, allStates, carriers]);

  useEffect(() => {
    setTap(null);
  }, [carriers]);

  const toggleAlaska = () => {
    const next = !alaska;
    setTap(null);
    setAlaska(next);
  };

  return (
    <View style={styles.root}>
      <View style={styles.mapArea}>
        <MapViewContainer
          key={String(alaska)}
          provider={provider}
          cameraPosition={camera}
          mapId="antenna-horizons"
          style={styles.map}
          designTypes={{ maplibre: MapLibreDesign.OsmBright }}
          onMapClick={() => setTap(null)}
        >
          <Circles
            states={states}
            onAddStart={(total) => setAdding([0, total])}
            onAddProgress={(added, total) => setAdding([added, total])}
            onAddEnd={() => setAdding(null)}
          />
          {tap != null && table ? (
            <InfoBubble
              position={GeoPoint.from({
                latitude: table.latitude(tap),
                longitude: table.longitude(tap),
              })}
            >
              <Text style={styles.bubbleText}>
                {`${CARRIERS[table.carriers[tap]]}\nCell position · Display radius: 500 m`}
              </Text>
            </InfoBubble>
          ) : null}
        </MapViewContainer>
        {loading ? (
          <LoadingOverlay text={loading} />
        ) : adding ? (
          <DrawingOverlay
            text={
              adding[1] === 0
                ? 'Drawing the map…'
                : `Adding to the map… ${adding[0]} / ${adding[1]}`
            }
          />
        ) : null}
      </View>
      {/* Nothing in this card changes height: progress shows only over the map. */}
      <View style={styles.card}>
        <Text style={styles.title}>US cell positions (MCC 310–314)</Text>
        <Text style={styles.status} numberOfLines={1}>
          {error ||
            (!table
              ? 'Loading OpenCellID data…'
              : `${formatCount(selectedCount)} / ${formatCount(table.count)} circles`)}
        </Text>
        <TouchableOpacity style={styles.textButton} onPress={toggleAlaska} activeOpacity={0.7}>
          <Text style={styles.textButtonLabel}>{alaska ? 'US overview' : 'Alaska'}</Text>
        </TouchableOpacity>
        <View style={styles.carrierRow}>
          {CARRIERS.map((name, index) => {
            const on = carriers[index];
            return (
              <Pressable
                key={name}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={name}
                onPress={() =>
                  setCarriers((current) => current.map((value, i) => (i === index ? !value : value)))
                }
                style={[
                  styles.carrier,
                  { borderColor: on ? `rgb(${COLORS[index]})` : 'transparent', opacity: on ? 1 : 0.45 },
                ]}
              >
                <Image source={CARRIER_ICONS[index]} style={styles.carrierIcon} />
                <Text style={styles.carrierName} numberOfLines={2}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.note}>
          Cell positions shown as 500 m radius circles; not signal coverage. MCC 310–314; not a
          complete tower inventory.
        </Text>
        <Text style={styles.note}>
          Cell tower data from{' '}
          <Text style={styles.link} onPress={() => void Linking.openURL('https://opencellid.org')}>
            OpenCellID
          </Text>
          {' · '}
          <Text
            style={styles.link}
            onPress={() =>
              void Linking.openURL('https://creativecommons.org/licenses/by-sa/4.0/')
            }
          >
            CC BY-SA 4.0
          </Text>
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minWidth: 0,
  },
  mapArea: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  map: {
    flex: 1,
  },
  card: {
    margin: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  title: {
    color: '#111827',
    fontSize: 16,
    fontWeight: '700',
  },
  status: {
    marginTop: 2,
    color: '#334155',
    fontSize: 13,
  },
  textButton: {
    alignSelf: 'flex-start',
    paddingVertical: 6,
  },
  textButtonLabel: {
    color: '#2563eb',
    fontSize: 14,
    ...semibold,
  },
  carrierRow: {
    flexDirection: 'row',
    gap: 6,
    marginVertical: 6,
  },
  carrier: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 2,
    borderRadius: 8,
    borderWidth: 2,
  },
  carrierIcon: {
    width: 32,
    height: 32,
  },
  carrierName: {
    color: '#111827',
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  note: {
    marginTop: 4,
    color: '#475569',
    fontSize: 11,
  },
  link: {
    color: '#2563eb',
  },
  bubbleText: {
    color: '#111827',
    fontSize: 12,
  },
});
