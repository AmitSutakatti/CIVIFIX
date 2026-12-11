import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import Toast from 'react-native-toast-message';
import BrandLogo from '../../components/branding/BrandLogo';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { authService } from '../../services/authService';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState('request');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const requestCode = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await authService.requestPasswordReset(normalizedEmail);
      if (!result.success) {
        setError(result.message);
        return;
      }
      setEmail(normalizedEmail);
      setStep('confirm');
    } catch (requestError) {
      setError(requestError?.userMessage || 'Could not request a reset code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the six-digit code from your email.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await authService.confirmPasswordReset(email, code, password);
      if (!result.success) {
        setError(result.message);
        return;
      }
      Toast.show({ type: 'success', text1: 'Password updated', text2: 'Sign in with your new password.' });
      router.replace('/(auth)/login');
    } catch (requestError) {
      setError(requestError?.userMessage || 'Could not reset your password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <BrandLogo size={76} />
          <Text style={styles.title}>Reset Password</Text>
          <Text style={styles.subtitle}>
            {step === 'request'
              ? 'We’ll email you a one-time reset code.'
              : 'Enter the code and choose a new password.'}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Email Address</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={COLORS.gray400}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={step === 'request' && !loading}
          />

          {step === 'confirm' ? (
            <>
              <Text style={styles.label}>Six-digit code</Text>
              <TextInput
                style={styles.input}
                value={code}
                onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter code"
                placeholderTextColor={COLORS.gray400}
                keyboardType="number-pad"
                maxLength={6}
              />
              <Text style={styles.label}>New Password</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="At least 8 characters"
                placeholderTextColor={COLORS.gray400}
                secureTextEntry
                autoCapitalize="none"
              />
              <Text style={styles.label}>Confirm Password</Text>
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Re-enter new password"
                placeholderTextColor={COLORS.gray400}
                secureTextEntry
                autoCapitalize="none"
              />
              <Text style={styles.helper}>
                If an account exists for this email, a code should arrive shortly. It expires in 10 minutes.
              </Text>
            </>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.button, loading && styles.disabled]}
            onPress={step === 'request' ? requestCode : resetPassword}
            disabled={loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.buttonText}>
                {step === 'request' ? 'Send Reset Code' : 'Update Password'}
              </Text>
            )}
          </TouchableOpacity>

          {step === 'confirm' ? (
            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={requestCode}
              disabled={loading}
            >
              <Text style={styles.link}>Send another code</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.footer}>
            <Text style={styles.footerText}>Remembered it? </Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity>
                <Text style={styles.link}>Sign In</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.primary },
  container: { flexGrow: 1, justifyContent: 'center', padding: SPACING.lg },
  header: { alignItems: 'center', marginBottom: SPACING.xl },
  title: { marginTop: SPACING.sm, fontSize: 26, fontWeight: '800', color: COLORS.white },
  subtitle: { marginTop: 4, color: 'rgba(255,255,255,0.75)', textAlign: 'center' },
  card: {
    padding: SPACING.xl,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.white,
  },
  label: { marginTop: SPACING.md, marginBottom: 6, fontSize: 13, fontWeight: '600', color: COLORS.gray700 },
  input: {
    height: 50,
    paddingHorizontal: SPACING.md,
    borderWidth: 1.5,
    borderColor: COLORS.gray200,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.gray50,
    color: COLORS.gray900,
    fontSize: 15,
  },
  helper: { marginTop: SPACING.md, color: COLORS.gray600, lineHeight: 20 },
  error: { marginTop: SPACING.md, color: COLORS.error, fontSize: 13 },
  button: {
    height: 52,
    marginTop: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
  },
  disabled: { opacity: 0.65 },
  buttonText: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  secondaryButton: { alignSelf: 'center', marginTop: SPACING.md, padding: 8 },
  footer: { flexDirection: 'row', justifyContent: 'center', marginTop: SPACING.lg },
  footerText: { color: COLORS.gray500, fontSize: 14 },
  link: { color: COLORS.primary, fontWeight: '700', fontSize: 14 },
});
