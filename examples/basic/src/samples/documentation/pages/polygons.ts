import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  code: `<MapViewContainer state={mapViewState}>
  <Polygons states={states} />
</MapViewContainer>
<div style={{ display: 'flex', gap: 8, padding: 8 }}>
  <button type="button" onClick={removeRow}>−</button>
  <button type="button" onClick={addRow}>+</button>
  <button type="button" onClick={recolor}>Recolor</button>
</div>`,
  helpers: `const COLUMNS = 10;
const SPACING = 0.004;
const ORIGIN = { latitude: 35.6895, longitude: 139.6917 };
const PALETTE = [
  'rgba(66, 133, 244, 0.4)',
  'rgba(234, 67, 53, 0.4)',
  'rgba(251, 188, 5, 0.4)',
  'rgba(52, 168, 83, 0.4)',
];
const TAPPED = 'rgba(156, 39, 176, 0.8)';

function hexagon(
  center: { latitude: number; longitude: number },
  radius: number,
): GeoPoint[] {
  return Array.from({ length: 7 }, (_, i) => {
    const angle = (Math.PI / 3) * i;
    return createGeoPoint({
      latitude: center.latitude + radius * Math.sin(angle),
      longitude: center.longitude + radius * Math.cos(angle),
    });
  });
}

function buildRow(row: number, paletteIndex: number): PolygonState[] {
  return Array.from({ length: COLUMNS }, (_, column) => {
    const offset = row % 2 === 1 ? SPACING / 2 : 0;
    const center = {
      latitude: ORIGIN.latitude - row * SPACING,
      longitude: ORIGIN.longitude + column * SPACING + offset,
    };
    return createPolygonState({
      id: \`hex-\${row}-\${column}\`,
      points: hexagon(center, SPACING * 0.45),
      strokeColor: '#444444',
      strokeWidth: 1,
      fillColor: PALETTE[(paletteIndex + row + column) % PALETTE.length],
      onClick: event => {
        event.state.fillColor = TAPPED;
      },
    });
  });
}

function buildStates(rows: number, paletteIndex: number): PolygonState[] {
  return Array.from({ length: rows }, (_, row) => buildRow(row, paletteIndex))
    .flat();
}`,
  state: `const [paletteIndex, setPaletteIndex] = useState(0);
const [states, setStates] = useState(() => buildStates(3, 0));
const rows = states.length / COLUMNS;
const addRow = () =>
  setStates(prev => [...prev, ...buildRow(rows, paletteIndex)]);
const removeRow = () =>
  setStates(prev => prev.slice(0, Math.max(0, prev.length - COLUMNS)));
// New state objects with the same ids: <Polygons> updates them in place.
const recolor = () => {
  const next = (paletteIndex + 1) % PALETTE.length;
  setPaletteIndex(next);
  setStates(buildStates(rows, next));
};`,
  camera: { latitude: 35.6835, longitude: 139.7097, zoom: 14 },
  explanation: {
    en: [
      'Register a whole grid of hexagons with a single <Polygons states> instead of rendering one <Polygon> per shape.',
      'buildRow creates ten PolygonState objects per row, each with its own id and fill colour from the palette. The + and − buttons add or remove a row by changing the states array.',
      'Recolor builds new state objects with the same ids, so <Polygons> updates the existing hexagons in place rather than adding new ones. Tapping a hexagon sets fillColor on its state, and only that shape changes.',
    ],
    ja: [
      '六角形の格子全体を、図形ごとに <Polygon> を描く代わりに 1 つの <Polygons states> で登録します。',
      'buildRow は 1 行につき 10 個の PolygonState を作り、それぞれに固有の id とパレットの塗り色を与えます。＋／− ボタンは states 配列を変えて行を増減します。',
      '「色を変える」は同じ id の新しい state を作るので、<Polygons> は新しく追加せず既存の六角形をその場で更新します。六角形をタップするとその state の fillColor が変わり、その図形だけが塗り替わります。',
    ],
    'es-419': [
      'Registra toda una cuadrícula de hexágonos con un solo <Polygons states> en lugar de renderizar un <Polygon> por figura.',
      'buildRow crea diez objetos PolygonState por fila, cada uno con su propio id y un color de relleno de la paleta. Los botones + y − agregan o quitan una fila cambiando el arreglo states.',
      'Recolor crea objetos de estado nuevos con los mismos id, así que <Polygons> actualiza los hexágonos existentes en su lugar en vez de agregar nuevos. Al tocar un hexágono se cambia fillColor en su estado y solo esa figura cambia.',
    ],
    de: [
      'Ein ganzes Sechseckraster mit einem einzigen <Polygons states> registrieren, statt pro Form ein <Polygon> zu rendern.',
      'buildRow erzeugt pro Zeile zehn PolygonState-Objekte, jedes mit eigener id und einer Füllfarbe aus der Palette. Die Schaltflächen + und − fügen eine Zeile hinzu oder entfernen sie, indem sie das states-Array ändern.',
      'Recolor baut neue State-Objekte mit denselben ids, daher aktualisiert <Polygons> die vorhandenen Sechsecke an Ort und Stelle, statt neue hinzuzufügen. Ein Tipp auf ein Sechseck setzt fillColor in seinem State, und nur diese Form ändert sich.',
    ],
    th: [
      'ลงทะเบียนตารางหกเหลี่ยมทั้งหมดด้วย <Polygons states> ตัวเดียว แทนการวาด <Polygon> ทีละรูป',
      'buildRow สร้าง PolygonState แถวละสิบชิ้น แต่ละชิ้นมี id ของตัวเองและสีพื้นจากชุดสี ปุ่ม + และ − เพิ่มหรือลบแถวด้วยการเปลี่ยนอาร์เรย์ states',
      'Recolor สร้าง state ใหม่ที่ใช้ id เดิม <Polygons> จึงอัปเดตหกเหลี่ยมเดิมในที่แทนการเพิ่มรูปใหม่ เมื่อแตะหกเหลี่ยม fillColor ของ state นั้นจะเปลี่ยน และมีเพียงรูปนั้นที่เปลี่ยนสี',
    ],
    hi: [
      'हर आकृति के लिए अलग <Polygon> रेंडर करने के बजाय, षट्भुजों का पूरा ग्रिड एक ही <Polygons states> से दर्ज करें।',
      'buildRow हर पंक्ति के लिए दस PolygonState बनाता है, हर एक की अपनी id और पैलेट से भराव रंग। + और − बटन states सरणी बदलकर पंक्ति जोड़ते या हटाते हैं।',
      'Recolor उन्हीं id वाले नए state बनाता है, इसलिए <Polygons> नए षट्भुज जोड़ने के बजाय मौजूदा को उसी जगह अपडेट करता है। किसी षट्भुज पर टैप करने से उसके state का fillColor बदलता है, और सिर्फ़ वही आकृति बदलती है।',
    ],
  },
};

export default doc;
