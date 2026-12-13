import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  camera: { latitude: 36.5, longitude: 137.5, zoom: 5 },
  helpers: `// A MapConductor query proxy (MapConductor/cloud-sdk) in front of BigQuery.
// It holds the credentials and decides what may be asked; the page sends a
// filter in MapLibre's expression form and gets GeoJSON back.
const ENDPOINT = 'http://localhost:8080';

// Bird records in one year, counted per geohash cell of the visible area.
async function countBirds(bbox: number[], precision: number, year: number, signal: AbortSignal) {
  const response = await fetch(\`\${ENDPOINT}/v1/query\`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      source: 'occurrences',
      bbox,
      where: ['all', ['==', ['get', 'class'], 'Aves'], ['==', ['get', 'year'], year]],
      aggregate: { groupBy: [['geohash', precision]], metrics: { records: ['count'] } },
    }),
  });
  return response.json();
}

// More records, darker blue; a log scale, since a few cells hold most of them.
function colourOf(records: number, max: number) {
  const t = Math.log(Math.max(records, 1)) / Math.log(Math.max(max, 2));
  return colorArgb(190, Math.round(255 - 243 * t), Math.round(255 - 211 * t), Math.round(204 - 72 * t));
}

// The species recorded most in one cell: the same query over the cell, grouped by species.
async function topSpecies(bbox: number[], year: number, signal: AbortSignal) {
  const response = await fetch(\`\${ENDPOINT}/v1/query\`, {
    method: 'POST',
    signal,
    body: JSON.stringify({
      source: 'occurrences',
      bbox,
      where: ['all', ['==', ['get', 'class'], 'Aves'], ['==', ['get', 'year'], year], ['!=', ['get', 'species'], null]],
      aggregate: { groupBy: [['get', 'species']], metrics: { n: ['count'] }, orderBy: [['n', 'desc']], limit: 5 },
    }),
  });
  const result: { features: { properties: { species: string } }[] } = await response.json();
  return result.features.map(feature => feature.properties.species);
}

// A cell's extent, from the corners of its polygon.
function bboxOf(feature: GeoJSONFeatureData) {
  const ring = feature.geometry.type === 'Polygon' ? feature.geometry.rings[0] : [];
  const lons = ring.map(point => point.longitude);
  const lats = ring.map(point => point.latitude);
  return [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)];
}`,
  state: `const [year, setYear] = useState(2024);
const [region, setRegion] = useState<{ bbox: number[]; zoom: number } | null>(null);
const [cells, setCells] = useState<GeoJSONFeatureData[]>([]);

useEffect(() => {
  if (!region) return;
  const controller = new AbortController();
  // About 40 px per cell: geohash 3 for all of Japan, 5 for a prefecture, 7 for a ward.
  const precision = Math.min(7, Math.max(2, Math.round((region.zoom + 1) / 2.2)));
  countBirds(region.bbox, precision, year, controller.signal).then(result => {
    const features = GeoJSONParser.parseFeatures(JSON.stringify(result));
    const max = Math.max(1, ...features.map(f => Number(f.properties.records)));
    setCells(features.map(f => ({ ...f, fillColor: colourOf(Number(f.properties.records), max) })));
  }).catch(() => {});
  return () => controller.abort();
}, [region, year]);

// The tapped cell, and its top species once they arrive (null while looking them up).
const [tapped, setTapped] = useState<{ position: GeoPoint; bbox: number[] } | null>(null);
const [species, setSpecies] = useState<string[] | null>(null);
const layerState = useMemo(() => new GeoJSONLayerState({
  onClick: (feature, position) => setTapped({ position: createGeoPoint(position), bbox: bboxOf(feature) }),
}), []);
const handleMapClick = (point: GeoPoint) => {
  if (!layerState.processClick(point, 4, mapViewState.cameraPosition.zoom)) setTapped(null);
};

useEffect(() => {
  setSpecies(null);
  if (!tapped) return;
  const controller = new AbortController();
  topSpecies(tapped.bbox, year, controller.signal).then(setSpecies).catch(() => {});
  return () => controller.abort();
}, [tapped, year]);`,
  code: `<input type="range" min={1980} max={2025} value={year} onChange={event => setYear(Number(event.target.value))} />
<MapViewContainer
  state={mapViewState}
  onCameraMoveEnd={camera => {
    const bounds = camera.visibleRegion?.bounds;
    if (bounds?.southWest && bounds.northEast) {
      setRegion({
        bbox: [bounds.southWest.longitude, bounds.southWest.latitude, bounds.northEast.longitude, bounds.northEast.latitude],
        zoom: camera.zoom,
      });
    }
  }}
  onMapClick={handleMapClick}
>
  <GeoJSONLayer state={layerState} features={cells} />
  {tapped && (
    <InfoBubble position={tapped.position}>
      {species === null
        ? <p>Looking up species…</p>
        : <ol>{species.map(name => <li key={name}>{name}</li>)}</ol>}
    </InfoBubble>
  )}
</MapViewContainer>`,
  explanation: {
    en: [
      'Shows where birds, insects and mammals have been recorded in Japan, from the 12 million occurrence records that GBIF, the Global Biodiversity Information Facility, publishes in BigQuery. This example colours each cell of a geohash grid by its number of bird records, and the slider steps through years; the page itself also switches to insects or mammals, to species counts and to months.',
      'The page does not talk to BigQuery. It sends a MapConductor query proxy a filter in the same expression form a vector tile style uses, plus "count per geohash cell", and receives GeoJSON. The proxy keeps the credentials, refuses anything its policy does not allow, and answers from small pre-aggregated tables where it can, which keeps a slider like this within BigQuery\'s free tier.',
      'Tapping a cell asks for its most-recorded species with a second query over that cell, and lists them in an InfoBubble. Counts reflect where people look as well as where species live, so cities and well-known birding spots stand out.',
    ],
    ja: [
      '地球規模生物多様性情報機構（GBIF）が BigQuery で公開している観測記録から、日本国内の約1,200万件を使い、鳥類・昆虫・哺乳類がどこで記録されたかを示します。この例では geohash の格子ごとに鳥類の記録の数で色を塗り、スライダーで年を切り替えます。ページ本体では昆虫・哺乳類、種の数、月への切り替えもできます。',
      'ページは BigQuery と直接は話しません。ベクタータイルのスタイルと同じ式の形で書いた条件と「geohash の格子ごとに数える」という指示を MapConductor のクエリプロキシに送り、GeoJSON を受け取ります。プロキシは認証情報を持ち、ポリシーにないものは断り、答えられるときは小さな集計済みの表から返すので、このようなスライダーでも BigQuery の無料枠に収まります。',
      '格子をタップすると、その格子の範囲でもう一度問い合わせて記録の多い種を調べ、InfoBubble に並べます。記録の多さは生物の多さだけでなく観察する人の多さも表すので、都市や有名な探鳥地が目立ちます。',
    ],
    'es-419': [
      'Muestra dónde se han registrado aves, insectos y mamíferos en Japón a partir de los 12 millones de registros de presencia que GBIF, la Infraestructura Mundial de Información en Biodiversidad, publica en BigQuery. Este ejemplo colorea cada celda de una cuadrícula geohash según su número de registros de aves, y el control deslizante recorre los años; la página también cambia a insectos o mamíferos, al número de especies y a meses.',
      'La página no habla con BigQuery. Envía a un proxy de consultas de MapConductor un filtro con la misma forma de expresión que usa un estilo de teselas vectoriales, junto con "contar por celda geohash", y recibe GeoJSON. El proxy guarda las credenciales, rechaza lo que su política no permite y responde desde pequeñas tablas preagregadas cuando puede, lo que mantiene un control como este dentro del nivel gratuito de BigQuery.',
      'Al tocar una celda, una segunda consulta sobre esa celda obtiene sus especies más registradas y las muestra en un InfoBubble. Los recuentos reflejan dónde observa la gente tanto como dónde viven las especies, por lo que destacan las ciudades y los sitios conocidos de observación de aves.',
    ],
    de: [
      'Zeigt, wo in Japan Vögel, Insekten und Säugetiere beobachtet wurden – aus den 12 Millionen Fundnachweisen, die GBIF, die Global Biodiversity Information Facility, in BigQuery veröffentlicht. Dieses Beispiel färbt jede Zelle eines Geohash-Rasters nach der Zahl der Vogelnachweise ein, und der Schieberegler wechselt zwischen Jahren; die Seite selbst schaltet außerdem auf Insekten oder Säugetiere, auf Artenzahlen und auf Monate um.',
      'Die Seite spricht nicht mit BigQuery. Sie schickt einem MapConductor-Abfrageproxy einen Filter in derselben Ausdrucksform wie ein Vektorkachel-Stil, dazu „pro Geohash-Zelle zählen“, und erhält GeoJSON. Der Proxy verwahrt die Zugangsdaten, lehnt ab, was seine Richtlinie nicht erlaubt, und antwortet nach Möglichkeit aus kleinen voraggregierten Tabellen – so bleibt ein solcher Schieberegler im kostenlosen Kontingent von BigQuery.',
      'Ein Tipp auf eine Zelle fragt mit einer zweiten Abfrage über diese Zelle ihre am häufigsten nachgewiesenen Arten ab und listet sie in einer InfoBubble auf. Die Zahlen zeigen, wo Menschen hinschauen, ebenso wie, wo Arten leben; Städte und bekannte Vogelbeobachtungsorte treten deshalb hervor.',
    ],
    th: [
      'แสดงว่ามีการบันทึกพบนก แมลง และสัตว์เลี้ยงลูกด้วยนมที่ใดบ้างในญี่ปุ่น จากบันทึกการพบประมาณ 12 ล้านรายการที่ GBIF (Global Biodiversity Information Facility) เผยแพร่ไว้ใน BigQuery ตัวอย่างนี้ระบายสีแต่ละช่องของตาราง geohash ตามจำนวนบันทึกนก และแถบเลื่อนใช้เปลี่ยนปี ส่วนหน้าจริงยังสลับไปดูแมลงหรือสัตว์เลี้ยงลูกด้วยนม จำนวนชนิด และรายเดือนได้ด้วย',
      'หน้านี้ไม่ได้ติดต่อ BigQuery โดยตรง แต่ส่งเงื่อนไขในรูปแบบนิพจน์เดียวกับที่สไตล์เวกเตอร์ไทล์ใช้ พร้อมคำสั่ง "นับตามช่อง geohash" ไปยังพร็อกซีคิวรีของ MapConductor แล้วรับ GeoJSON กลับมา พร็อกซีเก็บข้อมูลรับรอง ปฏิเสธสิ่งที่นโยบายไม่อนุญาต และตอบจากตารางสรุปขนาดเล็กเมื่อทำได้ ทำให้แถบเลื่อนแบบนี้อยู่ในโควตาฟรีของ BigQuery',
      'เมื่อแตะช่องใดจะส่งคิวรีอีกครั้งเฉพาะขอบเขตของช่องนั้นเพื่อหาชนิดที่มีบันทึกมากที่สุด แล้วแสดงรายการใน InfoBubble จำนวนบันทึกสะท้อนทั้งจำนวนผู้สังเกตและจำนวนสิ่งมีชีวิต เมืองและจุดดูนกที่มีชื่อเสียงจึงโดดเด่น',
    ],
    hi: [
      'GBIF (ग्लोबल बायोडायवर्सिटी इन्फ़ॉर्मेशन फ़ैसिलिटी) द्वारा BigQuery में प्रकाशित लगभग 1.2 करोड़ अवलोकन रिकॉर्ड से दिखाता है कि जापान में पक्षी, कीट और स्तनधारी कहाँ दर्ज किए गए। यह उदाहरण geohash ग्रिड की हर सेल को पक्षियों के रिकॉर्ड की संख्या के अनुसार रंगता है, और स्लाइडर से वर्ष बदलता है; पेज स्वयं कीट या स्तनधारी, प्रजातियों की संख्या और महीनों पर भी जा सकता है।',
      'पेज सीधे BigQuery से बात नहीं करता। वह वेक्टर टाइल स्टाइल वाले ही एक्सप्रेशन रूप में लिखी शर्त और "हर geohash सेल के अनुसार गिनें" MapConductor क्वेरी प्रॉक्सी को भेजता है और GeoJSON पाता है। प्रॉक्सी क्रेडेंशियल रखता है, नीति में न होने वाली माँगें ठुकराता है और जहाँ संभव हो छोटी पूर्व-एकत्रित तालिकाओं से उत्तर देता है, जिससे ऐसा स्लाइडर BigQuery के मुफ़्त कोटे में रहता है।',
      'किसी सेल पर टैप करने से उसी सेल के दायरे में दूसरी क्वेरी चलती है, जो वहाँ सबसे अधिक दर्ज प्रजातियाँ लाकर InfoBubble में दिखाती है। गिनती यह भी दिखाती है कि लोग कहाँ देखते हैं, इसलिए शहर और प्रसिद्ध पक्षी-दर्शन स्थल उभरकर आते हैं।',
    ],
  },
};

export default doc;
