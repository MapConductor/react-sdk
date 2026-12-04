import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Asset } from 'expo-asset';

import {
  ColorDefaultIcon,
  createGeoPoint,
  createMapCameraPosition,
  createMarkerState,
  type MarkerIcon,
  type MarkerState,
} from '@mapconductor/js-sdk-core';
import {
  InfoBubble,
  Markers,
  ReactNativeImageDefaultIcon,
  ReactNativeImageIcon,
} from '@mapconductor/js-sdk-react/native';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';

import { MapViewContainer } from '../../MapViewContainer';
import type { MapProvider } from '../../../providers/types';

/**
 * android の MarkerBasicPage（marker-basic）/ web の MarkerIconsPage の RN 版。
 *
 * RN のネイティブブリッジが運べるアイコンは 3 種類だけ（`markerIconToNative`）:
 * `ColorDefaultIcon`、`ReactNativeImageDefaultIcon`（android の DrawableDefaultIcon）、
 * `ReactNativeImageIcon`（ImageIcon）。`@mapconductor/react-icons` の CircleIcon /
 * FlagIcon / RoundInfoBubbleIcon / RightTailInfoBubbleIcon は null に落ちて既定ピンで
 * 描かれてしまうので、このページには置かない（置くと別物が出る）。
 * 同じ理由で、画像に文字を焼いた ImageIcon と URL 指定の ImageIcon も無い。
 */
const INIT_CAMERA = createMapCameraPosition({
  position: createGeoPoint({ latitude: 0.014, longitude: 0.008 }),
  zoom: 15,
});

const IMAGE_ASSETS = {
  human: require('../../../../assets/images/human.png') as number,
  launcher: require('../../../../assets/images/ic_launcher_foreground.png') as number,
  weather: require('../../../../assets/images/wmo_00_clear.png') as number,
};

type ImageName = keyof typeof IMAGE_ASSETS;

/**
 * 画像を端末上のファイルにして URI を返す。ネイティブのデコーダが読めるのは
 * data: / file: / bundle://（iOS の asset catalog）/ android の drawable 名だけで、
 * Metro の http URL は読まない。expo-asset で落としてから渡す。
 */
function useImageUris(): Record<ImageName, string> | null {
  const [uris, setUris] = useState<Record<ImageName, string> | null>(null);

  useEffect(() => {
    let active = true;
    const entries = Object.entries(IMAGE_ASSETS) as [ImageName, number][];
    void Asset.loadAsync(entries.map(([, source]) => source))
      .then((assets) => {
        if (!active) return;
        setUris(
          Object.fromEntries(
            assets.map((asset, index) => [entries[index][0], asset.localUri ?? asset.uri])
          ) as Record<ImageName, string>
        );
      })
      .catch((error: unknown) => {
        console.warn('Failed to load marker icon images', error);
      });
    return () => {
      active = false;
    };
  }, []);

  return uris;
}

interface MarkerDefinition {
  id: string;
  latitude: number;
  longitude: number;
  icon: MarkerIcon | null;
  extra: string;
}

function defaultIconDefinitions(): MarkerDefinition[] {
  return [
    {
      id: 'default-scale-0-7',
      latitude: 0.018,
      longitude: 0.004,
      icon: new ColorDefaultIcon({ scale: 0.7, label: '0.7', debug: true }),
      extra: `DefaultIcon(
  scale = 0.7,
  label = "0.7",
  debug = true,
)`,
    },
    {
      id: 'default-scale-1-0',
      latitude: 0.018,
      longitude: 0.006,
      icon: new ColorDefaultIcon({ scale: 1, label: '1.0', debug: true }),
      extra: `DefaultIcon(
  scale = 1.0,
  label = "1.0",
  debug = true,
)`,
    },
    {
      id: 'default-scale-1-4',
      latitude: 0.018,
      longitude: 0.009,
      icon: new ColorDefaultIcon({ scale: 1.4, label: '1.4', debug: true }),
      extra: `DefaultIcon(
  scale = 1.4,
  label = "1.4",
  debug = true,
)`,
    },
    {
      id: 'default-scale-2-1',
      latitude: 0.018,
      longitude: 0.013,
      icon: new ColorDefaultIcon({ scale: 2.1, label: '2.1', debug: true }),
      extra: `DefaultIcon(
  scale = 2.1,
  label = "2.1",
  debug = true,
)`,
    },
    {
      id: 'default',
      latitude: 0.014,
      longitude: 0.004,
      icon: null,
      extra: 'DefaultIcon()',
    },
    {
      id: 'default-yellow',
      latitude: 0.014,
      longitude: 0.008,
      icon: new ColorDefaultIcon({ fillColor: '#ffff00', strokeColor: '#000000', strokeWidth: 2 }),
      extra: `DefaultIcon(
  fillColor = Color.Yellow,
  strokeColor = Color.Black,
  strokeWidth = 2.dp,
)`,
    },
    {
      id: 'default-labeled',
      latitude: 0.014,
      longitude: 0.012,
      icon: new ColorDefaultIcon({
        fillColor: '#2ef527',
        strokeColor: '#fc225c',
        label: 'AB',
        labelTextColor: '#ffffff',
        labelStrokeColor: '#000000',
      }),
      extra: `DefaultIcon(
  fillColor = Color(red = 0x2E, green = 0xF5, blue = 0x27),
  strokeColor = Color(red = 0xFC, green = 0x22, blue = 0x5C),
  label = "AB",
  labelTextColor = Color.White,
  labelStrokeColor = Color.Black,
)`,
    },
  ];
}

function imageIconDefinitions(uris: Record<ImageName, string>): MarkerDefinition[] {
  return [
    {
      id: 'drawable-human',
      latitude: 0.01,
      longitude: 0.004,
      icon: new ReactNativeImageDefaultIcon(uris.human),
      extra: `DrawableDefaultIcon(
  backgroundDrawable = icon,
)`,
    },
    {
      id: 'drawable-launcher',
      latitude: 0.01,
      longitude: 0.006,
      icon: new ReactNativeImageDefaultIcon(uris.launcher, { strokeColor: '#000000', scale: 1.5 }),
      extra: `DrawableDefaultIcon(
  backgroundDrawable = icon,
  strokeColor = Color.Black,
  scale = 1.5,
)`,
    },
    {
      id: 'image-weather',
      latitude: 0.01,
      longitude: 0.009,
      icon: new ReactNativeImageIcon(uris.weather, { debug: true, anchor: { x: 0.5, y: 1 } }),
      extra: `ImageIcon(
  drawable = icon,
  debug = true,
  anchor = PointF(0.5, 1.0),
)`,
    },
  ];
}

const MONOSPACE = Platform.select({ ios: 'Courier', default: 'monospace' });

export function MarkerBasicPage({ provider }: { provider: MapProvider }) {
  const imageUris = useImageUris();
  const [selected, setSelected] = useState<MarkerState | null>(null);

  const markers = useMemo(() => {
    const definitions = [
      ...defaultIconDefinitions(),
      ...(imageUris ? imageIconDefinitions(imageUris) : []),
    ];
    return definitions.map(({ id, latitude, longitude, icon, extra }) =>
      createMarkerState({
        id,
        position: createGeoPoint({ latitude, longitude }),
        icon,
        extra,
        clickable: true,
        onClick: setSelected,
      })
    );
  }, [imageUris]);

  return (
    <View style={styles.mapContainer}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="marker-basic"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.DemoTiles }}
        onMapClick={() => setSelected(null)}
      >
        <Markers states={markers} />
        {typeof selected?.extra === 'string' ? (
          <InfoBubble key={selected.id} marker={selected} bubbleColor="#ffffff">
            <Text style={styles.snippet} accessibilityLabel={`InfoBubble ${selected.id}`}>
              {selected.extra}
            </Text>
          </InfoBubble>
        ) : null}
      </MapViewContainer>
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
  snippet: {
    color: '#111827',
    fontSize: 12,
    lineHeight: 16,
    fontFamily: MONOSPACE,
  },
});
