import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  SafeAreaView,
  RefreshControl,
  useWindowDimensions,
  LayoutAnimation,
  Platform,
  UIManager,
} from 'react-native';
import { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { API_BASE_URL } from '../../constants/api';
import { router } from 'expo-router';

type Destination = {
  _id: string;
  name: string;
  country: string;
  state?: string;                // from backend
  tagline?: string;
  image?: string;                // single image url (optional)
  images?: string[];             // array of images from backend (optional)
  popularityScore?: number;
  themes?: string[];
  // previewImage is created client-side to hold the random pick (full URL or null)
  previewImage?: string | null;
};

type FAQItem = {
  _id: string;
  question: string;
  answer: string;
  order?: number;
};

// Enable LayoutAnimation on Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

// helper: pick a random element from array or null
function pickRandom<T>(arr?: T[]): T | null {
  if (!arr || arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

export default function HomeTab() {
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [popularDestinations, setPopularDestinations] = useState<Destination[]>([]);
  const [themes, setThemes] = useState<string[]>([]);
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<string | null>(null); // for accordion

  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(width * 0.68, 180), 260);
  const isSmallWidth = width < 380;

  const loadHomeData = async () => {
    try {
      setLoading(true);
      setError(null);

      // fetch destinations + faqs
      const [destRes, faqRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/api/destinations`),
        axios.get(`${API_BASE_URL}/api/faqs`),
      ]);

      const allDestinations: Destination[] = destRes.data || [];
      const faqsData: FAQItem[] = faqRes.data || [];

      // Normalize: pick a previewImage per destination (persisted during this load)
      const withPreview: Destination[] = allDestinations.map((d) => {
        const trimmedImage = typeof d.image === 'string' && d.image.trim().length > 0 ? d.image.trim() : null;
        // d.images may be provided by backend; pick random if available
        const randomFromArray = Array.isArray(d.images) && d.images.length > 0 ? (pickRandom(d.images) as string | null) : null;
        const preview = trimmedImage || randomFromArray || null;
        return { ...d, previewImage: preview };
      });

      setDestinations(withPreview);
      setFaqs(faqsData);

      // compute popular destinations (use preview-enriched list)
      const sortedByPopularity = [...withPreview].sort(
        (a, b) => (b.popularityScore || 0) - (a.popularityScore || 0)
      );
      setPopularDestinations(sortedByPopularity.slice(0, 5));

      // compute themes from enriched list
      const themeSet = new Set<string>();
      withPreview.forEach((d) => {
        (d.themes || []).forEach((t) => themeSet.add(t));
      });
      setThemes(Array.from(themeSet));
    } catch (err) {
      console.log('Error loading home data', err);
      setError('We could not load home data right now.');
      setDestinations([]);
      setPopularDestinations([]);
      setThemes([]);
      setFaqs([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHomeData();
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadHomeData();
    setRefreshing(false);
  }, []);

  const toggleFaq = (id: string) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenFaq((prev) => (prev === id ? null : id));
  };

  const renderDestinationCard = ({ item }: { item: Destination }) => {
    const locationLabel = item.state ? `${item.state}, ${item.country}` : item.country;

    // Use the previewImage chosen at load time (or fallback to item.image if somehow absent)
    const imageUri = item.previewImage ?? (item.image && item.image.trim() ? item.image.trim() : null);

    return (
      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.card, { width: cardWidth }]}
        onPress={() => router.push(`/destination/${item._id}` as any)}
      >
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.image} />
        ) : (
          <View style={[styles.image, styles.placeholder]} />
        )}
        <View style={styles.cardTextBox}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.country} numberOfLines={1}>
            {locationLabel}
          </Text>
          {item.tagline ? (
            <Text style={styles.tagline} numberOfLines={2}>
              {item.tagline}
            </Text>
          ) : (
            <Text style={styles.taglineMuted} numberOfLines={1}>
              Tap to see more details
            </Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  // Initial loading full screen
  if (loading && !refreshing && destinations.length === 0 && !error) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingText}>Finding nice places for you…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView
        style={styles.container}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 80, paddingTop: 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* HEADER */}
        <View style={styles.headerRow}>
          <Text style={styles.smallText}>Hi Traveller 👋</Text>
          <Text style={styles.mainHeading}>Ready for your next trip?</Text>
        </View>

        {/* QUICK ACTIONS */}
        <View style={styles.quickActionsRow}>
          <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(tabs)/my-trip' as any)}>
            <Text style={styles.quickEmoji}>🧳</Text>
            <Text style={styles.quickLabel}>My trips</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(tabs)/explore' as any)}>
            <Text style={styles.quickEmoji}>🌍</Text>
            <Text style={styles.quickLabel}>Explore</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quickAction} onPress={() => router.push('/(tabs)/explore' as any)}>
            <Text style={styles.quickEmoji}>🏨</Text>
            <Text style={styles.quickLabel}>Hotels</Text>
          </TouchableOpacity>
        </View>

        {/* HERO CARD */}
        <View style={[styles.heroCard, { flexDirection: isSmallWidth ? 'column' : 'row' }]}>
          <View style={[styles.heroTextBox, isSmallWidth && { marginBottom: 12, marginRight: 0 }]}>
            <Text style={styles.appBadge}>Traveller App</Text>
            <Text style={styles.heroTitle}>Plan your trip in minutes</Text>
            <Text style={styles.heroSubtitle}>
              Pick a place, choose your days, and keep all spots and stays in one simple plan.
            </Text>

            <TouchableOpacity style={styles.primaryButton} onPress={() => router.push('/(tabs)/my-trip' as any)}>
              <Text style={styles.primaryButtonText}>Plan a trip</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.heroSecondaryLink} onPress={() => router.push('/(tabs)/explore' as any)}>
              <Text style={styles.heroSecondaryText}>Browse hotels and stays →</Text>
            </TouchableOpacity>
          </View>

          <View style={[styles.heroSideBox, isSmallWidth && { width: '100%', height: 140, marginLeft: 0 }]}>
            <Image
              source={{
                uri:
                  'https://i.abcnewsfe.com/a/29ad17e0-4dec-488a-9c27-bdc2424ba5a5/electric-plane-ht-ml-240110_1704902584341_hpMain_16x9.jpg?w=992',
              }}
              style={styles.heroSideImage}
            />
            <Text style={styles.heroSideText}>Start your next journey</Text>
          </View>
        </View>

        {/* ERROR STATE */}
        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorTitle}>Something went wrong</Text>
            <Text style={styles.errorText}>{error} Check your internet and try again.</Text>
            <TouchableOpacity style={styles.retryButton} onPress={loadHomeData}>
              <Text style={styles.retryButtonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* EXPLORE BY THEME (dynamic) */}
        {themes.length > 0 && (
          <View style={styles.themeSection}>
            <Text style={styles.sectionTitle}>Explore by theme</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingVertical: 8 }}>
              {themes.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={styles.themeChip}
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/explore' as any,
                      params: { theme: t },
                    })
                  }
                >
                  <Text style={styles.themeChipText}>{t}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* WHAT YOU CAN DO */}
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>What you can do here</Text>

          <View style={styles.infoRow}>
            <View style={styles.infoBullet} />
            <Text style={styles.infoText}>Discover popular destinations and ideas for your next trip.</Text>
          </View>
          <View style={styles.infoRow}>
            <View style={styles.infoBullet} />
            <Text style={styles.infoText}>Save trips with dates, plans, and notes so you don’t forget.</Text>
          </View>
          <View style={styles.infoRow}>
            <View style={styles.infoBullet} />
            <Text style={styles.infoText}>Check hotels and stays near your destination inside the app.</Text>
          </View>
          <View style={styles.infoRow}>
            <View style={styles.infoBullet} />
            <Text style={styles.infoText}>Edit your plan anytime when your schedule changes.</Text>
          </View>
        </View>

        {/* MOST USERS CHOICE (POPULAR) */}
        {popularDestinations.length > 0 && (
          <>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>Most travellers choose</Text>
                <Text style={styles.sectionSubtitle}>Places other users pick often</Text>
              </View>
            </View>
            <FlatList
              horizontal
              data={popularDestinations}
              keyExtractor={(item) => item._id}
              renderItem={renderDestinationCard}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingVertical: 8 }}
            />
          </>
        )}

        {/* POPULAR DESTINATIONS (GENERAL) */}
        <View style={styles.sectionHeader}>
          <View>
            <Text style={styles.sectionTitle}>Popular destinations</Text>
            <Text style={styles.sectionSubtitle}>Tap a card to see details and hotels</Text>
          </View>
        </View>

        {destinations.length === 0 && !loading && !error ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No places to show</Text>
            <Text style={styles.emptyText}>
              We could not find destinations right now. Pull down to refresh or try again later.
            </Text>
          </View>
        ) : (
          <FlatList
            horizontal
            data={destinations}
            keyExtractor={(item) => item._id}
            renderItem={renderDestinationCard}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingVertical: 8 }}
          />
        )}

        {/* FAQ SECTION (dynamic, accordion) */}
        {faqs.length > 0 && (
          <View style={styles.faqCard}>
            <Text style={styles.infoTitle}>FAQs</Text>
            {faqs.map((faq) => {
              const isOpen = openFaq === faq._id;
              return (
                <View key={faq._id} style={styles.faqItem}>
                  <TouchableOpacity style={styles.faqHeader} activeOpacity={0.7} onPress={() => toggleFaq(faq._id)}>
                    <Text style={styles.faqQuestion}>{faq.question}</Text>
                    <Text style={styles.faqArrow}>{isOpen ? '▲' : '▼'}</Text>
                  </TouchableOpacity>

                  {isOpen && <Text style={styles.faqAnswer}>{faq.answer}</Text>}
                </View>
              );
            })}
          </View>
        )}

        {/* FOOTER COPY */}
        <Text style={styles.footerText}>
          Not sure where to start? Pick a place above or create a trip and we help you keep everything together.
        </Text>
      </ScrollView>

      {/* BOTTOM CTA BAR */}
      <View style={styles.bottomCtaBar}>
        <View style={styles.bottomCtaTextBox}>
          <Text style={styles.bottomCtaTitle}>Plan your next trip</Text>
          <Text style={styles.bottomCtaSubtitle}>Add your dates and start building your plan.</Text>
        </View>
        <TouchableOpacity style={styles.bottomCtaButton} onPress={() => router.push('/(tabs)/my-trip' as any)}>
          <Text style={styles.bottomCtaButtonText}>Start</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F5F7FB',
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    marginTop: 5,
    fontSize: 14,
    color: '#4B5563',
  },

  // HEADER
  headerRow: {
    marginTop: 12,
    marginBottom: 16,
  },
  smallText: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1d4493ff',
    textAlign: 'center',
  },
  mainHeading: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
    color: '#111827',
  },

  // QUICK ACTIONS
  quickActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  quickAction: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginHorizontal: 4,
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  quickLabel: {
    fontSize: 12,
    color: '#374151',
    fontWeight: '600',
  },

  // HERO
  heroCard: {
    backgroundColor: '#2563EB',
    borderRadius: 24,
    padding: 16,
    marginBottom: 18,
    alignItems: 'center',
  },
  heroTextBox: {
    flex: 1.4,
    marginRight: 10,
  },
  appBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#1D4ED8',
    color: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 4,
  },
  heroSubtitle: {
    color: '#E5E7EB',
    fontSize: 12,
    marginBottom: 10,
    lineHeight: 18,
  },
  primaryButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center',
    marginBottom: 4,
  },
  primaryButtonText: {
    color: '#1D4ED8',
    fontWeight: '700',
    fontSize: 14,
  },
  heroSecondaryLink: {
    marginTop: 2,
  },
  heroSecondaryText: {
    color: '#DBEAFE',
    fontSize: 12,
    textDecorationLine: 'underline',
  },

  heroSideBox: {
    flex: 1,
    height: 130,
    marginLeft: 10,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0f172a40',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  heroSideImage: {
    width: '100%',
    height: '72%',
    resizeMode: 'cover',
    borderRadius: 16,
  },
  heroSideText: {
    color: '#E5E7EB',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 8,
  },

  // ERROR
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#B91C1C',
    marginBottom: 2,
  },
  errorText: {
    fontSize: 12,
    color: '#991B1B',
    marginBottom: 8,
  },
  retryButton: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#B91C1C',
  },
  retryButtonText: {
    color: '#F9FAFB',
    fontSize: 12,
    fontWeight: '600',
  },

  // INFO SECTION
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 14,
    marginBottom: 18,
  },
  infoTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 8,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  infoBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2563EB',
    marginTop: 7,
    marginRight: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    color: '#4B5563',
  },

  // THEMES
  themeSection: {
    marginBottom: 14,
  },
  themeChip: {
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    marginRight: 8,
  },
  themeChipText: {
    fontSize: 12,
    color: '#1D4ED8',
    fontWeight: '500',
  },

  // DESTINATIONS
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 6,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  sectionSubtitle: {
    fontSize: 12,
    color: '#6B7280',
  },

  card: {
    marginRight: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    overflow: 'hidden',
    elevation: 3,
  },
  image: {
    width: '100%',
    height: 130,
  },
  placeholder: {
    backgroundColor: '#E5E7EB',
  },
  cardTextBox: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  name: {
    fontWeight: '700',
    fontSize: 14,
  },
  country: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  tagline: {
    fontSize: 12,
    color: '#4B5563',
    marginTop: 4,
  },
  taglineMuted: {
    fontSize: 11,
    color: '#9CA3AF',
    marginTop: 4,
  },

  emptyBox: {
    backgroundColor: '#E5E7EB',
    borderRadius: 12,
    padding: 16,
    marginTop: 8,
  },
  emptyTitle: {
    textAlign: 'center',
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  emptyText: {
    textAlign: 'center',
    color: '#4B5563',
    fontSize: 13,
  },

  // FAQ
  faqCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    marginTop: 8,
    marginBottom: 10,
  },
  faqItem: {
    marginBottom: 8,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  faqQuestion: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111827',
    flex: 1,
    marginRight: 8,
  },
  faqArrow: {
    fontSize: 14,
    color: '#1D4ED8',
  },
  faqAnswer: {
    fontSize: 12,
    color: '#4B5563',
    marginTop: 4,
  },

  footerText: {
    marginTop: 12,
    fontSize: 13,
    color: '#6B7280',
  },

  // BOTTOM CTA
  bottomCtaBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
  },
  bottomCtaTextBox: {
    flex: 1,
    marginRight: 10,
  },
  bottomCtaTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  bottomCtaSubtitle: {
    fontSize: 11,
    color: '#6B7280',
  },
  bottomCtaButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomCtaButtonText: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '600',
  },
});
