import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  camera: { latitude: 35.715, longitude: 139.835, zoom: 13 },
  helpers: `// The area the Arakawa would flood at the maximum assumed scale, one polygon
// per depth rank, from MLIT's National Land Numerical Information (CC BY 4.0).
const FLOOD_AREA = '/arakawa/flood-l2.geojson';
const RANK_DEPTH: Record<number, number> = { 1: 0.25, 2: 1.75, 3: 4, 4: 7.5, 5: 15 };

// Shallow water light, deep water dark.
function depthColour(depth: number) {
  const t = Math.min(1, depth / 5);
  return colorArgb(170, Math.round(198 - 190 * t), Math.round(219 - 171 * t), Math.round(239 - 132 * t));
}

// Buildings of Tokyo's 23 wards from Project PLATEAU, as vector tiles by indigo-lab.
const BUILDINGS = {
  version: 8,
  sources: { plateau: { type: 'vector', minzoom: 10, maxzoom: 16,
    tiles: ['https://indigo-lab.github.io/plateau-tokyo23ku-building-mvt-2020/{z}/{x}/{y}.pbf'] } },
  layers: [{ id: 'buildings', type: 'fill', source: 'plateau', 'source-layer': 'bldg',
    paint: { 'fill-color': '#8a8a8a', 'fill-opacity': 0.55 } }],
};`,
  state: `const [progress, setProgress] = useState(1);
const [area, setArea] = useState<GeoJSONFeatureData[]>([]);
useEffect(() => {
  fetch(FLOOD_AREA).then(r => r.text()).then(text => setArea(GeoJSONParser.parseFeatures(text)));
}, []);
const layerState = useMemo(() => new GeoJSONLayerState({ strokeWidth: 0, strokeColor: 0 }), []);
// The projection has no arrival times, so the deepest places (the lowest
// ground) fill first; at progress 1 every place shows its projected depth.
const water = useMemo(() => area.flatMap(feature => {
  const depth = RANK_DEPTH[Number(feature.properties.rank)] - (1 - progress) * 6;
  return depth > 0 ? [{ ...feature, fillColor: depthColour(depth) }] : [];
}), [area, progress]);`,
  code: `<input type="range" min={0} max={1} step={0.05} value={progress}
  onChange={event => setProgress(Number(event.target.value))} />
<MapViewContainer state={mapViewState}>
  <VectorTileLayer style={BUILDINGS} />
  <GeoJSONLayer state={layerState} features={water} />
</MapViewContainer>`,
  explanation: {
    en: [
      'Shows what happens to the low-lying wards east of the Arakawa if the river floods at the maximum scale Japan\'s Ministry of Land, Infrastructure, Transport and Tourism assumes. The buildings come from Project PLATEAU, the ministry\'s 3D city model, converted to Mapbox Vector Tiles by indigo-lab; each one carries the depth its site would flood to.',
      'The flood area is MLIT\'s projection for the Arakawa, one polygon per depth rank, drawn with a GeoJSON layer over the PLATEAU buildings so the town shows through the water. The slider raises the water: since the projection has no arrival times, the deepest places, the lowest ground, are taken to fill first, and at 100% the area and its depths match the projection.',
      'Moving the slider only restyles the polygons already in memory; nothing is fetched again. The provider\'s own map stays underneath, so the same code draws on any backend.',
    ],
    ja: [
      '荒川が国土交通省の想定する最大規模で氾濫したとき、川の東側の低い地域がどうなるかを示します。建物は国土交通省の3D都市モデル Project PLATEAU のもので、indigo-lab が Mapbox Vector Tile に変換しています。各建物には、その場所の浸水深が入っています。',
      '浸水域は国土交通省による荒川の想定で、浸水深のランクごとに1つのポリゴンとして GeoJSON レイヤーで描き、PLATEAU の建物の上に重ねて、水の下の街並みが透けて見えるようにしています。スライダーで水位を上げます。想定には水が届く時刻がないので、浸水深の深い場所ほど低い土地とみなしてそこから水が満ちるとし、100% で浸水域と浸水深が想定どおりになります。',
      'スライダーを動かしても、メモリにあるポリゴンの色を塗り直すだけで、データを取り直すことはありません。下にはプロバイダ自身の地図が残るので、同じコードがどのバックエンドでも動きます。',
    ],
    'es-419': [
      'Muestra qué ocurre en los distritos bajos al este del Arakawa si el río se desborda a la escala máxima que supone el Ministerio de Territorio, Infraestructura, Transporte y Turismo de Japón. Los edificios provienen de Project PLATEAU, el modelo urbano 3D del ministerio, convertidos a Mapbox Vector Tiles por indigo-lab; cada uno incluye la profundidad a la que se inundaría su terreno.',
      'El área inundada es la previsión del MLIT para el Arakawa, un polígono por rango de profundidad, dibujada con una capa GeoJSON sobre los edificios de PLATEAU para que la ciudad se vea a través del agua. El control deslizante sube el agua: como la previsión no incluye tiempos de llegada, se supone que los lugares más profundos, el terreno más bajo, se llenan primero, y al 100% el área y sus profundidades coinciden con la previsión.',
      'Mover el control solo cambia el color de los polígonos que ya están en memoria; no se descarga nada de nuevo. El mapa del proveedor sigue debajo, así que el mismo código funciona en cualquier backend.',
    ],
    de: [
      'Zeigt, was mit den tief gelegenen Bezirken östlich des Arakawa geschieht, wenn der Fluss im Höchstausmaß über die Ufer tritt, das Japans Ministerium für Land, Infrastruktur, Verkehr und Tourismus annimmt. Die Gebäude stammen aus Project PLATEAU, dem 3D-Stadtmodell des Ministeriums, von indigo-lab in Mapbox Vector Tiles umgewandelt; jedes trägt die Tiefe, bis zu der sein Grundstück überflutet würde.',
      'Die Überflutungsfläche ist die Prognose des MLIT für den Arakawa, ein Polygon pro Tiefenstufe, gezeichnet mit einer GeoJSON-Ebene über den PLATEAU-Gebäuden, sodass die Stadt durch das Wasser sichtbar bleibt. Der Regler lässt das Wasser steigen: Da die Prognose keine Ankunftszeiten enthält, laufen die tiefsten Stellen, das niedrigste Gelände, zuerst voll, und bei 100 % entsprechen Fläche und Tiefen der Prognose.',
      'Ein Bewegen des Reglers färbt nur die bereits geladenen Polygone neu ein; nichts wird erneut abgerufen. Die Karte des Anbieters bleibt darunter, daher läuft derselbe Code auf jedem Backend.',
    ],
    th: [
      'แสดงว่าพื้นที่ต่ำทางตะวันออกของแม่น้ำอารากาวะจะเป็นอย่างไรหากแม่น้ำล้นในระดับสูงสุดที่กระทรวงที่ดิน โครงสร้างพื้นฐาน การคมนาคม และการท่องเที่ยวของญี่ปุ่นสมมติไว้ อาคารมาจาก Project PLATEAU แบบจำลองเมือง 3 มิติของกระทรวง ซึ่ง indigo-lab แปลงเป็น Mapbox Vector Tile โดยแต่ละหลังมีความลึกที่พื้นที่นั้นจะถูกน้ำท่วม',
      'พื้นที่น้ำท่วมคือการคาดการณ์ของกระทรวง MLIT สำหรับแม่น้ำอารากาวะ หนึ่งรูปหลายเหลี่ยมต่อหนึ่งระดับความลึก วาดด้วยเลเยอร์ GeoJSON ทับอาคาร PLATEAU เพื่อให้เห็นเมืองผ่านน้ำ แถบเลื่อนจะเพิ่มระดับน้ำ เนื่องจากการคาดการณ์ไม่มีเวลาที่น้ำมาถึง จึงสมมติว่าจุดที่ลึกที่สุดซึ่งเป็นพื้นที่ต่ำที่สุดจะท่วมก่อน และที่ 100% พื้นที่และความลึกจะตรงกับการคาดการณ์',
      'การเลื่อนแถบเลื่อนเพียงเปลี่ยนสีรูปหลายเหลี่ยมที่อยู่ในหน่วยความจำ ไม่มีการดาวน์โหลดซ้ำ แผนที่ของผู้ให้บริการยังอยู่ด้านล่าง โค้ดเดียวกันจึงทำงานได้กับทุกแบ็กเอนด์',
    ],
    hi: [
      'दिखाता है कि अगर अराकावा नदी में जापान के भूमि, अवसंरचना, परिवहन और पर्यटन मंत्रालय द्वारा अनुमानित अधिकतम स्तर की बाढ़ आए, तो नदी के पूर्व के निचले वार्डों का क्या होगा। इमारतें मंत्रालय के 3D सिटी मॉडल Project PLATEAU से हैं, जिन्हें indigo-lab ने Mapbox Vector Tile में बदला है; हर इमारत में वह गहराई है जितनी उसकी जगह डूबेगी।',
      'बाढ़ क्षेत्र अराकावा के लिए MLIT का अनुमान है, हर गहराई श्रेणी के लिए एक पॉलीगॉन, जिसे PLATEAU इमारतों के ऊपर GeoJSON लेयर से बनाया गया है ताकि पानी के नीचे शहर दिखे। स्लाइडर पानी का स्तर बढ़ाता है: अनुमान में पानी पहुँचने का समय नहीं है, इसलिए सबसे गहरे स्थान, यानी सबसे नीची ज़मीन, पहले भरते माने गए हैं, और 100% पर क्षेत्र और गहराई अनुमान से मेल खाते हैं।',
      'स्लाइडर हिलाने पर केवल मेमोरी में मौजूद पॉलीगॉन का रंग बदलता है; कुछ भी दोबारा नहीं लाया जाता। नीचे प्रदाता का अपना मैप बना रहता है, इसलिए वही कोड हर बैकएंड पर चलता है।',
    ],
  },
};

export default doc;
