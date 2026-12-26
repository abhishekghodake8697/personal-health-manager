import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.personal.healthtracker',
  appName: 'Weight & Calorie Tracker',
  webDir: 'out',
  android: {
    backgroundColor: '#08070a',
    allowMixedContent: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
  },
};

export default config;
