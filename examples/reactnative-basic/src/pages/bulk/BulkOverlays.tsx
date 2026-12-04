import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

/**
 * Covers the map while the page reads and prepares its data. It sits over
 * the map (never in a card next to it): a card that grows resizes the map,
 * and a resized map is drawn again. It does not take touches.
 *
 * It covers only the page's own work. React Native's shape components report
 * nothing about adding to the map (no onAddStart / onAddProgress / onAddEnd,
 * no onAdded), so there is no "drawing" phase to show.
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

/** A line over the top of the map, e.g. when only part of the data is drawn. */
export function MapNotice({ text }: { text: string }) {
  return (
    <View style={styles.noticeWrap} pointerEvents="none">
      <Text style={styles.notice}>{text}</Text>
    </View>
  );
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
  noticeWrap: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  notice: {
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    color: '#FFFFFF',
    fontSize: 12,
    textAlign: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
  },
});
