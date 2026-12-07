import { Platform, type TextStyle } from 'react-native';

/**
 * Semibold text that keeps its last letter on Android.
 *
 * Some Android system fonts have no 600 weight: the text is drawn with a
 * synthesised bold but measured as regular, so short labels lose their last
 * letter ("Recolor" drew as "Recolo"). Android gets the medium face itself.
 */
export const semibold: TextStyle = Platform.select<TextStyle>({
  android: { fontFamily: 'sans-serif-medium' },
  default: { fontWeight: '600' },
});
