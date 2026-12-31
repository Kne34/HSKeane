import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hskeane.app',
  appName: 'HSKeane',
  webDir: 'dist',
  backgroundColor: '#FAF7F2',
  server: { androidScheme: 'https' },
  android: {
    adjustMarginsForEdgeToEdge: 'auto',
    webContentsDebuggingEnabled: false,
  },
};

export default config;
