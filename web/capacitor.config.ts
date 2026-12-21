import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lobo.trackingdelivery',
  appName: 'Lobo.Go',
  webDir: 'dist/spa',
  android: {
    useLegacyBridge: true
  }
};

export default config;
