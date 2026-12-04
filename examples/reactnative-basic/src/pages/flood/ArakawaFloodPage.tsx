import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { GeoPoint, MapCameraPosition } from '@mapconductor/js-sdk-core';
import {
  GeoJSONLayer,
  GeoJSONLayerState,
  GeoJSONParser,
  colorArgb,
  type GeoJSONFeatureData,
} from '@mapconductor/react-geojson';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';
import floodAreaJson from '../../data/arakawa/floodL2.json';
import { MapViewContainer } from '../MapViewContainer';
import type { MapProvider } from '../../providers/types';
import { semibold } from 'src/pages/textStyles';

/**
 * Adachi, Katsushika, Edogawa and Koto, where most of the projected flood
 * area lies.
 */
const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 35.715, longitude: 139.835, altitude: 0 }),
  zoom: 13,
  bearing: 0,
  tilt: 0,
});

/** A representative final depth (m) for each rank: 0–0.5, 0.5–3, 3–5, 5–10, 10–20 m. */
const RANK_DEPTH: Record<number, number> = { 1: 0.25, 2: 1.75, 3: 4, 4: 7.5, 5: 15 };

/**
 * How the water fills in. The projection gives each place only its final
 * depth, not when the water arrives, so the deepest places are taken to be
 * the lowest ground and fill first: at progress p a place is under water once
 * its final depth passes (1 - p) × FILL_RANGE.
 */
const FILL_RANGE = 6;

/** Water depth, shallow to deep, with what it means for a house. */
const DEPTH_STOPS: { depth: number; colour: string; meaning: string }[] = [
  { depth: 0, colour: '#c6dbef', meaning: 'up to the knees / ひざまで' },
  { depth: 0.5, colour: '#6baed6', meaning: 'over the ground floor / 1階の床上' },
  { depth: 3, colour: '#2171b5', meaning: 'up to the second floor / 2階の床まで' },
  { depth: 5, colour: '#08306b', meaning: 'over the second floor / 2階の床より上' },
];

function depthColour(depth: number): number {
  const stops = DEPTH_STOPS;
  let i = 0;
  while (i < stops.length - 1 && depth > stops[i + 1].depth) i++;
  const a = stops[i];
  const b = stops[Math.min(i + 1, stops.length - 1)];
  const t = b.depth === a.depth ? 0 : Math.min(1, Math.max(0, (depth - a.depth) / (b.depth - a.depth)));
  const channel = (hex: string, k: number) => parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16);
  const mix = (k: number) => Math.round(channel(a.colour, k) + (channel(b.colour, k) - channel(a.colour, k)) * t);
  return colorArgb(170, mix(0), mix(1), mix(2));
}

/**
 * MLIT's projected flood area for the Arakawa (National Land Numerical
 * Information A31a, CC BY 4.0), one polygon per depth rank — the same file as
 * examples/basic/public/arakawa/flood-l2.geojson.
 */
const FLOOD_AREA: GeoJSONFeatureData[] = GeoJSONParser.parseFeatures(JSON.stringify(floodAreaJson));

/**
 * "If the Arakawa Floods (PLATEAU)" — **the flood area only.**
 *
 * The web and iOS pages draw Project PLATEAU's buildings underneath with a
 * VectorTileLayer (vector tiles rasterised on the device). React Native has
 * no VectorTileLayer: `@mapconductor/react-vectortile` is web-only and the
 * native vector tile modules are not bridged. The water, which is a GeoJSON
 * layer, is drawn by the native GeoJSON renderer exactly as on iOS.
 */
export function ArakawaFloodPage({ provider }: { provider: MapProvider }) {
  /** What the slider shows, and what the map was last drawn for (on release). */
  const [sliderProgress, setSliderProgress] = useState(1);
  const [progress, setProgress] = useState(1);

  // No outlines: the ranks share their edges, which would draw as lines.
  const areaLayer = useMemo(() => new GeoJSONLayerState({ strokeWidth: 0, strokeColor: 0 }), []);

  const water = useMemo(() => {
    const waterLine = (1 - progress) * FILL_RANGE;
    return FLOOD_AREA.flatMap((feature) => {
      const depthNow = (RANK_DEPTH[Number(feature.properties.rank)] ?? 0) - waterLine;
      return depthNow > 0 ? [{ ...feature, fillColor: depthColour(depthNow) }] : [];
    });
  }, [progress]);

  return (
    <View style={styles.root}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="arakawa-flood"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBrightJa }}
      >
        <GeoJSONLayer state={areaLayer} features={water} />
      </MapViewContainer>

      <View style={styles.panel}>
        <ScrollView contentContainerStyle={styles.panelContent}>
          <Text style={styles.title}>If the Arakawa floods (PLATEAU)</Text>
          <Text style={styles.sliderLabel}>Flood progress: {Math.round(sliderProgress * 100)}%</Text>
          <Slider
            value={progress}
            minimumValue={0}
            maximumValue={1}
            step={0.05}
            onValueChange={setSliderProgress}
            // Each change sends the area across the bridge and re-renders its
            // tiles, so the map waits for the finger to lift.
            onSlidingComplete={setProgress}
          />
          {DEPTH_STOPS.map((stop, index) => {
            const next = DEPTH_STOPS[index + 1]?.depth;
            const range = next === undefined ? `${stop.depth} m +` : `${stop.depth} – ${next} m`;
            return (
              <View key={stop.depth} style={styles.legendRow}>
                <View style={[styles.swatch, { backgroundColor: stop.colour }]} />
                <Text style={styles.legendText}>
                  {range} · {stop.meaning}
                </Text>
              </View>
            );
          })}
          <Text style={styles.warning}>
            React Native: the PLATEAU buildings layer is not shown. It needs a vector tile layer, which the RN
            packages do not have yet.
          </Text>
          <Text style={styles.note}>
            At 100% the blue area is the flood MLIT projects for the Arakawa at the maximum assumed scale, shaded by
            depth. The build-up is simplified: the deepest places, the lowest ground, are assumed to fill first.
          </Text>
          <Text style={styles.note}>
            Flood area: National Land Numerical Information (flood inundation areas), MLIT, CC BY 4.0, resampled for
            this sample.
          </Text>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minWidth: 0, position: 'relative', overflow: 'hidden' },
  map: { flex: 1 },
  panel: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 20,
    maxWidth: 420,
    maxHeight: '50%',
    borderRadius: 8,
    backgroundColor: '#ffffff',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  panelContent: { paddingHorizontal: 14, paddingVertical: 12 },
  title: { marginBottom: 6, color: '#111827', fontSize: 16, fontWeight: '700' },
  sliderLabel: { color: '#1f2937', fontSize: 13, ...semibold },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  swatch: { width: 14, height: 14, borderWidth: 1, borderColor: 'rgba(0,0,0,0.25)' },
  legendText: { flexShrink: 1, color: '#1f2937', fontSize: 12 },
  note: { color: '#475569', fontSize: 11, lineHeight: 16, marginTop: 6 },
  warning: { color: '#b45309', fontSize: 11, lineHeight: 16, marginTop: 8, ...semibold },
});
