import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import {
  GeoPoint,
  MapCameraPosition,
  MarkerTilingOptions,
  createMarkerState,
  type MarkerState,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, Markers } from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import { MapViewContainer } from '../../MapViewContainer';
import type { MapProvider } from '../../../providers/types';
import { loadStreetTrees, type StreetTree, type StreetTreeData } from './streetTreeData';
import { createSpeciesIcons } from './treeDotIcons';
import { semibold } from 'src/pages/textStyles';

/**
 * web / android / ios の StreetTreePage（marker-streettree）の RN 版。
 * 東京の街路樹 144,183 本を樹種ごとに色分けした点で描く。
 *
 * web / android / ios との違い（RN のブリッジに無いもの）:
 * - ズーム 16 以上で付く樹種名のラベルは無い。ラベル付きの ImageIcon をネイティブへ
 *   運ぶ手段が無い（`ReactNativeImageIcon` は label を持たない）。
 * - `declutterPx` はネイティブへ転送されないので付けていない。
 * - MapLibre の街路樹用に削ったスタイル（street-tree-style.json）は使わず、
 *   その元の OSM Bright JA を使う。
 */
const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 35.6812, longitude: 139.7671, altitude: 0 }),
  zoom: 11,
  bearing: 0,
  tilt: 0,
});

/** 点の大きさ（dp / pt）。web は CSS px、android は dp、ios は pt で同じ 10。 */
const DOT_SIZE = 10;

const MARKER_TILING_OPTIONS: MarkerTilingOptions = {
  ...MarkerTilingOptions.Default,
  iconScaleCallback: (_state, zoom) =>
    zoom > 15 ? 1.4 : zoom > 13 ? 1.0 : zoom > 11 ? 0.7 : 0.5,
};

function useStreetTrees(): { data: StreetTreeData | null; error: string | null } {
  const [data, setData] = useState<StreetTreeData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadStreetTrees()
      .then((loaded) => {
        if (active) setData(loaded);
      })
      .catch((reason: unknown) => {
        if (active) setError(String(reason));
      });
    return () => {
      active = false;
    };
  }, []);

  return { data, error };
}

function StreetTreeMarkers({
  data,
  onSelectMarker,
}: {
  data: StreetTreeData;
  onSelectMarker: (marker: MarkerState) => void;
}) {
  // 樹種ごとに 1 枚。14 万本はこれを共有する。
  const icons = useMemo(() => createSpeciesIcons(data.species.length, DOT_SIZE), [data]);
  const markers = useMemo(
    () =>
      data.trees.map((tree, index) =>
        createMarkerState({
          id: String(index),
          position: GeoPoint.from({ latitude: tree.latitude, longitude: tree.longitude, altitude: 0 }),
          extra: tree,
          icon: icons[tree.speciesIndex],
          clickable: true,
          onClick: onSelectMarker,
        })
      ),
    [data, icons, onSelectMarker]
  );

  return <Markers states={markers} />;
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function StreetTreeInfoView({ tree }: { tree: StreetTree }) {
  return (
    <View
      style={styles.infoBubbleContent}
      // 実機の UI テスト（ios-uitests/）が「吹き出しが出たか」をこれで判定する。
      accessible
      accessibilityLabel={`InfoBubble ${tree.species}`}
    >
      <Text style={styles.infoTitle}>{tree.species}</Text>
      <InfoRow label="樹高" value={`${tree.heightM.toFixed(1)} m`} />
      <InfoRow label="幹周" value={`${tree.girthCm} cm`} />
      <InfoRow label="行政区" value={tree.ward} />
      <InfoRow label="路線" value={tree.roadName} />
    </View>
  );
}

export function StreetTreePage({ provider }: { provider: MapProvider }) {
  const { data, error } = useStreetTrees();
  const [selected, setSelected] = useState<MarkerState | null>(null);
  const selectMarker = useCallback((marker: MarkerState) => setSelected(marker), []);

  const summary = error
    ? `データの読み込みに失敗しました: ${error}`
    : data
      ? `${data.trees.length.toLocaleString()} 本・${data.species.length} 種、樹種ごとに色分け。タップで詳細が出ます。`
      : '読み込み中…';

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="marker-streettree"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBrightJa }}
        markerTilingOptions={MARKER_TILING_OPTIONS}
        onMapClick={() => setSelected(null)}
      >
        {data ? <StreetTreeMarkers data={data} onSelectMarker={selectMarker} /> : null}
        {selected ? (
          <InfoBubble
            key={selected.id}
            marker={selected}
            bubbleColor="#ffffff"
            borderColor="#111111"
          >
            <StreetTreeInfoView tree={selected.extra as unknown as StreetTree} />
          </InfoBubble>
        ) : null}
      </MapViewContainer>

      {!data && !error && (
        <View style={styles.loadingOverlay} pointerEvents="none">
          <ActivityIndicator size="large" color="#16a34a" />
          <Text style={styles.loadingText}>街路樹データを読み込み中…</Text>
        </View>
      )}

      <View style={styles.controlPanel}>
        <Text style={styles.controlPanelTitle}>街路樹（144,183件）</Text>
        <Text style={styles.note}>{summary}</Text>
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
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
  },
  loadingText: {
    marginTop: 12,
    color: '#1f1d26',
    fontSize: 14,
    ...semibold,
  },
  infoBubbleContent: {
    minWidth: 180,
    maxWidth: 260,
  },
  infoTitle: {
    marginBottom: 4,
    color: '#1f1d26',
    fontSize: 15,
    fontWeight: '700',
  },
  infoRow: {
    flexDirection: 'row',
    paddingVertical: 1,
  },
  infoLabel: {
    width: 56,
    color: '#64748b',
    fontSize: 13,
  },
  infoValue: {
    flexShrink: 1,
    color: '#111827',
    fontSize: 13,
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
    color: '#333333',
    fontSize: 16,
    ...semibold,
  },
  note: {
    color: '#475569',
    fontSize: 13,
    lineHeight: 18,
  },
});
