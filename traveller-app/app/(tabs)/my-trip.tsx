// app/(tabs)/my-trips.tsx
import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Linking,
} from 'react-native';
import { router } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { API_BASE_URL } from '../../constants/api';

const formatDate = (value: string) => {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const openInMaps = (lat?: number, lng?: number, label?: string) => {
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    alert('Location not available on map.');
    return;
  }

  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  Linking.openURL(url).catch(() => {
    alert('Could not open maps app');
  });
};

export default function MyTripsScreen() {
  const { token } = useAuth();
  const [trips, setTrips] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTrips = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_BASE_URL}/api/itineraries/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      setTrips(data);
    } catch (e) {
      console.log('Error loading trips', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrips();
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadTrips();
    }, [token])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text>Loading your trips...</Text>
      </View>
    );
  }

  if (!trips.length) {
    return (
      <View style={styles.center}>
        <Text>You have no planned trips yet.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>My Trips</Text>
      <FlatList
        data={trips}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => {
          const destination = item.destination;
          const selectedHotel = item.selectedHotel;

          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.8}
              onPress={() =>
                router.push({
                  pathname: '/itinerary/[id]',
                  params: { id: item._id },
                })
              }
            >
              <Text style={styles.tripTitle}>{item.title}</Text>

              <Text style={styles.dates}>
                {formatDate(item.startDate)} → {formatDate(item.endDate)}
              </Text>

              <Text style={styles.destination}>
                {(destination && destination.name) || 'Unknown destination'}
              </Text>

              {selectedHotel?.name && (
                <Text style={styles.hotelLine}>
                  Hotel: {selectedHotel.name}
                </Text>
              )}

              <View style={styles.mapButtonsRow}>
                <TouchableOpacity
                  style={styles.mapButton}
                  onPress={() =>
                    openInMaps(
                      destination?.latitude,
                      destination?.longitude,
                      destination?.name
                    )
                  }
                >
                  <Text style={styles.mapButtonText}>Destination map</Text>
                </TouchableOpacity>

                {selectedHotel?.latitude != null &&
                  selectedHotel?.longitude != null && (
                    <TouchableOpacity
                      style={styles.mapButton}
                      onPress={() =>
                        openInMaps(
                          selectedHotel.latitude,
                          selectedHotel.longitude,
                          selectedHotel.name
                        )
                      }
                    >
                      <Text style={styles.mapButtonText}>Hotel map</Text>
                    </TouchableOpacity>
                  )}
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 40,
    paddingHorizontal: 16,
    backgroundColor: '#F5F7FB',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  tripTitle: { fontSize: 18, fontWeight: '600' },
  dates: { marginTop: 4, color: '#6B7280' },
  destination: { marginTop: 4, fontWeight: '500' },
  hotelLine: { marginTop: 2, color: '#4B5563', fontSize: 13 },

  mapButtonsRow: {
    flexDirection: 'row',
    marginTop: 10,
    gap: 8,
  },
  mapButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#111827',
    alignItems: 'center',
  },
  mapButtonText: {
    color: '#F9FAFB',
    fontSize: 12,
    fontWeight: '600',
  },
});
