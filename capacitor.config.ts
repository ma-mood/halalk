import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // NOTE: appId becomes the permanent store ID (Play package name / iOS bundle ID).
  // Confirm it before the first upload; it cannot be changed afterwards.
  appId: 'com.halalk.app',
  appName: 'Halalk',
  webDir: 'dist',
  android: {
    // Never ship plain-http requests from the app
    allowMixedContent: false,
  },
};

export default config;
