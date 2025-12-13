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
import { Calendar } from 'react-native-calendars';
import { useLocalSearchParams, router } from 'expo-router';
import { API_BASE_URL } from '../../../constants/api';
import { useAuth } from '../../../context/AuthContext';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BUCKET } from '../../../constants/supabase';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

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
    Alert.alert('Location not available on map.');
    return;
  }

  const url =
    Platform.OS === 'ios'
      ? `http://maps.apple.com/?daddr=${lat},${lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  Linking.openURL(url).catch(() => {
    Alert.alert('Could not open maps app');
  });
};

export default function HotelDetailScreen() {
  const params = useLocalSearchParams<{ destinationId?: string; hotelIndex?: string }>();

  const destinationId = params.destinationId;
  const hotelIndexParam = params.hotelIndex;
  const { token } = useAuth();

  const [destination, setDestination] = useState<any>(null);
  const [hotel, setHotel] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Date selection for hotel trip
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  // Gallery + lightbox
  const [images, setImages] = useState<string[]>([]);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const [step, setStep] = useState<
  null | "CONFIRM_HOTEL" | "CALENDAR" | "REVIEW"
  >(null);

  const [includeHotel, setIncludeHotel] = useState(true);

  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        if (!destinationId) return;

        const res = await fetch(`${API_BASE_URL}/api/destinations/${destinationId}`);
        const json = await res.json();
        setDestination(json);

        // Determine hotel index
        let idx = Number(hotelIndexParam) || 0;
        if (idx < 0 || idx >= (json.hotels?.length ?? 0)) idx = 0;

        const h = json.hotels[idx];
        setHotel(h);

        // Images: backend first
        if (h?.images?.length > 0) {
          setImages(h.images);
        } else if (supabase) {
          const stateSlug = slugify(json.name || json.state || '');
          const hotelSlug = slugify(h?.name || `hotel-${idx}`);
          const folder = `india/${stateSlug}/hotels/${hotelSlug}`;

          const { data: files, error } = await supabase.storage
            .from(SUPABASE_BUCKET || 'seed-images')
            .list(folder, { limit: 2000 });

          if (!error && files && files.length > 0) {
            const urls: string[] = [];
            for (const f of files) {
              if (!f.name) continue;
              if (!/\.[a-zA-Z0-9]{2,5}$/i.test(f.name)) continue;
              const p = `${folder}/${f.name}`;
              const { data: pub } = supabase.storage
                .from(SUPABASE_BUCKET || 'seed-images')
                .getPublicUrl(p);

              if (pub?.publicUrl) urls.push(pub.publicUrl);
            }
            setImages(urls);
          } else {
            setImages([]);
          }
        }
      } catch (err) {
        console.log('Error loading hotel detail:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [destinationId, hotelIndexParam]);

  // -------------------------
  // LIGHTBOX CONTROL
  // -------------------------
  const showLightbox = (i: number) => {
    setLightboxIndex(i);
    setLightboxVisible(true);
  };
  const closeLightbox = () => setLightboxVisible(false);
  const nextImage = () => setLightboxIndex((i) => Math.min(i + 1, images.length - 1));
  const prevImage = () => setLightboxIndex((i) => Math.max(i - 1, 0));

  // -------------------------
  // FORMAT PRICE
  // -------------------------
  const formatPrice = (h: any) => {
    if (!h) return null;
    if (h.priceFrom && h.priceTo && h.currency) {
      const symbol =
        h.currency === 'INR'
          ? '₹'
          : h.currency === 'USD'
          ? '$'
          : h.currency + ' ';
      return `${symbol}${h.priceFrom.toLocaleString()} - ${symbol}${h.priceTo.toLocaleString()} / night`;
    }
    if (h.priceLevel) return h.priceLevel;
    return null;
  };

  // -------------------------
  // SAVE HOTEL TRIP
  // -------------------------
  const handleAddTripWithHotel = async () => {
    console.log("DEBUG: Add Hotel Trip pressed");

    if (!startDate || !endDate) {
      console.log("DEBUG: Missing dates");
      Alert.alert("Missing dates", "Please select start and end dates.");
      return;
    }

    if (!token) {
      console.log("DEBUG: Missing token");
      Alert.alert("Login required", "Please log in.");
      return;
    }

    if (!destination || !hotel) {
      console.log("DEBUG: Missing destination/hotel");
      Alert.alert("Error", "Hotel or destination missing.");
      return;
    }

    setSaving(true);

    try {
      // Title format: "<Destination> - <Hotel> (Jan 10 → Jan 12)"
      const title = `${destination.name} - ${hotel.name} (${new Date(startDate).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })} → ${new Date(endDate).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })})`;

      // Backend request body
      const body = {
        destinationId: destination._id,
        title,
        startDate,
        endDate,
        days: [],
        selectedHotel: includeHotel ? hotel : null,
        selectedHotelIndex: includeHotel ? Number(hotelIndexParam) : null,
      };

      console.log("DEBUG: Sending body:", body);

      const response = await fetch(`${API_BASE_URL}/api/itineraries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const json = await response.json().catch(() => null);
      console.log("DEBUG: Response:", response.status, json);

      if (!response.ok) {
        throw new Error(json?.message || "Failed to save hotel trip");
      }

      Alert.alert("Success", "Hotel added to your trip!", [
        { text: "OK", onPress: () => router.push("/my-trip") },
      ]);
    } catch (err: any) {
      Alert.alert("Error", err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <ActivityIndicator size="large" style={{ marginTop: 50 }} />;
  }

  if (!destination || !hotel) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Hotel not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButtonPlain}>
          <Text style={styles.backButtonPlainText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const priceText = formatPrice(hotel);

  // -------------------------
  // UI STARTS
  // -------------------------
  return (
    <>
      <ScrollView style={styles.container}>
        {images.length > 0 && (
          <Image source={{ uri: images[0] }} style={styles.heroImage} />
        )}

        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backText}>{'<'} Back</Text>
        </TouchableOpacity>

        <View style={styles.content}>
          <Text style={styles.hotelName}>{hotel.name}</Text>
          {hotel.address && (
            <Text style={styles.hotelAddress}>{hotel.address}</Text>
          )}
          <Text style={styles.destinationText}>
            {destination.name} • {destination.country}
          </Text>

          <TouchableOpacity
            style={styles.mapButton}
            onPress={() =>
              openInMaps(hotel.latitude, hotel.longitude, hotel.name)
            }
          >
            <Text style={styles.mapButtonText}>Open in Google Maps</Text>
          </TouchableOpacity>

          {priceText && (
            <View style={styles.priceBox}>
              <Text style={styles.priceValue}>{priceText}</Text>
            </View>
          )}

          {/* Photos */}
          {images.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Photos</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.galleryScroll}
              >
                {images.map((img, idx) => (
                  <TouchableOpacity key={idx} onPress={() => showLightbox(idx)}>
                    <Image source={{ uri: img }} style={styles.galleryImage} />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </>
          )}

          {/* Add to Trip Button */}
          <TouchableOpacity
            style={styles.ctaButton}
            onPress={() => {
                Alert.alert(
                  "Add destination",
                  "Add destination with this hotel?",
                  [
                    {
                      text: "Skip hotel",
                      onPress: () => {
                        setIncludeHotel(false);
                        setStep("CALENDAR");
                        },
                        },
                        {
                          text: "Yes",
                            onPress: () => {
                              setIncludeHotel(true);
                              setStep("CALENDAR");
                              },
                              },
                  ],
                            );
                          }}
                          disabled={saving}
                        >
            <Text style={styles.ctaText}>
              {saving ? "Saving..." : "Add to trip"}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* LIGHTBOX */}
      <Modal visible={lightboxVisible} transparent={false}>
        <View style={styles.lightboxContainer}>
          <Image
            source={{ uri: images[lightboxIndex] }}
            style={styles.lightboxImage}
          />

          <TouchableOpacity
            onPress={closeLightbox}
            style={styles.lightboxClose}
          >
            <Text style={{ color: "#fff" }}>Close</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={prevImage} style={styles.lightboxPrev}>
            <Text style={styles.arrow}>{'‹'}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={nextImage} style={styles.lightboxNext}>
            <Text style={styles.arrow}>{'›'}</Text>
          </TouchableOpacity>
        </View>
      </Modal>
      <Modal visible={step === "CALENDAR"} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Select dates</Text>

            <Calendar
              minDate={todayStr}
              onDayPress={(day) => {
                if (!startDate) setStartDate(day.dateString);
                else if (!endDate) setEndDate(day.dateString);
                else {
                  setStartDate(day.dateString);
                  setEndDate(null);
                }
              }}
              markedDates={{
                ...(startDate && {
                  [startDate]: { selected: true },
                }),
                ...(endDate && {
                  [endDate]: { selected: true },
                }),
              }}
            />

            <TouchableOpacity
              style={styles.ctaButton}
              disabled={!startDate || !endDate}
              onPress={() => setStep("REVIEW")}
            >
              <Text style={styles.ctaText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={step === "REVIEW"} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Review trip</Text>

            <Text style={styles.reviewItem}>
              📍 {destination.name}
            </Text>

            {includeHotel && (
              <Text style={styles.reviewItem}>
                🏨 {hotel.name}
              </Text>
            )}

            <Text style={styles.reviewItem}>
              📅 {startDate} → {endDate}
            </Text>

            <TouchableOpacity
              style={styles.ctaButton}
              onPress={handleAddTripWithHotel}
            >
              <Text style={styles.ctaText}>Save trip</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

// -------------------------------------------
// STYLES
// -------------------------------------------

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F5F7FB" },

  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  errorText: { fontSize: 16, color: "#EF4444", marginBottom: 12 },

  backButtonPlain: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#1E40AF",
  },
  backButtonPlainText: { fontWeight: "600", color: "#1E40AF" },

  heroImage: { width: "100%", height: 260 },

  backButton: {
    position: "absolute",
    top: 40,
    left: 16,
    backgroundColor: "#ffffffdd",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  backText: { fontWeight: "600" },

  content: { padding: 16 },

  hotelName: { fontSize: 22, fontWeight: "700", color: "#111827" },
  hotelAddress: { marginTop: 4, fontSize: 13, color: "#6B7280" },
  destinationText: { marginTop: 4, fontSize: 13, color: "#4B5563" },

  mapButton: {
    marginTop: 12,
    marginBottom: 12,
    backgroundColor: "#111827",
    paddingVertical: 10,
    borderRadius: 999,
    alignItems: "center",
  },
  mapButtonText: { color: "#fff", fontWeight: "600" },

  priceBox: {
    backgroundColor: "#EFF6FF",
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#DBEAFE",
    marginBottom: 14,
  },
  priceValue: { color: "#1E40AF", fontWeight: "700", fontSize: 15 },

  sectionTitle: { fontSize: 18, fontWeight: "600", marginBottom: 8 },

  galleryScroll: { marginBottom: 16 },
  galleryImage: {
    width: 200,
    height: 140,
    marginRight: 10,
    borderRadius: 10,
  },

  ctaButton: {
    backgroundColor: "#1E64C8",
    paddingVertical: 12,
    borderRadius: 999,
    alignItems: "center",
    marginBottom: 30,
  },
  ctaText: { color: "#fff", fontWeight: "600", fontSize: 15 },

  lightboxContainer: {
    flex: 1,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
  },
  lightboxImage: { width: "100%", height: "90%", resizeMode: "contain" },
  lightboxClose: {
    position: "absolute",
    top: 40,
    left: 20,
    padding: 8,
    backgroundColor: "#ffffff44",
    borderRadius: 999,
  },
  lightboxPrev: { position: "absolute", left: 20, top: "50%" },
  lightboxNext: { position: "absolute", right: 20, top: "50%" },
  arrow: { color: "#fff", fontSize: 32 },
  modalOverlay: {
  flex: 1,
  backgroundColor: "rgba(0,0,0,0.5)",
  justifyContent: "flex-end",
},

modalBox: {
  backgroundColor: "#fff",
  padding: 16,
  borderTopLeftRadius: 20,
  borderTopRightRadius: 20,
},

modalTitle: {
  fontSize: 18,
  fontWeight: "700",
  marginBottom: 12,
},

reviewItem: {
  fontSize: 15,
  marginBottom: 8,
},

});
