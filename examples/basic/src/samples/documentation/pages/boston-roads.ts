import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  code: `<MapViewContainer
  state={mapViewState}
  polylineTilingOptions={tiled
    ? PolylineTilingOptions.Default
    : PolylineTilingOptions.Disabled}
  onMapClick={() => setTapped(null)}
>
  <Polylines states={states} />
  {tapped && (
    <InfoBubble position={tapped.point} contentPadding={8}>
      {tapped.road.name} · {Math.round(tapped.length)} m
    </InfoBubble>
  )}
</MapViewContainer>
<label style={{ padding: 8 }}>
  <input
    type="checkbox"
    checked={tiled}
    onChange={event => setTiled(event.target.checked)}
  />
  Draw as raster tiles
</label>`,
  helpers: `type RoadClass = 'primary' | 'local' | 'path';

interface Road {
  id: string;
  name: string;
  cls: RoadClass;
  path: [number, number][];
}

// Bigger roads are wider and drawn on top.
const STYLES: Record<RoadClass, {
  color: string;
  width: number;
  zIndex: number;
}> = {
  primary: { color: '#F08C00', width: 4, zIndex: 2 },
  local: { color: '#868E96', width: 2, zIndex: 1 },
  path: { color: '#74B816', width: 1, zIndex: 0 },
};

// Paths as [longitude, latitude]. The page itself draws about 55,000 roads
// from a file; any list of lines works the same way.
const ROADS: Road[] = [
  { id: 'r-1', name: 'Washington St', cls: 'primary',
    path: [[-71.0622, 42.3534], [-71.0596, 42.3570]] },
  { id: 'r-2', name: 'Summer St', cls: 'local',
    path: [[-71.0612, 42.3552], [-71.0575, 42.3532]] },
  { id: 'r-3', name: 'Common path', cls: 'path',
    path: [[-71.0660, 42.3550], [-71.0640, 42.3560], [-71.0625, 42.3545]] },
];`,
  state: `const [tiled, setTiled] = useState(true);
const [tapped, setTapped] = useState<{
  road: Road;
  point: GeoPoint;
  length: number;
} | null>(null);
const states = useMemo(() => ROADS.map(road => {
  const style = STYLES[road.cls];
  const points = road.path.map(([longitude, latitude]) =>
    createGeoPoint({ latitude, longitude }));
  return createPolylineState({
    id: road.id,
    points,
    strokeColor: style.color,
    strokeWidth: style.width,
    zIndex: style.zIndex,
    onClick: event => setTapped({
      road,
      point: event.clicked,
      length: Spherical.computeLength(points),
    }),
  });
}), []);`,
  camera: { latitude: 42.3552, longitude: -71.0610, zoom: 16 },
  explanation: {
    en: [
      'Draw a city\'s roads as polylines registered with one <Polylines states>. The page draws about 55,000 Boston roads this way; the example uses three so it runs on its own.',
      'Each road class has a colour, a width and a zIndex, so major roads are wider and sit on top of minor ones. Tapping a road opens an InfoBubble with its length, computed with Spherical.computeLength.',
      'polylineTilingOptions on the map decides how the lines are drawn. With PolylineTilingOptions.Default the SDK draws large sets as raster tiles; Disabled hands every line to the map SDK. The checkbox switches between them.',
    ],
    ja: [
      '街の道路をポリラインとして描き、1 つの <Polylines states> で登録します。ページ本体はこの方法でボストンの道路約 5.5 万本を描きますが、例では単独で動くよう 3 本にしています。',
      '道路の種別ごとに色・幅・zIndex を持たせるので、幹線ほど太く、細い道より上に描かれます。道路をタップすると、Spherical.computeLength で求めた長さを InfoBubble に表示します。',
      '地図の polylineTilingOptions が線の描き方を決めます。PolylineTilingOptions.Default では大量の線を SDK がラスタータイルとして描き、Disabled ではすべての線を地図 SDK に渡します。チェックボックスで切り替えられます。',
    ],
    'es-419': [
      'Dibuja las calles de una ciudad como polilíneas registradas con un solo <Polylines states>. La página dibuja así unas 55,000 calles de Boston; el ejemplo usa tres para funcionar por sí solo.',
      'Cada clase de calle tiene un color, un ancho y un zIndex, de modo que las vías principales son más anchas y quedan encima de las menores. Al tocar una calle se abre un InfoBubble con su longitud, calculada con Spherical.computeLength.',
      'polylineTilingOptions en el mapa decide cómo se dibujan las líneas. Con PolylineTilingOptions.Default el SDK dibuja los conjuntos grandes como teselas raster; Disabled entrega cada línea al SDK del mapa. La casilla alterna entre ambos.',
    ],
    de: [
      'Die Straßen einer Stadt als Polylinien zeichnen, registriert mit einem einzigen <Polylines states>. Die Seite zeichnet so etwa 55.000 Straßen in Boston; das Beispiel nutzt drei, damit es eigenständig läuft.',
      'Jede Straßenklasse hat Farbe, Breite und zIndex, sodass Hauptstraßen breiter sind und über Nebenstraßen liegen. Ein Tipp auf eine Straße öffnet eine InfoBubble mit ihrer Länge, berechnet mit Spherical.computeLength.',
      'polylineTilingOptions an der Karte bestimmt, wie die Linien gezeichnet werden. Mit PolylineTilingOptions.Default zeichnet das SDK große Mengen als Rasterkacheln; Disabled übergibt jede Linie dem Karten-SDK. Das Kontrollkästchen schaltet um.',
    ],
    th: [
      'วาดถนนของเมืองเป็นเส้นโพลีไลน์ที่ลงทะเบียนด้วย <Polylines states> ตัวเดียว หน้านี้วาดถนนในบอสตันราว 55,000 เส้นด้วยวิธีนี้ ส่วนตัวอย่างใช้ 3 เส้นเพื่อให้ทำงานได้ด้วยตัวเอง',
      'ถนนแต่ละประเภทมีสี ความกว้าง และ zIndex ถนนสายหลักจึงกว้างกว่าและอยู่เหนือถนนสายรอง เมื่อแตะถนน InfoBubble จะแสดงความยาวที่คำนวณด้วย Spherical.computeLength',
      'polylineTilingOptions ของแผนที่กำหนดวิธีวาดเส้น เมื่อใช้ PolylineTilingOptions.Default SDK จะวาดชุดเส้นจำนวนมากเป็นไทล์ราสเตอร์ ส่วน Disabled จะส่งทุกเส้นให้ SDK แผนที่ ช่องทำเครื่องหมายใช้สลับระหว่างสองแบบ',
    ],
    hi: [
      'शहर की सड़कों को पॉलीलाइन के रूप में बनाएँ, जो एक ही <Polylines states> से दर्ज हों। पेज इसी तरह बोस्टन की लगभग 55,000 सड़कें बनाता है; उदाहरण अपने-आप चल सके, इसलिए इसमें तीन हैं।',
      'हर सड़क वर्ग का अपना रंग, चौड़ाई और zIndex है, इसलिए बड़ी सड़कें चौड़ी होती हैं और छोटी सड़कों के ऊपर दिखती हैं। किसी सड़क पर टैप करने से InfoBubble में उसकी लंबाई दिखती है, जो Spherical.computeLength से निकाली जाती है।',
      'मैप का polylineTilingOptions तय करता है कि रेखाएँ कैसे बनें। PolylineTilingOptions.Default में SDK बड़े समूहों को रास्टर टाइल के रूप में बनाता है; Disabled हर रेखा मैप SDK को सौंप देता है। चेकबॉक्स से दोनों के बीच बदलें।',
    ],
  },
};

export default doc;
