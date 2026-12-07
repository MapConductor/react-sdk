import React, { useMemo, useState } from 'react';
import { SafeAreaView, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { MapScreen } from 'src/screens/MapScreen';
import type { MapProvider } from 'src/providers/types';
import { PROVIDER_LABELS } from 'src/providers/providerCatalog';

export interface SamplePageDefinition {
  id: string;
  label: string;
  group: string;
  status?: 'ready' | 'unsupported';
  showProviderSelector?: boolean;
}

const SAMPLE_PAGES: SamplePageDefinition[] = [
  { id: 'map', label: 'Store Map', group: 'Map' },
  { id: 'map-design', label: 'Map Design', group: 'Map' },
  { id: 'fly-to', label: 'Fly To', group: 'Map' },
  { id: 'tilt', label: 'Tilt', group: 'Map' },
  { id: 'ui-settings', label: 'UI Settings', group: 'Map' },
  { id: 'visible-region', label: 'Visible Region', group: 'Map' },
  { id: 'fit-bounds', label: 'Fit Bounds', group: 'Map' },
  { id: 'camera-sync', label: 'Camera Sync', group: 'Map', showProviderSelector: false },
  { id: 'map-projected', label: 'Projected Coordinates', group: 'Map' },
  { id: 'camera-restriction', label: 'Camera Restriction', group: 'Map' },
  { id: 'marker-basic', label: 'Marker', group: 'Marker' },
  { id: 'marker-label-position', label: 'Marker Label Position', group: 'Marker' },
  { id: 'marker-animation', label: 'Marker Animation', group: 'Marker' },
  { id: 'post-office', label: 'Post Office', group: 'Marker' },
  { id: 'post-office-cluster', label: 'Post Office Cluster', group: 'Marker' },
  { id: 'marker-streettree', label: 'Street Trees', group: 'Marker' },
  { id: 'circle', label: 'Circle', group: 'Shape' },
  { id: 'antenna-horizons', label: 'US Antenna Horizons', group: 'Shape' },
  { id: 'polyline', label: 'Polyline', group: 'Shape' },
  { id: 'polyline-click', label: 'Polyline Click', group: 'Shape' },
  { id: 'boston-roads', label: 'Boston Roads', group: 'Shape' },
  { id: 'polygon', label: 'Polygon', group: 'Shape' },
  { id: 'polygon-click', label: 'Polygon Click', group: 'Shape' },
  { id: 'polygon-geodesic', label: 'Polygon Geodesic', group: 'Shape' },
  { id: 'polygon-hole', label: 'Polygon with Holes', group: 'Shape' },
  { id: 'polygons', label: 'Polygons', group: 'Shape' },
  { id: 'rectangle', label: 'Rectangle', group: 'Shape' },
  { id: 'boston-buildings', label: 'Boston Buildings', group: 'Shape' },
  { id: 'info-bubble-simple', label: 'Simple InfoBubble', group: 'InfoBubble' },
  { id: 'info-bubble-multiple', label: 'Multiple InfoBubbles', group: 'InfoBubble' },
  { id: 'info-bubble-rich', label: 'Rich InfoBubble', group: 'InfoBubble' },
  { id: 'info-bubble-styled', label: 'Styled InfoBubble', group: 'InfoBubble' },
  { id: 'ground-image', label: 'Ground Image', group: 'Overlay' },
  { id: 'raster-layer', label: 'Raster Layer', group: 'Overlay' },
  { id: 'vector-tile', label: 'MapLibre Style', group: 'Overlay', status: 'unsupported' },
  { id: 'vector-style', label: 'Style Adjustments', group: 'Overlay', status: 'unsupported' },
  { id: 'offline-map', label: 'Offline Map', group: 'Overlay', status: 'unsupported' },
  { id: 'arakawa-flood', label: 'If the Arakawa Floods (PLATEAU)', group: 'Overlay' },
  { id: 'geojson-basic', label: 'GeoJSON Basic', group: 'Extensions' },
  { id: 'geojson-layer', label: 'GeoJSON Layer', group: 'Extensions' },
  { id: 'heatmap-layer', label: 'Heatmap Layer', group: 'Extensions' },
  { id: 'kml-layer', label: 'KML Layer', group: 'Extensions', status: 'unsupported' },
  { id: 'gbif-japan', label: 'Biodiversity in Japan (GBIF)', group: 'Cloud' },
];

function Header({
  provider,
  showProviderSelector,
  showTitle,
  onOpenMenu,
  onProviderChange,
}: {
  provider: MapProvider;
  showProviderSelector: boolean;
  showTitle: boolean;
  onOpenMenu: () => void;
  onProviderChange: (provider: MapProvider) => void;
}) {
  const [isProviderMenuOpen, setIsProviderMenuOpen] = useState(false);
  const providerLabel = PROVIDER_LABELS[provider];

  const selectProvider = (nextProvider: MapProvider) => {
    onProviderChange(nextProvider);
    setIsProviderMenuOpen(false);
  };

  return (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.menuButton}
        onPress={onOpenMenu}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Open samples menu"
      >
        <View style={styles.menuLine} />
        <View style={styles.menuLine} />
        <View style={styles.menuLine} />
      </TouchableOpacity>

      {showTitle ? (
        <Text style={styles.headerTitle} numberOfLines={1}>
          MapConductor React SDK Samples
        </Text>
      ) : (
        <View style={styles.headerSpacer} />
      )}

      {showProviderSelector ? (
        <>
          <TouchableOpacity
            style={styles.providerControl}
            activeOpacity={0.75}
            onPress={() => setIsProviderMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Map provider"
          >
            <Text style={styles.providerControlText} numberOfLines={1}>
              {providerLabel}
            </Text>
            <Text style={styles.providerChevron}>v</Text>
          </TouchableOpacity>
          <Modal
            visible={isProviderMenuOpen}
            transparent
            animationType="fade"
            onRequestClose={() => setIsProviderMenuOpen(false)}
          >
            <View style={styles.providerMenuRoot}>
              <Pressable style={styles.providerMenuScrim} onPress={() => setIsProviderMenuOpen(false)} />
              <View style={styles.providerMenu}>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'google-maps' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('google-maps')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['google-maps']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'google-maps' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    GoogleMapView
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'maplibre' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('maplibre')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['maplibre']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'maplibre' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    MapLibreMapView
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'arcgis' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('arcgis')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['arcgis']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'arcgis' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    ArcGISMapView2D
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'arcgis-3d' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('arcgis-3d')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['arcgis-3d']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'arcgis-3d' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    ArcGISMapView
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'longdo' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('longdo')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['longdo']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'longdo' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    LongdoMapView
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'maptiler' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('maptiler')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['maptiler']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'maptiler' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    MapTilerMapView
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'mapbox' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('mapbox')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['mapbox']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'mapbox' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    MapboxMapView
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.providerMenuItem, provider === 'tomtom' && styles.providerMenuItemActive]}
                  activeOpacity={0.75}
                  onPress={() => selectProvider('tomtom')}
                  accessibilityRole="button"
                  accessibilityLabel={PROVIDER_LABELS['tomtom']}
                >
                  <Text
                    style={[
                      styles.providerMenuItemText,
                      provider === 'tomtom' && styles.providerMenuItemTextActive,
                    ]}
                  >
                    TomTomMapView
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </Modal>
        </>
      ) : (
        <View
          style={styles.providerPlaceholder}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Text />
        </View>
      )}
    </View>
  );
}

function Sidebar({ activePageId, onSelectPage }: { activePageId: string; onSelectPage: (pageId: string) => void }) {
  const groups = useMemo(() => Array.from(new Set(SAMPLE_PAGES.map((page) => page.group))), []);
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={styles.sidebar}
      contentContainerStyle={[
        styles.sidebarContent,
        {
          paddingTop: Math.max(insets.top, 16),
          paddingBottom: Math.max(insets.bottom, 16),
        },
      ]}
    >
      <Text style={styles.sidebarTitle}>Samples</Text>
      {groups.map((group) => (
        <View key={group} style={styles.sidebarGroup}>
          <Text style={styles.sidebarGroupTitle}>{group}</Text>
          {SAMPLE_PAGES.filter((page) => page.group === group).map((page) => {
            const isActive = page.id === activePageId;
            return (
              <TouchableOpacity
                key={page.id}
                style={[styles.sidebarItem, isActive && styles.sidebarItemActive]}
                activeOpacity={0.72}
                onPress={() => onSelectPage(page.id)}
                // 実機の UI テスト（ios-uitests/）がページ名で叩けるようにする。
                // これが無いと RN のこの行は要素ツリーで名前の無い Other になり、
                // 座標決め打ちでしか触れなくなる（端末ごとに外れる）。
                accessibilityRole="button"
                accessibilityLabel={page.label}
              >
                <Text
                  style={[styles.sidebarItemText, isActive && styles.sidebarItemTextActive]}
                  numberOfLines={1}
                >
                  {page.label}
                </Text>
                {page.status === 'unsupported' ? <Text style={styles.sidebarBadge}>TODO</Text> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [activePageId, setActivePageId] = useState('map');
  const [provider, setProvider] = useState<MapProvider>('google-maps');
  const activePage = SAMPLE_PAGES.find((page) => page.id === activePageId);
  const showProviderSelector = activePage?.showProviderSelector ?? true;
  const showTitle = width >= 430 || !showProviderSelector;

  const selectPage = (pageId: string) => {
    setActivePageId(pageId);
    setIsMenuOpen(false);
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <StatusBar barStyle="dark-content" />
        <Header
          provider={provider}
          showProviderSelector={showProviderSelector}
          showTitle={showTitle}
          onOpenMenu={() => setIsMenuOpen(true)}
          onProviderChange={setProvider}
        />

        <View style={styles.body}>
          <View style={styles.content}>
            <MapScreen provider={provider} page={activePage ?? SAMPLE_PAGES[0]} />
          </View>
        </View>

        <Modal
          visible={isMenuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsMenuOpen(false)}
        >
          <View style={styles.modalRoot}>
            <Pressable style={styles.scrim} onPress={() => setIsMenuOpen(false)} />
            <View style={styles.drawer}>
              <Sidebar activePageId={activePageId} onSelectPage={selectPage} />
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  header: {
    minHeight: 64,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#d1d5db',
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: 12,
    color: '#111827',
    fontSize: 18,
    fontWeight: '700',
  },
  headerSpacer: {
    flex: 1,
    minWidth: 8,
  },
  menuButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
  },
  menuLine: {
    width: 18,
    height: 2,
    marginVertical: 2,
    borderRadius: 1,
    backgroundColor: '#111827',
  },
  providerControl: {
    width: 168,
    height: 48,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    flexDirection: 'row',
    alignItems: 'center',
  },
  providerControlText: {
    flex: 1,
    color: '#111827',
    fontSize: 14,
    fontWeight: '600',
  },
  providerChevron: {
    marginLeft: 8,
    color: '#111827',
    fontSize: 12,
    fontWeight: '700',
  },
  providerPlaceholder: {
    width: 168,
    height: 48,
  },
  providerMenuRoot: {
    flex: 1,
  },
  providerMenuScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'transparent',
  },
  providerMenu: {
    position: 'absolute',
    top: 58,
    right: 10,
    width: 184,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  providerMenuItem: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
  },
  providerMenuItemActive: {
    backgroundColor: '#eff6ff',
  },
  providerMenuItemText: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '600',
  },
  providerMenuItemTextActive: {
    color: '#1d4ed8',
  },
  body: {
    flex: 1,
    flexDirection: 'row',
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  sidebar: {
    flex: 1,
    width: 260,
    backgroundColor: '#111827',
  },
  sidebarContent: {
    paddingHorizontal: 14,
  },
  sidebarTitle: {
    marginBottom: 16,
    color: '#f9fafb',
    fontSize: 16,
    fontWeight: '700',
  },
  sidebarGroup: {
    marginBottom: 18,
  },
  sidebarGroupTitle: {
    marginBottom: 6,
    color: '#9ca3af',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  sidebarItem: {
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sidebarItemActive: {
    backgroundColor: '#2563eb',
  },
  sidebarItemText: {
    flex: 1,
    color: '#e5e7eb',
    fontSize: 14,
  },
  sidebarItemTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  sidebarBadge: {
    marginLeft: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#374151',
    color: '#d1d5db',
    fontSize: 10,
    fontWeight: '700',
  },
  modalRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
  },
  drawer: {
    width: 280,
    maxWidth: '82%',
    backgroundColor: '#111827',
  },
});
