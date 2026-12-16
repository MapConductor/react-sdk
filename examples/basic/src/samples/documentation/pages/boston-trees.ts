import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  code: `<MapViewContainer
  state={mapViewState}
  circleTilingOptions={tiled
    ? CircleTilingOptions.Default
    : CircleTilingOptions.Disabled}
  onMapClick={() => setTapped(null)}
>
  <Circles states={states} />
  {tapped && (
    <InfoBubble position={tapped.center} contentPadding={8}>
      {tapped.group} · crown {tapped.radiusMeters} m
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
  helpers: `type TreeGroup = 'maple' | 'oak' | 'linden';

interface Tree {
  id: string;
  group: TreeGroup;
  center: GeoPoint;
  radiusMeters: number;
}

const COLORS: Record<TreeGroup, string> = {
  maple: '#E8590C',
  oak: '#8C6239',
  linden: '#12B886',
};

// The page itself draws about 52,000 trees from a file; any list of
// centres and radii works the same way.
const TREES: Tree[] = [
  { id: 't-1', group: 'maple', radiusMeters: 4.5,
    center: createGeoPoint({ latitude: 42.3556, longitude: -71.0610 }) },
  { id: 't-2', group: 'oak', radiusMeters: 7,
    center: createGeoPoint({ latitude: 42.3552, longitude: -71.0601 }) },
  { id: 't-3', group: 'linden', radiusMeters: 3,
    center: createGeoPoint({ latitude: 42.3548, longitude: -71.0612 }) },
];

// '#RRGGBB' at the given alpha, as rgba().
function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  return \`rgba(\${(n >> 16) & 255}, \${(n >> 8) & 255}, \${n & 255}, \${alpha})\`;
}`,
  state: `const [tiled, setTiled] = useState(true);
const [tapped, setTapped] = useState<Tree | null>(null);
const states = useMemo(() => TREES.map(tree => createCircleState({
  id: tree.id,
  center: tree.center,
  radiusMeters: tree.radiusMeters,
  fillColor: withAlpha(COLORS[tree.group], 0.5),
  strokeColor: COLORS[tree.group],
  strokeWidth: 1,
  onClick: () => setTapped(tree),
})), []);`,
  camera: { latitude: 42.3552, longitude: -71.0607, zoom: 18 },
  explanation: {
    en: [
      'Draw each tree\'s crown as a circle and register them all with one <Circles states>. The page draws about 52,000 Boston street and park trees this way; the example uses three so it runs on its own.',
      'radiusMeters is a distance on the ground, so a crown keeps its real size as the map zooms. The outline uses the group colour and the fill the same colour at half alpha. Tapping a tree opens an InfoBubble at its centre.',
      'circleTilingOptions on the map decides how the circles are drawn. With CircleTilingOptions.Default the SDK draws large sets as raster tiles; Disabled hands every circle to the map SDK. The checkbox switches between them.',
    ],
    ja: [
      '木の樹冠を円として描き、すべてを 1 つの <Circles states> で登録します。ページ本体はこの方法でボストンの街路樹・公園樹約 5.2 万本を描きますが、例では単独で動くよう 3 本にしています。',
      'radiusMeters は地上の距離なので、地図をズームしても樹冠は実際の大きさを保ちます。枠線はグループの色、塗りは同じ色の半透明です。木をタップすると、その中心に InfoBubble を開きます。',
      '地図の circleTilingOptions が円の描き方を決めます。CircleTilingOptions.Default では大量の円を SDK がラスタータイルとして描き、Disabled ではすべての円を地図 SDK に渡します。チェックボックスで切り替えられます。',
    ],
    'es-419': [
      'Dibuja la copa de cada árbol como un círculo y regístralos todos con un solo <Circles states>. La página dibuja así unos 52,000 árboles de calles y parques de Boston; el ejemplo usa tres para funcionar por sí solo.',
      'radiusMeters es una distancia sobre el terreno, así que la copa conserva su tamaño real al hacer zoom. El contorno usa el color del grupo y el relleno el mismo color a media opacidad. Al tocar un árbol se abre un InfoBubble en su centro.',
      'circleTilingOptions en el mapa decide cómo se dibujan los círculos. Con CircleTilingOptions.Default el SDK dibuja los conjuntos grandes como teselas raster; Disabled entrega cada círculo al SDK del mapa. La casilla alterna entre ambos.',
    ],
    de: [
      'Die Krone jedes Baums als Kreis zeichnen und alle mit einem einzigen <Circles states> registrieren. Die Seite zeichnet so etwa 52.000 Straßen- und Parkbäume in Boston; das Beispiel nutzt drei, damit es eigenständig läuft.',
      'radiusMeters ist eine Entfernung am Boden, daher behält eine Krone beim Zoomen ihre wirkliche Größe. Die Kontur nutzt die Gruppenfarbe, die Füllung dieselbe Farbe mit halber Deckkraft. Ein Tipp auf einen Baum öffnet eine InfoBubble in seiner Mitte.',
      'circleTilingOptions an der Karte bestimmt, wie die Kreise gezeichnet werden. Mit CircleTilingOptions.Default zeichnet das SDK große Mengen als Rasterkacheln; Disabled übergibt jeden Kreis dem Karten-SDK. Das Kontrollkästchen schaltet um.',
    ],
    th: [
      'วาดทรงพุ่มของต้นไม้แต่ละต้นเป็นวงกลม แล้วลงทะเบียนทั้งหมดด้วย <Circles states> ตัวเดียว หน้านี้วาดต้นไม้ริมถนนและในสวนของบอสตันราว 52,000 ต้นด้วยวิธีนี้ ส่วนตัวอย่างใช้ 3 ต้นเพื่อให้ทำงานได้ด้วยตัวเอง',
      'radiusMeters เป็นระยะบนพื้นดิน ทรงพุ่มจึงคงขนาดจริงเมื่อซูมแผนที่ เส้นขอบใช้สีของกลุ่ม ส่วนสีพื้นเป็นสีเดียวกันแบบโปร่งครึ่งหนึ่ง เมื่อแตะต้นไม้ InfoBubble จะเปิดที่จุดศูนย์กลาง',
      'circleTilingOptions ของแผนที่กำหนดวิธีวาดวงกลม เมื่อใช้ CircleTilingOptions.Default SDK จะวาดวงกลมจำนวนมากเป็นไทล์ราสเตอร์ ส่วน Disabled จะส่งทุกวงให้ SDK แผนที่ ช่องทำเครื่องหมายใช้สลับระหว่างสองแบบ',
    ],
    hi: [
      'हर पेड़ के छत्र को वृत्त के रूप में बनाएँ और सबको एक ही <Circles states> से दर्ज करें। पेज इसी तरह बोस्टन की सड़कों और पार्कों के लगभग 52,000 पेड़ बनाता है; उदाहरण अपने-आप चल सके, इसलिए इसमें तीन हैं।',
      'radiusMeters ज़मीन पर की दूरी है, इसलिए ज़ूम करने पर भी छत्र अपने असली आकार में रहता है। रेखा समूह के रंग में है और भराव उसी रंग में आधी पारदर्शिता से। किसी पेड़ पर टैप करने से उसके केंद्र पर InfoBubble खुलता है।',
      'मैप का circleTilingOptions तय करता है कि वृत्त कैसे बनें। CircleTilingOptions.Default में SDK बड़े समूहों को रास्टर टाइल के रूप में बनाता है; Disabled हर वृत्त मैप SDK को सौंप देता है। चेकबॉक्स से दोनों के बीच बदलें।',
    ],
  },
};

export default doc;
