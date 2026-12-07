import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { SamplePageDefinition } from '../../App';
import { MapPage } from 'src/pages/map/basic/StoreMapPage';
import { CameraSyncPage } from 'src/pages/map/camerasync/CameraSyncPage';
import { MapDesignPage } from 'src/pages/map/design/MapDesignPage';
import { FlyToPage } from 'src/pages/map/flyto/FlyToPage';
import { TiltPage } from 'src/pages/map/tilt/TiltPage';
import { UISettingsPage } from 'src/pages/map/uisettings/UISettingsPage';
import { VisibleRegionPage } from 'src/pages/map/visibleregion/VisibleRegionPage';
import { FitBoundsPage } from 'src/pages/map/fitbounds/FitBoundsPage';
import { SimpleInfoBubblePage } from 'src/pages/infobubble/SimpleInfoBubblePage';
import { MultipleBubblesPage } from 'src/pages/infobubble/MultipleBubblesPage';
import { RichContentBubblePage } from 'src/pages/infobubble/RichContentBubblePage';
import { StyledInfoBubblePage } from 'src/pages/infobubble/StyledInfoBubblePage';
import { HeatmapLayerPage } from 'src/pages/heatmaplayer/HeatmapLayerPage';
import { BasicGeoJSONPage } from 'src/pages/geojson/basic/BasicGeoJSONPage';
import { GeoJSONLayerPage } from 'src/pages/geojson/layer/GeoJSONLayerPage';
import { RasterLayerPage } from 'src/pages/rasterlayer/RasterLayerPage';
import { GroundImagePage } from 'src/pages/groundimage/GroundImagePage';
import { MarkerAnimationPage } from 'src/pages/marker/animation/MarkerAnimationPage';
import { PostOfficePage } from 'src/pages/marker/postoffice/PostOfficePage';
import { PostOfficeClusterPage } from 'src/pages/marker/postofficecluster/PostOfficeClusterPage';
import { PolylinePage } from 'src/pages/polyline/PolylinePage';
import { PolylineClickPage } from 'src/pages/polyline/PolylineClickPage';
import { PolygonPage } from 'src/pages/polygon/PolygonPage';
import { PolygonClickPage } from 'src/pages/polygon/PolygonClickPage';
import { PolygonGeodesicPage } from 'src/pages/polygon/PolygonGeodesicPage';
import { PolygonHolePage } from 'src/pages/polygon/PolygonHolePage';
import { CirclePage } from 'src/pages/circle/CirclePage';
import { ProjectedCoordinatesPage } from 'src/pages/map/projected/ProjectedCoordinatesPage';
import { CameraRestrictionPage } from 'src/pages/map/camerarestriction/CameraRestrictionPage';
import { MarkerBasicPage } from 'src/pages/marker/icons/MarkerBasicPage';
import { MarkerLabelPositionPage } from 'src/pages/marker/labelposition/MarkerLabelPositionPage';
import { StreetTreePage } from 'src/pages/marker/streettree/StreetTreePage';
import { AntennaHorizonsPage } from 'src/pages/circle/antennas/AntennaHorizonsPage';
import { BostonRoadsPage } from 'src/pages/polyline/boston/BostonRoadsPage';
import { PolygonsPage } from 'src/pages/polygon/collection/PolygonsPage';
import { RectanglePage } from 'src/pages/rectangle/RectanglePage';
import { BostonBuildingsPage } from 'src/pages/polygon/boston/BostonBuildingsPage';
import { ArakawaFloodPage } from 'src/pages/flood/ArakawaFloodPage';
import { GbifBiodiversityPage } from 'src/pages/cloud/GbifBiodiversityPage';
import type { MapProvider } from 'src/providers/types';

export type { MapProvider };

function UnsupportedPage({ page }: { page: SamplePageDefinition }) {
  return (
    <View style={styles.unsupportedRoot}>
      <View style={styles.unsupportedPanel}>
        <Text style={styles.unsupportedGroup}>{page.group}</Text>
        <Text style={styles.unsupportedTitle}>{page.label}</Text>
        <Text style={styles.unsupportedText}>This sample is not implemented yet.</Text>
      </View>
    </View>
  );
}

export function MapScreen({ provider, page }: { provider: MapProvider; page: SamplePageDefinition }) {
  switch (page.id) {
    case 'map':
      return <MapPage provider={provider} />;
    case 'map-design':
      return <MapDesignPage provider={provider} />;
    case 'fly-to':
      return <FlyToPage provider={provider} />;
    case 'tilt':
      return <TiltPage provider={provider} />;
    case 'ui-settings':
      return <UISettingsPage provider={provider} />;
    case 'visible-region':
      return <VisibleRegionPage provider={provider} />;
    case 'fit-bounds':
      return <FitBoundsPage provider={provider} />;
    case 'info-bubble-simple':
      return <SimpleInfoBubblePage provider={provider} />;
    case 'info-bubble-multiple':
      return <MultipleBubblesPage provider={provider} />;
    case 'info-bubble-rich':
      return <RichContentBubblePage provider={provider} />;
    case 'info-bubble-styled':
      return <StyledInfoBubblePage provider={provider} />;
    case 'camera-sync':
      return <CameraSyncPage />;
    case 'marker-animation':
      return <MarkerAnimationPage provider={provider} />;
    case 'post-office':
      return <PostOfficePage provider={provider} />;
    case 'post-office-cluster':
      return <PostOfficeClusterPage provider={provider} />;
    case 'map-projected':
      return <ProjectedCoordinatesPage provider={provider} />;
    case 'camera-restriction':
      return <CameraRestrictionPage provider={provider} />;
    case 'marker-basic':
      return <MarkerBasicPage provider={provider} />;
    case 'marker-label-position':
      return <MarkerLabelPositionPage provider={provider} />;
    case 'marker-streettree':
      return <StreetTreePage provider={provider} />;
    case 'antenna-horizons':
      return <AntennaHorizonsPage provider={provider} />;
    case 'boston-roads':
      return <BostonRoadsPage provider={provider} />;
    case 'polygons':
      return <PolygonsPage provider={provider} />;
    case 'rectangle':
      return <RectanglePage provider={provider} />;
    case 'boston-buildings':
      return <BostonBuildingsPage provider={provider} />;
    case 'arakawa-flood':
      return <ArakawaFloodPage provider={provider} />;
    case 'gbif-japan':
      return <GbifBiodiversityPage provider={provider} />;
    case 'circle':
      return <CirclePage provider={provider} />;
    case 'polyline':
      return <PolylinePage provider={provider} />;
    case 'polyline-click':
      return <PolylineClickPage provider={provider} />;
    case 'polygon':
      return <PolygonPage provider={provider} />;
    case 'polygon-click':
      return <PolygonClickPage provider={provider} />;
    case 'polygon-geodesic':
      return <PolygonGeodesicPage provider={provider} />;
    case 'polygon-hole':
      return <PolygonHolePage provider={provider} />;
    case 'heatmap-layer':
      return <HeatmapLayerPage provider={provider} />;
    case 'geojson-basic':
      return <BasicGeoJSONPage provider={provider} />;
    case 'geojson-layer':
      return <GeoJSONLayerPage provider={provider} />;
    case 'raster-layer':
      return <RasterLayerPage provider={provider} />;
    case 'ground-image':
      return <GroundImagePage provider={provider} />;
    default:
      return <UnsupportedPage page={page} />;
  }
}

const styles = StyleSheet.create({
  unsupportedRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#f3f4f6',
  },
  unsupportedPanel: {
    width: '100%',
    maxWidth: 420,
    padding: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    backgroundColor: '#ffffff',
  },
  unsupportedGroup: {
    marginBottom: 6,
    color: '#64748b',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  unsupportedTitle: {
    color: '#111827',
    fontSize: 22,
    fontWeight: '700',
  },
  unsupportedText: {
    marginTop: 10,
    color: '#475569',
    fontSize: 14,
    lineHeight: 20,
  },
});
