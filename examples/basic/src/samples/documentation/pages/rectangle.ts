import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  code: `<MapViewContainer state={mapViewState}>
  <Rectangles states={grid} />
  <Rectangle state={area} />
  <Markers states={corners} />
</MapViewContainer>`,
  state: `const at = (latitude: number, longitude: number) => createGeoPoint({ latitude, longitude });
const span = (a: GeoPoint, b: GeoPoint) => createGeoRectBounds({
  southWest: at(Math.min(a.latitude, b.latitude), Math.min(a.longitude, b.longitude)),
  northEast: at(Math.max(a.latitude, b.latitude), Math.max(a.longitude, b.longitude)),
});
const area = useMemo(() => createRectangleState({
  id: 'area',
  bounds: span(at(35.6745, 139.7580), at(35.6855, 139.7720)),
  strokeColor: '#ea580c',
  strokeWidth: 3,
  fillColor: 'rgba(234, 88, 12, 0.2)',
}), []);
const corners = useMemo(() => {
  const markers: MarkerState[] = [];
  const moved = (dragged: MarkerState) => {
    const other = markers.find(marker => marker !== dragged);
    if (other) area.bounds = span(dragged.position, other.position);
  };
  markers.push(
    createMarkerState({ id: 'sw', position: at(35.6745, 139.7580), draggable: true, onDrag: moved }),
    createMarkerState({ id: 'ne', position: at(35.6855, 139.7720), draggable: true, onDrag: moved }),
  );
  return markers;
}, [area]);
const grid = useMemo(() => Array.from({ length: 100 }, (_, i) => {
  const south = 35.67 + Math.floor(i / 10) * 0.0012;
  const west = 139.776 + (i % 10) * 0.0012;
  return createRectangleState({
    id: \`cell-\${i}\`,
    bounds: span(at(south, west), at(south + 0.001, west + 0.001)),
    fillColor: 'rgba(37, 99, 235, 0.2)',
    onClick: event => {
      const on = event.state.fillColor === 'rgba(37, 99, 235, 0.8)';
      event.state.fillColor = on ? 'rgba(37, 99, 235, 0.2)' : 'rgba(37, 99, 235, 0.8)';
    },
  });
}), []);`,
  camera: { latitude: 35.6812, longitude: 139.7671, zoom: 14 },
  explanation: {
    en: [
      'A RectangleState keeps its bounds: assign new bounds and the rectangle on the map changes shape in place, without being removed and added again.',
      'Dragging either corner marker assigns the span of the two markers to area.bounds, so the orange rectangle follows the drag.',
      'The grid is one <Rectangles> of 100 cells. Tapping a cell flips its fillColor on the same state, which redraws only that cell.',
    ],
    ja: [
      'RectangleState は bounds を保持します。新しい bounds を代入すると、地図上の矩形は削除・再追加されずにその場で形を変えます。',
      '隅のマーカーをドラッグすると 2 つのマーカーが張る範囲を area.bounds に代入するので、オレンジの矩形がドラッグに追従します。',
      '格子は 100 マスを 1 つの <Rectangles> で登録しています。マスをタップすると同じ state の fillColor を切り替え、そのマスだけが描き直されます。',
    ],
    'es-419': [
      'Un RectangleState conserva sus límites: al asignar nuevos bounds, el rectángulo del mapa cambia de forma en su lugar, sin quitarse y agregarse de nuevo.',
      'Arrastrar cualquiera de los marcadores de esquina asigna a area.bounds el área que abarcan ambos marcadores, de modo que el rectángulo naranja sigue el arrastre.',
      'La cuadrícula es un solo <Rectangles> de 100 celdas. Tocar una celda alterna su fillColor en el mismo estado, y solo se vuelve a dibujar esa celda.',
    ],
    de: [
      'Ein RectangleState behält seine Grenzen: Weist man neue bounds zu, ändert das Rechteck auf der Karte seine Form an Ort und Stelle, ohne entfernt und neu hinzugefügt zu werden.',
      'Das Ziehen eines Eck-Markers weist area.bounds den von beiden Markern aufgespannten Bereich zu, sodass das orange Rechteck dem Ziehen folgt.',
      'Das Raster ist ein einziges <Rectangles> mit 100 Zellen. Ein Tippen auf eine Zelle schaltet fillColor desselben States um, und nur diese Zelle wird neu gezeichnet.',
    ],
    th: [
      'RectangleState เก็บ bounds ไว้ เมื่อกำหนด bounds ใหม่ สี่เหลี่ยมบนแผนที่จะเปลี่ยนรูปทันทีโดยไม่ถูกลบแล้วเพิ่มใหม่',
      'การลากมาร์กเกอร์มุมใดมุมหนึ่งจะกำหนดขอบเขตที่มาร์กเกอร์ทั้งสองครอบคลุมให้ area.bounds สี่เหลี่ยมสีส้มจึงขยับตามการลาก',
      'ตารางคือ <Rectangles> ตัวเดียวที่มี 100 ช่อง การแตะช่องจะสลับ fillColor ของ state เดิม และวาดใหม่เฉพาะช่องนั้น',
    ],
    hi: [
      'RectangleState अपनी bounds रखता है: नई bounds देने पर मैप पर आयत हटाए और दोबारा जोड़े बिना वहीं अपना आकार बदल लेता है।',
      'किसी भी कोने के मार्कर को खींचने पर दोनों मार्करों से बना क्षेत्र area.bounds को दिया जाता है, इसलिए नारंगी आयत खींचने के साथ चलता है।',
      'ग्रिड 100 खानों वाला एक ही <Rectangles> है। किसी खाने पर टैप करने से उसी स्टेट का fillColor बदलता है, और सिर्फ़ वही खाना दोबारा बनता है।',
    ],
  },
};

export default doc;
