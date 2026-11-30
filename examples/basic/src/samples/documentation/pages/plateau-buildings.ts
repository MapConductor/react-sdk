import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  camera: { latitude: 35.6865, longitude: 139.783, zoom: 14 },
  helpers: `// Buildings of Tokyo's 23 wards from Project PLATEAU (MLIT), as Mapbox
// Vector Tiles by indigo-lab. Each building carries its own attributes.
const TILES = 'https://indigo-lab.github.io/plateau-tokyo23ku-building-mvt-2020/{z}/{x}/{y}.pbf';
const DEPTH = '荒川水系荒川洪水浸水想定区域（想定最大規模）>浸水深';

// A whole style, written here: one vector source and one fill layer whose
// colour is an expression over the building's own attribute.
function plateauStyle(mode: 'height' | 'flood', threshold: number) {
  const value = ['coalesce', ['get', mode === 'height' ? 'measuredHeight' : DEPTH], -1];
  const colour = mode === 'height'
    ? ['step', value, '#ffffcc', 10, '#a1dab4', 30, '#41b6c4', 60, '#2c7fb8', 120, '#253494', 200, '#7a0177']
    : ['step', value, '#ffe74c', 0.5, '#ffa53a', 3, '#f4511e', 5, '#d81b60', 10, '#8e24aa', 20, '#4a148c'];
  return {
    version: 8,
    sources: {
      plateau: { type: 'vector', tiles: [TILES], minzoom: 10, maxzoom: 16 },
    },
    layers: [
      { id: 'wash', type: 'background', paint: { 'background-color': 'rgba(255,255,255,0.6)' } },
      {
        id: 'buildings',
        type: 'fill',
        source: 'plateau',
        'source-layer': 'bldg',
        filter: ['>=', value, threshold],
        paint: { 'fill-color': colour },
      },
    ],
  };
}`,
  state: `const [mode, setMode] = useState<'height' | 'flood'>('height');
const [threshold, setThreshold] = useState(0);
// A new style re-rasterises the tiles already in memory; nothing is fetched again.
const style = useMemo(() => plateauStyle(mode, threshold), [mode, threshold]);`,
  code: `<label><input type="radio" checked={mode === 'height'} onChange={() => setMode('height')} /> Height</label>
<label><input type="radio" checked={mode === 'flood'} onChange={() => setMode('flood')} /> Flood depth</label>
<input type="range" min={0} max={mode === 'height' ? 150 : 10} step={mode === 'height' ? 5 : 0.5}
  value={threshold} onChange={event => setThreshold(Number(event.target.value))} />
<MapViewContainer state={mapViewState}>
  <VectorTileLayer style={style} opacity={0.85} />
</MapViewContainer>`,
  explanation: {
    en: [
      'Reads vector tiles that carry data rather than a basemap: every building in Tokyo\'s 23 wards from Project PLATEAU, the 3D city model published by Japan\'s Ministry of Land, Infrastructure, Transport and Tourism, converted to Mapbox Vector Tiles by indigo-lab.',
      'The style is written in the page. One fill layer colours each building by an expression over its own attributes — the measured height, or the projected depth if the Arakawa floods at the maximum assumed scale — and a filter hides the buildings below the slider.',
      'Switching views or moving the slider builds a new style, and the layer re-rasterises the tiles already in memory without fetching them again. The provider\'s own map stays underneath, so the same code draws on any backend.',
    ],
    ja: [
      '背景地図ではなく、データを持ったベクタータイルを読みます。国土交通省の3D都市モデル Project PLATEAU から、東京23区のすべての建物を indigo-lab が Mapbox Vector Tile に変換したものです。',
      'スタイルはページの中で書いています。1つの塗りつぶしレイヤーが、建物ごとの属性（実測の高さ、または荒川が想定最大規模で氾濫したときの浸水深）を式で読んで色を決め、フィルターでスライダーより下の建物を隠します。',
      '見方を切り替えたりスライダーを動かしたりすると新しいスタイルが作られ、レイヤーはメモリにあるタイルを取り直さずに描き直します。下にはプロバイダ自身の地図が残るので、同じコードがどのバックエンドでも動きます。',
    ],
    'es-419': [
      'Lee teselas vectoriales que contienen datos en lugar de un mapa base: todos los edificios de los 23 distritos de Tokio de Project PLATEAU, el modelo urbano 3D del Ministerio de Territorio, Infraestructura, Transporte y Turismo de Japón, convertidos a Mapbox Vector Tiles por indigo-lab.',
      'El estilo se escribe en la página. Una capa de relleno colorea cada edificio con una expresión sobre sus propios atributos —la altura medida o la profundidad prevista si el Arakawa se desborda a la escala máxima supuesta— y un filtro oculta los edificios por debajo del control deslizante.',
      'Cambiar de vista o mover el control crea un estilo nuevo, y la capa vuelve a rasterizar las teselas que ya están en memoria sin descargarlas otra vez. El mapa del proveedor sigue debajo, así que el mismo código funciona en cualquier backend.',
    ],
    de: [
      'Liest Vektorkacheln, die Daten statt einer Basiskarte enthalten: alle Gebäude der 23 Bezirke Tokios aus Project PLATEAU, dem 3D-Stadtmodell des japanischen Ministeriums für Land, Infrastruktur, Verkehr und Tourismus, von indigo-lab in Mapbox Vector Tiles umgewandelt.',
      'Der Stil steht in der Seite. Eine Füllebene färbt jedes Gebäude über einen Ausdruck auf seinen eigenen Attributen — die gemessene Höhe oder die erwartete Tiefe bei einem Arakawa-Hochwasser im angenommenen Höchstausmaß — und ein Filter blendet Gebäude unterhalb des Reglers aus.',
      'Ein Wechsel der Ansicht oder des Reglers erzeugt einen neuen Stil, und die Ebene rastert die bereits geladenen Kacheln neu, ohne sie erneut abzurufen. Die Karte des Anbieters bleibt darunter, daher läuft derselbe Code auf jedem Backend.',
    ],
    th: [
      'อ่านเวกเตอร์ไทล์ที่มีข้อมูลแทนแผนที่ฐาน คืออาคารทั้งหมดใน 23 เขตของโตเกียวจาก Project PLATEAU แบบจำลองเมือง 3 มิติของกระทรวงที่ดิน โครงสร้างพื้นฐาน การคมนาคม และการท่องเที่ยวของญี่ปุ่น ซึ่ง indigo-lab แปลงเป็น Mapbox Vector Tile',
      'สไตล์เขียนไว้ในหน้า เลเยอร์ระบายสีหนึ่งชั้นกำหนดสีของอาคารแต่ละหลังด้วยนิพจน์จากแอตทริบิวต์ของอาคารเอง ได้แก่ ความสูงที่วัดได้ หรือความลึกน้ำท่วมที่คาดการณ์หากแม่น้ำอารากาวะล้นในระดับสูงสุดที่สมมติไว้ และตัวกรองจะซ่อนอาคารที่ต่ำกว่าค่าของแถบเลื่อน',
      'การสลับมุมมองหรือเลื่อนแถบเลื่อนจะสร้างสไตล์ใหม่ และเลเยอร์จะวาดไทล์ที่อยู่ในหน่วยความจำใหม่โดยไม่ดาวน์โหลดซ้ำ แผนที่ของผู้ให้บริการยังอยู่ด้านล่าง โค้ดเดียวกันจึงทำงานได้กับทุกแบ็กเอนด์',
    ],
    hi: [
      'बेसमैप के बजाय डेटा वाली वेक्टर टाइलें पढ़ता है: जापान के भूमि, अवसंरचना, परिवहन और पर्यटन मंत्रालय के 3D सिटी मॉडल Project PLATEAU से टोक्यो के 23 वार्डों की हर इमारत, जिसे indigo-lab ने Mapbox Vector Tile में बदला है।',
      'स्टाइल पेज में ही लिखी गई है। एक फ़िल लेयर हर इमारत को उसकी अपनी विशेषताओं पर बने एक्सप्रेशन से रंगती है — मापी गई ऊँचाई, या अराकावा में अधिकतम अनुमानित बाढ़ आने पर अनुमानित गहराई — और एक फ़िल्टर स्लाइडर से नीचे की इमारतें छिपाता है।',
      'व्यू बदलने या स्लाइडर हिलाने पर नई स्टाइल बनती है, और लेयर मेमोरी में मौजूद टाइलें दोबारा लाए बिना फिर से रैस्टराइज़ करती है। नीचे प्रदाता का अपना मैप बना रहता है, इसलिए वही कोड हर बैकएंड पर चलता है।',
    ],
  },
};

export default doc;
