/**
 * The padding kept along the bottom edge of the screen: the safe area
 * (e.g., the iPhone's home indicator), but never less than 16px. The app pads
 * itself by the same amount in index.html.
 */
export const BOTTOM_EDGE_PADDING =
  'max(env(safe-area-inset-bottom, 0px), 16px)';
