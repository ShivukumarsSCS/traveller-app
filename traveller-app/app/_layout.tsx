// app/_layout.tsx
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View, Text, StyleSheet } from 'react-native';
import { Slot, useRouter, useSegments } from 'expo-router';
import * as Font from 'expo-font';
import Constants from 'expo-constants';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '../context/AuthContext';

const API_BASE_URL =
  (Constants.manifest as any)?.extra?.API_BASE_URL ||
  (Constants.expoConfig as any)?.extra?.API_BASE_URL ||
  (global as any).__API_BASE_URL__ ||
  '';

function RootNavigator() {
  const { user, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!user && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (user && inAuthGroup) {
      router.replace('/(tabs)/profile' as any);
    }
  }, [user, loading, segments, router]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return <Slot />;
}

export default function RootLayout() {
  const [fontsLoaded, setFontsLoaded] = useState(false);
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    (async () => {
      try {
        // Load icon fonts from node_modules so Metro bundles them and Expo won't download them at runtime
        await Font.loadAsync({
          MaterialIcons: require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/MaterialIcons.ttf'),
          Ionicons: require('@expo/vector-icons/build/vendor/react-native-vector-icons/Fonts/Ionicons.ttf'),
          // add other fonts you use here with require()
        });
      } catch (err) {
        console.warn('Font load error', err);
      } finally {
        setFontsLoaded(true);
      }

      // quick API health-check (optional)
      if (API_BASE_URL) {
        try {
          const res = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/api/health`, {
            method: 'GET',
          });
          setOnline(res.ok);
        } catch (e) {
          setOnline(false);
        }
      } else {
        setOnline(null);
      }
    })();
  }, []);

  // Wait for fonts to be bundled before mounting the rest (avoids ExpoAsset.downloadAsync)
  if (!fontsLoaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: 12 }}>Loading assets...</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        {/* show offline banner if api is unreachable */}
        {online === false && (
          <View style={styles.offlineBanner}>
            <Text style={styles.offlineText}>Offline / Cannot reach API</Text>
          </View>
        )}

        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  offlineBanner: {
    backgroundColor: '#ff4d4f',
    paddingVertical: 6,
    alignItems: 'center',
  },
  offlineText: { color: '#fff', fontWeight: '700' },
});
