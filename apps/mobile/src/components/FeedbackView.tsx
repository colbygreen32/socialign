import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import type { ConversationMessage, FeedbackReport, ScoreCategory } from "@socialign/shared/types";
import { assessPacing } from "@socialign/shared/pacing";
import { PrimaryButton, ScoreBar } from "@/components/ui";

type CategoryKey = "goal" | "warmth" | "fluency" | "concision" | "fillerWords";

export function FeedbackView({
  aiRole,
  feedback,
  history,
  onPracticeAgain,
  onPickScenario
}: {
  aiRole: string;
  feedback: FeedbackReport;
  history: ConversationMessage[];
  onPracticeAgain: () => void;
  onPickScenario: () => void;
}) {
  const [modal, setModal] = useState<"tips" | "transcript" | "fillers" | "pacing" | null>(null);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("goal");
  const pacing = assessPacing(feedback.pacingWpm ?? null);
  const categories: CategoryKey[] = ["goal", "warmth", "fluency", "concision"];

  function openTips(category: CategoryKey) {
    setActiveCategory(category);
    setModal("tips");
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {categories.map((key) => (
        <CategoryCard
          category={feedback.categories[key]}
          fillers={key === "concision" ? feedback.fillerOccurrences.length : 0}
          key={key}
          label={labelForCategory(key)}
          pacingLabel={key === "fluency" ? pacing.chipLabel : undefined}
          onFillers={key === "concision" && feedback.fillerOccurrences.length ? () => setModal("fillers") : undefined}
          onPacing={key === "fluency" ? () => setModal("pacing") : undefined}
          onTips={() => openTips(key)}
        />
      ))}

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>What went well</Text>
        {feedback.wentWell.map((item) => (
          <Text key={item} style={styles.bullet}>+ {item}</Text>
        ))}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Could improve</Text>
        {feedback.couldImprove.map((item) => (
          <Text key={item} style={styles.bullet}>- {item}</Text>
        ))}
      </View>

      <View style={styles.actions}>
        <PrimaryButton variant="secondary" onPress={() => setModal("transcript")}>Transcript</PrimaryButton>
        <PrimaryButton variant="secondary" onPress={onPickScenario}>Pick scenario</PrimaryButton>
        <PrimaryButton onPress={onPracticeAgain}>Practice again</PrimaryButton>
      </View>

      <Modal animationType="slide" transparent visible={modal !== null} onRequestClose={() => setModal(null)}>
        <Pressable style={styles.modalBackdrop} onPress={() => setModal(null)}>
          <Pressable style={styles.modalPanel}>
            {modal === "tips" ? (
              <>
                <Text style={styles.modalTitle}>{labelForCategory(activeCategory)} tips</Text>
                {feedback.categories[activeCategory].tips.map((tip) => (
                  <View key={`${tip.title}-${tip.example}`} style={styles.tipBlock}>
                    <Text style={styles.tipTitle}>{tip.title ?? "Try this"}</Text>
                    <Text style={styles.tipText}>{tip.suggestion}</Text>
                    <Text style={styles.tipExample}>{tip.example}</Text>
                  </View>
                ))}
              </>
            ) : null}

            {modal === "transcript" ? (
              <>
                <Text style={styles.modalTitle}>Transcript</Text>
                {history.map((message) => (
                  <View key={message.id} style={styles.tipBlock}>
                    <Text style={styles.tipTitle}>{message.speaker === "user" ? "You" : aiRole}</Text>
                    <Text style={styles.tipText}>{message.text}</Text>
                  </View>
                ))}
              </>
            ) : null}

            {modal === "fillers" ? (
              <>
                <Text style={styles.modalTitle}>Filler words</Text>
                {feedback.fillerOccurrences.map((item, index) => (
                  <Text key={`${item.filler}-${index}`} style={styles.tipText}>
                    {item.before}<Text style={styles.filler}>{item.filler}</Text>{item.after}
                  </Text>
                ))}
              </>
            ) : null}

            {modal === "pacing" ? (
              <>
                <Text style={styles.modalTitle}>Pacing</Text>
                <Text style={styles.tipText}>{pacing.detail}</Text>
                {feedback.pacingWpm ? <Text style={styles.tipExample}>{Math.round(feedback.pacingWpm)} words per minute</Text> : null}
              </>
            ) : null}

            <PrimaryButton style={styles.closeButton} onPress={() => setModal(null)}>Close</PrimaryButton>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

function CategoryCard({
  label,
  category,
  onTips,
  onPacing,
  pacingLabel,
  onFillers,
  fillers
}: {
  label: string;
  category: ScoreCategory;
  onTips: () => void;
  onPacing?: () => void;
  pacingLabel?: string;
  onFillers?: () => void;
  fillers?: number;
}) {
  const hasTips = category.tips.length > 0;
  const hasActions = hasTips || onPacing || onFillers;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>{label}</Text>
        <Text style={styles.cardScore}>{category.score.toFixed(1)}</Text>
      </View>
      <ScoreBar score={category.score} />
      <Text style={styles.note}>{category.note}</Text>
      {hasActions ? (
        <View style={styles.cardActions}>
          {hasTips ? (
            <PrimaryButton variant="secondary" onPress={onTips}>Tips · {category.tips.length}</PrimaryButton>
          ) : null}
          {onPacing && pacingLabel ? (
            <PrimaryButton variant="secondary" onPress={onPacing}>{pacingLabel}</PrimaryButton>
          ) : null}
          {onFillers && fillers ? (
            <PrimaryButton variant="secondary" onPress={onFillers}>Fillers · {fillers}</PrimaryButton>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function labelForCategory(category: CategoryKey) {
  return category === "fillerWords" ? "Filler words" : category.charAt(0).toUpperCase() + category.slice(1);
}

const styles = StyleSheet.create({
  content: {
    gap: 12,
    padding: 18,
    paddingBottom: 42,
    paddingTop: 0
  },
  card: {
    backgroundColor: "#ffffff",
    borderColor: "#dfe8e1",
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 14
  },
  cardHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  cardTitle: {
    color: "#17201c",
    fontSize: 16,
    fontWeight: "900"
  },
  cardScore: {
    color: "#17201c",
    fontSize: 18,
    fontWeight: "900"
  },
  note: {
    color: "#4c5f56",
    fontSize: 14,
    lineHeight: 20
  },
  cardActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  panel: {
    backgroundColor: "#f6faf7",
    borderRadius: 8,
    gap: 8,
    padding: 14
  },
  panelTitle: {
    color: "#17201c",
    fontSize: 15,
    fontWeight: "900"
  },
  bullet: {
    color: "#405149",
    fontSize: 14,
    lineHeight: 20
  },
  actions: {
    gap: 10
  },
  modalBackdrop: {
    backgroundColor: "rgba(0,0,0,0.38)",
    flex: 1,
    justifyContent: "flex-end"
  },
  modalPanel: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    gap: 14,
    maxHeight: "78%",
    padding: 18
  },
  modalTitle: {
    color: "#17201c",
    fontSize: 22,
    fontWeight: "900"
  },
  tipBlock: {
    gap: 6
  },
  tipTitle: {
    color: "#17201c",
    fontSize: 15,
    fontWeight: "900"
  },
  tipText: {
    color: "#405149",
    fontSize: 14,
    lineHeight: 20
  },
  tipExample: {
    backgroundColor: "#eef3ef",
    borderRadius: 8,
    color: "#17201c",
    fontSize: 14,
    lineHeight: 20,
    padding: 10
  },
  filler: {
    color: "#8f2d1f",
    fontWeight: "900"
  },
  closeButton: {
    marginTop: 6
  }
});
