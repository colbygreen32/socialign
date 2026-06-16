import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { configureAmplify } from "@/auth/amplify";
import { getAuthSession } from "@/auth/api";
import { useAuth } from "@/auth/AuthProvider";

export default function AuthCallbackScreen() {
  const { refreshUser } = useAuth();
  const [error, setError] = useState("");

  useEffect(() => {
    configureAmplify();
    getAuthSession()
      .then(async (session) => {
        if (!session.tokens?.idToken) {
          throw new Error("No session was created.");
        }

        await refreshUser();
        router.replace("/");
      })
      .catch(() => {
        setError("Sign in could not be completed. Try again.");
      });
  }, [refreshUser]);

  if (error) {
    return (
      <SafeAreaView edges={["top"]} style={styles.shell}>
        <Text style={styles.error}>{error}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} style={styles.shell}>
      <ActivityIndicator color="#17201c" />
      <Text style={styles.text}>Finishing sign in</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  shell: {
    alignItems: "center",
    backgroundColor: "#f6faf7",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24
  },
  text: {
    color: "#17201c",
    fontSize: 16,
    fontWeight: "800"
  },
  error: {
    color: "#8f2d1f",
    fontSize: 15,
    fontWeight: "700",
    textAlign: "center"
  }
});
