import "react-native-gesture-handler";
import "react-native-get-random-values";
import "@aws-amplify/react-native";
import { requireOptionalNativeModule } from "expo";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider } from "@/auth/AuthProvider";

if (__DEV__) {
  requireOptionalNativeModule("DevMenuPreferences")?.setPreferencesAsync({
    showFloatingActionButton: false,
  });
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }} />
    </AuthProvider>
  );
}
