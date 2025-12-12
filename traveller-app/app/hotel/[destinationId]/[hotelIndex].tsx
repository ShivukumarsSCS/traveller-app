// app/hotel/[destinationId]/[hotelIndex].tsx
import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
  Linking,
  Alert,
  Modal,
  Dimensions,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { API_BASE_URL } from '../../../constants/api';
import { useAuth } from '../../../context/AuthContext';
import { Calendar } from 'react-native-calendars';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BUCKET } from '../../../constants/supabase';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const supabase = SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const todayStr = new Date().toISOString().split('T')[0];

function slugify(input = '') {
  return input
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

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

export default function HotelDetailScreen() {
  const params = useLocalSearchParams<{ destinationId?: string; hotelIndex?: string }>();
  const destinationId = params.destinationId;
  const hotelIndexParam = params.hotelIndex;
  const { token } = useAuth();

  const [destination, setDestination] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // dates for this hotel trip
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  // calendar modal + mode
  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [addMode, setAddMode] = useState<'destination-hotel' | 'hotel-only'>('destination-hotel');

  // gallery + lightbox
  const [images, setImages] = useState<string[]>([]);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        if (!destinationId) return;
        const res = await fetch(`${API_BASE_URL}/api/destinations/${destinationId}`);
        const json = await res.json();
        setDestination(json);

        // determine hotel index
        let idx = 0;
        if (hotelIndexParam != null) {
          const n = parseInt(String(hotelIndexParam), 10);
          if (!Number.isNaN(n) && n >= 0 && n < (json.hotels?.length ?? 0)) {
            idx = n;
          }
        }
        const hotel = json.hotels?.[idx];

        // backend images first
        if (hotel?.images && hotel.images.length > 0) {
          setImages(hotel.images);
        } else if (supabase) {
          // try supabase path: india/<stateSlug>/hotels/<hotelSlug>
          const stateSlug = slugify(json.name || json?.state || '');
          const hotelSlug = slugify(hotel?.name || `hotel-${idx}`);
          const folder = `india/${stateSlug}/hotels/${hotelSlug}`;
          try {
            const { data: hotelFiles, error } = await supabase.storage.from(SUPABASE_BUCKET || 'seed-images').list(folder, { limit: 2000 });
            if (!error && hotelFiles && hotelFiles.length > 0) {
              const urls: string[] = [];
              for (const f of hotelFiles) {
                if (!f.name) continue;
                if (!/\.[a-zA-Z0-9]{2,5}$/.test(f.name)) continue;
                const p = `${folder}/${f.name}`;
                const { data: pub } = supabase.storage.from(SUPABASE_BUCKET || 'seed-images').getPublicUrl(p);
                if (pub?.publicUrl) urls.push(pub.publicUrl);
              }
              setImages(urls);
            } else {
              setImages([]);
            }
          } catch (err) {
            console.warn('Supabase hotel images fetch failed', err);
            setImages([]);
          }
        } else {
          setImages([]);
        }
      } catch (e) {
        console.log('Error loading destination for hotel', e);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [destinationId, hotelIndexParam]);

  const hotel: any | null = useMemo(() => {
    if (!destination || !destination.hotels) return null;
    let idx = 0;
    if (hotelIndexParam != null) {
      const n = parseInt(String(hotelIndexParam), 10);
      if (!Number.isNaN(n) && n >= 0 && n < destination.hotels.length) idx = n;
    }
    return destination.hotels[idx];
  }, [destination, hotelIndexParam]);

  const markedDates = useMemo(() => {
    const marks: any = {};
    if (startDate && !endDate) {
      marks[startDate] = { startingDay: true, endingDay: true, color: '#1E64C8', textColor: 'white' };
    }
    if (startDate && endDate) {
      const dates = (() => {
        const arr: string[] = [];
        let curr = new Date(startDate);
        const last = new Date(endDate);
        while (curr <= last) {
          arr.push(curr.toISOString().split('T')[0]);
          curr.setDate(curr.getDate() + 1);
        }
        return arr;
      })();
      dates.forEach((d, idx) => {
        marks[d] = { color: '#1E64C8', textColor: 'white', startingDay: idx === 0, endingDay: idx === dates.length - 1 };
      });
    }
    if (!startDate && !endDate) marks[todayStr] = { marked: true, dotColor: '#1E64C8' };
    return marks;
  }, [startDate, endDate]);

  const showLightbox = (i: number) => {
    setLightboxIndex(i);
    setLightboxVisible(true);
  };
  const closeLightbox = () => setLightboxVisible(false);
  const nextImg = () => setLightboxIndex((i) => Math.min(i + 1, images.length - 1));
  const prevImg = () => setLightboxIndex((i) => Math.max(i - 1, 0));

  const formatPrice = (h: any) => {
    if (!h) return null;
    if (h.priceFrom && h.priceTo && h.currency) {
      const symbol = h.currency === 'INR' ? '₹' : h.currency === 'USD' ? '$' : h.currency + ' ';
      return `${symbol}${h.priceFrom.toLocaleString()} - ${symbol}${h.priceTo.toLocaleString()} / night`;
    }
    if (h.priceLevel) return h.priceLevel;
    return null;
  };

  // The rest of your save / itinerary code can remain unchanged — wire up saveTripWithHotel etc.

  if (loading) return <ActivityIndicator size="large" style={{ marginTop: 50 }} />;

  if (!destination || !hotel) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Hotel not found</Text>
        <Text style={{ fontSize: 12, color: '#6B7280', marginBottom: 8 }}>
          id: {String(destinationId)} • index: {String(hotelIndexParam)} • hotels: {destination?.hotels?.length ?? 0}
        </Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButtonPlain}>
          <Text style={styles.backButtonPlainText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const heroImage = images && images.length > 0 ? images[0] : undefined;
  const priceText = formatPrice(hotel);

  return (
    <>
      <ScrollView style={styles.container}>
        {heroImage && <Image source={{ uri: heroImage }} style={styles.heroImage} />}

        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backText}>{'<'} Back</Text>
        </TouchableOpacity>

        <View style={styles.content}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.hotelName}>{hotel.name}</Text>
              {hotel.address && <Text style={styles.hotelAddressText} numberOfLines={2}>{hotel.address}</Text>}
              <Text style={styles.destinationText}>{destination.name} • {destination.country}</Text>
            </View>

            <View style={styles.ratingBadge}>
              <Text style={styles.ratingStar}>★</Text>
              <Text style={styles.ratingValue}>{hotel.rating?.toFixed ? hotel.rating.toFixed(1) : hotel.rating}</Text>
            </View>
          </View>

          <View style={styles.mapButtonWrapper}>
            <TouchableOpacity style={styles.mapButton} onPress={() => openInMaps(hotel.latitude, hotel.longitude, hotel.name)}>
              <Text style={styles.mapButtonText}>Open in Google Maps</Text>
            </TouchableOpacity>
          </View>

          {priceText && (
            <View style={styles.priceBox}>
              <Text style={styles.priceLabel}>Approx. price</Text>
              <Text style={styles.priceValue}>{priceText}</Text>
            </View>
          )}

          {images && images.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Photos</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.galleryScroll}>
                {images.map((img, idx) => (
                  <TouchableOpacity key={idx} onPress={() => showLightbox(idx)}>
                    <Image key={idx} source={{ uri: img }} style={styles.galleryImage} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          {hotel.description && (
            <>
              <Text style={styles.sectionTitle}>About this hotel</Text>
              <Text style={styles.description}>{hotel.description}</Text>
            </>
          )}

          {hotel.amenities && hotel.amenities.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Amenities</Text>
              <View style={styles.amenitiesWrap}>
                {hotel.amenities.map((am: string) => (
                  <View key={am} style={styles.amenityChip}>
                    <Text style={styles.amenityText}>{am}</Text>
                  </View>
                ))}
              </View>
            </>
          )}

          <TouchableOpacity style={styles.ctaButton} onPress={() => {/* reuse your handleAddTripWithHotel flow */}} disabled={saving}>
            <Text style={styles.ctaText}>{saving ? 'Saving...' : 'Add to trip'}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal visible={lightboxVisible} transparent={false} onRequestClose={closeLightbox}>
        <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center', alignItems: 'center' }}>
          {images[lightboxIndex] ? <Image source={{ uri: images[lightboxIndex] }} style={{ width: '100%', height: '90%', resizeMode: 'contain' }} /> : null}
          <View style={{ position: 'absolute', top: 50, left: 16 }}>
            <TouchableOpacity onPress={closeLightbox} style={{ padding: 8, backgroundColor: '#ffffff33', borderRadius: 999 }}>
              <Text style={{ color: '#fff' }}>Close</Text>
            </TouchableOpacity>
          </View>
          <View style={{ position: 'absolute', left: 16, top: '50%' }}>
            <TouchableOpacity onPress={prevImg} style={{ padding: 10 }}>
              <Text style={{ fontSize: 30, color: '#fff' }}>{'‹'}</Text>
            </TouchableOpacity>
          </View>
          <View style={{ position: 'absolute', right: 16, top: '50%' }}>
            <TouchableOpacity onPress={nextImg} style={{ padding: 10 }}>
              <Text style={{ fontSize: 30, color: '#fff' }}>{'›'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Calendar modal UI unchanged — reuse your implementation */}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FB' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 16, color: '#EF4444', marginBottom: 4 },
  backButtonPlain: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#1E40AF' },
  backButtonPlainText: { color: '#1E40AF', fontWeight: '600' },
  heroImage: { width: '100%', height: 260 },
  backButton: { position: 'absolute', top: 40, left: 16, backgroundColor: '#ffffffdd', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  backText: { fontWeight: '600' },
  content: { padding: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 16 },
  hotelName: { fontSize: 22, fontWeight: '700', color: '#111827' },
  hotelAddressText: { marginTop: 4, fontSize: 13, color: '#6B7280' },
  destinationText: { marginTop: 2, fontSize: 13, color: '#4B5563' },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1E3A8A', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginLeft: 12 },
  ratingStar: { color: '#FACC15', fontSize: 14, marginRight: 4 },
  ratingValue: { color: '#F9FAFB', fontWeight: '600' },
  mapButtonWrapper: { marginBottom: 12 },
  mapButton: { backgroundColor: '#111827', borderRadius: 999, paddingVertical: 10, alignItems: 'center' },
  mapButtonText: { color: '#F9FAFB', fontSize: 13, fontWeight: '600' },
  priceBox: { backgroundColor: '#EFF6FF', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: '#DBEAFE', marginBottom: 16 },
  priceLabel: { fontSize: 12, color: '#6B7280' },
  priceValue: { marginTop: 4, fontSize: 14, fontWeight: '600', color: '#1E40AF' },
  sectionTitle: { fontSize: 18, fontWeight: '600', marginTop: 12, marginBottom: 8, color: '#111827' },
  description: { fontSize: 14, color: '#4B5563', lineHeight: 20 },
  galleryScroll: { marginBottom: 12 },
  galleryImage: { width: 220, height: 140, borderRadius: 12, marginRight: 10 },
  amenitiesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  amenityChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#E5E7EB' },
  amenityText: { fontSize: 12, color: '#111827' },
  ctaButton: { marginTop: 8, marginBottom: 24, backgroundColor: '#1E64C8', borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  ctaText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.5)', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  modalCard: { width: '100%', maxWidth: 420, backgroundColor: '#F9FAFB', borderRadius: 20, padding: 16 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 4, marginBottom: 8 },
  modalDatesRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  modalDateBox: { flex: 1, backgroundColor: '#EFF6FF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8, borderWidth: 1, borderColor: '#DBEAFE' },
  modalButtonsRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  modalSecondaryButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#9CA3AF' },
  modalSecondaryText: { fontSize: 13, color: '#4B5563' },
  modalPrimaryButton: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: '#1E64C8' },
  modalPrimaryText: { fontSize: 13, color: '#F9FAFB', fontWeight: '600' },
  modalHint: { marginTop: 8, fontSize: 11, color: '#6B7280' },

  dateLabel: { fontSize: 12, color: '#6B7280' },
  dateValue: { marginTop: 4, fontSize: 14, fontWeight: '600' },

  calendar: { borderRadius: 12, overflow: 'hidden', marginBottom: 12 },
});
