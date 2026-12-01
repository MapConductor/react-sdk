import { useEffect, useMemo, useState } from 'react';
import { GeoJSONLayer, GeoJSONLayerState, GeoJSONParser, colorArgb, type GeoJSONFeatureData } from '@mapconductor/react-geojson';
import { VectorTileLayer } from '@mapconductor/react-vectortile';
import { ControlPanel, SliderControl } from '../../components/ControlPanel';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';

/**
 * The low-lying wards east of the Arakawa: Adachi, Katsushika, Edogawa and
 * Koto, where most of the buildings in the flood projection stand.
 */
const INIT_CAMERA = { lat: 35.715, lng: 139.835, zoom: 13 };

/**
 * Buildings of Tokyo's 23 wards from Project PLATEAU (MLIT's 3D city model,
 * CityGML 2020), converted to Mapbox Vector Tiles by Indigo and served from
 * their GitHub Pages. Read straight from there: the conversion carries no
 * licence of its own, so the tiles are not copied into this repository.
 *
 * One layer, `bldg`, zoom 10–16. Each building in the projected area carries
 * the depth its site would flood to if the Arakawa broke its banks at the
 * maximum assumed scale -- data a basemap does not have.
 */
const TILES = 'https://indigo-lab.github.io/plateau-tokyo23ku-building-mvt-2020/{z}/{x}/{y}.pbf';
const ATTRIBUTION =
    '<a href="https://www.geospatial.jp/ckan/dataset/plateau-tokyo23ku-citygml-2020">3D都市モデル（Project PLATEAU）東京都23区（CityGML 2020年度）</a> / ' +
    '<a href="https://github.com/indigo-lab/plateau-tokyo23ku-building-mvt-2020">indigo-lab</a>';

/**
 * The area the Arakawa would flood at the maximum assumed scale, from MLIT's
 * National Land Numerical Information (A31a, flood inundation areas, CC BY
 * 4.0), clipped to eastern Tokyo and resampled from its ~5 m grid to a
 * ~45 m one, then traced back into one polygon per projected depth rank
 * (197 KB gzipped). A seamless polygon per rank, rather than one per cell,
 * keeps translucent fills from showing the grid.
 */
const FLOOD_AREA_URL = `${import.meta.env.BASE_URL}arakawa/flood-l2.geojson`;

/** A representative final depth (m) for each rank: 0–0.5, 0.5–3, 3–5, 5–10, 10–20 m. */
const RANK_DEPTH: Record<number, number> = { 1: 0.25, 2: 1.75, 3: 4, 4: 7.5, 5: 15 };

/**
 * How the water fills in. The projection gives each place only its final
 * depth, not when the water arrives, so the page assumes that the deepest
 * places are the lowest ground and fill first: at progress p a place is under
 * water once its final depth passes (1 - p) × FILL_RANGE, and stands in (its
 * depth - that line) of it. At p = 1 every place shows its projected depth.
 */
const FILL_RANGE = 6;

/** Water depth at a building, shallow to deep, with what it means for a house. */
const DEPTH_STOPS: { depth: number; colour: string; meaning: Record<string, string> }[] = [
    { depth: 0, colour: '#c6dbef', meaning: { en: 'up to the knees', ja: 'ひざまで' } },
    { depth: 0.5, colour: '#6baed6', meaning: { en: 'over the ground floor', ja: '1階の床上' } },
    { depth: 3, colour: '#2171b5', meaning: { en: 'up to the second floor', ja: '2階の床まで' } },
    { depth: 5, colour: '#08306b', meaning: { en: 'over the second floor', ja: '2階の床より上' } },
];

/**
 * The buildings, written here rather than fetched: the town the water spreads
 * through. It never changes, so the vector tiles are rasterised once.
 */
const BUILDINGS_STYLE: object = {
    version: 8,
    sources: {
        plateau: { type: 'vector', tiles: [TILES], minzoom: 10, maxzoom: 16, attribution: ATTRIBUTION },
    },
    layers: [
        // A white wash over the provider's map, so the water reads first.
        { id: 'wash', type: 'background', paint: { 'background-color': 'rgba(255,255,255,0.45)' } },
        {
            id: 'buildings',
            type: 'fill',
            source: 'plateau',
            'source-layer': 'bldg',
            paint: { 'fill-color': '#8a8a8a', 'fill-opacity': 0.55 },
        },
    ],
};

/** The colour for a water depth, interpolated between the legend's stops. */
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
 * What happens to the low-lying wards if the Arakawa floods at the maximum
 * assumed scale, building by building.
 *
 * The provider's own map stays underneath; the buildings are drawn on top as
 * an ordinary raster layer, coloured from what each one carries in its
 * properties. That works the same on backends that cannot read a vector
 * style at all.
 */
export function PlateauBuildingsPage() {
    const { t, language } = useSampleI18n();
    const [progress, setProgress] = useState(1);
    const [opacity, setOpacity] = useState(0.9);
    const [diagnostics, setDiagnostics] = useState<string[]>([]);
    const [area, setArea] = useState<GeoJSONFeatureData[]>([]);
    const [areaError, setAreaError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        fetch(FLOOD_AREA_URL, { signal: controller.signal })
            .then((response) => response.text())
            .then((text) => setArea(GeoJSONParser.parseFeatures(text)))
            .catch((reason) => {
                if (!controller.signal.aborted) setAreaError(String(reason));
            });
        return () => controller.abort();
    }, []);

    // No outlines: the rectangles tile the area, and their edges would draw a grid.
    const areaLayer = useMemo(() => new GeoJSONLayerState({ strokeWidth: 0, strokeColor: 0 }), []);

    // Each place is under water once its depth passes the falling water line.
    const water = useMemo(() => {
        const waterLine = (1 - progress) * FILL_RANGE;
        return area.flatMap((feature) => {
            const depthNow = (RANK_DEPTH[Number(feature.properties.rank)] ?? 0) - waterLine;
            return depthNow > 0 ? [{ ...feature, fillColor: depthColour(depthNow) }] : [];
        });
    }, [area, progress]);

    const meaningOf = (stop: (typeof DEPTH_STOPS)[number]) => stop.meaning[language] ?? stop.meaning.en;

    return (
        <MapViewContainer initialCamera={INIT_CAMERA}>
            <VectorTileLayer style={BUILDINGS_STYLE} opacity={opacity} onDiagnostics={setDiagnostics} />
            <GeoJSONLayer state={areaLayer} features={water} />
            <ControlPanel
                title={t({
                    en: 'If the Arakawa floods (PLATEAU)',
                    ja: '荒川が氾濫したら（PLATEAU）',
                    'es-419': 'Si el Arakawa se desborda (PLATEAU)',
                    de: 'Wenn der Arakawa über die Ufer tritt (PLATEAU)',
                    th: 'หากแม่น้ำอารากาวะล้น (PLATEAU)',
                    hi: 'अगर अराकावा में बाढ़ आए (PLATEAU)',
                })}
            >
                <SliderControl
                    label={t({
                        en: 'Flood progress',
                        ja: '浸水の進み具合',
                        'es-419': 'Avance de la inundación',
                        de: 'Fortschritt der Überflutung',
                        th: 'ความคืบหน้าของน้ำท่วม',
                        hi: 'बाढ़ की प्रगति',
                    })}
                    value={progress}
                    min={0}
                    max={1}
                    step={0.05}
                    // Each step re-rasterises every visible tile, so wait for the slider to settle.
                    debounce={250}
                    format={(value) => `${Math.round(value * 100)}%`}
                    onChange={setProgress}
                />
                <ul className="plateau-legend" style={{ listStyle: 'none', margin: '8px 0', padding: 0 }}>
                    {DEPTH_STOPS.map((stop, index) => {
                        const next = DEPTH_STOPS[index + 1]?.depth;
                        const range = next === undefined ? `${stop.depth} m +` : `${stop.depth} – ${next} m`;
                        return (
                            <li key={stop.depth} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                                <span
                                    style={{
                                        width: 14,
                                        height: 14,
                                        background: stop.colour,
                                        border: '1px solid rgba(0,0,0,0.25)',
                                        flex: 'none',
                                    }}
                                />
                                {range} · {meaningOf(stop)}
                            </li>
                        );
                    })}
                </ul>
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
                <p className="control-panel-note">
                    {t({
                        en: 'At 100% the blue area is the flood MLIT projects for the Arakawa at the maximum assumed scale, shaded by depth. The build-up is simplified: the projection has no arrival times, so the deepest places, the lowest ground, are assumed to fill first. In the deepest areas the water is projected to stay for more than two weeks.',
                        ja: '100% のとき、青い範囲が、国土交通省が想定する荒川の最大規模の洪水での浸水域で、色の濃さが浸水深です。途中の様子は簡略化した表現です。想定には水が届く時刻がないので、浸水深の深い場所ほど低い土地とみなし、そこから水が満ちていくとしています。最も深い地域では、水が2週間以上引かないと想定されています。',
                        'es-419': 'Al 100% el área azul es la inundación que el MLIT prevé para el Arakawa a la escala máxima supuesta, sombreada según la profundidad. El avance es una simplificación: la previsión no incluye tiempos de llegada, así que se supone que los lugares más profundos, el terreno más bajo, se llenan primero. En las zonas más profundas se prevé que el agua permanezca más de dos semanas.',
                        de: 'Bei 100 % ist die blaue Fläche das Hochwasser, das das MLIT für den Arakawa im angenommenen Höchstausmaß erwartet, nach Tiefe schattiert. Der Verlauf ist vereinfacht: Die Prognose enthält keine Ankunftszeiten, daher wird angenommen, dass die tiefsten Stellen, das niedrigste Gelände, zuerst volllaufen. In den tiefsten Gebieten soll das Wasser mehr als zwei Wochen stehen bleiben.',
                        th: 'ที่ 100% พื้นที่สีน้ำเงินคือพื้นที่น้ำท่วมที่กระทรวง MLIT คาดการณ์สำหรับแม่น้ำอารากาวะในระดับสูงสุดที่สมมติไว้ โดยความเข้มของสีแสดงความลึก ส่วนลำดับการท่วมเป็นการแสดงอย่างง่าย เพราะการคาดการณ์ไม่มีเวลาที่น้ำมาถึง จึงสมมติว่าจุดที่ลึกที่สุดซึ่งเป็นพื้นที่ต่ำที่สุดจะท่วมก่อน ในพื้นที่ที่ลึกที่สุดคาดว่าน้ำจะขังนานกว่าสองสัปดาห์',
                        hi: '100% पर नीला क्षेत्र वह बाढ़ है जिसका MLIT अराकावा के लिए अधिकतम अनुमानित स्तर पर अनुमान लगाता है, गहराई के अनुसार रंगा हुआ। बीच की स्थिति सरल रूप है: अनुमान में पानी पहुँचने का समय नहीं है, इसलिए माना गया है कि सबसे गहरे स्थान, यानी सबसे नीची ज़मीन, पहले भरते हैं। सबसे गहरे इलाकों में पानी दो सप्ताह से अधिक रुकने का अनुमान है।',
                    })}
                </p>
                <p className="control-panel-note">
                    {t({
                        en: 'Data: 3D city model (Project PLATEAU), Tokyo 23 wards (CityGML FY2020), MLIT. Vector tiles: indigo-lab. Buildings appear from zoom 10.',
                        ja: 'データ：3D都市モデル（Project PLATEAU）東京都23区（CityGML 2020年度）、国土交通省。ベクタータイル：indigo-lab。建物はズーム 10 から表示されます。',
                        'es-419': 'Datos: modelo urbano 3D (Project PLATEAU), 23 distritos de Tokio (CityGML 2020), MLIT. Teselas vectoriales: indigo-lab. Los edificios aparecen desde el zoom 10.',
                        de: 'Daten: 3D-Stadtmodell (Project PLATEAU), Tokios 23 Bezirke (CityGML 2020), MLIT. Vektorkacheln: indigo-lab. Gebäude erscheinen ab Zoom 10.',
                        th: 'ข้อมูล: แบบจำลองเมือง 3 มิติ (Project PLATEAU) 23 เขตของโตเกียว (CityGML ปี 2020) กระทรวง MLIT เวกเตอร์ไทล์: indigo-lab อาคารแสดงตั้งแต่ซูม 10',
                        hi: 'डेटा: 3D सिटी मॉडल (Project PLATEAU), टोक्यो के 23 वार्ड (CityGML 2020), MLIT। वेक्टर टाइल: indigo-lab। इमारतें ज़ूम 10 से दिखती हैं।',
                    })}
                </p>
                <p className="control-panel-note">
                    {t({
                        en: 'Flood area: National Land Numerical Information (flood inundation areas), MLIT, CC BY 4.0, resampled for this sample.',
                        ja: '浸水域：「国土数値情報（洪水浸水想定区域データ）」（国土交通省、CC BY 4.0）を加工して作成。',
                        'es-419': 'Área de inundación: Información Numérica Territorial Nacional (áreas de inundación), MLIT, CC BY 4.0, remuestreada para este ejemplo.',
                        de: 'Überflutungsfläche: Nationale numerische Landinformationen (Überschwemmungsgebiete), MLIT, CC BY 4.0, für dieses Beispiel neu gerastert.',
                        th: 'พื้นที่น้ำท่วม: ข้อมูลตัวเลขที่ดินแห่งชาติ (พื้นที่คาดการณ์น้ำท่วม) กระทรวง MLIT, CC BY 4.0 ปรับขนาดกริดใหม่สำหรับตัวอย่างนี้',
                        hi: 'बाढ़ क्षेत्र: राष्ट्रीय भूमि संख्यात्मक जानकारी (बाढ़ क्षेत्र), MLIT, CC BY 4.0, इस नमूने के लिए पुनः ग्रिड किया गया।',
                    })}
                </p>
                {areaError ? <p className="control-panel-note">{areaError}</p> : null}
                {diagnostics.length > 0 ? (
                    <p className="control-panel-note">{diagnostics.join(' / ')}</p>
                ) : null}
            </ControlPanel>
        </MapViewContainer>
    );
}
