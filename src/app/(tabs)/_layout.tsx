import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';

import AppTabs from '@/components/app-tabs';

export const unstable_settings = {
  initialRouteName: 'home',
};

function renderTabBar(props: BottomTabBarProps) {
  return <AppTabs {...props} />;
}

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
      }}
      tabBar={renderTabBar}>
      <Tabs.Screen name="home" options={{ title: 'Ana Sayfa' }} />
      <Tabs.Screen name="borrow-requests" options={{ title: 'Ödünç' }} />
      <Tabs.Screen name="messages" options={{ title: 'Mesajlar' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profil' }} />
    </Tabs>
  );
}
