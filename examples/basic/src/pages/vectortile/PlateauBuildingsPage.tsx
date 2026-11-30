import { useMemo, useState } from 'react';
import { VectorTileLayer } from '@mapconductor/react-vectortile';
import { ControlPanel, SliderControl } from '../../components/ControlPanel';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';
import type { Phrase } from '../../samples/language';

/**
 * Between Tokyo Station and the Arakawa: the high-rises of Marunouchi on one
 * side, the low-lying wards the river would flood on the other.
 */
const INIT_CAMERA = { lat: 35.6865, lng: 139.7830, zoom: 14 };

/**
 * Buildings of Tokyo's 23 wards from Project PLATEAU (MLIT's 3D city model,
 * CityGML 2020), converted to Mapbox Vector Tiles by Indigo and served from
 * their GitHub Pages. Read straight from there: the conversion carries no
 * licence of its own, so the tiles are not copied into this repository.
 *
 * One layer, `bldg`, zoom 10–16. Every building carries its measured height
 * and, where it applies, the projected flood depth for the Arakawa and the
 * Kanda river -- data a basemap does not have.
 */
const TILES = 'https://indigo-lab.github.io/plateau-tokyo23ku-building-mvt-2020/{z}/{x}/{y}.pbf';
const ATTRIBUTION =
    '<a href="https://www.geospatial.jp/ckan/dataset/plateau-tokyo23ku-citygml-2020">3D都市モデル（Project PLATEAU）東京都23区（CityGML 2020年度）</a> / ' +
    '<a href="https://github.com/indigo-lab/plateau-tokyo23ku-building-mvt-2020">indigo-lab</a>';

const HEIGHT = 'measuredHeight';
/** Projected depth (m) if the Arakawa floods at the maximum assumed scale. */
const ARAKAWA_DEPTH = '荒川水系荒川洪水浸水想定区域（想定最大規模）>浸水深';

type Mode = 'height' | 'flood';

/** Height bands, low to high. */
const HEIGHT_STOPS: [number, string][] = [
    [0, '#ffffcc'],
    [10, '#a1dab4'],
    [30, '#41b6c4'],
    [60, '#2c7fb8'],
    [120, '#253494'],
    [200, '#7a0177'],
];

/**
 * Flood depth, shallow to deep. Japanese hazard maps use a paler scale meant
 * for paper; over a busy basemap it disappears, so this one runs from yellow
 * through red to purple and keeps the same bands.
 */
const DEPTH_STOPS: [number, string][] = [
    [0, '#ffe74c'],
    [0.5, '#ffa53a'],
    [3, '#f4511e'],
    [5, '#d81b60'],
    [10, '#8e24aa'],
    [20, '#4a148c'],
];

function legendOf(stops: [number, string][], unit: string) {
    return stops.map(([value, colour], index) => {
        const next = stops[index + 1]?.[0];
        return { colour, label: next === undefined ? `${value} ${unit} +` : `${value} – ${next} ${unit}` };
    });
}

/**
 * The whole style, written here rather than fetched: one vector source, one
 * fill layer whose colour is an expression over a building's own attributes.
 * Changing a knob replaces the style and re-rasterises the tiles already in
 * memory -- nothing is fetched again.
 */
function plateauStyle(mode: Mode, threshold: number): object {
    // `get` on an attribute a building does not have yields null; coalesce
    // keeps the comparison numeric instead of failing the whole filter.
    const value = ['coalesce', ['get', mode === 'height' ? HEIGHT : ARAKAWA_DEPTH], -1];
    const stops = mode === 'height' ? HEIGHT_STOPS : DEPTH_STOPS;
    const colour = ['step', value, stops[0][1], ...stops.slice(1).flatMap(([v, c]) => [v, c])];

    // A white wash over the provider's map: the buildings are the point here,
    // and the basemap's own colours compete with them.
    const layers: object[] = [
        { id: 'wash', type: 'background', paint: { 'background-color': 'rgba(255,255,255,0.6)' } },
    ];
    if (mode === 'flood') {
        // Every building in grey first, so the flooded ones read against the rest.
        layers.push({
            id: 'buildings-dry',
            type: 'fill',
            source: 'plateau',
            'source-layer': 'bldg',
            paint: { 'fill-color': '#9e9e9e', 'fill-opacity': 0.5 },
        });
    }
    layers.push({
        id: 'buildings',
        type: 'fill',
        source: 'plateau',
        'source-layer': 'bldg',
        filter: ['>=', value, mode === 'height' ? threshold : Math.max(threshold, 0.01)],
        paint: { 'fill-color': colour, 'fill-outline-color': 'rgba(0,0,0,0.25)' },
    });

    return {
        version: 8,
        sources: {
            plateau: {
                type: 'vector',
                tiles: [TILES],
                minzoom: 10,
                maxzoom: 16,
                attribution: ATTRIBUTION,
            },
        },
        layers,
    };
}

const MODE_LABELS: Record<Mode, Phrase> = {
    height: { en: 'Building height', ja: '建物の高さ', 'es-419': 'Altura del edificio', de: 'Gebäudehöhe', th: 'ความสูงอาคาร', hi: 'इमारत की ऊँचाई' },
    flood: {
        en: 'Flood depth if the Arakawa floods',
        ja: '荒川が氾濫したときの浸水深',
        'es-419': 'Profundidad de inundación si se desborda el Arakawa',
        de: 'Überflutungstiefe bei Hochwasser des Arakawa',
        th: 'ความลึกน้ำท่วมหากแม่น้ำอารากาวะล้น',
        hi: 'अराकावा में बाढ़ आने पर जलभराव की गहराई',
    },
};

/**
 * A vector tile layer that shows data rather than a basemap.
 *
 * The provider's own map stays underneath; the buildings are drawn on top as
 * an ordinary raster layer, coloured by what each one carries in its
 * properties. That works the same on backends that cannot read a vector
 * style at all.
 */
export function PlateauBuildingsPage() {
    const { t } = useSampleI18n();
    const [mode, setMode] = useState<Mode>('height');
    const [minHeight, setMinHeight] = useState(0);
    const [minDepth, setMinDepth] = useState(0);
    const [opacity, setOpacity] = useState(0.85);
    const [diagnostics, setDiagnostics] = useState<string[]>([]);

    const threshold = mode === 'height' ? minHeight : minDepth;
    const style = useMemo(() => plateauStyle(mode, threshold), [mode, threshold]);
    const legend = mode === 'height' ? legendOf(HEIGHT_STOPS, 'm') : legendOf(DEPTH_STOPS, 'm');

    return (
        <MapViewContainer initialCamera={INIT_CAMERA}>
            <VectorTileLayer style={style} opacity={opacity} onDiagnostics={setDiagnostics} />
            <ControlPanel
                title={t({
                    en: 'Tokyo buildings (PLATEAU)',
                    ja: '東京23区の建物（PLATEAU）',
                    'es-419': 'Edificios de Tokio (PLATEAU)',
                    de: 'Gebäude in Tokio (PLATEAU)',
                    th: 'อาคารในโตเกียว (PLATEAU)',
                    hi: 'टोक्यो की इमारतें (PLATEAU)',
                })}
            >
                {(Object.keys(MODE_LABELS) as Mode[]).map((key) => (
                    <label className="checkbox-control" key={key}>
                        <input
                            type="radio"
                            name="plateau-mode"
                            data-testid={`plateau-mode-${key}`}
                            checked={mode === key}
                            onChange={() => setMode(key)}
                        />
                        <span>{t(MODE_LABELS[key])}</span>
                    </label>
                ))}
                {mode === 'height' ? (
                    <SliderControl
                        label={t({
                            en: 'Only buildings at least this tall (m)',
                            ja: 'この高さ以上の建物だけ（m）',
                            'es-419': 'Solo edificios de al menos esta altura (m)',
                            de: 'Nur Gebäude ab dieser Höhe (m)',
                            th: 'เฉพาะอาคารที่สูงอย่างน้อยเท่านี้ (ม.)',
                            hi: 'केवल इतनी ऊँची इमारतें (मी)',
                        })}
                        value={minHeight}
                        min={0}
                        max={150}
                        step={5}
                        format={(value) => value.toFixed(0)}
                        onChange={setMinHeight}
                    />
                ) : (
                    <SliderControl
                        label={t({
                            en: 'Only buildings flooded at least this deep (m)',
                            ja: 'この深さ以上浸かる建物だけ（m）',
                            'es-419': 'Solo edificios inundados al menos a esta profundidad (m)',
                            de: 'Nur Gebäude, die mindestens so tief überflutet werden (m)',
                            th: 'เฉพาะอาคารที่น้ำท่วมลึกอย่างน้อยเท่านี้ (ม.)',
                            hi: 'केवल इतनी गहराई तक डूबने वाली इमारतें (मी)',
                        })}
                        value={minDepth}
                        min={0}
                        max={10}
                        step={0.5}
                        format={(value) => value.toFixed(1)}
                        onChange={setMinDepth}
                    />
                )}
                <SliderControl
                    label={t({
                        en: 'Opacity',
                        ja: '透明度',
                        'es-419': 'Opacidad',
                        de: 'Deckkraft',
                        th: 'ความทึบ',
                        hi: 'अपारदर्शिता',
                    })}
                    value={opacity}
                    min={0}
                    max={1}
                    onChange={setOpacity}
                />
                <ul className="plateau-legend" style={{ listStyle: 'none', margin: '8px 0', padding: 0 }}>
                    {legend.map(({ colour, label }) => (
                        <li key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                            <span
                                style={{
                                    width: 14,
                                    height: 14,
                                    background: colour,
                                    border: '1px solid rgba(0,0,0,0.25)',
                                    flex: 'none',
                                }}
                            />
                            {label}
                        </li>
                    ))}
                </ul>
                <p className="control-panel-note">
                    {t({
                        en: 'Each building is coloured by its own attributes in the vector tiles: the measured height, or the projected depth if the Arakawa floods at the maximum assumed scale. Moving a slider re-rasterises the tiles already fetched. Buildings appear from zoom 10.',
                        ja: '建物ごとに、ベクタータイルが持つ属性で色を塗っています。実測の高さと、荒川が想定最大規模で氾濫したときの浸水深です。スライダーを動かしても、取得済みのタイルを塗り直すだけです。建物はズーム 10 から表示されます。',
                        'es-419': 'Cada edificio se colorea según sus propios atributos en las teselas vectoriales: la altura medida o la profundidad prevista si el Arakawa se desborda a la escala máxima supuesta. Mover un control solo vuelve a rasterizar las teselas ya descargadas. Los edificios aparecen desde el zoom 10.',
                        de: 'Jedes Gebäude wird nach seinen eigenen Attributen in den Vektorkacheln eingefärbt: der gemessenen Höhe oder der erwarteten Tiefe bei einem Arakawa-Hochwasser im angenommenen Höchstausmaß. Ein Regler rastert nur die bereits geladenen Kacheln neu. Gebäude erscheinen ab Zoom 10.',
                        th: 'อาคารแต่ละหลังระบายสีตามแอตทริบิวต์ของตัวเองในเวกเตอร์ไทล์ ได้แก่ ความสูงที่วัดได้ หรือความลึกน้ำท่วมที่คาดการณ์หากแม่น้ำอารากาวะล้นในระดับสูงสุดที่สมมติไว้ การเลื่อนแถบเลื่อนจะวาดไทล์ที่ดาวน์โหลดไว้แล้วใหม่เท่านั้น อาคารแสดงตั้งแต่ซูม 10',
                        hi: 'हर इमारत को वेक्टर टाइल में उसकी अपनी विशेषताओं से रंगा गया है: मापी गई ऊँचाई, या अराकावा में अधिकतम अनुमानित बाढ़ आने पर अनुमानित गहराई। स्लाइडर हिलाने पर केवल पहले से लाई गई टाइलें दोबारा रैस्टराइज़ होती हैं। इमारतें ज़ूम 10 से दिखती हैं।',
                    })}
                </p>
                <p className="control-panel-note">
                    {t({
                        en: 'Data: 3D city model (Project PLATEAU), Tokyo 23 wards (CityGML FY2020), MLIT. Vector tiles: indigo-lab.',
                        ja: 'データ：3D都市モデル（Project PLATEAU）東京都23区（CityGML 2020年度）、国土交通省。ベクタータイル：indigo-lab。',
                        'es-419': 'Datos: modelo urbano 3D (Project PLATEAU), 23 distritos de Tokio (CityGML 2020), MLIT. Teselas vectoriales: indigo-lab.',
                        de: 'Daten: 3D-Stadtmodell (Project PLATEAU), Tokios 23 Bezirke (CityGML 2020), MLIT. Vektorkacheln: indigo-lab.',
                        th: 'ข้อมูล: แบบจำลองเมือง 3 มิติ (Project PLATEAU) 23 เขตของโตเกียว (CityGML ปี 2020) กระทรวง MLIT เวกเตอร์ไทล์: indigo-lab',
                        hi: 'डेटा: 3D सिटी मॉडल (Project PLATEAU), टोक्यो के 23 वार्ड (CityGML 2020), MLIT। वेक्टर टाइल: indigo-lab।',
                    })}
                </p>
                {diagnostics.length > 0 ? (
                    <p className="control-panel-note">{diagnostics.join(' / ')}</p>
                ) : null}
            </ControlPanel>
        </MapViewContainer>
    );
}
