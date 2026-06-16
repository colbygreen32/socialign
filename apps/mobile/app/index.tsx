import { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Redirect, router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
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
      <SafeAreaView edges={["top"]} style={styles.loadingShell}>
        <ActivityIndicator color="#17201c" size="large" />
        <Text style={styles.loadingText}>Loading your account</Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return (
    <SafeAreaView edges={["top"]} style={styles.shell}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} />}
        style={styles.scroll}
      >
      <BrandHeader
        title="Choose a practice scenario"
        action={<PrimaryButton variant="ghost" onPress={signOutUser}>Sign out</PrimaryButton>}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.grid}>
        {scenarios.map((scenario) => (
          <Pressable key={scenario.id} style={styles.card} onPress={() => router.push(`/scenario/${scenario.id}`)}>
            <View style={styles.cardTopRow}>
              <View style={styles.artWrap}>
                {scenario.imageUrl ? (
                  <Image contentFit="cover" contentPosition="top" source={{ uri: scenario.imageUrl }} style={styles.image} />
                ) : (
                  <View style={styles.imagePlaceholder} />
                )}
                <View style={styles.scoreWrap}>
                  <ScorePill score={scenario.bestScore} />
                </View>
              </View>
              <View style={styles.titleBlock}>
                <Text style={styles.cardTitle}>{scenario.title}</Text>
                <View style={styles.chipWrap}>
                  <DifficultyChip difficulty={scenario.difficulty} />
                </View>
              </View>
            </View>
            <View style={styles.cardCopy}>
              <Text style={styles.metaLabel}>Scenario</Text>
              <Text style={styles.metaText}>{scenario.setting}</Text>
              <Text style={styles.metaLabel}>Goal</Text>
              <Text style={styles.metaText}>{scenario.goal}</Text>
            </View>
          </Pressable>
        ))}
      </View>
      </ScrollView>
    </SafeAreaView>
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
  scroll: {
    flex: 1
  },
  content: {
    padding: 18,
    paddingBottom: 42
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
    gap: 12,
    overflow: "hidden",
    padding: 14
  },
  cardTopRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    width: "100%"
  },
  artWrap: {
    flexShrink: 0,
    position: "relative",
    width: 96
  },
  scoreWrap: {
    bottom: -4,
    left: -4,
    position: "absolute"
  },
  image: {
    backgroundColor: "#dce5df",
    borderRadius: 8,
    height: 128,
    width: 96
  },
  imagePlaceholder: {
    backgroundColor: "#dce5df",
    borderRadius: 8,
    height: 128,
    width: 96
  },
  titleBlock: {
    alignItems: "flex-start",
    flex: 1,
    flexShrink: 1,
    gap: 8,
    minWidth: 0
  },
  cardCopy: {
    gap: 8
  },
  chipWrap: {
    alignSelf: "flex-start"
  },
  cardTitle: {
    alignSelf: "stretch",
    color: "#17201c",
    flexShrink: 1,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 22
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
