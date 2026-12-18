import { Tabs } from 'expo-router';
import React from 'react';
import { NavBar } from '../../components/NavBar';
import { useWide } from '../../components/ui';
import { c } from '../../theme/tokens';

// Phone tabs: Home, Explore, (Create), Clips, Mentors, Learn, Play. Build is reachable from the desktop sidebar and Profile.
const TABS = ['index', 'threads', 'clips', 'mentors', 'learn', 'play', 'build'];

export default function TabsLayout() {
  const wide = useWide();
  return (
    <Tabs
      tabBar={(props) => <NavBar {...(props as unknown as Parameters<typeof NavBar>[0])} wide={wide} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, animation: 'fade', freezeOnBlur: true }}
    >
      {TABS.map((name) => (
        <Tabs.Screen key={name} name={name} />
      ))}
    </Tabs>
  );
}
