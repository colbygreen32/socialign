import { useCallback, useState } from "react";
import { ActivityIndicator, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import type { Scenario } from "@socialign/shared/types";
import { authFetch, readApiError } from "@/auth/api";
import { useAuth } from "@/auth/AuthProvider";
import { BrandHeader, DifficultyChip, PrimaryButton, ScorePill } from "@/components/ui";

export default function HomeScreen() {
  const { loading, signOutUser, user } = useAuth();
  const [scenarios, setScenarios] = useState<Scenario[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      const response = await authFetch("/api/scenarios");
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      setScenarios((await response.json()) as Scenario[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load practice scenarios.");
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (user) {
        void load();
      }
    }, [load, user])
  );

  if (loading) {
    return (
      <View style={styles.loadingShell}>
        <ActivityIndicator color="#17201c" size="large" />
        <Text style={styles.loadingText}>Loading your account</Text>
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
      style={styles.shell}
    >
      <BrandHeader
        title="Choose a practice scenario"
        subtitle={user ? `Hi, ${user.firstName}` : undefined}
        action={<PrimaryButton variant="ghost" onPress={signOutUser}>Sign out</PrimaryButton>}
      />

      <PrimaryButton style={styles.createButton} onPress={() => router.push("/create")}>Create scenario</PrimaryButton>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.grid}>
        {scenarios.map((scenario) => (
          <Pressable key={scenario.id} style={styles.card} onPress={() => router.push(`/scenario/${scenario.id}`)}>
            {scenario.imageUrl ? <Image source={{ uri: scenario.imageUrl }} style={styles.image} /> : <View style={styles.imagePlaceholder} />}
            <View style={styles.cardBody}>
              <View style={styles.cardTop}>
                <Text style={styles.cardTitle}>{scenario.title}</Text>
                <ScorePill score={scenario.bestScore} />
              </View>
              <DifficultyChip difficulty={scenario.difficulty} />
              <Text style={styles.metaLabel}>Scenario</Text>
              <Text style={styles.metaText}>{scenario.setting}</Text>
              <Text style={styles.metaLabel}>Goal</Text>
              <Text style={styles.metaText}>{scenario.goal}</Text>
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loadingShell: {
    alignItems: "center",
    backgroundColor: "#f6faf7",
    flex: 1,
    gap: 12,
    justifyContent: "center"
  },
  loadingText: {
    color: "#17201c",
    fontSize: 16,
    fontWeight: "800"
  },
  shell: {
    backgroundColor: "#f6faf7",
    flex: 1
  },
  content: {
    padding: 18,
    paddingBottom: 42
  },
  createButton: {
    marginBottom: 16
  },
  error: {
    backgroundColor: "#ffe0dc",
    borderRadius: 8,
    color: "#8f2d1f",
    fontWeight: "700",
    marginBottom: 16,
    padding: 12
  },
  grid: {
    gap: 14
  },
  card: {
    backgroundColor: "#ffffff",
    borderColor: "#dfe8e1",
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden"
  },
  image: {
    aspectRatio: 9 / 16.5,
    backgroundColor: "#dce5df",
    width: "100%"
  },
  imagePlaceholder: {
    aspectRatio: 9 / 16.5,
    backgroundColor: "#dce5df",
    width: "100%"
  },
  cardBody: {
    gap: 8,
    padding: 14
  },
  cardTop: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  cardTitle: {
    color: "#17201c",
    flex: 1,
    fontSize: 20,
    fontWeight: "900",
    lineHeight: 24
  },
  metaLabel: {
    color: "#567267",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 4,
    textTransform: "uppercase"
  },
  metaText: {
    color: "#405149",
    fontSize: 14,
    lineHeight: 20
  }
});
