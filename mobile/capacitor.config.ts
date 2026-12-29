import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sediba.themerchant',
  appName: 'The Merchant',
  webDir: 'dist',
  server: {
    url: 'https://refiner-m2be.vercel.app',
    cleartext: false,
  },
};

export default config;
