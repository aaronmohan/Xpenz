import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.runway.money',
  appName: 'Xpenz',
  webDir: 'dist',
  android: { backgroundColor: '#030407' },
  plugins: {
    SystemBars: { insetsHandling: 'native', initialViewportFitValueHint: 'cover', style: 'DARK' },
    LocalNotifications: { smallIcon: 'ic_stat_runway', iconColor: '#1558C9' } },
};
export default config;
