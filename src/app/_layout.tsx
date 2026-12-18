import { Geist_300Light } from '@expo-google-fonts/geist/300Light';
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular';
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium';
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold';
import { GeistMono_400Regular } from '@expo-google-fonts/geist-mono/400Regular';
import { InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif/400Regular_Italic';
import { useFonts } from 'expo-font';
import { router, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KeyboardRoot } from '../components/KAV';
import { IncomingCalls } from '../components/call/IncomingCalls';
import { Confetti } from '../components/Confetti';
import { ConsentGate } from '../components/ConsentGate';
import { Sidebar } from '../components/NavBar';
import { PlatformBanner } from '../components/PlatformBanner';
import { RunnerHost } from '../components/RunnerHost';
import { Toast } from '../components/Toast';
import { UpdateBanner } from '../components/UpdateBanner';
import { useWide } from '../components/ui';
import { StoreProvider, useStore } from '../data/store';
import { setActivePath, setPushReady, takePendingHref, usePushNotifications } from '../lib/push';
import { useAutoUpdate } from '../lib/autoUpdate';
import { loadHapticLevel } from '../theme/haptics';
import { c, scheme } from '../theme/tokens';
import '../lib/livekitSetup';
import { ADMIN_SITE } from '../lib/site';
import { TwoFactorPrompt } from '../components/TwoFactor';
import { NewPasswordSheet } from '../components/ForgotPassword';
import { installWebWheel } from '../lib/webWheel';

// Computers: the mouse wheel also scrolls sideways rows (Pods For you, Explore carousels, stories, chips).
installWebWheel();

const APP_SCREENS = [
  '(tabs)',
  'inbox',
  'chat/[id]',
  'post/[id]',
  'thread/[id]',
  'thread/new',
  'game/[type]',
  'skill-check',
  'playground', // Career Playground (roles, roadmap, skill tree)
  'mentors', // ranking + 1:1 booking + rating classes
  'mentor-sessions',
  'hackathons',
  'tag/[tag]',
  'code/index',
  'code/[sheet]',
  'code/problem/[id]',
  'code/playground',
  'learning/[id]',
  'pods',
  'study-buddy',
  'two-factor',
  'profile/[id]',
  'edit-profile',
  'follows/[id]',
  'members/[id]',
  'book/[id]',
  'booking/[id]',
  'mentor-settings',
  'mentor-apply',
  'squad/[id]',
  'squad/new',
  'project/[id]',
  'project/new',
  'groups',
  'wins',
  'notifications',
  'settings',
  'search',
  'compose',
  'admin',
  // Pre-registered for the parallel work packages (each package creates its own files):
  'badges', // rewards
  'leaderboard', // rewards
  'customize', // rewards: banners, frames, covers
  'ambassadors', // rewards
  'opportunities/[id]', // opportunities
  'opportunities/new', // opportunities
  'appeals', // moderation
  'mod/thread/[id]', // moderation
  'explore/people', // explore
  'explore/trending', // explore
  'career', // career
  'career/resume', // career
  'career/applications', // career
  'career/interviews', // career
  'career/vault', // career
  'career/referrals', // career
  'call/[id]', // in-app voice / video calls
  'internships', // discovery
  'featured', // discovery
];

const PUBLIC_PATHS = ['/welcome', '/privacy', '/terms', '/guidelines', '/auth-callback'];
/** Pages the admin website may show besides /admin (posting a listing uses the shared form). */
const ADMIN_SITE_PAGES = ['/opportunities/new'];

function Gate() {
  const { state, mode } = useStore();
  const wide = useWide();
  usePushNotifications(mode === 'cloud' ? state?.meId : null);
  const here = usePathname();
  useEffect(() => {
    setActivePath(here);
    return () => setActivePath('');
  }, [here]);
  const onboardedNow = (mode === 'demo' || mode === 'cloud') && Boolean(state?.onboarded);
  const status = mode === 'loading' || mode === 'mfa' ? 'loading' : mode === 'signedOut' ? 'out' : onboardedNow ? 'in' : 'onboarding';
  // When the auth status changes, the guards hide the current screen and expo-router falls back to *some* allowed
  // screen (sometimes /terms). Navigate explicitly instead. A visitor who opened /privacy or /terms directly stays there.
  const prevStatus = useRef('loading');
  const bootPath = useRef(typeof window !== 'undefined' && window.location ? window.location.pathname : '/');
  useEffect(() => {
    const prev = prevStatus.current;
    if (status === prev) return;
    prevStatus.current = status;
    if (status === 'loading') return;
    const target = status === 'out' ? '/welcome' : status === 'onboarding' ? '/onboarding' : ADMIN_SITE ? '/admin' : '/';
    const openedLegalPage = prev === 'loading' && PUBLIC_PATHS.includes(bootPath.current) && bootPath.current !== '/welcome';
    const deepLinkIntoApp = prev === 'loading' && status === 'in' && !PUBLIC_PATHS.includes(bootPath.current) && bootPath.current !== '/onboarding';
    if (status !== 'in') setPushReady(false);
    if (openedLegalPage || deepLinkIntoApp) {
      if (status === 'in') {
        const tapped = takePendingHref();
        if (tapped) setTimeout(() => router.push(tapped as never), 0);
      }
      return;
    }
    router.replace(target);
    // A notification tapped while the app was starting: open it on top of Home (so Back returns to Home).
    if (status === 'in') {
      const tapped = takePendingHref();
      if (tapped) setTimeout(() => router.push(tapped as never), 50);
    }
  }, [status]);
  // The admin website is only the console: any member-app page (feed, profiles, chats...) bounces back to /admin.
  const pathname = usePathname();
  useEffect(() => {
    if (!ADMIN_SITE || status !== 'in') return;
    if (pathname === '/admin' || ADMIN_SITE_PAGES.includes(pathname) || PUBLIC_PATHS.includes(pathname)) return;
    router.replace('/admin');
  }, [pathname, status]);
  if (mode === 'mfa') return <TwoFactorPrompt />;
  if (mode === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={c.sub} />
      </View>
    );
  }
  const signedIn = mode === 'demo' || mode === 'cloud';
  const onboarded = signedIn && Boolean(state?.onboarded);
  const stack = (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: c.bg },
        animation: wide ? 'fade' : 'slide_from_right',
        // Screens underneath (the tabs while a chat is open) stop redrawing until you come back to them.
        freezeOnBlur: true,
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !onboarded}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={onboarded}>
        {APP_SCREENS.map((name) => (
          <Stack.Screen
            key={name}
            name={name}
            options={
              name === 'call/[id]'
                ? { presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }
                : name === 'compose' && !wide
                  ? { presentation: 'modal', animation: 'slide_from_bottom' }
                  : undefined
            }
          />
        ))}
      </Stack.Protected>
      {/* Public pages come AFTER the guarded groups: signed-out visitors land on the first screen they may see (welcome). */}
      <Stack.Screen name="auth-callback" />
      <Stack.Screen name="privacy" />
      <Stack.Screen name="terms" />
      <Stack.Screen name="guidelines" />
    </Stack>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {mode === 'cloud' && !ADMIN_SITE ? <PlatformBanner /> : null}
      {/* Desktop: persistent left sidebar beside every signed-in page (Web.dc.html). */}
      {wide && onboarded && !ADMIN_SITE ? (
        <View style={{ flex: 1, flexDirection: 'row' }}>
          <Sidebar />
          <View style={{ flex: 1, minWidth: 0 }}>{stack}</View>
        </View>
      ) : (
        stack
      )}
      {state ? <Confetti trigger={state.celebrate} /> : null}
      {mode === 'cloud' && onboarded && !ADMIN_SITE ? <IncomingCalls /> : null}
      {Platform.OS !== 'web' ? <RunnerHost /> : null}
      {Platform.OS !== 'web' ? <UpdateBanner /> : null}
      {ADMIN_SITE ? null : <ConsentGate />}
      <NewPasswordSheet />
      <Toast />
    </View>
  );
}

loadHapticLevel();

export default function RootLayout() {
  useAutoUpdate();
  const [loaded, failed] = useFonts({
    Geist_300Light,
    Geist_400Regular,
    Geist_500Medium,
    Geist_600SemiBold,
    GeistMono_400Regular,
    InstrumentSerif_400Regular_Italic,
  });
  return (
    <SafeAreaProvider>
      <KeyboardRoot>
      <StoreProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        {loaded || failed ? <Gate /> : <View style={{ flex: 1, backgroundColor: c.bg }} />}
      </StoreProvider>
      </KeyboardRoot>
    </SafeAreaProvider>
  );
}
