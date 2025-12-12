// app/(tabs)/explore.tsx
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
  Text,
  FlatList,
  RefreshControl,
  Platform,
} from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Fonts } from '@/constants/theme';
import { API_BASE_URL } from '@/constants/api';

type Destination = {
  _id: string;
  name: string;
  country: string;
  state?: string;
  tagline?: string;
  image?: string;
  popularityScore?: number;
};

export default function ExploreScreen() {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [onlyIndia, setOnlyIndia] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { width } = useWindowDimensions();
  const isLargeScreen = width >= 768;
  const numColumns = isLargeScreen ? 2 : 1;

  const fetchDestinations = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch(`${API_BASE_URL}/api/destinations`);
      if (!res.ok) throw new Error('Could not load places');
      const data = await res.json();
      // Normalize so we have `image` available (prefer image, else first of images if present)
      const normalized = data.map((d: any) => ({
        ...d,
        image:
          (d.image && typeof d.image === 'string' && d.image.trim()) ||
          (Array.isArray(d.images) && d.images.length ? d.images[0] : undefined),
      }));
      setDestinations(normalized);
    } catch (e: any) {
      console.log(e);
      setError(e?.message || 'Failed to load destinations');
    }
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      await fetchDestinations();
      setLoading(false);
    })();
  }, [fetchDestinations]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchDestinations();
    setRefreshing(false);
  }, [fetchDestinations]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return destinations.filter((d) => {
      const country = (d.country || '').trim().toLowerCase();

      if (onlyIndia && !country.includes('india')) {
        return false;
      }

      if (!q) return true;

      const searchText = `${d.name} ${d.state || ''} ${d.country} ${d.tagline || ''}`.toLowerCase();
      return searchText.includes(q);
    });
  }, [search, destinations, onlyIndia]);

  const Header = () => {
    return (
      <View style={styles.headerWrap}>
        <View style={styles.headerTop}>
          <ThemedText type="title" style={styles.title}>
            Explore
          </ThemedText>
          <ThemedText type="default" style={styles.subtitle}>
            Find places and plan your trip.
          </ThemedText>

          <View style={styles.controlsRow}>
            <View style={styles.searchWrapper}>
              <IconSymbol name="magnifyingglass" size={18} color="#64748B" style={styles.searchIcon} />
              <TextInput
                placeholder="Search by city, state or country"
                placeholderTextColor="#64748B"
                value={search}
                onChangeText={setSearch}
                style={styles.searchInput}
                returnKeyType="search"
              />
            </View>

            <TouchableOpacity
              onPress={() => setOnlyIndia((v) => !v)}
              style={[styles.filterChip, onlyIndia && styles.filterChipActive]}
            >
              <IconSymbol name="indianrupeesign.circle" size={16} color={onlyIndia ? '#0F172A' : '#E5E7EB'} />
              <Text style={[styles.filterChipText, onlyIndia && styles.filterChipTextActive]}>India only</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Decorative large icon on the right (absolute) */}
        <IconSymbol size={220} color="#38BDF8" name="globe.europe.africa.fill" style={styles.headerImage} />
      </View>
    );
  };

  const renderItem = ({ item, index }: { item: Destination; index: number }) => {
    const isPopular = (item.popularityScore || 0) >= 90 || index < 3;
    const locationLabel = item.state ? `${item.state}, ${item.country}` : item.country;

    return (
      <TouchableOpacity
        key={item._id}
        style={[styles.card, isLargeScreen && styles.cardLarge]}
        activeOpacity={0.9}
        onPress={() => router.push(`/destination/${item._id}`)}
      >
        <View style={styles.imageWrapper}>
          {item.image ? (
            <Image source={{ uri: item.image }} style={styles.image} contentFit="cover" />
          ) : (
            <View style={[styles.image, styles.placeholder]} />
          )}

          {isPopular && (
            <View style={styles.badge}>
              <IconSymbol name="flame.fill" size={14} color="#F97316" />
              <Text style={styles.badgeText}>Popular</Text>
            </View>
          )}
        </View>

        <View style={styles.cardBody}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.name} numberOfLines={1}>
              {item.name}
            </Text>
          </View>

          <Text style={styles.country}>{locationLabel}</Text>

          {item.tagline ? (
            <Text style={styles.tagline} numberOfLines={2}>
              {item.tagline}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  // If loading show small loader header
  const ListEmpty = () => {
    if (loading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.centerText}>Loading places...</Text>
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={fetchDestinations}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <View style={styles.center}>
        <Text style={styles.centerText}>No places found for “{search}”.</Text>
        <Text style={styles.centerSubText}>Try a different city, state or turn off filters.</Text>
      </View>
    );
  };

  return (
    <FlatList
      data={filtered}
      renderItem={renderItem}
      keyExtractor={(item) => item._id}
      numColumns={numColumns}
      columnWrapperStyle={numColumns > 1 ? styles.columnWrapper : undefined}
      ListHeaderComponent={<Header />}
      ListFooterComponent={<View style={{ height: 80 }} />}
      ListEmptyComponent={<ListEmpty />}
      contentContainerStyle={styles.listContent}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    />
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 10,
    backgroundColor: '#081224',
  },
  headerTop: {
    zIndex: 2,
  },
  headerImage: {
    position: 'absolute',
    right: -40,
    top: 8,
    opacity: 0.6,
  },
  title: {
    fontFamily: Fonts.rounded,
    color: '#F9FAFB',
    fontSize: 28,
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    marginBottom: 12,
  },

  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchWrapper: {
    flex: 1,
    position: 'relative',
  },
  searchIcon: {
    position: 'absolute',
    left: 12,
    top: Platform.OS === 'ios' ? 12 : 10,
    zIndex: 1,
  },
  searchInput: {
    borderRadius: 999,
    paddingHorizontal: 40,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: '#1E293B',
    fontSize: 14,
    color: '#E5E7EB',
  },
  filterChip: {
    marginLeft: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#020617',
  },
  filterChipActive: {
    backgroundColor: '#38BDF8',
    borderColor: '#38BDF8',
  },
  filterChipText: {
    fontSize: 12,
    color: '#E5E7EB',
    marginLeft: 6,
  },
  filterChipTextActive: {
    color: '#0F172A',
    fontWeight: '700',
  },

  container: {
    paddingHorizontal: 12,
  },

  listContent: {
    paddingBottom: 120,
    backgroundColor: '#071028',
  },
  columnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },

  card: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#020617',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    width: '100%',
  },
  cardLarge: {
    width: '48%',
  },

  imageWrapper: {
    position: 'relative',
    overflow: 'hidden',
    height: 170,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    backgroundColor: '#0E1A2B',
  },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FDBA74',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 4,
  },
  badgeText: {
    fontSize: 11,
    color: '#7C2D12',
    marginLeft: 6,
  },

  cardBody: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: {
    fontSize: 16,
    color: '#F9FAFB',
    fontWeight: '700',
  },
  country: {
    fontSize: 13,
    color: '#9CA3AF',
    marginTop: 4,
  },
  tagline: {
    fontSize: 13,
    marginTop: 6,
    color: '#E5E7EB',
  },

  center: {
    marginTop: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  centerText: {
    marginTop: 8,
    color: '#E5E7EB',
    textAlign: 'center',
  },
  centerSubText: {
    marginTop: 6,
    color: '#9CA3AF',
    textAlign: 'center',
  },

  errorText: {
    color: '#F97373',
    marginBottom: 8,
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 8,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#38BDF8',
    backgroundColor: '#0F172A',
  },
  retryText: {
    fontSize: 13,
    color: '#E0F2FE',
  },
});
