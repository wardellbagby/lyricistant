import { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize } from '@capacitor/keyboard';
import { internalIpV4Sync } from 'internal-ip';

const config: CapacitorConfig = {
  appId: 'com.wardellbagby.lyricistant',
  appName: 'Lyricistant',
  // Overridden by the Android UI test build, which packages a test bundle.
  webDir: process.env.CAPACITOR_WEB_DIR ?? 'apps/mobile/dist',
  android: {
    path: 'apps/mobile/android',
  },
  ios: {
    path: 'apps/mobile/ios',
    // The scheme builds Lyricistant.app, and `cap run` expects <scheme>.app.
    scheme: 'Lyricistant',
  },
  server: process.env.NODE_ENV === 'development' && {
    url: `http://${internalIpV4Sync()}:8080`,
    cleartext: true,
    hostname: 'localhost',
  },
  plugins: {
    Keyboard: {
      resize: KeyboardResize.Native,
    },
  },
};

export default config;
