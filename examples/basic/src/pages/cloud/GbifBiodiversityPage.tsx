import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    createGeoPoint,
    type GeoPoint,
    type MapCameraPosition,
    type MapDesignTypeInterface,
    type MapViewStateInterface,
} from '@mapconductor/js-sdk-core';
import { InfoBubble, useMapLoaded } from '@mapconductor/js-sdk-react';
import { GeoJSONLayer, GeoJSONLayerState, GeoJSONParser, colorArgb, type GeoJSONFeatureData } from '@mapconductor/react-geojson';
import { ControlPanel, SliderControl } from '../../components/ControlPanel';
import { LoadingOverlay } from '../../components/LoadingOverlay';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';
import type { Phrase } from '../../samples/language';
import { describeTaxon, type Taxon as SpeciesInfo } from './taxa';
import { CLOUD_ENDPOINT, geohashBounds, geohashPrecisionForZoom, queryCloud, QueryError, type BBox, type QueryResult } from './gbifQuery';

/** All of Japan, from Hokkaido to Okinawa. */
const INIT_CAMERA = { lat: 36.5, lng: 137.5, zoom: 5 };

/** The proxy's policy allows geohash precision 2–7 for this source. */
const MIN_PRECISION = 2;
const MAX_PRECISION = 7;

type Taxon = 'Aves' | 'Insecta' | 'Mammalia';
type Measure = 'records' | 'species';
type Period = 'year' | 'month';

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
    month: { en: 'One month, 2010 onwards', ja: '月ごと（2010年以降）' },
};

const MONTHS: Phrase[] = [
    { en: 'January', ja: '1月' }, { en: 'February', ja: '2月' }, { en: 'March', ja: '3月' },
    { en: 'April', ja: '4月' }, { en: 'May', ja: '5月' }, { en: 'June', ja: '6月' },
    { en: 'July', ja: '7月' }, { en: 'August', ja: '8月' }, { en: 'September', ja: '9月' },
    { en: 'October', ja: '10月' }, { en: 'November', ja: '11月' }, { en: 'December', ja: '12月' },
];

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

interface View { bbox: BBox; zoom: number }

/**
 * Asks for the first cells once the map has loaded. Only then does the map's
 * camera carry the visible region: a page can see its state before the
 * engine has laid out the view, and no camera event fires until something
 * moves. useMapLoaded is a value, so a map reused across pages counts too.
 */
function FirstView({ state, onView }: {
    state: MapViewStateInterface<MapDesignTypeInterface<unknown>>;
    onView: (camera: MapCameraPosition) => void;
}) {
    const loaded = useMapLoaded();
    useEffect(() => {
        if (loaded) onView(state.cameraPosition);
    }, [loaded, state, onView]);
    return null;
}

interface SpeciesRow { name: string; n: number; info?: SpeciesInfo }

interface Selected { position: GeoPoint; cell: string; value: number; species: SpeciesRow[] | null }

/**
 * Where plants and animals have been recorded in Japan, from GBIF's
 * occurrence records in BigQuery, counted per geohash cell.
 *
 * The page never sees BigQuery: it asks a MapConductor query proxy for
 * "birds, 2024, counted per cell in this view", and the proxy answers from a
 * pre-aggregated table where it can. Moving the slider asks again; answers
 * already seen come from memory.
 */
export function GbifBiodiversityPage() {
    const { t, language } = useSampleI18n();
    const [view, setView] = useState<View | null>(null);
    const [taxon, setTaxon] = useState<Taxon>('Aves');
    const [measure, setMeasure] = useState<Measure>('records');
    const [period, setPeriod] = useState<Period>('year');
    const [year, setYear] = useState(2024);
    const [month, setMonth] = useState(5);
    const [result, setResult] = useState<QueryResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState<Selected | null>(null);
    const cache = useRef(new Map<string, QueryResult>());

    const precision = view ? geohashPrecisionForZoom(view.zoom, MIN_PRECISION, MAX_PRECISION) : MIN_PRECISION;
    const where = useMemo(() => whereOf(taxon, period, year, month), [taxon, period, year, month]);

    // One request per view and setting; repeats come from the cache.
    useEffect(() => {
        if (!view) return;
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
                .then(r => {
                    cache.current.set(key, r);
                    setResult(r);
                    setError(null);
                })
                .catch(e => {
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
        () => Math.max(1, ...(result?.features ?? []).map(f => Number(f.properties[measure] ?? 0))),
        [result, measure],
    );

    const features = useMemo<GeoJSONFeatureData[]>(() => {
        if (!result) return [];
        return GeoJSONParser.parseFeatures(JSON.stringify({ type: 'FeatureCollection', features: result.features })).map(f => {
            const value = Number(f.properties[measure] ?? 0);
            return { ...f, fillColor: colourFor(Math.max(1, value), max), strokeColor: colorArgb(60, 0, 0, 0), strokeWidth: 0.5 };
        });
    }, [result, measure, max]);

    // Tapping a cell asks for its most-recorded species: a second query, on the raw table.
    const selectCell = useCallback((feature: GeoJSONFeatureData, position: { latitude: number; longitude: number }) => {
        const cell = String(feature.properties.cell ?? '');
        if (!cell) return;
        const point = createGeoPoint({ latitude: position.latitude, longitude: position.longitude });
        setSelected({ position: point, cell, value: Number(feature.properties[measure] ?? 0), species: null });
        queryCloud({
            source: 'occurrences',
            bbox: geohashBounds(cell),
            where: ['all', where, ['!=', ['get', 'species'], null]],
            aggregate: { groupBy: [['get', 'species']], metrics: { n: ['count'] }, orderBy: [['n', 'desc']], limit: 5 },
        }, new AbortController().signal)
            .then(r => {
                const rows = r.features.map(f => ({ name: String(f.properties.species), n: Number(f.properties.n) }));
                const update = (species: SpeciesRow[]) => setSelected(s => s && s.cell === cell ? { ...s, species } : s);
                update(rows);
                // Plain names and pictures arrive a moment later from GBIF's species API.
                return Promise.all(rows.map(async row => ({ ...row, info: await describeTaxon(row.name, taxon, language) })))
                    .then(update);
            })
            .catch(() => setSelected(s => s && s.cell === cell ? { ...s, species: s.species ?? [] } : s));
    }, [measure, where, taxon, language]);

    // The layer state lives for the page; its click handler reads the latest filter through a ref.
    const selectCellRef = useRef(selectCell);
    selectCellRef.current = selectCell;
    const layerState = useMemo(() => new GeoJSONLayerState({ onClick: (f, p) => selectCellRef.current(f, p) }), []);

    const handleCamera = useCallback((camera: MapCameraPosition) => {
        const bbox = boundsOf(camera);
        if (bbox) setView({ bbox, zoom: camera.zoom });
    }, []);

    const [mapState, setMapState] = useState<MapViewStateInterface<MapDesignTypeInterface<unknown>> | null>(null);

    const handleMapClick = useCallback((point: GeoPoint) => {
        if (!layerState.processClick(point, 4, mapState?.cameraPosition.zoom)) setSelected(null);
    }, [layerState, mapState]);

    const billedMb = (result?.stats?.bytesBilled ?? 0) / 1e6;

    return (
        <MapViewContainer
            initialCamera={INIT_CAMERA}
            onStateReady={setMapState}
            onCameraMoveEnd={handleCamera}
            onMapClick={handleMapClick}
        >
            {mapState && <FirstView state={mapState} onView={handleCamera} />}
            <GeoJSONLayer state={layerState} features={features} />
            {selected && (
                <InfoBubble position={selected.position}>
                    <div style={{ minWidth: 220, fontSize: 13 }}>
                        <strong>{t(TAXA[taxon])} · {t(MEASURES[measure])}: {selected.value.toLocaleString()}</strong>
                        <div style={{ color: '#666', fontSize: 11, margin: '2px 0 6px' }}>
                            {t({ en: 'Most recorded here', ja: 'ここでよく記録された種' })}
                        </div>
                        {selected.species === null
                            ? <p>{t({ en: 'Looking up species…', ja: '種を調べています…' })}</p>
                            : selected.species.map(s => (
                                <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0' }}>
                                    {s.info
                                        ? <img src={s.info.iconUrl} alt="" width={40} height={40} style={{ flex: 'none' }} />
                                        : <span style={{ width: 40, height: 40, flex: 'none' }} />}
                                    <div style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
                                        <div style={{ fontWeight: 600 }}>{s.info?.commonName ?? <i>{s.name}</i>}</div>
                                        {s.info?.commonName && <div style={{ color: '#777', fontSize: 11 }}><i>{s.name}</i></div>}
                                    </div>
                                    <span style={{ color: '#555', fontVariantNumeric: 'tabular-nums' }}>{s.n.toLocaleString()}</span>
                                </div>
                            ))}
                        <div style={{ color: '#999', fontSize: 10, marginTop: 4 }}>
                            {t({ en: 'Names: GBIF species API', ja: '和名: GBIF の種 API' })}
                        </div>
                    </div>
                </InfoBubble>
            )}
            <LoadingOverlay visible={loading} text={t({ en: 'Querying BigQuery…', ja: 'BigQuery に問い合わせ中…' })} />
            <ControlPanel title={t({ en: 'Biodiversity in Japan (GBIF)', ja: '日本の生物の観測記録（GBIF）' })}>
                {!CLOUD_ENDPOINT && (
                    <p className="control-panel-note">
                        {t({
                            en: 'This page needs a MapConductor query proxy. Set VITE_MC_CLOUD_ENDPOINT.',
                            ja: 'このページには MapConductor のクエリプロキシが必要です。VITE_MC_CLOUD_ENDPOINT を設定してください。',
                        })}
                    </p>
                )}
                {(Object.keys(TAXA) as Taxon[]).map(key => (
                    <label className="checkbox-control" key={key}>
                        <input type="radio" name="gbif-taxon" data-testid={`gbif-taxon-${key}`} checked={taxon === key} onChange={() => setTaxon(key)} />
                        <span>{t(TAXA[key])}</span>
                    </label>
                ))}
                <hr />
                {(Object.keys(MEASURES) as Measure[]).map(key => (
                    <label className="checkbox-control" key={key}>
                        <input type="radio" name="gbif-measure" checked={measure === key} onChange={() => setMeasure(key)} />
                        <span>{t(MEASURES[key])}</span>
                    </label>
                ))}
                <hr />
                {(Object.keys(PERIODS) as Period[]).map(key => (
                    <label className="checkbox-control" key={key}>
                        <input type="radio" name="gbif-period" checked={period === key} onChange={() => setPeriod(key)} />
                        <span>{t(PERIODS[key])}</span>
                    </label>
                ))}
                {period === 'year' ? (
                    <SliderControl
                        label={t({ en: 'Year', ja: '年' })}
                        value={year}
                        min={1980}
                        max={2025}
                        step={1}
                        debounce={150}
                        format={v => v.toFixed(0)}
                        onChange={setYear}
                    />
                ) : (
                    <SliderControl
                        label={t({ en: 'Month', ja: '月' })}
                        value={month}
                        min={1}
                        max={12}
                        step={1}
                        debounce={150}
                        format={v => t(MONTHS[v - 1] ?? MONTHS[0])}
                        onChange={setMonth}
                    />
                )}
                <p className="control-panel-note">
                    {error
                        ? error
                        : loading
                            ? t({ en: 'Querying…', ja: '問い合わせ中…' })
                            : result
                                ? `${result.features.length.toLocaleString()} ${t({ en: 'cells', ja: 'セル' })} · geohash ${precision} · ${t({ en: 'max', ja: '最大' })} ${max.toLocaleString()} · ${billedMb.toFixed(1)} MB${result.aggregate?.approximate.includes(measure) ? ` · ${t({ en: 'species counts are estimates', ja: '種の数は推定値' })}` : ''}`
                                : ''}
                </p>
                <p className="control-panel-note">
                    {t({ en: 'Occurrence data:', ja: '観測データ：' })} <a href="https://www.gbif.org" target="_blank" rel="noreferrer">GBIF.org</a>
                    {' '}{t({
                        en: 'Counts follow where people look as much as where species live.',
                        ja: '記録の多さは、生物の多さだけでなく観察する人の多さも表します。',
                    })}
                </p>
            </ControlPanel>
        </MapViewContainer>
    );
}
