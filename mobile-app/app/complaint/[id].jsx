import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import {
  getCategoryMeta,
  getPriorityMeta,
  getStatusMeta,
  resolveImageUrl,
} from '../../constants/config';
import { complaintService } from '../../services/complaintService';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { formatComplaintDate } from '../../utils/dashboardStats';
import BrandLogo from '../../components/branding/BrandLogo';
import {
  getSavedComplaintLetter,
  saveComplaintLetterPdf,
  shareComplaintLetter,
} from '../../services/complaintLetterPdf';

function firstParam(value) {
  return Array.isArray(value) ? value[0] : value;
}

export default function ComplaintDetailScreen() {
  const params = useLocalSearchParams();
  const router = useRouter();
  const id = firstParam(params.id);
  const notice = firstParam(params.notice);
  const submitted = firstParam(params.submitted) === 'true';
  const insets = useSafeAreaInsets();
  const { isAuthenticated, user } = useAuth();
  const [failedImages, setFailedImages] = useState({});
  const [savedLetter, setSavedLetter] = useState(null);
  const [isSavingLetter, setIsSavingLetter] = useState(false);
  const [letterMessage, setLetterMessage] = useState({ complaintId: null, text: '' });
  const {
    data: complaint,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['complaint', id],
    queryFn: () => complaintService.getComplaint(id),
    enabled: Boolean(id && isAuthenticated),
  });

  useEffect(() => {
    let active = true;
    if (!id) return () => { active = false; };

    getSavedComplaintLetter(id)
      .then((letter) => {
        if (active) setSavedLetter(letter);
      })
      .catch((loadError) => {
        console.error('[Complaint letter] Could not load saved PDF:', loadError);
        if (active) {
          setLetterMessage({
            complaintId: String(id),
            text: 'Could not check for a saved PDF. You can still generate a new one.',
          });
        }
      });

    return () => { active = false; };
  }, [id]);

  const handleSaveLetter = async () => {
    if (!complaint || isSavingLetter) return;
    setIsSavingLetter(true);
    const complaintId = String(complaint._id || complaint.id);
    setLetterMessage({ complaintId, text: '' });
    try {
      const letter = await saveComplaintLetterPdf({
        complaint,
        user,
        categoryLabel: getCategoryMeta(complaint.category).label,
      });
      setSavedLetter(letter);
      setLetterMessage({ complaintId, text: 'PDF letter saved on this device.' });
    } catch (saveError) {
      console.error('[Complaint letter] Could not generate or save PDF:', saveError);
      setLetterMessage({ complaintId, text: 'The PDF could not be generated or saved. Please try again.' });
    } finally {
      setIsSavingLetter(false);
    }
  };

  const handleShareLetter = async () => {
    const complaintId = String(complaint?._id || complaint?.id || '');
    if (!savedLetter || savedLetter.complaintId !== complaintId) return;
    setLetterMessage({ complaintId, text: '' });
    try {
      await shareComplaintLetter(savedLetter.uri);
    } catch (shareError) {
      console.error('[Complaint letter] Could not share saved PDF:', shareError);
      setLetterMessage({
        complaintId,
        text: shareError.message || 'The PDF could not be shared.',
      });
    }
  };

  if (isLoading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.muted}>Loading complaint...</Text>
      </View>
    );
  }

  if (isError || !complaint) {
    return (
      <View style={[styles.centered, styles.errorState]}>
        <Text style={styles.title}>Complaint unavailable</Text>
        <Text style={styles.muted}>
          {error?.userMessage || error?.response?.data?.message || 'Could not load this complaint.'}
        </Text>
        <Pressable style={styles.retry} onPress={() => refetch()}>
          <Text style={styles.retryText}>Try again</Text>
        </Pressable>
      </View>
    );
  }

  const category = getCategoryMeta(complaint.category);
  const status = getStatusMeta(complaint.status);
  const priority = getPriorityMeta(complaint.priority || category.priority);
  const complaintId = String(complaint._id || complaint.id);
  const currentSavedLetter = savedLetter?.complaintId === complaintId ? savedLetter : null;
  const currentLetterMessage = letterMessage.complaintId === complaintId ? letterMessage.text : '';
  const images = Array.isArray(complaint.images) ? complaint.images : [];
  const history = Array.isArray(complaint.statusHistory) ? [...complaint.statusHistory].reverse() : [];
  const assignedContractor = complaint.assignedContractor;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + SPACING.md, paddingBottom: insets.bottom + SPACING.xl },
      ]}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.pageHeading}>
        <BrandLogo size={42} />
        <Text style={styles.pageHeadingTitle}>Complaint Details</Text>
      </View>
      {submitted ? (
        <View style={styles.successCard}>
          <Text style={styles.successTitle}>Complaint submitted successfully</Text>
          <Text style={styles.successMessage}>
            {notice || 'Your complaint has been recorded and is ready to track.'}
          </Text>
          <Text style={styles.complaintId}>Complaint ID: {complaint._id}</Text>
          <Pressable
            style={styles.dashboardButton}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={styles.dashboardButtonText}>Return to Dashboard</Text>
          </Pressable>
        </View>
      ) : notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <View style={styles.card}>
        <Text style={styles.category}>{category.label}</Text>
        <Text style={styles.title}>{complaint.title || category.label}</Text>
        <View style={styles.badgeRow}>
          <View style={[styles.statusBadge, { backgroundColor: `${status.color}18` }]}>
            <View style={[styles.statusDot, { backgroundColor: status.color }]} />
            <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
          </View>
          <View style={[styles.priorityBadge, { backgroundColor: priority.backgroundColor }]}>
            <Text style={[styles.priorityText, { color: priority.color }]}>
              Priority: {priority.label}
            </Text>
          </View>
        </View>
        <Text style={styles.sectionTitle}>Description</Text>
        <Text style={styles.body}>{complaint.description}</Text>
        {complaint.additionalInfo ? (
          <>
            <Text style={styles.sectionTitle}>Additional information</Text>
            <Text style={styles.body}>{complaint.additionalInfo}</Text>
          </>
        ) : null}
        <Text style={styles.sectionTitle}>Location</Text>
        {complaint.location?.address ? <Text style={styles.body}>{complaint.location.address}</Text> : null}
        <Text style={styles.muted}>
          {complaint.location?.latitude}, {complaint.location?.longitude}
        </Text>
        <Text style={styles.muted}>Submitted {formatComplaintDate(complaint.createdAt)}</Text>
      </View>

      {assignedContractor ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Assigned contractor</Text>
          <Text style={styles.contractorName}>
            {assignedContractor.name || 'Contractor'}
          </Text>
          {assignedContractor.email ? (
            <Text style={styles.contactDetail}>Email: {assignedContractor.email}</Text>
          ) : null}
          {assignedContractor.phone ? (
            <Text style={styles.contactDetail}>Phone: {assignedContractor.phone}</Text>
          ) : null}
          {!assignedContractor.email && !assignedContractor.phone ? (
            <Text style={styles.muted}>Contact details are unavailable.</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Formal letter PDF</Text>
        <Text style={styles.body}>
          Create a letter addressed to the Municipal Office and signed with your account name
          {user?.name ? `, ${user.name}` : ''}. The PDF is stored on this device.
        </Text>
        <Pressable
          accessibilityRole="button"
          disabled={isSavingLetter}
          style={[styles.letterButton, isSavingLetter && styles.disabledButton]}
          onPress={handleSaveLetter}
        >
          {isSavingLetter ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.letterButtonText}>
              {currentSavedLetter ? 'Generate and save a new PDF' : 'Generate and save PDF'}
            </Text>
          )}
        </Pressable>
        {currentSavedLetter ? (
          <Pressable
            accessibilityRole="button"
            style={styles.shareButton}
            onPress={handleShareLetter}
          >
            <Text style={styles.shareButtonText}>Share or export saved PDF</Text>
          </Pressable>
        ) : null}
        {currentLetterMessage ? <Text style={styles.letterMessage}>{currentLetterMessage}</Text> : null}
      </View>

      {images.length ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Photos ({images.length})</Text>
          <View style={styles.imageGrid}>
            {images.map((image, index) => {
              const uri = resolveImageUrl(image.url);
              const imageKey = image._id || `${image.url || 'missing'}-${index}`;
              return uri && !failedImages[imageKey] ? (
                <Image
                  key={imageKey}
                  source={{ uri }}
                  style={styles.image}
                  resizeMode="cover"
                  accessibilityLabel={`Complaint photo ${index + 1}`}
                  onError={() => setFailedImages((current) => ({ ...current, [imageKey]: true }))}
                />
              ) : (
                <View key={imageKey} style={styles.imageUnavailable}>
                  <Text style={styles.imageUnavailableText}>Photo unavailable</Text>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Status history</Text>
        {history.length ? history.map((entry, index) => {
          const itemStatus = getStatusMeta(entry.status);
          return (
            <View key={`${entry.status}-${entry.updatedAt}-${index}`} style={styles.historyRow}>
              <View style={[styles.historyDot, { backgroundColor: itemStatus.color }]} />
              <View style={styles.historyCopy}>
                <Text style={styles.historyStatus}>{itemStatus.label}</Text>
                {entry.note ? <Text style={styles.body}>{entry.note}</Text> : null}
                <Text style={styles.muted}>{formatComplaintDate(entry.updatedAt)}</Text>
              </View>
            </View>
          );
        }) : <Text style={styles.muted}>No status updates are available yet.</Text>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: SPACING.base, gap: SPACING.md },
  pageHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACING.sm },
  pageHeadingTitle: { color: COLORS.gray900, fontSize: 20, fontWeight: '800' },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
    backgroundColor: COLORS.background,
  },
  errorState: { gap: SPACING.sm },
  card: { padding: SPACING.base, borderRadius: RADIUS.lg, backgroundColor: COLORS.white },
  successCard: { padding: SPACING.base, borderRadius: RADIUS.lg, backgroundColor: COLORS.white },
  successTitle: { color: COLORS.gray900, fontSize: 16, fontWeight: '800' },
  successMessage: { marginTop: SPACING.xs, color: COLORS.gray600, lineHeight: 20 },
  complaintId: { marginTop: SPACING.sm, color: COLORS.gray700, fontSize: 13, fontWeight: '700' },
  dashboardButton: {
    marginTop: SPACING.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
  },
  dashboardButtonText: { color: COLORS.white, fontWeight: '700' },
  letterButton: {
    marginTop: SPACING.md,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
  },
  disabledButton: { opacity: 0.65 },
  letterButtonText: { color: COLORS.white, fontWeight: '700' },
  shareButton: {
    marginTop: SPACING.sm,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.gray100,
  },
  shareButtonText: { color: COLORS.gray900, fontWeight: '700' },
  letterMessage: { marginTop: SPACING.sm, color: COLORS.gray600, lineHeight: 20 },
  notice: {
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    color: COLORS.primary,
    backgroundColor: COLORS.white,
    lineHeight: 20,
  },
  category: { color: COLORS.primary, fontSize: 13, fontWeight: '700' },
  title: { marginTop: 4, color: COLORS.gray900, fontSize: 21, fontWeight: '800' },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: SPACING.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACING.sm },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },
  priorityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  priorityText: { fontSize: 12, fontWeight: '700' },
  sectionTitle: { marginTop: SPACING.md, marginBottom: 5, color: COLORS.gray900, fontWeight: '800' },
  body: { color: COLORS.gray700, lineHeight: 21 },
  contractorName: { color: COLORS.gray900, fontWeight: '700', fontSize: 16 },
  contactDetail: { marginTop: SPACING.xs, color: COLORS.gray700, lineHeight: 20 },
  muted: { marginTop: 6, color: COLORS.gray500, lineHeight: 19 },
  retry: { marginTop: SPACING.sm, paddingHorizontal: SPACING.md, paddingVertical: 9, borderRadius: RADIUS.md, backgroundColor: COLORS.primary },
  retryText: { color: COLORS.white, fontWeight: '700' },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING.sm, marginTop: SPACING.sm },
  image: {
    width: '48%',
    height: 180,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.gray100,
  },
  imageUnavailable: {
    width: '48%',
    height: 180,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.sm,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.gray100,
  },
  imageUnavailableText: { color: COLORS.gray500, fontSize: 12, textAlign: 'center' },
  historyRow: { flexDirection: 'row', gap: SPACING.sm, paddingTop: SPACING.md },
  historyDot: { width: 9, height: 9, borderRadius: 5, marginTop: 4 },
  historyCopy: { flex: 1 },
  historyStatus: { color: COLORS.gray900, fontWeight: '700' },
});
