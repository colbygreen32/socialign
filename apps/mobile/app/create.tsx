import { useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { Redirect, router } from "expo-router";
import type { Scenario } from "@socialign/shared/types";
import { authFetch, readApiError, SCENARIO_GENERATE_TIMEOUT_MS } from "@/auth/api";
import { useAuth } from "@/auth/AuthProvider";
import { BrandHeader, DifficultyChip, PrimaryButton } from "@/components/ui";

const difficulties: Array<Scenario["difficulty"] | ""> = ["", "easy", "medium", "hard"];

export default function CreateScenarioScreen() {
  const { loading, user } = useAuth();
  const [difficulty, setDifficulty] = useState<Scenario["difficulty"] | "">("");
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  if (!loading && !user) {
    return <Redirect href="/login" />;
  }

  async function generate() {
    setGenerating(true);
    setError("");
    setScenario(null);

    try {
      const response = await authFetch("/api/scenarios/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ difficulty: difficulty || undefined }),
        timeoutMs: SCENARIO_GENERATE_TIMEOUT_MS
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      setScenario((await response.json()) as Scenario);
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : "Could not generate a scenario.");
    } finally {
      setGenerating(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.shell}>
      <BrandHeader title="Create a new scenario" subtitle="Generate a fresh practice situation with a matching portrait and voice." />
      <View style={styles.segmented}>
        {difficulties.map((value) => (
          <PrimaryButton
            key={value || "auto"}
            style={styles.segment}
            textStyle={difficulty === value ? undefined : styles.segmentText}
            variant={difficulty === value ? "primary" : "secondary"}
            onPress={() => setDifficulty(value)}
          >
            {value || "Auto"}
          </PrimaryButton>
        ))}
      </View>
      <PrimaryButton disabled={generating} onPress={generate}>{generating ? "Generating..." : "Generate scenario"}</PrimaryButton>
      <PrimaryButton variant="secondary" onPress={() => router.back()}>Back</PrimaryButton>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {scenario ? (
        <View style={styles.preview}>
          {scenario.imageUrl ? <Image source={{ uri: scenario.imageUrl }} style={styles.previewImage} /> : null}
          <View style={styles.previewBody}>
            <View style={styles.previewTop}>
              <Text style={styles.previewTitle}>{scenario.title}</Text>
              <DifficultyChip difficulty={scenario.difficulty} />
            </View>
            <Text style={styles.label}>You are</Text>
            <Text style={styles.text}>{scenario.userRole}</Text>
            <Text style={styles.label}>Talking to</Text>
            <Text style={styles.text}>{scenario.aiRole}</Text>
            <Text style={styles.label}>Scenario</Text>
            <Text style={styles.text}>{scenario.setting}</Text>
            <Text style={styles.label}>Goal</Text>
            <Text style={styles.text}>{scenario.goal}</Text>
            <PrimaryButton onPress={() => router.replace(`/scenario/${scenario.id}`)}>Practice this scenario</PrimaryButton>
            <PrimaryButton variant="secondary" onPress={generate}>Generate another</PrimaryButton>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  shell: {
    backgroundColor: "#f6faf7",
    flex: 1
  },
  content: {
    gap: 12,
    padding: 18,
    paddingBottom: 42
  },
  segmented: {
    flexDirection: "row",
    gap: 8
  },
  segment: {
    flex: 1,
    minHeight: 42,
    paddingHorizontal: 8
  },
  segmentText: {
    fontSize: 13
  },
  error: {
    backgroundColor: "#ffe0dc",
    borderRadius: 8,
    color: "#8f2d1f",
    fontWeight: "700",
    padding: 12
  },
  preview: {
    backgroundColor: "#ffffff",
    borderColor: "#dfe8e1",
    borderRadius: 8,
    borderWidth: 1,
    overflow: "hidden"
  },
  previewImage: {
    aspectRatio: 9 / 16.5,
    width: "100%"
  },
  previewBody: {
    gap: 8,
    padding: 14
  },
  previewTop: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  previewTitle: {
    color: "#17201c",
    flex: 1,
    fontSize: 22,
    fontWeight: "900",
    marginRight: 12
  },
  label: {
    color: "#567267",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 4,
    textTransform: "uppercase"
  },
  text: {
    color: "#405149",
    fontSize: 14,
    lineHeight: 20
  }
});
