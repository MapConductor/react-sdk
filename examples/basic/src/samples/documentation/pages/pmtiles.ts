import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  code: `<MapViewContainer state={mapViewState}>
  <VectorTileLayer style={style} asBasemap />
  <PMTilesRasterLayer url={imagery} attribution="USGS" opacity={0.8} />
</MapViewContainer>`,
  state: `// A vector archive is a style source, named the way MapLibre names it.
const style = {
  version: 8,
  glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
  sources: {
    protomaps: {
      type: 'vector',
      url: 'pmtiles://https://pmtiles.io/protomaps(vector)ODbL_firenze.pmtiles',
    },
  },
  layers: [
    { id: 'water', type: 'fill', source: 'protomaps', 'source-layer': 'water',
      paint: { 'fill-color': '#9cc7e8' } },
    { id: 'places', type: 'symbol', source: 'protomaps', 'source-layer': 'places',
      layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'] } },
  ],
};
// A raster archive is shown as it is stored.
const imagery = 'https://pmtiles.io/usgs-mt-whitney-8-15-webp-512.pmtiles';`,
  camera: { latitude: 43.7696, longitude: 11.2558, zoom: 14 },
  explanation: {
    en: [
      'PMTiles is one file holding a whole tile pyramid. Both layers read it straight from the server, one HTTP Range request at a time, so an archive of any size works as long as the server supports Range.',
      'A vector archive goes into a style as a pmtiles:// source, the form MapLibre uses. VectorTileLayer opens it, takes its zoom range and bounds from the header, and draws it on every map; maps that draw styles themselves get the archive\'s tiles from the local tile server.',
      'PMTilesRasterLayer shows PNG, JPEG or WebP archives through an ordinary raster layer. The tile size and the credit are read from the archive when they are not given.',
    ],
    ja: [
      'PMTiles はタイルのピラミッド全体を 1 ファイルに収めた形式です。どちらのレイヤーもサーバーから HTTP Range リクエストで必要な範囲だけを読むため、サーバーが Range に対応していればアーカイブの大きさは問いません。',
      'ベクターのアーカイブは MapLibre と同じ pmtiles:// 形式でスタイルのソースに書きます。VectorTileLayer がアーカイブを開き、ズーム範囲と範囲をヘッダーから取り、どの地図でも描画します。スタイルを自分で描く地図には、アーカイブのタイルをローカルタイルサーバーから渡します。',
      'PMTilesRasterLayer は PNG・JPEG・WebP のアーカイブを通常のラスターレイヤーとして表示します。タイルサイズとクレジットは、指定がなければアーカイブから読み取ります。',
    ],
    'es-419': [
      'PMTiles es un solo archivo con toda una pirámide de teselas. Ambas capas lo leen directamente del servidor, una petición HTTP Range a la vez, así que sirve un archivo de cualquier tamaño si el servidor admite Range.',
      'Un archivo vectorial va en el estilo como fuente pmtiles://, la forma que usa MapLibre. VectorTileLayer lo abre, toma el rango de zoom y los límites de la cabecera y lo dibuja en cualquier mapa; los mapas que dibujan estilos por sí mismos reciben las teselas desde el servidor local de teselas.',
      'PMTilesRasterLayer muestra archivos PNG, JPEG o WebP como una capa ráster común. El tamaño de tesela y el crédito se leen del archivo cuando no se indican.',
    ],
    de: [
      'PMTiles ist eine einzige Datei mit einer ganzen Kachelpyramide. Beide Ebenen lesen sie direkt vom Server, jeweils mit einer HTTP-Range-Anfrage – jede Archivgröße funktioniert, solange der Server Range unterstützt.',
      'Ein Vektorarchiv steht im Stil als pmtiles://-Quelle, so wie MapLibre es schreibt. VectorTileLayer öffnet es, übernimmt Zoombereich und Ausdehnung aus dem Header und zeichnet es auf jeder Karte; Karten, die Stile selbst zeichnen, erhalten die Kacheln vom lokalen Kachelserver.',
      'PMTilesRasterLayer zeigt PNG-, JPEG- oder WebP-Archive als gewöhnliche Rasterebene. Kachelgröße und Quellenangabe werden aus dem Archiv gelesen, wenn sie nicht angegeben sind.',
    ],
    th: [
      'PMTiles คือไฟล์เดียวที่เก็บพีระมิดไทล์ทั้งชุด ทั้งสองเลเยอร์อ่านจากเซิร์ฟเวอร์โดยตรงทีละคำขอ HTTP Range จึงใช้ไฟล์ขนาดเท่าใดก็ได้ ตราบที่เซิร์ฟเวอร์รองรับ Range',
      'ไฟล์เวกเตอร์ใส่ในสไตล์เป็นซอร์ส pmtiles:// แบบเดียวกับ MapLibre โดย VectorTileLayer จะเปิดไฟล์ ใช้ช่วงซูมและขอบเขตจากส่วนหัว แล้ววาดบนแผนที่ใดก็ได้ แผนที่ที่วาดสไตล์เองจะได้รับไทล์จากเซิร์ฟเวอร์ไทล์ภายในเครื่อง',
      'PMTilesRasterLayer แสดงไฟล์ PNG, JPEG หรือ WebP เป็นเลเยอร์แรสเตอร์ธรรมดา ขนาดไทล์และเครดิตจะอ่านจากไฟล์หากไม่ได้ระบุ',
    ],
    hi: [
      'PMTiles एक ही फ़ाइल है जिसमें पूरा टाइल पिरामिड होता है। दोनों लेयर इसे सीधे सर्वर से, एक बार में एक HTTP Range अनुरोध से पढ़ती हैं, इसलिए सर्वर Range सपोर्ट करे तो किसी भी आकार का आर्काइव चलता है।',
      'वेक्टर आर्काइव स्टाइल में pmtiles:// स्रोत के रूप में लिखा जाता है, जैसा MapLibre लिखता है। VectorTileLayer उसे खोलता है, हेडर से ज़ूम रेंज और सीमा लेता है और हर मैप पर बनाता है; जो मैप स्टाइल खुद बनाते हैं उन्हें टाइलें लोकल टाइल सर्वर से मिलती हैं।',
      'PMTilesRasterLayer PNG, JPEG या WebP आर्काइव को साधारण रास्टर लेयर के रूप में दिखाता है। टाइल का आकार और क्रेडिट न दिए जाने पर आर्काइव से पढ़े जाते हैं।',
    ],
  },
};

export default doc;
