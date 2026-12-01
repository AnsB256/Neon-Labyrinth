import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor configuration for Neon Labyrinth.
 *
 * IMPORTANT: Replace the placeholder `appId` ("com.example.neonlabyrinth")
 * with your own reverse-domain application ID before creating a release build
 * or publishing to Google Play.
 */
const config: CapacitorConfig = {
  appId: 'com.example.neonlabyrinth',
  appName: 'Neon Labyrinth',
  webDir: 'dist',
  android: {
    backgroundColor: '#060913',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
