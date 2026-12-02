import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { StickyFooter, TopBar } from '../components/layout';
import { Banner, Body, Button, Display, Field, MarkTile, Row } from '../components/ui';
import type { Role } from '../data/types';
import { currentPhone, DEMO_CODE, sendCode, toE164, verifyCode } from '../lib/auth';
import { enterRevivorSide } from '../lib/session';
import { useStore } from '../store';
import { errText, notify } from '../lib/notify';
import { colors, fonts, space } from '../theme';

// Supabase limits code requests to about one a minute per number; 30s keeps taps from erroring.
const RESEND_SECONDS = 30;
const RESTORE_TIMEOUT_MS = 6000;

export default function SignIn() {
  const { role = 'driver' } = useLocalSearchParams<{ role?: Role }>();
  const demo = useStore((s) => s.demoTools);
  const signIn = useStore((s) => s.signIn);
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [cooldown, setCooldown] = useState(0); // seconds until "Resend code" is allowed

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const digits = phone.replace(/\D/g, '');
  const phoneOk = digits.length === 10;
  const codeOk = code.replace(/\D/g, '').length === 6;

  const formatted = digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : phone;

  // After the phone is verified: drivers go Home; mechanics are routed from Supabase data.
  async function finish(e164: string) {
    signIn(role, e164);
    if (role === 'driver') router.replace('/driver');
    else await enterRevivorSide();
  }

  // Still signed in from last time (the session is kept on the device): skip the code.
  // On a bad connection the check can hang, so after RESTORE_TIMEOUT_MS show the phone screen instead.
  useEffect(() => {
    let settled = false;
    const giveUp = setTimeout(() => {
      settled = true;
      setRestoring(false);
    }, RESTORE_TIMEOUT_MS);
    currentPhone()
      .then(async (p) => {
        if (!settled && p) await finish(p);
      })
      .catch(() => {})
      .finally(() => {
        clearTimeout(giveUp);
        if (!settled) setRestoring(false);
        settled = true;
      });
    return () => {
      settled = true;
      clearTimeout(giveUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function next() {
    setLoading(true);
    try {
      if (step === 'phone') {
        await sendCode(toE164(digits));
        setStep('code');
        setCooldown(RESEND_SECONDS);
      } else {
        await verifyCode(toE164(digits), code.replace(/\D/g, ''));
        await finish(toE164(digits));
      }
    } catch (e) {
      notify(step === 'phone' ? 'Couldn’t send the code' : 'Couldn’t sign in', errText(e));
    } finally {
      setLoading(false);
    }
  }

  async function resend() {
    try {
      await sendCode(toE164(digits));
      setCode('');
      setCooldown(RESEND_SECONDS);
      notify('Code sent');
    } catch (e) {
      notify('Couldn’t resend the code', errText(e));
    }
  }

  if (restoring) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.brick} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TopBar back title={role === 'driver' ? 'Sign in' : 'Mechanic sign in'} />
      <View style={{ flex: 1, padding: space.lg, gap: space.xl }}>
        <MarkTile size={88} />
        {step === 'phone' ? (
          <>
            <View style={{ gap: 8 }}>
              <Display>What’s your number?</Display>
              <Body muted>We’ll text you a code.</Body>
            </View>
            <Field
              label="Mobile number"
              placeholder="(734) 555-0142"
              keyboardType="phone-pad"
              value={formatted}
              onChangeText={(t) => setPhone(t.replace(/\D/g, '').slice(0, 10))}
              autoFocus
            />
          </>
        ) : (
          <>
            <View style={{ gap: 8 }}>
              <Display>Enter the code</Display>
              <Body muted>
                Sent to <Text style={{ fontFamily: fonts.bold, color: colors.ink }}>+1 {formatted}</Text>
              </Body>
            </View>
            <Field
              label="6-digit code"
              placeholder="000000"
              keyboardType="number-pad"
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              autoFocus
              maxLength={6}
            />
            {demo ? <Banner icon="information-outline" tone="cream" text={`Demo code: ${DEMO_CODE}`} /> : null}
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable onPress={resend} disabled={cooldown > 0} hitSlop={16} accessibilityRole="button">
                <Text style={[styles.link, cooldown > 0 && { color: colors.muted }]}>
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setStep('phone');
                  setCode('');
                }}
                hitSlop={16}
                accessibilityRole="button"
              >
                <Text style={styles.link}>Change number</Text>
              </Pressable>
            </Row>
          </>
        )}
      </View>
      <StickyFooter>
        <Button
          title={step === 'phone' ? 'Send code' : 'Verify'}
          disabled={step === 'phone' ? !phoneOk : !codeOk}
          loading={loading}
          onPress={next}
        />
      </StickyFooter>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  link: { fontFamily: fonts.bold, fontSize: 14, color: colors.brick },
});
