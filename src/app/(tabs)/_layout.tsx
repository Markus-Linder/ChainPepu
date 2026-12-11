import { Ionicons } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router/js-tabs';

import { useStore } from '@/state/store';
import { C } from '@/theme';

const icon = (name: keyof typeof Ionicons.glyphMap) =>
  function TabIcon({ focused, size }: { focused: boolean; size: number }) {
    return <Ionicons name={name} size={size} color={focused ? C.gold : C.muted} />;
  };

export default function TabsLayout() {
  const { onboarded } = useStore();
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: C.gold,
        tabBarInactiveTintColor: C.muted,
        tabBarStyle: { backgroundColor: C.bg, borderTopColor: C.border, ...(Platform.OS === 'web' ? { height: 64, paddingBottom: 8 } : null) },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Book', tabBarIcon: icon('search') }} />
      <Tabs.Screen name="charts" options={{ title: 'Charts', tabBarIcon: icon('trending-up') }} />
      <Tabs.Screen name="drops" options={{ title: 'Drops', tabBarIcon: icon('flash') }} />
      <Tabs.Screen name="earn" options={{ title: 'Verdienen', tabBarIcon: icon('wallet') }} />
      <Tabs.Screen name="me" options={{ title: 'Ich', tabBarIcon: icon('person-circle') }} />
    </Tabs>
  );
}
