import { Keyboard, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useRef, useState } from "react";
import type { ConversationMessage, FeedbackIssueTarget, FeedbackReport, ScoreCategory } from "@socialign/shared/types";
import { labelForFeedbackIssueTarget, tipExampleLabel, tipHeading, tipsModalTitle } from "@socialign/shared/feedback-issue-labels";
import { mapUserTurnIndices } from "@socialign/shared/transcript-turns";
import { assessPacing } from "@socialign/shared/pacing";
import { submitFeedbackIssue } from "@/auth/api";
import { BottomSheetModal, FeedbackIssueButton, PrimaryButton, ScoreBar } from "@/components/ui";

type CategoryKey = "goal" | "warmth" | "fluency" | "concision" | "fillerWords";

export function FeedbackView({
  aiRole,
  conversationId,
  feedback,
  history,
  onPracticeAgain
}: {
  aiRole: string;
  conversationId: string | null;
  feedback: FeedbackReport;
  history: ConversationMessage[];
  onPracticeAgain: () => void;
}) {
  const [modal, setModal] = useState<"tips" | "transcript" | "fillers" | "pacing" | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>("goal");
  const [issueTarget, setIssueTarget] = useState<FeedbackIssueTarget | null>(null);
  const canReportIssues = Boolean(conversationId);
  const showingIssue = Boolean(issueTarget && conversationId);
  const pacing = assessPacing(feedback.pacingWpm ?? null);
  const categories: CategoryKey[] = ["goal", "warmth", "fluency", "concision"];
  const userTurnIndices = mapUserTurnIndices(history);

  function openSheet(type: "tips" | "transcript" | "fillers" | "pacing", category?: CategoryKey) {
    if (category) {
      setActiveCategory(category);
    }
    setModal(type);
    setIsSheetOpen(true);
  }

  function closeSheet() {
    setIssueTarget(null);
    setIsSheetOpen(false);
  }

  function openIssueReport(target: FeedbackIssueTarget) {
    if (!conversationId) {
      return;
    }

    setIssueTarget(target);
    setIsSheetOpen(true);
  }

  function closeIssueReport() {
    setIssueTarget(null);
    if (!modal) {
      setIsSheetOpen(false);
    }
  }

  function handleSheetClose() {
    if (showingIssue) {
      closeIssueReport();
      return;
    }

    closeSheet();
  }

  function handleSheetDismissed() {
    setModal(null);
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="always">
      {categories.map((key) => (
        <CategoryCard
          category={feedback.categories[key]}
          canReportIssues={canReportIssues}
          categoryKey={key}
          fillers={key === "concision" ? feedback.fillerOccurrences.length : 0}
          key={key}
          label={labelForCategory(key)}
          pacingLabel={key === "fluency" ? pacing.chipLabel : undefined}
          onFillers={key === "concision" && feedback.fillerOccurrences.length ? () => openSheet("fillers") : undefined}
          onPacing={key === "fluency" ? () => openSheet("pacing") : undefined}
          onReportIssue={openIssueReport}
          onTips={() => openSheet("tips", key)}
        />
      ))}

      <View style={styles.panel}>
        <View style={styles.panelHeadingRow}>
          <Text style={styles.panelTitle}>What went well</Text>
          <FeedbackIssueButton
            disabled={!canReportIssues}
            placement="inline"
            onPress={() => openIssueReport({ type: "wentWell" })}
          />
        </View>
        {feedback.wentWell.map((item) => (
          <Text key={item} style={styles.bullet}>+ {item}</Text>
        ))}
      </View>

      <View style={styles.panel}>
        <View style={styles.panelHeadingRow}>
          <Text style={styles.panelTitle}>Could improve</Text>
          <FeedbackIssueButton
            disabled={!canReportIssues}
            placement="inline"
            onPress={() => openIssueReport({ type: "couldImprove" })}
          />
        </View>
        {feedback.couldImprove.map((item) => (
          <Text key={item} style={styles.bullet}>- {item}</Text>
        ))}
      </View>

      <View style={styles.actions}>
        <PrimaryButton variant="secondary" onPress={() => openSheet("transcript")}>Transcript</PrimaryButton>
        <PrimaryButton onPress={onPracticeAgain}>Practice again</PrimaryButton>
      </View>

      <BottomSheetModal
        panelStyle={styles.modalPanel}
        visible={isSheetOpen}
        onDismissed={handleSheetDismissed}
        onRequestClose={handleSheetClose}
      >
        {showingIssue && issueTarget && conversationId ? (
          <FeedbackIssueReportForm
            conversationId={conversationId}
            target={issueTarget}
            onClose={closeIssueReport}
          />
        ) : (
          <>
        {modal === "tips" ? (
          <>
            <Text style={styles.modalEyebrow}>{labelForCategory(activeCategory)}</Text>
            <Text style={styles.modalTitle}>{tipsModalTitle(activeCategory)}</Text>
            {feedback.categories[activeCategory].tips.map((tip, index) => (
              <View key={`${tip.suggestion}-${tip.insteadOf ?? ""}-${index}`} style={styles.tipCard}>
                {tip.insteadOf ? (
                  <View style={[styles.tipQuote, styles.tipQuoteUser]}>
                    <Text style={styles.tipQuoteLabel}>You said</Text>
                    <Text style={styles.tipQuoteText}>{tip.insteadOf}</Text>
                  </View>
                ) : null}
                <View style={styles.tipHeadingRow}>
                  <Text style={styles.tipTitle}>{tipHeading(tip, activeCategory)}</Text>
                  <FeedbackIssueButton
                    disabled={!canReportIssues}
                    placement="inline"
                    onPress={() => openIssueReport({ type: "tip", category: activeCategory, tipIndex: index })}
                  />
                </View>
                {tip.suggestion ? <Text style={styles.tipText}>{tip.suggestion}</Text> : null}
                {tip.example ? (
                  <View style={[styles.tipQuote, styles.tipQuoteBetter]}>
                    <Text style={styles.tipQuoteLabel}>{tipExampleLabel(activeCategory)}</Text>
                    <Text style={styles.tipQuoteText}>{tip.example}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        {modal === "transcript" ? (
          <>
            <View style={styles.panelHeadingRow}>
              <Text style={styles.modalTitle}>Transcript</Text>
              <FeedbackIssueButton
                disabled={!canReportIssues}
                placement="inline"
                onPress={() => openIssueReport({ type: "transcript" })}
              />
            </View>
            <ScrollView contentContainerStyle={styles.transcriptList} nestedScrollEnabled showsVerticalScrollIndicator={false}>
              {history.map((message) => (
                <TranscriptMessage
                  aiRole={aiRole}
                  canReportIssues={canReportIssues}
                  key={message.id}
                  message={message}
                  turnIndex={userTurnIndices.get(message.id) ?? null}
                  onReportIssue={openIssueReport}
                />
              ))}
            </ScrollView>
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

        <PrimaryButton style={styles.closeButton} onPress={closeSheet}>Close</PrimaryButton>
          </>
        )}
      </BottomSheetModal>
    </ScrollView>
  );
}

function TranscriptMessage({
  aiRole,
  canReportIssues,
  message,
  onReportIssue,
  turnIndex
}: {
  aiRole: string;
  canReportIssues: boolean;
  message: ConversationMessage;
  onReportIssue: (target: FeedbackIssueTarget) => void;
  turnIndex: number | null;
}) {
  const isUser = message.speaker === "user";

  return (
    <View style={[styles.transcriptMessage, isUser ? styles.transcriptMessageUser : styles.transcriptMessageAi]}>
      {isUser ? (
        <View style={styles.transcriptSpeakerRow}>
          <Text style={styles.transcriptSpeaker}>You</Text>
          {turnIndex ? (
            <FeedbackIssueButton
              disabled={!canReportIssues}
              placement="inline"
              onPress={() =>
                onReportIssue({
                  type: "transcriptTurn",
                  turnIndex,
                  messageId: message.id
                })
              }
            />
          ) : null}
        </View>
      ) : (
        <Text style={styles.transcriptSpeaker}>{aiRole}</Text>
      )}
      <Text style={styles.transcriptText}>{message.text}</Text>
    </View>
  );
}

function CategoryCard({
  label,
  category,
  categoryKey,
  canReportIssues,
  onTips,
  onPacing,
  pacingLabel,
  onFillers,
  onReportIssue,
  fillers
}: {
  label: string;
  category: ScoreCategory;
  categoryKey: CategoryKey;
  canReportIssues: boolean;
  onTips: () => void;
  onPacing?: () => void;
  pacingLabel?: string;
  onFillers?: () => void;
  onReportIssue: (target: FeedbackIssueTarget) => void;
  fillers?: number;
}) {
  const hasTips = category.tips.length > 0;
  const hasActions = hasTips || onPacing || onFillers;

  return (
    <View style={styles.card}>
      <FeedbackIssueButton
        disabled={!canReportIssues}
        placement="bottom-right"
        onPress={() => onReportIssue({ type: "category", category: categoryKey })}
      />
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

function FeedbackIssueReportForm({
  conversationId,
  target,
  onClose
}: {
  conversationId: string;
  target: FeedbackIssueTarget;
  onClose: () => void;
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const targetLabel = labelForFeedbackIssueTarget(target);

  async function handleSubmit() {
    if (submitting) {
      return;
    }

    const trimmed = comment.trim();
    if (!trimmed) {
      setError("Tell us what seems off about this feedback.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      await submitFeedbackIssue({ conversationId, target, comment: trimmed });
      setSubmitted(true);
      Keyboard.dismiss();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not send your feedback.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <>
        <Text style={styles.modalTitle}>Thanks</Text>
        <Text style={styles.tipText}>We saved your note about {targetLabel.toLowerCase()}.</Text>
        <PrimaryButton onPress={onClose}>Done</PrimaryButton>
      </>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={styles.issueFormContent}
      keyboardDismissMode="none"
      keyboardShouldPersistTaps="always"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.modalTitle}>Something look wrong?</Text>
      <Text style={styles.issueTarget}>About: {targetLabel}</Text>
      <Text style={styles.issueLabel}>What seems off about this feedback?</Text>
      <TextInput
        editable={!submitting}
        multiline
        placeholder="For example: this tip doesn't match what I said, or the score feels too harsh."
        placeholderTextColor="#7a8b82"
        style={styles.issueInput}
        textAlignVertical="top"
        value={comment}
        onChangeText={setComment}
        onFocus={() => {
          requestAnimationFrame(() => {
            scrollRef.current?.scrollToEnd({ animated: true });
          });
        }}
      />
      {error ? <Text style={styles.issueError}>{error}</Text> : null}
      <View style={styles.issueActions}>
        <PrimaryButton disabled={submitting} variant="secondary" onPress={onClose}>Cancel</PrimaryButton>
        <PrimaryButton disabled={submitting} onPress={() => void handleSubmit()}>
          {submitting ? "Sending..." : "Send feedback"}
        </PrimaryButton>
      </View>
    </ScrollView>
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
    padding: 14,
    position: "relative"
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
  panelHeadingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  panelTitle: {
    color: "#17201c",
    flex: 1,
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
  modalPanel: {
    gap: 14,
    padding: 18
  },
  modalTitle: {
    color: "#17201c",
    flex: 1,
    fontSize: 22,
    fontWeight: "900"
  },
  modalEyebrow: {
    color: "#5a7066",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  tipCard: {
    backgroundColor: "#f7faf5",
    borderColor: "#dbe1d9",
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    padding: 14
  },
  tipHeadingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  tipTitle: {
    color: "#17201c",
    flex: 1,
    fontSize: 15,
    fontWeight: "900"
  },
  tipText: {
    color: "#405149",
    fontSize: 14,
    lineHeight: 20
  },
  tipQuote: {
    backgroundColor: "#ffffff",
    borderRadius: 8,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    gap: 6,
    padding: 12
  },
  tipQuoteUser: {
    borderLeftColor: "#d4a574",
    borderLeftWidth: 3
  },
  tipQuoteBetter: {
    borderLeftColor: "#77c6a8",
    borderLeftWidth: 3
  },
  tipQuoteLabel: {
    color: "#5a7066",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  tipQuoteText: {
    color: "#17201c",
    fontSize: 14,
    fontWeight: "700",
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
  },
  transcriptList: {
    gap: 10,
    paddingBottom: 4,
    width: "100%"
  },
  transcriptMessage: {
    borderRadius: 12,
    gap: 4,
    maxWidth: "88%",
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  transcriptMessageUser: {
    alignSelf: "flex-end",
    backgroundColor: "#dfe8d0"
  },
  transcriptMessageAi: {
    alignSelf: "flex-start",
    backgroundColor: "#eef3ef"
  },
  transcriptSpeakerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  transcriptSpeaker: {
    color: "#5a7066",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  transcriptText: {
    color: "#17201c",
    fontSize: 14,
    lineHeight: 20
  },
  issueTarget: {
    color: "#5a7066",
    fontSize: 14,
    fontWeight: "700"
  },
  issueFormContent: {
    gap: 14
  },
  issueLabel: {
    color: "#17201c",
    fontSize: 14,
    fontWeight: "800"
  },
  issueInput: {
    backgroundColor: "#ffffff",
    borderColor: "#dbe1d9",
    borderRadius: 8,
    borderWidth: 1,
    color: "#17201c",
    fontSize: 14,
    lineHeight: 20,
    minHeight: 132,
    padding: 12
  },
  issueError: {
    color: "#8f2d1f",
    fontSize: 14,
    fontWeight: "700"
  },
  issueActions: {
    gap: 10
  }
});
