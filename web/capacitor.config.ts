import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lobo.trackingdelivery',
  appName: 'Lobo.Go',
  webDir: 'dist',
  android: {
    useLegacyBridge: true
  }
};

export default config;
