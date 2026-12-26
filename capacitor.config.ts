import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.personal.healthtracker',
  appName: 'Weight & Calorie Tracker',
  webDir: 'out',
  android: {
    backgroundColor: '#060911',
    allowMixedContent: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
  },
};

export default config;
