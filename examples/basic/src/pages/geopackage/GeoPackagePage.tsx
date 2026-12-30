import { useCallback, useEffect, useMemo, useState } from 'react';
import { GeoPackage, type GeoPackageContent } from '@mapconductor/js-sdk-core';
import { GeoPackageRasterLayer } from '@mapconductor/react-geopackage';
import { VectorTileLayer, type VectorTileFeature } from '@mapconductor/react-vectortile';
import { ControlPanel, SliderControl } from '../../components/ControlPanel';
import { GSI_ATTRIBUTION } from '../../gsiAttributions';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';
import type { Phrase } from '../../samples/language';

/**
 * The area around Tokyo Station in one 4.2 MB GeoPackage, two kinds of
 * layer side by side in `gpkg_contents`:
 *
 * - `tokyo_station`, tiles: aerial photographs, 3 km square, zooms 11-16.
 *   GSI's seamless aerial photo tiles through GDAL, with an alpha band
 *   (`gdalbuildvrt -addalpha`) so the edges are transparent rather than
 *   black, `TILING_SCHEME=GoogleMapsCompatible`, `TILE_FORMAT=AUTO`.
 * - `building`, `road`, `railway`, `waterarea`, `label`, features in
 *   EPSG:4326, 1.5 km square: GSI's experimental vector tiles at z16 through
 *   `ogr2ogr`, each with the R-tree GDAL writes.
 */
const URL = `${import.meta.env.BASE_URL}geopackage/tokyo-station.gpkg`;

const CAMERA = { lat: 35.6812, lng: 139.7671, zoom: 15 };

const GSI_VECTOR_ATTRIBUTION =
    '<a href="https://github.com/gsi-cyberjapan/experimental_bvmap" target="_blank" rel="noopener noreferrer">国土地理院ベクトルタイル提供実験</a>';

/** How each of the sample's feature tables is drawn; any other table gets {@link genericLayers}. */
const TABLE_LAYERS: Record<string, object[]> = {
    waterarea: [{ type: 'fill', paint: { 'fill-color': '#4aa3df', 'fill-opacity': 0.6 } }],
    building: [
        { type: 'fill', paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.45 } },
        { type: 'line', paint: { 'line-color': '#b45309', 'line-width': 0.8 } },
    ],
    road: [
        {
            type: 'line',
            layout: { 'line-cap': 'round', 'line-join': 'round' },
            paint: {
                'line-color': '#ffffff',
                'line-width': ['interpolate', ['linear'], ['zoom'], 14, 0.8, 18, ['+', 2, ['coalesce', ['get', 'rnkWidth'], 0]]],
            },
        },
    ],
    railway: [
        { type: 'line', paint: { 'line-color': '#1f2937', 'line-width': 2 } },
        { type: 'line', paint: { 'line-color': '#ffffff', 'line-width': 1, 'line-dasharray': [4, 4] } },
    ],
    label: [
        {
            type: 'symbol',
            minzoom: 15,
            // Drawn into the tiles, so between zoom levels it is scaled with
            // them (down to 0.71x): sized to stay readable there.
            layout: { 'text-field': ['get', 'knj'], 'text-font': ['NotoSansJP-Regular'], 'text-size': 16 },
            paint: { 'text-color': '#111827', 'text-halo-color': '#ffffff', 'text-halo-width': 2 },
        },
    ],
};

function genericLayers(): object[] {
    return [
        { type: 'fill', filter: ['==', '$type', 'Polygon'], paint: { 'fill-color': '#8b5cf6', 'fill-opacity': 0.4 } },
        { type: 'line', filter: ['==', '$type', 'LineString'], paint: { 'line-color': '#8b5cf6', 'line-width': 2 } },
        { type: 'circle', filter: ['==', '$type', 'Point'], paint: { 'circle-color': '#8b5cf6', 'circle-radius': 4 } },
    ];
}

/** A style drawing `tables` of the GeoPackage at `URL`, a source layer each. */
function featureStyle(tables: string[]): object {
    return {
        version: 8,
        glyphs: 'https://gsi-cyberjapan.github.io/optimal_bvmap/glyphs/{fontstack}/{range}.pbf',
        sources: {
            gpkg: {
                type: 'vector',
                url: `geopackage://${URL}`,
                attribution: GSI_VECTOR_ATTRIBUTION,
            },
        },
        layers: tables.flatMap((table) =>
            (TABLE_LAYERS[table] ?? genericLayers()).map((layer, i) => ({
                id: `${table}-${i}`,
                source: 'gpkg',
                'source-layer': table,
                ...layer,
            })),
        ),
    };
}

const OPACITY: Phrase = {
    en: 'Aerial photo opacity',
    ja: '空中写真の透明度',
    'es-419': 'Opacidad de la foto aérea',
    de: 'Deckkraft des Luftbilds',
    th: 'ความทึบของภาพถ่ายทางอากาศ',
    hi: 'हवाई फ़ोटो की अपारदर्शिता',
};

const LAYERS: Phrase = {
    en: 'Layers in gpkg_contents',
    ja: 'gpkg_contents のレイヤー',
    'es-419': 'Capas en gpkg_contents',
    de: 'Ebenen in gpkg_contents',
    th: 'เลเยอร์ใน gpkg_contents',
    hi: 'gpkg_contents की लेयर',
};

const CAPTION: Phrase = {
    en: 'One .gpkg read with HTTP Range requests: tiles as they are stored, features cut into vector tiles in the browser',
    ja: '1 つの .gpkg を HTTP Range で読み込み：タイルは格納されたまま、地物はブラウザでベクタータイルに',
    'es-419': 'Un .gpkg leído con peticiones HTTP Range: teselas tal como están, entidades cortadas en teselas vectoriales en el navegador',
    de: 'Eine .gpkg per HTTP Range gelesen: Kacheln wie gespeichert, Features im Browser zu Vektorkacheln geschnitten',
    th: 'อ่าน .gpkg ไฟล์เดียวด้วย HTTP Range: ไทล์ตามที่เก็บไว้ ฟีเจอร์ตัดเป็นเวกเตอร์ไทล์ในเบราว์เซอร์',
    hi: 'एक .gpkg HTTP Range से पढ़ी गई: टाइलें जैसी संग्रहीत हैं, फ़ीचर ब्राउज़र में वेक्टर टाइलों में काटे गए',
};

/**
 * Shows every layer of a GeoPackage on whichever map is chosen: its tile
 * table with `GeoPackageRasterLayer`, its feature tables with
 * `VectorTileLayer` and a `geopackage://` source.
 *
 * The file is SQLite, and only the pages that the visible tiles need are
 * read: tiles by their key, features through each table's R-tree.
 */
export function GeoPackagePage() {
    const { t } = useSampleI18n();
    const [opacity, setOpacity] = useState(1);
    const [contents, setContents] = useState<readonly GeoPackageContent[]>([]);
    const [hidden, setHidden] = useState<Record<string, boolean>>({});
    const [messages, setMessages] = useState<string[]>([]);
    // The feature a click hit (VectorTileLayer's onClick reads the file's index near the point).
    const [picked, setPicked] = useState<VectorTileFeature | null>(null);
    const onFeatureClick = useCallback((feature: VectorTileFeature) => setPicked(feature), []);
    const report = useCallback((message: string) => setMessages((current) => [...current, message].slice(-3)), []);
    const onError = useCallback((error: unknown) => report(`the tiles could not be shown: ${String(error)}`), [report]);
    const onDiagnostics = useCallback(
        (lines: string[]) => lines.filter((line) => /GeoPackage|could not/.test(line)).forEach(report),
        [report],
    );

    // What the file holds, from gpkg_contents: a few pages at the start of the file.
    useEffect(() => {
        let cancelled = false;
        GeoPackage.open(URL)
            .then((geoPackage) => {
                if (!cancelled) setContents(geoPackage.contents());
            })
            .catch((error: unknown) => report(`the GeoPackage could not be opened: ${String(error)}`));
        return () => {
            cancelled = true;
        };
    }, [report]);

    // Kept mounted and hidden rather than unmounted, so showing it again
    // refetches nothing; the features stay above it by their zIndex.
    const tileTable = contents.find((content) => content.dataType === 'tiles');
    const featureTables = contents
        .filter((content) => content.dataType === 'features' && !hidden[content.tableName])
        .map((content) => content.tableName);
    const featureKey = featureTables.join(',');
    const style = useMemo(() => featureStyle(featureKey ? featureKey.split(',') : []), [featureKey]);

    return (
        <MapViewContainer initialCamera={CAMERA}>
            {tileTable ? (
                <GeoPackageRasterLayer
                    url={URL}
                    table={tileTable.tableName}
                    attribution={GSI_ATTRIBUTION}
                    opacity={opacity}
                    visible={!hidden[tileTable.tableName]}
                    onError={onError}
                />
            ) : null}
            {featureTables.length > 0 ? <VectorTileLayer style={style} zIndex={1} onDiagnostics={onDiagnostics} onClick={onFeatureClick} /> : null}
            <ControlPanel title="GeoPackage">
                <SliderControl label={t(OPACITY)} value={opacity} min={0} max={1} onChange={setOpacity} />
                <p className="control-panel-note">{t(LAYERS)}</p>
                {contents.map((content) => (
                    <label className="checkbox-control" key={content.tableName}>
                        <input
                            type="checkbox"
                            checked={!hidden[content.tableName]}
                            onChange={(event) =>
                                setHidden((current) => ({ ...current, [content.tableName]: !event.target.checked }))
                            }
                        />
                        <span>
                            {content.tableName} <small>({content.dataType})</small>
                        </span>
                    </label>
                ))}
                <p className="control-panel-note">{t(CAPTION)}</p>
                {picked ? (
                    <p className="control-panel-note" data-testid="geopackage-picked">
                        {picked.sourceLayer} #{String(picked.id)}
                        {typeof picked.properties.knj === 'string' ? ` ${picked.properties.knj}` : ''}
                        {picked.properties.ftCode !== undefined ? ` (ftCode ${String(picked.properties.ftCode)})` : ''}
                    </p>
                ) : null}
                {messages.map((message, i) => (
                    <p className="control-panel-note" style={{ color: '#b91c1c' }} key={i}>
                        {message}
                    </p>
                ))}
            </ControlPanel>
        </MapViewContainer>
    );
}
