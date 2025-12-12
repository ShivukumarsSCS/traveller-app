// app/destination.tsx
import React, { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, FlatList, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { API_BASE_URL } from '../constants/api';
import { useRouter } from 'expo-router';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BUCKET } from '../constants/supabase';

const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

type Destination = {
  _id: string;
  name: string;
  country: string;
  description?: string;
  images?: string[];
};

function slugify(input = '') {
  return input
    .toLowerCase()
    .replace(/,?\s*india$/, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export default function DestinationsScreen() {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchDestinations = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE_URL}/api/destinations`);
        if (!res.ok) throw new Error('Failed to fetch destinations');
        const data: Destination[] = await res.json();

        // For each destination, if images absent, try to fetch a single image from Supabase destinations folder
        if (supabase) {
          const withImages = await Promise.all(
            data.map(async (d) => {
              if (d.images && d.images.length > 0) return d;
              const slug = slugify(d.name || '');
              const folder = `india/${slug}/destinations`;
              try {
                const { data: files, error } = await supabase.storage.from(SUPABASE_BUCKET || 'seed-images').list(folder, { limit: 1 });
                if (!error && files && files.length > 0) {
                  const f = files[0];
                  if (f?.name && /\.[a-zA-Z0-9]{2,5}$/.test(f.name)) {
                    const p = `${folder}/${f.name}`;
                    const { data: pub } = supabase.storage.from(SUPABASE_BUCKET || 'seed-images').getPublicUrl(p);
                    if (pub?.publicUrl) d.images = [pub.publicUrl];
                  }
                }
              } catch (e) {
                // ignore
              }
              return d;
            })
          );
          setDestinations(withImages);
        } else {
          setDestinations(data);
        }
      } catch (err: any) {
        setError(err.message || 'Something went wrong');
      } finally {
        setLoading(false);
      }
    };

    fetchDestinations();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={styles.infoText}>Loading destinations...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error: {error}</Text>
      </View>
    );
  }

  if (!destinations.length) {
    return (
      <View style={styles.center}>
        <Text style={styles.infoText}>No destinations found.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Popular Destinations</Text>
      <FlatList
        data={destinations}
        keyExtractor={(item) => item._id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.card} onPress={() => router.push(`/destination/${item._id}` as any)}>
            {item.images && item.images.length > 0 ? (
              <Image source={{ uri: item.images[0] }} style={styles.image} />
            ) : null}
            <View style={styles.cardContent}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.country}>{item.country}</Text>
              {item.description ? <Text style={styles.description} numberOfLines={2}>{item.description}</Text> : null}
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingTop: 40, paddingHorizontal: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  infoText: { marginTop: 8, fontSize: 16 },
  errorText: { fontSize: 16, color: 'red' },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 16 },
  listContent: { paddingBottom: 24 },
  card: { backgroundColor: '#ffffff', borderRadius: 12, marginBottom: 16, overflow: 'hidden', elevation: 3 },
  image: { width: '100%', height: 180 },
  cardContent: { padding: 12 },
  name: { fontSize: 18, fontWeight: '700' },
  country: { fontSize: 14, color: '#555', marginTop: 2 },
  description: { fontSize: 14, marginTop: 6 },
});
