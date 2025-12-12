// app/itinerary/[id].tsx
import { useLocalSearchParams, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  Platform,
  Linking,
} from 'react-native';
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
    Alert.alert('Error', 'Location not available on map.');
    return;
  }

  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  Linking.openURL(url).catch(() => {
    Alert.alert('Error', 'Could not open maps app');
  });
};

export default function ItineraryDetailScreen() {
  const params = useLocalSearchParams();
  const rawId = params.id;
  const itineraryId = Array.isArray(rawId) ? rawId[0] : (rawId as string | undefined);

  const { token } = useAuth();

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const load = async () => {
      if (!itineraryId) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch(`${API_BASE_URL}/api/itineraries/${itineraryId}`, {
          method: 'GET',
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          console.log('Failed to load itinerary', res.status, err);
          setData(null);
          return;
        }

        const json = await res.json();
        setData(json);
      } catch (e) {
        console.log('Error loading itinerary', e);
        setData(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [itineraryId, token]);

  const handleDelete = async () => {
    console.log('🧨 Delete button pressed');
    console.log('itineraryId:', itineraryId);
    console.log('token:', token ? 'present' : 'missing');

    if (!itineraryId) {
      Alert.alert('Error', 'Invalid itinerary id');
      return;
    }

    try {
      setDeleting(true);

      const url = `${API_BASE_URL}/api/itineraries/${itineraryId}`;
      console.log('Sending DELETE to:', url);

      const res = await fetch(url, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      console.log('Delete response status:', res.status);

      let json: any = null;
      try {
        json = await res.json();
      } catch (e) {
        console.log('Failed to parse JSON from delete response');
      }
      console.log('Delete response body:', json);

      if (!res.ok) {
        Alert.alert('Error', (json && json.message) || 'Failed to delete');
        return;
      }

      if (Platform.OS === 'web') {
        router.back();
      } else {
        Alert.alert('Deleted', 'Trip removed successfully', [
          {
            text: 'OK',
            onPress: () => {
              router.back();
            },
          },
        ]);
      }
    } catch (e) {
      console.log('Delete error:', e);
      Alert.alert('Error', 'Something went wrong while deleting the trip');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ marginTop: 8 }}>Loading trip...</Text>
      </View>
    );
  }

  if (!data || data.message === 'Not found') {
    return (
      <View style={styles.center}>
        <Text>Trip not found.</Text>
      </View>
    );
  }

  const dest = data.destination;
  const hotel = data.selectedHotel;

  return (
    <ScrollView style={styles.container}>
      {dest?.image ? (
        <Image source={{ uri: dest.image }} style={styles.image} />
      ) : null}

      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backText}>{'<'} Back</Text>
      </TouchableOpacity>

      <View style={styles.content}>
        <Text style={styles.title}>{data.title}</Text>

        {dest && (
          <Text style={styles.subtitle}>
            {dest.name} • {dest.country}
          </Text>
        )}

        <Text style={styles.dates}>
          {formatDate(data.startDate)} → {formatDate(data.endDate)}
        </Text>

        {/* Hotel details */}
        {hotel && (
          <View style={styles.hotelSection}>
            <Text style={styles.sectionTitle}>Hotel</Text>

            {hotel.image && (
              <Image source={{ uri: hotel.image }} style={styles.hotelImage} />
            )}

            <Text style={styles.hotelName}>{hotel.name}</Text>

            {hotel.address && (
              <Text style={styles.hotelAddress}>{hotel.address}</Text>
            )}

            {(hotel.latitude != null && hotel.longitude != null) && (
              <TouchableOpacity
                style={styles.hotelMapButton}
                onPress={() =>
                  openInMaps(hotel.latitude, hotel.longitude, hotel.name)
                }
              >
                <Text style={styles.hotelMapButtonText}>Open Hotel in Maps</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Simple day/activities view */}
        {data.days && data.days.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Planned activities</Text>
            {data.days.map((day: any, idx: number) => (
              <View key={idx} style={styles.dayCard}>
                <Text style={styles.dayDate}>{formatDate(day.date)}</Text>
                {day.activities?.map((act: any, i: number) => (
                  <Text key={i} style={styles.activity}>
                    {act.time} — {act.title}
                  </Text>
                ))}
              </View>
            ))}
          </>
        )}

        {/* Delete button */}
        <TouchableOpacity
          style={styles.deleteButton}
          onPress={handleDelete}
        >
          <Text style={styles.deleteText}>
            {deleting ? 'Deleting...' : 'Delete trip'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: 220 },
  backButton: {
    position: 'absolute',
    top: 40,
    left: 16,
    backgroundColor: '#ffffffcc',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  backText: { fontWeight: '600' },
  content: { padding: 16 },
  title: { fontSize: 22, fontWeight: '700' },
  subtitle: { marginTop: 4, fontSize: 14, color: '#6B7280' },
  dates: { marginTop: 8, fontSize: 14, fontWeight: '500' },

  sectionTitle: { marginTop: 16, fontSize: 18, fontWeight: '600' },

  dayCard: {
    marginTop: 8,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
  },
  dayDate: { fontWeight: '600', marginBottom: 4 },
  activity: { fontSize: 14, marginBottom: 2 },

  hotelSection: {
    marginTop: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
  },
  hotelImage: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    marginTop: 8,
  },
  hotelName: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '700',
  },
  hotelAddress: {
    marginTop: 2,
    fontSize: 14,
    color: '#6B7280',
  },
  hotelMapButton: {
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#111827',
    alignItems: 'center',
  },
  hotelMapButtonText: {
    color: '#F9FAFB',
    fontWeight: '600',
    fontSize: 14,
  },

  deleteButton: {
    marginTop: 24,
    marginBottom: 32,
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#EF4444',
  },
  deleteText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});
