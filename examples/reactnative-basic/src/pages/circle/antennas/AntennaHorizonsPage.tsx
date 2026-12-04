import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  createCircleState,
  type CircleEvent,
  type CircleState,
} from '@mapconductor/js-sdk-core';
import { Circle, InfoBubble } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import type { MapProvider } from '../../../providers/types';
import { MapViewContainer } from '../../MapViewContainer';
import { LoadingOverlay, MapNotice } from '../../bulk/BulkOverlays';
import { formatCount, loadBinaryAsset, nextFrame } from '../../bulk/loadBinaryAsset';
import {
  approximateBox,
  boxContains,
  cameraBox,
  pickInOrder,
  reuseStates,
  type GeoBox,
} from '../../bulk/viewport';
import { decodeAntennas, shuffledOrder, type AntennaTable } from './antennaData';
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

/**
 * The most circles on the map at once. RN has no bulk <Circles>, so each cell
 * is its own <Circle>; see bulk/viewport.ts for why the count has to stay low.
 */
const MAX_CIRCLES = 2000;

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
  const [order, setOrder] = useState<Int32Array | null>(null);
  const [loading, setLoading] = useState<string | null>('Loading OpenCellID data…');
  const [error, setError] = useState('');
  const [carriers, setCarriers] = useState([true, true, true, true]);
  const [alaska, setAlaska] = useState(false);
  const [tap, setTap] = useState<number | null>(null);
  const camera = alaska ? ALASKA_CAMERA : US_CAMERA;
  const [box, setBox] = useState<GeoBox>(() => approximateBox(camera.position, camera.zoom));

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
      const shuffled = shuffledOrder(decoded.count);
      if (cancelled) return;
      setTable(decoded);
      setOrder(shuffled);
      setLoading(null);
    })().catch((e: unknown) => {
      if (cancelled) return;
      setLoading(null);
      setError(String(e));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onCellClickRef = useRef((_index: number) => {});
  onCellClickRef.current = (index) => setTap(index);
  const onCellClick = useCallback((event: CircleEvent) => {
    const id = event.state.extra;
    if (typeof id === 'string' && id.startsWith('asr-')) onCellClickRef.current(Number(id.slice(4)));
  }, []);

  // Cells of the selected carriers in total (what the native card counts).
  const selectedCount = useMemo(() => {
    if (!table) return 0;
    let n = 0;
    for (let i = 0; i < table.count; i++) if (carriers[table.carriers[i]]) n++;
    return n;
  }, [table, carriers]);

  // The cells in view for the selected carriers, an even sample of at most MAX_CIRCLES.
  const selection = useMemo(() => {
    if (!table || !order) return null;
    return pickInOrder(
      order,
      (i) =>
        carriers[table.carriers[i]] && boxContains(box, table.latitude(i), table.longitude(i)),
      MAX_CIRCLES
    );
  }, [table, order, carriers, box]);

  const statesRef = useRef(new Map<number, CircleState>());
  const states = useMemo(() => {
    if (!table || !selection) return [];
    const { states: list, byIndex } = reuseStates(statesRef.current, selection.picked, (i) => {
      const carrier = table.carriers[i];
      const id = `asr-${i}`;
      return createCircleState({
        id,
        center: GeoPoint.from({ latitude: table.latitude(i), longitude: table.longitude(i) }),
        radiusMeters: 500,
        geodesic: true,
        zIndex: i,
        fillColor: FILL_COLORS[carrier],
        strokeColor: STROKE_COLORS[carrier],
        strokeWidth: 0.5,
        extra: id,
        onClick: onCellClick,
      });
    });
    statesRef.current = byIndex;
    return list;
  }, [table, selection, onCellClick]);

  useEffect(() => {
    setTap(null);
  }, [carriers]);

  const toggleAlaska = () => {
    const next = !alaska;
    const nextCamera = next ? ALASKA_CAMERA : US_CAMERA;
    setTap(null);
    setBox(approximateBox(nextCamera.position, nextCamera.zoom));
    setAlaska(next);
  };

  const handleCameraMoveEnd = useCallback((moved: MapCameraPosition) => {
    setBox((current) => cameraBox(moved) ?? current);
  }, []);

  const capped = selection != null && selection.matched > selection.picked.length;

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
          onCameraMoveEnd={handleCameraMoveEnd}
        >
          {states.map((state) => (
            <Circle key={state.id} state={state} />
          ))}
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
        {capped ? (
          <MapNotice
            text={`Drawing ${formatCount(selection.picked.length)} of ${formatCount(selection.matched)} cells in view. Zoom in to see them all.`}
          />
        ) : null}
        {loading ? <LoadingOverlay text={loading} /> : null}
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
          Cell positions shown as 500 m radius circles; not signal coverage. React Native draws the
          cells in view for the selected carriers, up to {formatCount(MAX_CIRCLES)} at a time. MCC
          310–314; not a complete tower inventory.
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
