import { useMemo, useState } from 'react';
import {
  ColorDefaultIcon,
  createGeoPoint,
  createGeoRectBounds,
  createMarkerState,
  createRectangleState,
  type GeoPoint,
  type MarkerState,
  type RectangleState,
} from '@mapconductor/js-sdk-core';
import { Marker, Rectangle, Rectangles } from '@mapconductor/js-sdk-react';
import { ControlPanel } from '../../components/ControlPanel';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';

const INIT_CAMERA = { lat: 35.6812, lng: 139.7671, zoom: 14 };

const SW = createGeoPoint({ latitude: 35.6745, longitude: 139.7580 });
const NE = createGeoPoint({ latitude: 35.6855, longitude: 139.7720 });

const GRID_SIZE = 10;
const STEP = 0.0012;
const CELL_OFF = 'rgba(37, 99, 235, 0.2)';
const CELL_ON = 'rgba(37, 99, 235, 0.8)';

const at = (latitude: number, longitude: number) => createGeoPoint({ latitude, longitude });

/** The bounds spanned by two corners, whichever way round they are. */
function spanOf(a: GeoPoint, b: GeoPoint) {
  return createGeoRectBounds({
    southWest: at(Math.min(a.latitude, b.latitude), Math.min(a.longitude, b.longitude)),
    northEast: at(Math.max(a.latitude, b.latitude), Math.max(a.longitude, b.longitude)),
  });
}

/**
 * Rectangles around Tokyo Station.
 *
 * The orange rectangle follows its two corner markers: dragging one assigns
 * new bounds to the same RectangleState, which reshapes it in place. The grid
 * to the east is one <Rectangles> of 100 cells; tapping a cell toggles its
 * fill. Mirrors android-sdk's RectanglePage.
 */
export function RectanglePage() {
  const { t } = useSampleI18n();
  const [message, setMessage] = useState('drag SW/NE, or tap a cell of the grid');

  const area = useMemo(
    () =>
      createRectangleState({
        bounds: spanOf(SW, NE),
        id: 'area',
        strokeColor: '#ea580c',
        strokeWidth: 3,
        fillColor: 'rgba(234, 88, 12, 0.2)',
        onClick: event =>
          setMessage(`area tapped at ${event.clicked.latitude.toFixed(4)}, ${event.clicked.longitude.toFixed(4)}`),
      }),
    [],
  );

  const [swMarker, neMarker] = useMemo(() => {
    const corners: MarkerState[] = [];
    const cornerMoved = (dragged: MarkerState) => {
      const other = corners.find(marker => marker !== dragged);
      if (!other) return;
      area.bounds = spanOf(dragged.position, other.position);
    };
    const corner = (id: string, label: string, color: string, position: GeoPoint) =>
      createMarkerState({
        id,
        position,
        icon: new ColorDefaultIcon({ fillColor: color, label, labelTextColor: '#ffffff' }),
        draggable: true,
        clickable: false,
        onDrag: cornerMoved,
        onDragEnd: cornerMoved,
      });
    corners.push(corner('rect-sw', 'SW', '#1d4ed8', SW), corner('rect-ne', 'NE', '#b91c1c', NE));
    return corners;
  }, [area]);

  const grid = useMemo<RectangleState[]>(
    () =>
      Array.from({ length: GRID_SIZE * GRID_SIZE }, (_, i) => {
        const row = Math.floor(i / GRID_SIZE);
        const col = i % GRID_SIZE;
        const south = 35.6700 + row * STEP;
        const west = 139.7760 + col * STEP;
        return createRectangleState({
          bounds: createGeoRectBounds({
            southWest: at(south, west),
            northEast: at(south + STEP * 0.9, west + STEP * 0.9),
          }),
          id: `cell-${row}-${col}`,
          strokeColor: '#1e3a8a',
          strokeWidth: 1,
          fillColor: CELL_OFF,
          onClick: event => {
            const cell = event.state;
            cell.fillColor = cell.fillColor === CELL_ON ? CELL_OFF : CELL_ON;
            setMessage(`cell ${cell.id} ${cell.fillColor === CELL_ON ? 'on' : 'off'}`);
          },
        });
      }),
    [],
  );

  return (
    <MapViewContainer initialCamera={INIT_CAMERA}>
      <Rectangles states={grid} />
      <Rectangle state={area} />
      <Marker state={swMarker} />
      <Marker state={neMarker} />
      <ControlPanel
        title={t({
          en: 'Rectangle',
          ja: '矩形',
          'es-419': 'Rectángulo',
          de: 'Rechteck',
          th: 'สี่เหลี่ยมผืนผ้า',
          hi: 'आयत',
        })}
      >
        <p className="control-panel-note" data-testid="rectangleMessage">{message}</p>
        <p className="control-panel-note">
          {t({
            en: 'Drag the SW and NE markers to reshape the orange rectangle in place. Tap a cell of the <Rectangles> grid to toggle its fill.',
            ja: 'SW・NE のマーカーをドラッグすると、オレンジの矩形がその場で形を変えます。<Rectangles> の格子のマスをタップすると塗りが切り替わります。',
            'es-419': 'Arrastra los marcadores SW y NE para cambiar la forma del rectángulo naranja. Toca una celda de la cuadrícula <Rectangles> para alternar su relleno.',
            de: 'Ziehen Sie die Marker SW und NE, um das orange Rechteck umzuformen. Tippen Sie auf eine Zelle des <Rectangles>-Rasters, um ihre Füllung umzuschalten.',
            th: 'ลากมาร์กเกอร์ SW และ NE เพื่อเปลี่ยนรูปสี่เหลี่ยมสีส้ม แตะช่องในตาราง <Rectangles> เพื่อสลับสีพื้น',
            hi: 'SW और NE मार्कर खींचकर नारंगी आयत का आकार बदलें। <Rectangles> ग्रिड के किसी खाने पर टैप करके उसका रंग बदलें।',
          })}
        </p>
      </ControlPanel>
    </MapViewContainer>
  );
}
