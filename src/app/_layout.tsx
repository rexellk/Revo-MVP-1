import {
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
  Archivo_800ExtraBold,
} from '@expo-google-fonts/archivo';
import { KronaOne_400Regular } from '@expo-google-fonts/krona-one';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '../components/layout';
import { colors, PHONE_WIDTH } from '../theme';

export default function RootLayout() {
  const [loaded] = useFonts({
    KronaOne_400Regular,
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
  });

  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.navyDeep }} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <PhoneFrame>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="index" options={{ contentStyle: { backgroundColor: colors.navyDeep } }} />
        <Stack.Screen name="listing/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="credential-upload" options={{ presentation: 'modal' }} />
        <Stack.Screen name="request/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="request/[id]" />
        <Stack.Screen name="report/[jobId]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="job/[id]" />
        <Stack.Screen name="fair" options={{ presentation: 'modal' }} />
      </Stack>
      <ToastHost />
      </PhoneFrame>
    </SafeAreaProvider>
  );
}

/** Web only: on a wide screen, keep the app phone-width in the middle of the page. Phones aren't affected. */
function PhoneFrame({ children }: { children: React.ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return (
    <View style={{ flex: 1, backgroundColor: colors.navyDeep }}>
      <View style={{ flex: 1, width: '100%', maxWidth: PHONE_WIDTH, alignSelf: 'center', overflow: 'hidden', backgroundColor: colors.bg }}>{children}</View>
    </View>
  );
}
