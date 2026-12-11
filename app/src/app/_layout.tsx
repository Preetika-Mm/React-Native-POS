
import { Stack } from 'expo-router';
import { StatusBar, View } from 'react-native';
import { useEffect } from 'react';

import { AppTabBar } from '../components/BottomTabs';
import { ConfirmProvider } from '../components/ConfirmDialog';
import { SnackbarProvider } from '../components/Snackbar';
import { colors } from '../constants/colors';
import { CartProvider } from '../context/CartContext';
import { ensureFirebaseLogin } from '../services/auth';

export default function RootLayout() {

  // Temporary Firebase UID check
  useEffect(() => {
    const checkFirebaseUID = async () => {
      try {
        const user = await ensureFirebaseLogin();

        console.log('MOBILE FIREBASE UID:', user.uid);
      } catch (error) {
        console.log('MOBILE FIREBASE UID ERROR:', error);
      }
    };

    checkFirebaseUID();
  }, []);

  return (
    <CartProvider>
      <StatusBar barStyle="light-content" />

      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <SnackbarProvider>
          <ConfirmProvider>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: {
                  backgroundColor: colors.bg,
                },
              }}
            >
              <Stack.Screen
                name="index"
                options={{ animation: 'none' }}
              />

              <Stack.Screen
                name="products"
                options={{ animation: 'none' }}
              />

              <Stack.Screen
                name="history"
                options={{ animation: 'none' }}
              />
            </Stack>

            <AppTabBar />
          </ConfirmProvider>
        </SnackbarProvider>
      </View>
    </CartProvider>
  );
}
