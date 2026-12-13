import { useCallback, useState } from 'react';
import { GeoPackageRasterLayer } from '@mapconductor/react-geopackage';
import { ControlPanel, SliderControl } from '../../components/ControlPanel';
import { GSI_ATTRIBUTION } from '../../gsiAttributions';
import { MapViewContainer } from '../../MapViewContainer';
import { useSampleI18n } from '../../samples/i18n';
import type { Phrase } from '../../samples/language';

/**
 * Aerial photographs of the area around Tokyo Station, 3 km square: 63
 * tiles at zooms 11-16 in a 2.4 MB GeoPackage, JPEG inside and PNG at the
 * edges, where the photo ends. Made with GDAL from GSI's seamless aerial
 * photo tiles, with an alpha band added (`gdalbuildvrt -addalpha`) so the
 * edges are transparent rather than black, then `TILING_SCHEME=GoogleMapsCompatible`
 * and `TILE_FORMAT=AUTO`.
 */
const URL = `${import.meta.env.BASE_URL}geopackage/tokyo-station.gpkg`;

const CAMERA = { lat: 35.6812, lng: 139.7671, zoom: 15 };

const OPACITY: Phrase = {
    en: 'Opacity',
    ja: '透明度',
    'es-419': 'Opacidad',
    de: 'Deckkraft',
    th: 'ความทึบ',
    hi: 'अपारदर्शिता',
};

const CAPTION: Phrase = {
    en: 'Tiles read from a .gpkg with HTTP Range requests',
    ja: '.gpkg から HTTP Range でタイルを読み込み',
    'es-419': 'Teselas leídas de un .gpkg con peticiones HTTP Range',
    de: 'Kacheln per HTTP Range aus einer .gpkg gelesen',
    th: 'อ่านไทล์จากไฟล์ .gpkg ด้วยคำขอ HTTP Range',
    hi: 'HTTP Range अनुरोधों से .gpkg से पढ़ी गई टाइलें',
};

/**
 * Shows the tile table of a GeoPackage on whichever map is chosen.
 *
 * The file is SQLite; `GeoPackageRasterLayer` reads only the pages the
 * visible tiles need, and hands the tiles to the map through the local tile
 * server.
 */
export function GeoPackagePage() {
    const { t } = useSampleI18n();
    const [opacity, setOpacity] = useState(1);
    const [message, setMessage] = useState<string | null>(null);
    const onError = useCallback((error: unknown) => {
        setMessage(`the GeoPackage could not be shown: ${String(error)}`);
    }, []);

    return (
        <MapViewContainer initialCamera={CAMERA}>
            <GeoPackageRasterLayer url={URL} attribution={GSI_ATTRIBUTION} opacity={opacity} onError={onError} />
            <ControlPanel title="GeoPackage">
                <SliderControl label={t(OPACITY)} value={opacity} min={0} max={1} onChange={setOpacity} />
                <p className="control-panel-note">{t(CAPTION)}</p>
                {message ? <p className="control-panel-note" style={{ color: '#b91c1c' }}>{message}</p> : null}
            </ControlPanel>
        </MapViewContainer>
    );
}
