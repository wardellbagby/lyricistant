import {
  ColorScheme,
  ThemeData,
} from '@lyricistant/common/preferences/PreferencesData';
import { Palette } from '@lyricistant/common/theme/SystemTheme';
import {
  createTheme as createMuiTheme,
  responsiveFontSizes,
  Theme,
} from '@mui/material';

const safeAreaInset = (side: 'top' | 'right' | 'bottom' | 'left') =>
  `env(safe-area-inset-${side}, 0px)`;

/** Padding that keeps content out of the screen's safe areas. */
export const safeAreaPadding = {
  paddingTop: safeAreaInset('top'),
  paddingRight: safeAreaInset('right'),
  paddingBottom: safeAreaInset('bottom'),
  paddingLeft: safeAreaInset('left'),
};

/**
 * Get a theme palette based on the given theme data.
 *
 * @param themeData The optional theme data to generate a palette for.
 */
export const getThemePalette = (
  themeData?: ThemeData,
): { palette: Palette; isDark: boolean } => {
  const useDarkTheme = !themeData || themeData.colorScheme === ColorScheme.Dark;

  return {
    palette: {
      ...(useDarkTheme ? darkThemePalette : lightThemePalette),
      ...themeData?.systemPalette,
    },
    isDark: useDarkTheme,
  };
};

/**
 * Create a MUI theme from theme data.
 *
 * @param themeData The theme data used for generating the MUI theme.
 */
export const createTheme = (themeData?: ThemeData): Theme => {
  const { palette, isDark } = getThemePalette(themeData);

  return responsiveFontSizes(
    createMuiTheme({
      palette: {
        mode: isDark ? 'dark' : 'light',
        action: {
          hover: palette.primary,
          hoverOpacity: 0,
        },
        primary: {
          main: palette.primary,
        },
        background: {
          default: palette.background,
          paper: palette.surface,
        },
        text: {
          primary: palette.primaryText,
          secondary: palette.secondaryText,
        },
      },
      shape: { borderRadius: 24 },
      components: {
        MuiPaper: {
          styleOverrides: { root: { backgroundImage: 'unset' } },
        },
        // MUI leaves drawers square. Round the edge that faces the page, but
        // leave docked drawers square so they sit flush with the layout.
        MuiDrawer: {
          styleOverrides: {
            paper: ({ ownerState, theme }) => {
              if (ownerState.variant !== 'temporary') {
                return {};
              }
              const radius = theme.shape.borderRadius;
              switch (ownerState.anchor) {
                case 'bottom':
                  return {
                    borderTopLeftRadius: radius,
                    borderTopRightRadius: radius,
                  };
                case 'top':
                  return {
                    borderBottomLeftRadius: radius,
                    borderBottomRightRadius: radius,
                  };
                case 'left':
                  return {
                    borderTopRightRadius: radius,
                    borderBottomRightRadius: radius,
                  };
                case 'right':
                  return {
                    borderTopLeftRadius: radius,
                    borderBottomLeftRadius: radius,
                  };
                default:
                  return {};
              }
            },
          },
        },
        // Keep regular dialogs out of the safe areas. Full screen dialogs cover
        // them instead and pad their content.
        MuiDialog: {
          styleOverrides: {
            root: ({ ownerState }) =>
              ownerState.fullScreen ? {} : safeAreaPadding,
            paperFullScreen: {
              ...safeAreaPadding,
              boxSizing: 'border-box',
            },
          },
        },
        MuiMenuItem: {
          styleOverrides: { root: { padding: '12px 24px' } },
        },
        // Text fields read as pills at the base radius, so keep them tighter.
        MuiOutlinedInput: {
          styleOverrides: { root: { borderRadius: 12 } },
        },
      },
      typography: themeData?.textSize
        ? {
            fontSize: themeData.textSize,
          }
        : undefined,
    }),
  );
};

const lightThemePalette: Palette = {
  primary: '#2c9a35',
  background: '#faf9f7',
  surface: '#efeae1',
  primaryText: '#212121',
  secondaryText: '#424242',
};

const darkThemePalette: Palette = {
  primary: '#f2b21c',
  background: '#141414',
  surface: '#232323',
  primaryText: '#f8f8f8',
  secondaryText: '#bdbdbd',
};
