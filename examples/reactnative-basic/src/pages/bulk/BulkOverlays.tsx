import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

/**
 * Covers the map while the page reads and prepares its data. It sits over
 * the map (never in a card next to it): a card that grows resizes the map,
 * and a resized map is drawn again. It does not take touches.
 *
 * It covers only the page's own work; {@link DrawingOverlay} covers adding to
 * the map.
 */
export function LoadingOverlay({ text }: { text: string }) {
  return (
    <View style={styles.overlay} pointerEvents="none">
      <View style={styles.card} accessibilityRole="progressbar" accessibilityLabel={text}>
        <ActivityIndicator size="small" color="#2563eb" />
        <Text style={styles.text}>{text}</Text>
      </View>
    </View>
  );
}

/**
 * Over the map while a collection adds its states (between onAddStart and
 * onAddEnd). Shown after 150 ms, as the Android and web samples' overlay is,
 * so that a short update does not flash.
 */
export function DrawingOverlay({ text }: { text: string }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(true), 150);
    return () => clearTimeout(timer);
  }, []);
  return visible ? <LoadingOverlay text={text} /> : null;
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.2)',
  },
  card: {
    minWidth: 220,
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderRadius: 10,
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  text: {
    color: '#0f172a',
    fontSize: 14,
  },
});
