import type { SamplePageDoc } from '../types';

const doc: SamplePageDoc = {
  code: `<MapViewContainer state={mapViewState}>
  <GeoPackageRasterLayer url={file} attribution={credit} opacity={opacity} />
</MapViewContainer>`,
  state: `// A GeoPackage with a tile table in Web Mercator, here made with GDAL:
//   gdalbuildvrt -addalpha in.vrt in.tif
//   gdal_translate -of GPKG in.vrt tokyo-station.gpkg \\
//     -co TILING_SCHEME=GoogleMapsCompatible -co TILE_FORMAT=AUTO
//   gdaladdo tokyo-station.gpkg 2 4 8 16 32
const file = '/geopackage/tokyo-station.gpkg';
const credit = '地理院タイル';
const [opacity, setOpacity] = useState(1);`,
  camera: { latitude: 35.6812, longitude: 139.7671, zoom: 15 },
  explanation: {
    en: [
      'A GeoPackage is a SQLite file, a common way to hand over map data. GeoPackageRasterLayer reads the file itself, one page at a time with HTTP Range requests, so only the parts the visible tiles need are fetched; no SQLite library or WebAssembly is loaded.',
      'The tiles of the first tile table go to the map through the local tile server, as they are stored (PNG, JPEG or WebP), so the layer works on every map. Choose another table with the table prop.',
      'Tiles must be in Web Mercator. Tiles in another projection, such as EPSG:4326, are reported through onError instead of being drawn in the wrong place.',
    ],
    ja: [
      'GeoPackage は SQLite のファイルで、地図データの受け渡しによく使われます。GeoPackageRasterLayer はファイルを HTTP Range でページ単位に読み、表示中のタイルに必要な部分だけを取得します。SQLite ライブラリや WebAssembly は読み込みません。',
      '最初のタイル表のタイルを、格納されたまま（PNG・JPEG・WebP）ローカルタイルサーバー経由で地図に渡すため、どの地図でも表示できます。別の表は table で指定します。',
      'タイルは Web メルカトルである必要があります。EPSG:4326 など別の投影のタイルは、ずれた位置に描かずに onError で知らせます。',
    ],
    'es-419': [
      'Un GeoPackage es un archivo SQLite, una forma común de entregar datos de mapas. GeoPackageRasterLayer lee el archivo por sí mismo, una página a la vez con peticiones HTTP Range, así que solo se descarga lo que necesitan las teselas visibles; no se carga ninguna biblioteca SQLite ni WebAssembly.',
      'Las teselas de la primera tabla de teselas llegan al mapa por el servidor local de teselas tal como están guardadas (PNG, JPEG o WebP), así que la capa funciona en cualquier mapa. Elige otra tabla con la prop table.',
      'Las teselas deben estar en Web Mercator. Las de otra proyección, como EPSG:4326, se informan por onError en lugar de dibujarse en el lugar equivocado.',
    ],
    de: [
      'Ein GeoPackage ist eine SQLite-Datei, ein üblicher Weg, Kartendaten weiterzugeben. GeoPackageRasterLayer liest die Datei selbst, seitenweise mit HTTP-Range-Anfragen, sodass nur geladen wird, was die sichtbaren Kacheln brauchen; keine SQLite-Bibliothek und kein WebAssembly.',
      'Die Kacheln der ersten Kacheltabelle gehen so, wie sie gespeichert sind (PNG, JPEG oder WebP), über den lokalen Kachelserver an die Karte – die Ebene funktioniert daher auf jeder Karte. Eine andere Tabelle wählt die Prop table.',
      'Die Kacheln müssen in Web Mercator vorliegen. Kacheln in einer anderen Projektion wie EPSG:4326 werden über onError gemeldet, statt an falscher Stelle gezeichnet zu werden.',
    ],
    th: [
      'GeoPackage คือไฟล์ SQLite ที่นิยมใช้ส่งต่อข้อมูลแผนที่ GeoPackageRasterLayer อ่านไฟล์เองทีละหน้าด้วยคำขอ HTTP Range จึงดึงเฉพาะส่วนที่ไทล์ที่มองเห็นต้องใช้ โดยไม่โหลดไลบรารี SQLite หรือ WebAssembly',
      'ไทล์ของตารางไทล์แรกจะส่งให้แผนที่ผ่านเซิร์ฟเวอร์ไทล์ภายในเครื่องตามที่จัดเก็บไว้ (PNG, JPEG หรือ WebP) เลเยอร์จึงใช้ได้กับแผนที่ทุกแบบ เลือกตารางอื่นด้วย prop table',
      'ไทล์ต้องอยู่ใน Web Mercator ไทล์ในโปรเจกชันอื่น เช่น EPSG:4326 จะแจ้งผ่าน onError แทนการวาดผิดตำแหน่ง',
    ],
    hi: [
      'GeoPackage एक SQLite फ़ाइल है, जो मैप डेटा देने का आम तरीका है। GeoPackageRasterLayer फ़ाइल को खुद, HTTP Range अनुरोधों से एक-एक पेज पढ़ता है, इसलिए केवल वही हिस्से लाए जाते हैं जिनकी दिखने वाली टाइलों को ज़रूरत है; कोई SQLite लाइब्रेरी या WebAssembly लोड नहीं होता।',
      'पहली टाइल तालिका की टाइलें जैसी संग्रहीत हैं (PNG, JPEG या WebP) वैसी ही लोकल टाइल सर्वर से मैप को दी जाती हैं, इसलिए लेयर हर मैप पर चलती है। दूसरी तालिका table prop से चुनें।',
      'टाइलें Web Mercator में होनी चाहिए। EPSG:4326 जैसे दूसरे प्रोजेक्शन की टाइलें गलत जगह बनाने के बजाय onError से बताई जाती हैं।',
    ],
  },
};

export default doc;
