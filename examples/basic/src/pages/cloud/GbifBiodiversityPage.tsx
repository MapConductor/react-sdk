import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    createGeoPoint,
    type GeoPoint,
    type MapCameraPosition,
    type MapDesignTypeInterface,
    type MapViewStateInterface,
} from '@mapconductor/js-sdk-core';
import { InfoBubble } from '@mapconductor/js-sdk-react';
import { GeoJSONLayer, GeoJSONLayerState, GeoJSONParser, colorArgb, type GeoJSONFeatureData } from '@mapconductor/react-geojson';
import { ControlPanel, SliderControl } from '../../components/ControlPanel';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';
import type { Phrase } from '../../samples/language';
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

/**
 * Some providers report the first camera before they know the visible
 * region. Until the map moves, assume a 1280 × 800 px view around the centre;
 * the next finished move replaces it with the real bounds.
 */
function estimatedBounds(camera: MapCameraPosition | null | undefined): BBox | null {
    const centre = camera?.position;
    if (!centre) return null;
    const degreesPerPx = 360 / 256 / 2 ** camera.zoom;
    const halfLon = 640 * degreesPerPx;
    const halfLat = 400 * degreesPerPx * Math.cos((centre.latitude * Math.PI) / 180);
    return [
        Math.max(-180, centre.longitude - halfLon),
        Math.max(-85, centre.latitude - halfLat),
        Math.min(180, centre.longitude + halfLon),
        Math.min(85, centre.latitude + halfLat),
    ];
}

interface View { bbox: BBox; zoom: number }

interface Selected { position: GeoPoint; cell: string; value: number; species: { name: string; n: number }[] | null }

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
    const { t } = useSampleI18n();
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
            .then(r => setSelected(s => s && s.cell === cell
                ? { ...s, species: r.features.map(f => ({ name: String(f.properties.species), n: Number(f.properties.n) })) }
                : s))
            .catch(() => setSelected(s => s && s.cell === cell ? { ...s, species: [] } : s));
    }, [measure, where]);

    // The layer state lives for the page; its click handler reads the latest filter through a ref.
    const selectCellRef = useRef(selectCell);
    selectCellRef.current = selectCell;
    const layerState = useMemo(() => new GeoJSONLayerState({ onClick: (f, p) => selectCellRef.current(f, p) }), []);

    const handleCamera = useCallback((camera: MapCameraPosition) => {
        const bbox = boundsOf(camera);
        if (bbox) setView({ bbox, zoom: camera.zoom });
    }, []);

    // The first camera push after the map loads carries the first visible region;
    // after that, only finished moves ask again.
    const handleFirstCamera = useCallback((camera: MapCameraPosition) => {
        const bbox = boundsOf(camera) ?? estimatedBounds(camera);
        if (bbox) setView(current => current ?? { bbox, zoom: camera.zoom });
    }, []);

    const handleStateReady = useCallback((state: MapViewStateInterface<MapDesignTypeInterface<unknown>>) => {
        handleFirstCamera(state.cameraPosition);
    }, [handleFirstCamera]);

    const handleMapClick = useCallback((point: GeoPoint) => {
        // Without a pixel tolerance the layer tests polygon interiors; with one
        // it only tests their edges.
        if (!layerState.processClick(point)) setSelected(null);
    }, [layerState]);

    const billedMb = (result?.stats?.bytesBilled ?? 0) / 1e6;

    return (
        <MapViewContainer
            initialCamera={INIT_CAMERA}
            onStateReady={handleStateReady}
            onCameraMove={handleFirstCamera}
            onCameraMoveEnd={handleCamera}
            onMapClick={handleMapClick}
        >
            <GeoJSONLayer state={layerState} features={features} />
            {selected && (
                <InfoBubble position={selected.position}>
                    <div style={{ minWidth: 180, fontSize: 13 }}>
                        <strong>{t(TAXA[taxon])} · {t(MEASURES[measure])}: {selected.value.toLocaleString()}</strong>
                        {selected.species === null
                            ? <p>{t({ en: 'Looking up species…', ja: '種を調べています…' })}</p>
                            : (
                                <ol style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                                    {selected.species.map(s => <li key={s.name}><i>{s.name}</i> ({s.n.toLocaleString()})</li>)}
                                </ol>
                            )}
                    </div>
                </InfoBubble>
            )}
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
