
import { initializeApp, getApp, getApps } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  type Auth,
} from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: 'AIzaSyA9P7_GpwwFtIevcNRtmVF47WrKvboh6GA',
  authDomain: 'pos-cloud-backup-9c2ce.firebaseapp.com',
  projectId: 'pos-cloud-backup-9c2ce',
  storageBucket: 'pos-cloud-backup-9c2ce.firebasestorage.app',
  messagingSenderId: '295627026965',
  appId: '1:295627026965:web:7f3d6c6fcce5875d31141c',
};

const app = getApps().length === 0
  ? initializeApp(firebaseConfig)
  : getApp();

let auth: Auth;

if (Platform.OS === 'web') {
  auth = getAuth(app);
} else {
  try {
    const authModule = require('firebase/auth');

    auth = initializeAuth(app, {
      persistence: authModule.getReactNativePersistence(AsyncStorage),
    });
  } catch (error: any) {
    if (error.code === 'auth/already-initialized') {
      auth = getAuth(app);
    } else {
      throw error;
    }
  }
}

export { auth };
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;
