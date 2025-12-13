// app/destination/[id].tsx
import { useLocalSearchParams, router } from 'expo-router';
import React, { useEffect, useMemo, useState, useRef } from 'react';
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Platform,
  Linking,
  Alert,
  Modal,
  useWindowDimensions,
  Dimensions,
} from 'react-native';
import { Calendar } from 'react-native-calendars';
import { API_BASE_URL } from '../../constants/api';
import { useAuth } from '../../context/AuthContext';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_BUCKET } from '../../constants/supabase';

// Helpers
const todayStr = new Date().toISOString().split('T')[0];
const { width: SCREEN_WIDTH } = Dimensions.get('window');

const formatDisplay = (value: string | null) => {
  if (!value) return 'Select date';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

const getDatesInRange = (start: string, end: string) => {
  const dates: string[] = [];
  let curr = new Date(start);
  const last = new Date(end);
  while (curr <= last) {
    dates.push(curr.toISOString().split('T')[0]);
    curr.setDate(curr.getDate() + 1);
  }
  return dates;
};

function slugify(input = '') {
  return input
    .toLowerCase()
    .replace(/,?\s*india$/, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

// TYPES
type Hotel = {
  name: string;
  rating: number;
  priceLevel?: string;
  address?: string;
  priceFrom?: number;
  priceTo?: number;
  currency?: string;
  images?: string[];
  amenities?: string[];
  latitude?: number;
  longitude?: number;
};

type Destination = {
  _id: string;
  name: string;
  country: string;
  state?: string;
  tagline?: string;
  description?: string;
  topAttractions?: string[];
  themes?: string[];
  popularityScore?: number;
  visitCount?: number;
  latitude: number;
  longitude: number;
  images?: string[];
  hotels?: Hotel[];
};

const formatHotelPrice = (hotel: Hotel) => {
  if (hotel.priceFrom && hotel.priceTo && hotel.currency) {
    const currencySymbol =
      hotel.currency === 'INR'
        ? '₹'
        : hotel.currency === 'USD'
        ? '$'
        : hotel.currency === 'JPY'
        ? '¥'
        : hotel.currency + ' ';

    return `${currencySymbol}${hotel.priceFrom.toLocaleString()} - ${currencySymbol}${hotel.priceTo.toLocaleString()} / night`;
  }

  if (hotel.priceLevel) return hotel.priceLevel;

  return null;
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

export default function DestinationDetail() {
  const { id } = useLocalSearchParams();
  const { token } = useAuth();
  const { width } = useWindowDimensions();

  const [data, setData] = useState<Destination | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);

  const [selectedHotelIndex, setSelectedHotelIndex] = useState<number | null>(null);

  const [dateModalVisible, setDateModalVisible] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  const [images, setImages] = useState<string[]>([]);
  const [lightboxVisible, setLightboxVisible] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  type Step = 'calendar' | 'hotel' | 'review' | null;

  const [step, setStep] = useState<Step>(null);
  const [recommendedHotel, setRecommendedHotel] = useState<Hotel | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);

  //
  // ---------------- LOAD DESTINATION -----------------
  //
  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${API_BASE_URL}/api/destinations/${id}`);
        const json = await res.json();
        setData(json);

        //
        // IMAGE LOGIC
        //
        if (json?.images && Array.isArray(json.images) && json.images.length > 0) {
          setImages(json.images);
        } else {
          if (!supabase) {
            setImages([]);
          } else {
            const stateSlug = slugify(json.name || json?.state || '');
            const folder = `india/${stateSlug}/destinations`;
            try {
              const { data: files, error } = await supabase.storage
                .from(SUPABASE_BUCKET || 'seed-images')
                .list(folder, { limit: 2000 });

              if (!error && files && files.length > 0) {
                const urls: string[] = [];
                for (const f of files) {
                  if (!f.name) continue;
                  if (!/\.[a-zA-Z0-9]{2,5}$/.test(f.name)) continue;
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
            } catch (e) {
              console.warn('Supabase fetch fallback for destinations failed', e);
              setImages([]);
            }
          }
        }

        //
        // HOTEL IMAGE FALLBACK
        //
        if (json?.hotels && Array.isArray(json.hotels) && supabase) {
          const enrichedHotels = await Promise.all(
            json.hotels.map(async (h: any) => {
              if (h.images && h.images.length > 0) return h;

              const hotelSlug = slugify(h.name || 'hotel');
              const stateSlug = slugify(json.name || json?.state || '');
              const hotelFolder = `india/${stateSlug}/hotels/${hotelSlug}`;

              try {
                const { data: hotelFiles, error } = await supabase.storage
                  .from(SUPABASE_BUCKET || 'seed-images')
                  .list(hotelFolder, { limit: 2000 });

                if (!error && hotelFiles && hotelFiles.length > 0) {
                  const urls: string[] = [];
                  for (const f of hotelFiles) {
                    if (!f.name) continue;
                    if (!/\.[a-zA-Z0-9]{2,5}$/.test(f.name)) continue;
                    const p = `${hotelFolder}/${f.name}`;
                    const { data: pub } = supabase.storage
                      .from(SUPABASE_BUCKET || 'seed-images')
                      .getPublicUrl(p);
                    if (pub?.publicUrl) urls.push(pub.publicUrl);
                  }
                  h.images = urls;
                }
              } catch (err) {}

              return h;
            })
          );

          setData((prev) => (prev ? { ...prev, hotels: enrichedHotels } : prev));
        }
      } catch (e) {
        console.log('Error loading destination', e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  //
  // ---------------- CALENDAR LOGIC -----------------
  //
  const handleDayPress = (day: { dateString: string }) => {
    const date = day.dateString;

    if (!startDate || (startDate && endDate)) {
      setStartDate(date);
      setEndDate(null);
      return;
    }

    if (date < startDate) {
      setStartDate(date);
      setEndDate(null);
    } else {
      setEndDate(date);
    }
  };

  const markedDates = useMemo(() => {
    const marks: any = {};

    if (startDate && !endDate) {
      marks[startDate] = {
        startingDay: true,
        endingDay: true,
        color: '#1E64C8',
        textColor: 'white',
      };
    }

    if (startDate && endDate) {
      const dates = getDatesInRange(startDate, endDate);
      dates.forEach((d, idx) => {
        marks[d] = {
          color: '#1E64C8',
          textColor: 'white',
          startingDay: idx === 0,
          endingDay: idx === dates.length - 1,
        };
      });
    }

    if (!startDate && !endDate) {
      marks[todayStr] = { marked: true, dotColor: '#1E64C8' };
    }

    return marks;
  }, [startDate, endDate]);

  //
  // ---------------- HOTEL LIST -----------------
  //
  const hotels: Hotel[] = (data?.hotels as Hotel[]) || [];

  //
  // ---------------- IMAGE CAROUSEL -----------------
  //
  const handleCarouselScroll = (event: any) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    const index = Math.round(contentOffset.x / layoutMeasurement.width);
    setActiveImageIndex(index);
  };

  //
  // ---------------- LIGHTBOX -----------------
  //
  const showLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxVisible(true);
  };

  const closeLightbox = () => setLightboxVisible(false);

  const lightboxNext = () => {
    setLightboxIndex((i) => Math.min(i + 1, images.length - 1));
  };

  const lightboxPrev = () => {
    setLightboxIndex((i) => Math.max(i - 1, 0));
  };

  //
  // ---------------- PLAN TRIP LOGIC -----------------
  //
  const handlePlanTrip = async () => {
    console.log("DEBUG: Btn pressed");

    if (!startDate || !endDate) {
      console.log("DEBUG: Missing dates");
      Alert.alert("Missing dates", "Please select start and end dates.");
      return;
    }

    if (!token) {
      console.log("DEBUG: No token");
      Alert.alert("Login required", "Please log in to save a trip.");
      return;
    }

    if (!data) {
      console.log("DEBUG: No destination loaded");
      Alert.alert("Error", "Destination not loaded.");
      return;
    }

    setSaving(true);
    console.log("DEBUG: Saving…");

    try {
      const title = `${data.name} (${formatDisplay(startDate)} → ${formatDisplay(
        endDate
      )})`;

      const selectedHotel =
        selectedHotelIndex != null ? hotels[selectedHotelIndex] : null;

      const body = {
        destinationId: data._id,
        title,
        startDate,
        endDate,
        days: [],
        selectedHotel,
        selectedHotelIndex: selectedHotelIndex ?? null,
      };

      console.log("DEBUG: Request Body:", body);

      const response = await fetch(`${API_BASE_URL}/api/itineraries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      console.log("DEBUG: Response status =", response.status);

      const json = await response.json().catch(() => null);
      console.log("DEBUG: Response JSON =", json);

      if (!response.ok) {
        throw new Error(json?.message || "Failed to save trip");
      }

      Alert.alert("Success", "Your trip is saved!", [
        { text: "OK", onPress: () => router.push("/my-trip") },
      ]);
    } catch (err) {
      console.log("DEBUG: Error =", err);
      const message =
        err instanceof Error
          ? err.message
          : typeof err === "string"
          ? err
          : "An unexpected error occurred";
      Alert.alert("Error", message);
    } finally {
      setSaving(false);
    }
  };

  //
  // ---------------- RENDER -----------------
  //

  if (loading) return <ActivityIndicator size="large" style={{ marginTop: 50 }} />;

  if (!data) return <Text>Destination not found</Text>;

  const destination = data;

  return (
    <>
      <ScrollView style={styles.container}>
        {/* Image Carousel */}
        {images && images.length > 0 && (
          <View style={styles.carouselContainer}>
            <ScrollView
              ref={scrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleCarouselScroll}
            >
              {images.map((img, idx) => (
                <TouchableOpacity
                  key={idx}
                  activeOpacity={0.9}
                  onPress={() => showLightbox(idx)}
                >
                  <Image
                    source={{ uri: img }}
                    style={[styles.carouselImage, { width }]}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Dots */}
            <View style={styles.carouselDotsRow}>
              {images.map((_, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.carouselDot,
                    idx === activeImageIndex && styles.carouselDotActive,
                  ]}
                />
              ))}
            </View>

            {/* Thumbnails */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.thumbnailRow}
              contentContainerStyle={{ paddingHorizontal: 8 }}
            >
              {images.map((img, idx) => (
                <TouchableOpacity
                  key={idx}
                  onPress={() => {
                    setActiveImageIndex(idx);
                    scrollRef.current?.scrollTo({
                      x: idx * SCREEN_WIDTH,
                      animated: true,
                    });
                  }}
                >
                  <Image
                    source={{ uri: img }}
                    style={[
                      styles.thumb,
                      idx === activeImageIndex && styles.thumbActive,
                    ]}
                  />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Back button */}
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Text style={styles.backText}>{'<'} Back</Text>
        </TouchableOpacity>

        {/* Main Content */}
        <View style={styles.content}>
          <Text style={styles.name}>{destination.name}</Text>
          <Text style={styles.tagline}>{destination.tagline}</Text>

          <Text style={styles.sectionTitle}>Description</Text>
          <Text style={styles.description}>{destination.description}</Text>

          <Text style={styles.sectionTitle}>Top Attractions</Text>
          {destination.topAttractions?.map((a: string) => (
            <Text key={a} style={styles.bullet}>
              • {a}
            </Text>
          ))}

          {/* Hotels */}
          {hotels.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Hotels</Text>
              {hotels.map((hotel, index) => {
                const priceText = formatHotelPrice(hotel);
                const thumb =
                  hotel.images && hotel.images.length > 0
                    ? hotel.images[0]
                    : null;
                const isSelected = selectedHotelIndex === index;

                return (
                  <TouchableOpacity
                    key={hotel.name + index}
                    style={[
                      styles.hotelCard,
                      isSelected && styles.hotelCardSelected,
                    ]}
                    activeOpacity={0.85}
                    onPress={() =>
                      router.push(`/hotel/${destination._id}/${index}` as any)
                    }
                  >
                    <View style={styles.hotelRow}>
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <View style={styles.hotelHeader}>
                          <Text style={styles.hotelName} numberOfLines={1}>
                            {hotel.name}
                          </Text>
                          <View style={styles.hotelRatingRow}>
                            <Text style={styles.hotelStar}>★</Text>
                            <Text style={styles.hotelRatingText}>
                              {hotel.rating?.toFixed
                                ? hotel.rating.toFixed(1)
                                : hotel.rating}
                            </Text>
                          </View>
                        </View>

                        {hotel.address && (
                          <Text style={styles.hotelAddress} numberOfLines={2}>
                            {hotel.address}
                          </Text>
                        )}

                        {priceText && (
                          <Text style={styles.hotelPriceLine} numberOfLines={1}>
                            {priceText}
                          </Text>
                        )}

                        <View style={styles.hotelActionsRow}>
                          <TouchableOpacity
                            style={[
                              styles.selectHotelChip,
                              isSelected && styles.selectHotelChipSelected,
                            ]}
                            onPress={() =>
                              setSelectedHotelIndex(
                                isSelected ? null : index
                              )
                            }
                          >
                            <Text
                              style={[
                                styles.selectHotelChipText,
                                isSelected &&
                                  styles.selectHotelChipTextSelected,
                              ]}
                            >
                              {isSelected
                                ? 'Selected for this trip'
                                : 'Use for this trip'}
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.smallMapButton}
                            onPress={() =>
                              openInMaps(
                                hotel.latitude,
                                hotel.longitude,
                                hotel.name
                              )
                            }
                          >
                            <Text style={styles.smallMapButtonText}>Map</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {thumb && (
                        <Image
                          source={{ uri: thumb }}
                          style={styles.hotelThumb}
                        />
                      )}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </>
          )}

          {/* Trip Dates */}
          <Text style={styles.sectionTitle}>Trip dates</Text>

          <View style={styles.dateSummaryRow}>
            <View style={styles.dateSummaryBox}>
              <Text style={styles.dateLabel}>Start</Text>
              <Text style={styles.dateValue}>{formatDisplay(startDate)}</Text>
            </View>
            <View style={styles.dateSummaryBox}>
              <Text style={styles.dateLabel}>End</Text>
              <Text style={styles.dateValue}>{formatDisplay(endDate)}</Text>
            </View>
          </View>

          {/* Map Buttons */}
          <View style={styles.mapButtonsRow}>
            <TouchableOpacity
              style={styles.mapButton}
              onPress={() =>
                openInMaps(
                  destination.latitude,
                  destination.longitude,
                  destination.name
                )
              }
            >
              <Text style={styles.mapButtonText}>
                Open destination in Maps
              </Text>
            </TouchableOpacity>

            {selectedHotelIndex != null && (
              <TouchableOpacity
                style={styles.mapButton}
                onPress={() => {
                  const h = hotels[selectedHotelIndex];
                  openInMaps(h.latitude, h.longitude, h.name);
                }}
              >
                <Text style={styles.mapButtonText}>Open hotel in Maps</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Plan Trip Button */}
          <TouchableOpacity
            style={styles.planButton}
            onPress={() => setStep('calendar')}
            disabled={saving}
          >
            <Text style={styles.planButtonText}>
              {saving ? 'Saving...' : 'Plan this trip'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* LIGHTBOX MODAL */}
      <Modal
        visible={lightboxVisible}
        transparent={false}
        onRequestClose={closeLightbox}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: '#000',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          {images[lightboxIndex] && (
            <Image
              source={{ uri: images[lightboxIndex] }}
              style={{
                width: '100%',
                height: '90%',
                resizeMode: 'contain',
              }}
            />
          )}

          {/* Close */}
          <View style={{ position: 'absolute', top: 50, left: 16 }}>
            <TouchableOpacity
              onPress={closeLightbox}
              style={{
                padding: 8,
                backgroundColor: '#ffffff33',
                borderRadius: 999,
              }}
            >
              <Text style={{ color: '#fff' }}>Close</Text>
            </TouchableOpacity>
          </View>

          {/* Prev */}
          <View style={{ position: 'absolute', left: 16, top: '50%' }}>
            <TouchableOpacity onPress={lightboxPrev} style={{ padding: 10 }}>
              <Text style={{ fontSize: 30, color: '#fff' }}>{'‹'}</Text>
            </TouchableOpacity>
          </View>

          {/* Next */}
          <View style={{ position: 'absolute', right: 16, top: '50%' }}>
            <TouchableOpacity onPress={lightboxNext} style={{ padding: 10 }}>
              <Text style={{ fontSize: 30, color: '#fff' }}>{'›'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={step === 'calendar'} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Select travel dates</Text>

            <Calendar
              markingType="period"
              markedDates={markedDates}
              onDayPress={handleDayPress}
              minDate={todayStr}
            />

            <TouchableOpacity
              style={styles.planButton}
              onPress={() => {
                if (!startDate || !endDate) {
                  Alert.alert('Select dates', 'Please select start and end dates');
                  return;
                }

                // 🎯 pick random hotel
                if (hotels.length > 0) {
                  const random =
                    hotels[Math.floor(Math.random() * hotels.length)];
                  setRecommendedHotel(random);
                }

                setStep('hotel');
              }}
            >
              <Text style={styles.planButtonText}>Continue</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal visible={step === 'hotel'} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Recommended hotel</Text>

            {recommendedHotel ? (
              <View style={styles.hotelCard}>
                <Text style={styles.hotelName}>{recommendedHotel.name}</Text>
                <Text>⭐ {recommendedHotel.rating}</Text>
                {formatHotelPrice(recommendedHotel) && (
                  <Text>{formatHotelPrice(recommendedHotel)}</Text>
                )}
              </View>
            ) : (
              <Text>No hotels available</Text>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={styles.mapButton}
                onPress={() => {
                  setSelectedHotelIndex(
                    hotels.findIndex(h => h === recommendedHotel)
                  );
                  setStep('review');
                }}
              >
                <Text style={styles.mapButtonText}>Use hotel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.mapButton}
                onPress={() => {
                  setSelectedHotelIndex(null);
                  setStep('review');
                }}
              >
                <Text style={styles.mapButtonText}>Skip</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <Modal visible={step === 'review'} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Review trip</Text>

            <Text style={styles.reviewText}>
              📍 {destination.name}
            </Text>

            <Text style={styles.reviewText}>
              📅 {formatDisplay(startDate)} → {formatDisplay(endDate)}
            </Text>

            <Text style={styles.reviewText}>
              🏨 {selectedHotelIndex != null
                ? hotels[selectedHotelIndex].name
                : 'No hotel selected'}
            </Text>

            <TouchableOpacity
              style={styles.planButton}
              onPress={() => {
                setStep(null);
                handlePlanTrip(); // ✅ final submit
              }}
            >
              <Text style={styles.planButtonText}>Confirm & Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

//
// ---------------- STYLES ----------------
//

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F5F7FB' },

  carouselContainer: {
    width: '100%',
    height: 260,
    backgroundColor: '#000',
  },
  carouselImage: {
    height: 260,
    resizeMode: 'cover',
  },
  carouselDotsRow: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
  },
  carouselDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginHorizontal: 3,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  carouselDotActive: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },

  thumbnailRow: {
    position: 'absolute',
    bottom: 6,
    left: 0,
    right: 0,
    height: 48,
  },
  thumb: {
    width: 64,
    height: 40,
    marginHorizontal: 6,
    borderRadius: 6,
    opacity: 0.9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  thumbActive: {
    borderColor: '#fff',
    opacity: 1,
  },

  backButton: {
    position: 'absolute',
    top: 40,
    left: 16,
    backgroundColor: '#ffffffcc',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    zIndex: 20,
  },
  backText: { fontWeight: '600' },

  content: { padding: 16 },
  name: { fontSize: 24, fontWeight: '700', marginBottom: 4 },
  tagline: { fontSize: 14, color: '#6B7280', marginBottom: 16 },

  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },

  description: { fontSize: 14, color: '#4B5563', lineHeight: 20 },
  bullet: { fontSize: 14, marginBottom: 4 },

  hotelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  hotelCardSelected: {
    borderColor: '#1E40AF',
    backgroundColor: '#DBEAFE',
  },

  hotelRow: { flexDirection: 'row', alignItems: 'flex-start' },

  hotelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hotelName: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
    color: '#111827',
  },
  hotelRatingRow: { flexDirection: 'row', alignItems: 'center' },
  hotelStar: { fontSize: 14, color: '#FACC15' },
  hotelRatingText: { fontSize: 13, marginLeft: 4, color: '#111827' },

  hotelAddress: { marginTop: 4, fontSize: 13, color: '#4B5563' },

  hotelPriceLine: {
    marginTop: 4,
    fontSize: 13,
    color: '#1E40AF',
    fontWeight: '600',
  },

  hotelThumb: {
    width: 70,
    height: 70,
    borderRadius: 10,
    marginLeft: 4,
  },

  hotelActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    gap: 8,
  },

  selectHotelChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#9CA3AF',
  },
  selectHotelChipSelected: {
    borderColor: '#1E40AF',
    backgroundColor: '#DBEAFE',
  },
  selectHotelChipText: { fontSize: 12, color: '#111827' },
  selectHotelChipTextSelected: {
    color: '#1E3A8A',
    fontWeight: '600',
  },

  smallMapButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1E64C8',
  },
  smallMapButtonText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },

  dateSummaryRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 8,
  },
  dateSummaryBox: {
    flex: 1,
    backgroundColor: '#EFF6FF',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  dateLabel: { fontSize: 12, color: '#6B7280' },
  dateValue: { marginTop: 4, fontSize: 14, fontWeight: '600' },

  mapButtonsRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  mapButton: {
    flex: 1,
    backgroundColor: '#111827',
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
  },
  mapButtonText: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '600',
  },

  planButton: {
    marginTop: 8,
    marginBottom: 24,
    backgroundColor: '#1E64C8',
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
  },
  planButtonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  modalOverlay: {
  flex: 1,
  backgroundColor: 'rgba(0,0,0,0.5)',
  justifyContent: 'flex-end',
},

modalCard: {
  backgroundColor: '#fff',
  padding: 16,
  borderTopLeftRadius: 16,
  borderTopRightRadius: 16,
},

reviewText: {
  fontSize: 14,
  marginBottom: 8,
},

});
