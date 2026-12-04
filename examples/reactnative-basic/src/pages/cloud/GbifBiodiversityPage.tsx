import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  NativeModules,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { GeoPoint, MapCameraPosition } from '@mapconductor/js-sdk-core';
import { InfoBubble } from '@mapconductor/js-sdk-react/native';
import {
  GeoJSONLayer,
  GeoJSONLayerState,
  GeoJSONParser,
  colorArgb,
  type GeoJSONFeatureData,
} from '@mapconductor/react-geojson';
import { MapLibreDesign } from '@mapconductor/reactnative-for-maplibre';
import { MapViewContainer } from '../MapViewContainer';
import type { CommonMapViewState, MapProvider } from '../../providers/types';
import {
  ATTESTATION_MODE,
  CLOUD_ENDPOINT,
  QueryError,
  geohashBounds,
  geohashPrecisionForZoom,
  queryCloud,
  type BBox,
  type QueryResult,
} from './cloudQuery';
import { describeTaxon, type TaxaLanguage, type TaxonInfo } from './taxa';
import { semibold } from 'src/pages/textStyles';

/** All of Japan, from Hokkaido to Okinawa. */
const INIT_CAMERA = MapCameraPosition.from({
  position: GeoPoint.from({ latitude: 36.5, longitude: 137.5, altitude: 0 }),
  zoom: 5,
  bearing: 0,
  tilt: 0,
});

/** Used for the first request when the engine has not reported a visible region yet. */
const JAPAN_BBOX: BBox = [122, 24, 146, 46];

/** The proxy's policy allows geohash precision 2–7 for this source. */
const MIN_PRECISION = 2;
const MAX_PRECISION = 7;

type Taxon = 'Aves' | 'Insecta' | 'Mammalia';
type Measure = 'records' | 'species';
type Period = 'year' | 'month';
type Phrase = { en: string; ja: string };

const TAXA: Record<Taxon, Phrase> = {
  Aves: { en: 'Birds', ja: '鳥類' },
  Insecta: { en: 'Insects', ja: '昆虫' },
  Mammalia: { en: 'Mammals', ja: '哺乳類' },
};

const MEASURES: Record<Measure, Phrase> = {
  records: { en: 'Records', ja: '観測記録の数' },
  species: { en: 'Species', ja: '種の数' },
};

const PERIODS: Record<Period, Phrase> = {
  year: { en: 'One year', ja: '年ごと' },
  month: { en: 'One month, 2010+', ja: '月ごと（2010年以降）' },
};

/** Low to high; the count is spread on a log scale, since a few cells hold most records. */
const RAMP: [number, number, number][] = [
  [255, 255, 204], [199, 233, 180], [127, 205, 187], [65, 182, 196], [29, 145, 192], [34, 94, 168], [12, 44, 132],
];

function colourFor(value: number, max: number): number {
  const t = max <= 1 ? 1 : Math.log(value) / Math.log(max);
  const [r, g, b] = RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.round(t * (RAMP.length - 1))))];
  return colorArgb(190, r, g, b);
}

function whereOf(taxon: Taxon, period: Period, year: number, month: number): unknown[] {
  const filters: unknown[] = [['==', ['get', 'class'], taxon]];
  if (period === 'year') filters.push(['==', ['get', 'year'], year]);
  else filters.push(['>=', ['get', 'year'], 2010], ['==', ['get', 'month'], month]);
  return ['all', ...filters];
}

function boundsOf(camera: MapCameraPosition | null | undefined): BBox | null {
  const bounds = camera?.visibleRegion?.bounds;
  const sw = bounds?.southWest;
  const ne = bounds?.northEast;
  if (!sw || !ne) return null;
  return [sw.longitude, sw.latitude, ne.longitude, ne.latitude];
}

/** 端末の言語。`react-native-localize` を足さずに済ませるため NativeModules から取る。 */
function deviceLanguage(): TaxaLanguage {
  const settings = NativeModules.SettingsManager?.settings;
  const locale: unknown =
    settings?.AppleLocale ?? settings?.AppleLanguages?.[0] ?? NativeModules.I18nManager?.localeIdentifier;
  return typeof locale === 'string' && locale.startsWith('ja') ? 'ja' : 'en';
}

interface ViewArea {
  bbox: BBox;
  zoom: number;
}

interface SpeciesRow {
  name: string;
  n: number;
  info?: TaxonInfo;
}

interface Selected {
  position: GeoPoint;
  cell: string;
  value: number;
  species: SpeciesRow[] | null;
}

/**
 * Where animals have been recorded in Japan, from GBIF's occurrence records
 * in BigQuery, counted per geohash cell. Port of the web / iOS / android
 * "Biodiversity in Japan (GBIF)" page.
 *
 * The page never sees BigQuery: it asks a MapConductor query proxy for
 * "birds, 2024, counted per cell in this view". Answers already seen come
 * from memory.
 */
export function GbifBiodiversityPage({ provider }: { provider: MapProvider }) {
  const language = useMemo(deviceLanguage, []);
  const t = useCallback((phrase: Phrase) => phrase[language], [language]);

  const [view, setView] = useState<ViewArea | null>(null);
  const [taxon, setTaxon] = useState<Taxon>('Aves');
  const [measure, setMeasure] = useState<Measure>('records');
  const [period, setPeriod] = useState<Period>('year');
  const [year, setYear] = useState(2024);
  const [month, setMonth] = useState(5);
  const [sliderValue, setSliderValue] = useState(2024);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<Selected | null>(null);
  const cache = useRef(new Map<string, QueryResult>());
  const stateRef = useRef<CommonMapViewState | null>(null);

  const precision = view ? geohashPrecisionForZoom(view.zoom, MIN_PRECISION, MAX_PRECISION) : MIN_PRECISION;
  const where = useMemo(() => whereOf(taxon, period, year, month), [taxon, period, year, month]);

  // One request per view and setting; repeats come from the cache.
  useEffect(() => {
    if (!view || !CLOUD_ENDPOINT) return;
    const body = {
      source: 'occurrences',
      bbox: view.bbox,
      where,
      aggregate: {
        groupBy: [['geohash', precision]],
        metrics: { records: ['count'], species: ['countDistinct', 'species'] },
      },
    };
    const key = JSON.stringify(body);
    const hit = cache.current.get(key);
    if (hit) {
      setResult(hit);
      setError(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      queryCloud(body, controller.signal)
        .then((r) => {
          cache.current.set(key, r);
          setResult(r);
          setError(null);
        })
        .catch((e: unknown) => {
          if (controller.signal.aborted) return;
          setError(e instanceof QueryError ? `${e.code}: ${e.message}` : String(e));
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [view, where, precision]);

  const max = useMemo(
    () => Math.max(1, ...(result?.features ?? []).map((f) => Number(f.properties[measure] ?? 0))),
    [result, measure],
  );

  const features = useMemo<GeoJSONFeatureData[]>(() => {
    if (!result) return [];
    const text = JSON.stringify({ type: 'FeatureCollection', features: result.features });
    return GeoJSONParser.parseFeatures(text).map((f) => {
      const value = Number(f.properties[measure] ?? 0);
      return {
        ...f,
        fillColor: colourFor(Math.max(1, value), max),
        strokeColor: colorArgb(60, 0, 0, 0),
        strokeWidth: 0.5,
      };
    });
  }, [result, measure, max]);

  // Tapping a cell asks for its most-recorded species: a second query, on the raw table.
  const selectCell = useCallback(
    (feature: GeoJSONFeatureData, position: { latitude: number; longitude: number }) => {
      const cell = String(feature.properties.cell ?? '');
      if (!cell) return;
      const point = GeoPoint.from({ latitude: position.latitude, longitude: position.longitude, altitude: 0 });
      setSelected({ position: point, cell, value: Number(feature.properties[measure] ?? 0), species: null });
      queryCloud(
        {
          source: 'occurrences',
          bbox: geohashBounds(cell),
          where: ['all', where, ['!=', ['get', 'species'], null]],
          aggregate: {
            groupBy: [['get', 'species']],
            metrics: { n: ['count'] },
            orderBy: [['n', 'desc']],
            limit: 5,
          },
        },
        new AbortController().signal,
      )
        .then((r) => {
          const rows = r.features.map((f) => ({ name: String(f.properties.species), n: Number(f.properties.n) }));
          const update = (species: SpeciesRow[]) =>
            setSelected((s) => (s && s.cell === cell ? { ...s, species } : s));
          update(rows);
          // Plain names and pictures arrive a moment later from GBIF's species API.
          return Promise.all(
            rows.map(async (row) => ({ ...row, info: await describeTaxon(row.name, taxon, language) })),
          ).then(update);
        })
        .catch(() => setSelected((s) => (s && s.cell === cell ? { ...s, species: s.species ?? [] } : s)));
    },
    [measure, where, taxon, language],
  );

  // The layer state lives for the page; its click handler reads the latest filter through a ref.
  const selectCellRef = useRef(selectCell);
  selectCellRef.current = selectCell;
  const layerState = useMemo(
    () => new GeoJSONLayerState({ onClick: (f, p) => selectCellRef.current(f, p) }),
    [],
  );

  const handleCamera = useCallback((camera: MapCameraPosition) => {
    const bbox = boundsOf(camera);
    if (bbox) setView({ bbox, zoom: camera.zoom });
  }, []);

  // The first request: once the map has loaded, so the camera carries a visible
  // region if the engine reports one. Otherwise ask for all of Japan.
  const handleMapLoaded = useCallback(() => {
    const camera = stateRef.current?.cameraPosition ?? INIT_CAMERA;
    setView({ bbox: boundsOf(camera) ?? JAPAN_BBOX, zoom: camera.zoom });
  }, []);

  const handleStateReady = useCallback((state: CommonMapViewState) => {
    stateRef.current = state;
  }, []);

  // Switching providers remounts the map; ask again for the new one.
  useEffect(() => {
    setSelected(null);
  }, [provider]);

  const selectPeriod = (next: Period) => {
    setPeriod(next);
    setSliderValue(next === 'year' ? year : month);
  };

  const billedMb = (result?.stats?.bytesBilled ?? 0) / 1e6;
  const status = error
    ? error
    : loading
      ? t({ en: 'Querying…', ja: '問い合わせ中…' })
      : result
        ? `${result.features.length.toLocaleString()} ${t({ en: 'cells', ja: 'セル' })} · geohash ${precision} · ` +
          `${t({ en: 'max', ja: '最大' })} ${max.toLocaleString()} · ${billedMb.toFixed(1)} MB` +
          (result.aggregate?.approximate.includes(measure)
            ? ` · ${t({ en: 'species counts are estimates', ja: '種の数は推定値' })}`
            : '')
        : '';

  return (
    <View style={styles.root}>
      <MapViewContainer
        provider={provider}
        cameraPosition={INIT_CAMERA}
        mapId="gbif-japan"
        style={styles.map}
        designTypes={{ maplibre: MapLibreDesign.OsmBrightJa }}
        onStateReady={handleStateReady}
        onMapLoaded={handleMapLoaded}
        onCameraMoveEnd={handleCamera}
        onMapClick={() => setSelected(null)}
      >
        <GeoJSONLayer state={layerState} features={features} />
        {selected ? (
          <InfoBubble position={selected.position}>
            <View style={styles.bubble}>
              <Text style={styles.bubbleTitle}>
                {t(TAXA[taxon])} · {t(MEASURES[measure])}: {selected.value.toLocaleString()}
              </Text>
              <Text style={styles.bubbleSub}>{t({ en: 'Most recorded here', ja: 'ここでよく記録された種' })}</Text>
              {selected.species === null ? (
                <Text style={styles.bubbleText}>{t({ en: 'Looking up species…', ja: '種を調べています…' })}</Text>
              ) : (
                selected.species.map((s) => (
                  <View key={s.name} style={styles.speciesRow}>
                    {s.info ? (
                      <Image source={s.info.icon} style={styles.speciesIcon} />
                    ) : (
                      <View style={styles.speciesIcon} />
                    )}
                    <View style={styles.speciesNames}>
                      <Text style={styles.speciesName}>{s.info?.commonName ?? s.name}</Text>
                      {s.info?.commonName ? <Text style={styles.speciesLatin}>{s.name}</Text> : null}
                    </View>
                    <Text style={styles.speciesCount}>{s.n.toLocaleString()}</Text>
                  </View>
                ))
              )}
              <Text style={styles.bubbleFoot}>{t({ en: 'Names: GBIF species API', ja: '和名: GBIF の種 API' })}</Text>
            </View>
          </InfoBubble>
        ) : null}
      </MapViewContainer>

      <View style={styles.panel}>
        <ScrollView contentContainerStyle={styles.panelContent}>
          <Text style={styles.title}>{t({ en: 'Biodiversity in Japan (GBIF)', ja: '日本の生物の観測記録（GBIF）' })}</Text>
          {!CLOUD_ENDPOINT ? (
            <Text style={styles.warning}>
              {t({
                en: 'Not configured: this page needs a MapConductor query proxy. Set EXPO_PUBLIC_MC_CLOUD_ENDPOINT in .env.local.',
                ja: '未設定: このページには MapConductor のクエリプロキシが必要です。.env.local に EXPO_PUBLIC_MC_CLOUD_ENDPOINT を設定してください。',
              })}
            </Text>
          ) : ATTESTATION_MODE === 'none' ? (
            <Text style={styles.note}>
              {t({
                en: 'No App Check token: only a proxy run with allowUnattested (the local policy) will answer.',
                ja: 'App Check トークンなし: allowUnattested（ローカル用ポリシー）のプロキシだけが応答します。',
              })}
            </Text>
          ) : null}
          <ChipRow
            options={Object.keys(TAXA) as Taxon[]}
            selected={taxon}
            label={(key) => t(TAXA[key])}
            onSelect={setTaxon}
          />
          <ChipRow
            options={Object.keys(MEASURES) as Measure[]}
            selected={measure}
            label={(key) => t(MEASURES[key])}
            onSelect={setMeasure}
          />
          <ChipRow
            options={Object.keys(PERIODS) as Period[]}
            selected={period}
            label={(key) => t(PERIODS[key])}
            onSelect={selectPeriod}
          />
          <Text style={styles.sliderLabel}>
            {period === 'year'
              ? `${t({ en: 'Year', ja: '年' })}: ${sliderValue}`
              : `${t({ en: 'Month', ja: '月' })}: ${sliderValue}`}
          </Text>
          <Slider
            key={period}
            value={period === 'year' ? year : month}
            minimumValue={period === 'year' ? 1980 : 1}
            maximumValue={period === 'year' ? 2025 : 12}
            step={1}
            onValueChange={(value) => setSliderValue(Math.round(value))}
            onSlidingComplete={(value) => {
              const rounded = Math.round(value);
              if (period === 'year') setYear(rounded);
              else setMonth(rounded);
            }}
          />
          <View style={styles.statusRow}>
            {loading ? <ActivityIndicator size="small" /> : null}
            <Text style={error ? styles.warning : styles.note}>{status}</Text>
          </View>
          <Text style={styles.note}>
            {t({
              en: 'Occurrence data: GBIF.org. Counts follow where people look as much as where species live.',
              ja: '観測データ：GBIF.org。記録の多さは、生物の多さだけでなく観察する人の多さも表します。',
            })}
          </Text>
        </ScrollView>
      </View>
    </View>
  );
}

function ChipRow<T extends string>({
  options,
  selected,
  label,
  onSelect,
}: {
  options: T[];
  selected: T;
  label: (key: T) => string;
  onSelect: (key: T) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((key) => (
        <TouchableOpacity
          key={key}
          style={[styles.chip, key === selected && styles.chipSelected]}
          onPress={() => onSelect(key)}
          accessibilityRole="button"
          accessibilityState={{ selected: key === selected }}
        >
          <Text style={[styles.chipText, key === selected && styles.chipTextSelected]}>{label(key)}</Text>
        </TouchableOpacity>
      ))}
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
    maxHeight: '55%',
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
  note: { flexShrink: 1, color: '#475569', fontSize: 12, lineHeight: 17, marginTop: 4 },
  warning: { flexShrink: 1, color: '#b45309', fontSize: 12, lineHeight: 17, marginTop: 4, ...semibold },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  chipSelected: { backgroundColor: '#1d4ed8', borderColor: '#1d4ed8' },
  chipText: { color: '#1f2937', fontSize: 12 },
  chipTextSelected: { color: '#ffffff', ...semibold },
  sliderLabel: { marginTop: 10, color: '#1f2937', fontSize: 13, ...semibold },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bubble: { width: 260, padding: 8, backgroundColor: '#ffffff' },
  bubbleTitle: { color: '#111827', fontSize: 13, fontWeight: '700' },
  bubbleSub: { color: '#666666', fontSize: 11, marginTop: 2, marginBottom: 6 },
  bubbleText: { color: '#111827', fontSize: 12 },
  bubbleFoot: { color: '#999999', fontSize: 10, marginTop: 4 },
  speciesRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 3 },
  speciesIcon: { width: 40, height: 40 },
  speciesNames: { flex: 1, minWidth: 0 },
  speciesName: { color: '#111827', fontSize: 12, ...semibold },
  speciesLatin: { color: '#777777', fontSize: 11, fontStyle: 'italic' },
  speciesCount: { color: '#555555', fontSize: 12 },
});
