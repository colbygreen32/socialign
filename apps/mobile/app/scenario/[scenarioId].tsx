import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ImageBackground, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  AudioModule,
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer
} from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import type {
  Conversation,
  ConversationMessage,
  FeedbackReport,
  OpeningResponse,
  Scenario,
  ScenarioDetailResponse,
  TurnResponse,
  WordTiming
} from "@socialign/shared/types";
import { authFetch, readApiError } from "@/auth/api";
import { useAuth } from "@/auth/AuthProvider";
import { DifficultyChip, PrimaryButton } from "@/components/ui";
import { FeedbackView } from "@/components/FeedbackView";

type SessionState = "idle" | "starting" | "recording" | "submitting" | "ai-speaking" | "scoring" | "complete" | "error";

const MAX_USER_TURNS = 3;
const emptyHistory: ConversationMessage[] = [];

export default function ScenarioScreen() {
  const { loading, user } = useAuth();
  const { scenarioId } = useLocalSearchParams<{ scenarioId: string }>();
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [bestConversation, setBestConversation] = useState<Conversation | null>(null);
  const [history, setHistory] = useState<ConversationMessage[]>(emptyHistory);
  const [feedback, setFeedback] = useState<FeedbackReport | null>(null);
  const [sessionState, setSessionState] = useState<SessionState>("idle");
  const [completedUserTurns, setCompletedUserTurns] = useState(0);
  const [revealedWordCounts, setRevealedWordCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [scenarioLoading, setScenarioLoading] = useState(true);
  const historyRef = useRef<ConversationMessage[]>(emptyHistory);
  const conversationIdRef = useRef<string | null>(null);
  const recordingRef = useRef<InstanceType<typeof AudioModule.AudioRecorder> | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const recordingStartedAtRef = useRef(0);
  const revealTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const selectedFeedback = feedback ?? bestConversation?.feedback ?? null;
  const selectedHistory = feedback ? history : bestConversation?.transcript ?? history;

  const loadScenario = useCallback(async () => {
    if (!scenarioId || !user) {
      return;
    }

    setScenarioLoading(true);
    setError("");
    try {
      const response = await authFetch(`/api/scenarios/${scenarioId}`);
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      const data = (await response.json()) as ScenarioDetailResponse;
      setScenario(data.scenario);
      setBestConversation(data.bestConversation);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load this scenario.");
      setSessionState("error");
    } finally {
      setScenarioLoading(false);
    }
  }, [scenarioId, user]);

  useEffect(() => {
    void loadScenario();
  }, [loadScenario]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    if (sessionState !== "recording") {
      return;
    }
    const intervalId = setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1000);
    return () => clearInterval(intervalId);
  }, [sessionState]);

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) {
        clearInterval(revealTimerRef.current);
      }
      void recordingRef.current?.stop();
      playerRef.current?.remove();
    };
  }, []);

  if (!loading && !user) {
    return <Redirect href="/login" />;
  }

  function setConversationHistory(nextHistory: ConversationMessage[]) {
    historyRef.current = nextHistory;
    setHistory(nextHistory);
  }

  function appendConversationMessages(...messages: ConversationMessage[]) {
    const nextHistory = [...historyRef.current, ...messages];
    setConversationHistory(nextHistory);
    return nextHistory;
  }

  function createAiMessage(text: string, wordTimings: WordTiming[] = []): ConversationMessage {
    const id = crypto.randomUUID();
    if (wordTimings.length) {
      setRevealedWordCounts((current) => ({ ...current, [id]: 0 }));
    }
    return { id, speaker: "ai", text, wordTimings };
  }

  function resetSession() {
    void recordingRef.current?.stop();
    recordingRef.current = null;
    playerRef.current?.remove();
    playerRef.current = null;
    conversationIdRef.current = null;
    setConversationHistory([]);
    setCompletedUserTurns(0);
    setRevealedWordCounts({});
    setFeedback(null);
    setElapsedSeconds(0);
    setError("");
    setSessionState("idle");
  }

  async function startSession() {
    if (!scenario) {
      return;
    }

    resetSession();
    setSessionState("starting");

    try {
      const response = await authFetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: scenario.id })
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }
      const opening = (await response.json()) as OpeningResponse;
      conversationIdRef.current = opening.conversationId;
      const openingMessage = createAiMessage(opening.aiText, opening.wordTimings);
      setConversationHistory([openingMessage]);
      await playAiAudio(opening.audioBase64, opening.audioMimeType, openingMessage);
      await startRecording();
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : "Could not start the AI conversation.");
      setSessionState("error");
    }
  }

  async function startRecording() {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) {
      setError("Microphone access is needed to practice this scenario.");
      setSessionState("error");
      return;
    }

    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true
    });

    const recording = new AudioModule.AudioRecorder(RecordingPresets.HIGH_QUALITY);
    await recording.prepareToRecordAsync();
    recording.record();
    recordingRef.current = recording;
    recordingStartedAtRef.current = Date.now();
    setElapsedSeconds(0);
    setSessionState("recording");
  }

  async function endTurn() {
    const recording = recordingRef.current;
    if (!recording || sessionState !== "recording") {
      return;
    }

    setSessionState("submitting");
    try {
      await recording.stop();
      const uri = recording.uri;
      recordingRef.current = null;
      if (!uri) {
        throw new Error("Could not save your recording.");
      }
      await submitTurn(uri, Math.max(1, Date.now() - recordingStartedAtRef.current));
    } catch (recordingError) {
      setError(recordingError instanceof Error ? recordingError.message : "Could not finish the recording.");
      setSessionState("error");
    }
  }

  async function submitTurn(uri: string, speechActiveMs: number) {
    if (!scenario) {
      return;
    }

    const formData = new FormData();
    formData.append("scenarioId", scenario.id);
    formData.append("history", JSON.stringify(historyRef.current));
    formData.append("speechActiveMs", String(speechActiveMs));
    if (conversationIdRef.current) {
      formData.append("conversationId", conversationIdRef.current);
    }
    formData.append("audio", {
      uri,
      name: "turn.m4a",
      type: "audio/m4a"
    } as unknown as Blob);

    try {
      const response = await authFetch("/api/turn", {
        method: "POST",
        body: formData
      });
      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const turn = (await response.json()) as TurnResponse;
      setCompletedUserTurns(turn.turnIndex);
      const aiMessage = createAiMessage(turn.aiText, turn.wordTimings);
      const updatedHistory = appendConversationMessages(
        {
          id: crypto.randomUUID(),
          speaker: "user",
          text: turn.transcript,
          speechActiveMs
        },
        aiMessage
      );

      await playAiAudio(turn.audioBase64, turn.audioMimeType, aiMessage);

      if (turn.isComplete || turn.turnIndex >= MAX_USER_TURNS) {
        await requestFeedback(updatedHistory);
      } else {
        await startRecording();
      }
    } catch (turnError) {
      setError(turnError instanceof Error ? turnError.message : "Could not complete that turn.");
      setSessionState("error");
    }
  }

  async function playAiAudio(audioBase64: string, mimeType: string, message: ConversationMessage) {
    setSessionState("ai-speaking");
    const extension = mimeType.includes("mpeg") || mimeType.includes("mp3") ? "mp3" : "m4a";
    const path = `${FileSystem.cacheDirectory ?? ""}socialign-${message.id}.${extension}`;
    await FileSystem.writeAsStringAsync(path, audioBase64, { encoding: FileSystem.EncodingType.Base64 });

    playerRef.current?.remove();
    const player = createAudioPlayer({ uri: path }, { updateInterval: 80 });
    playerRef.current = player;

    if (message.wordTimings?.length) {
      setRevealedWordCounts((current) => ({ ...current, [message.id]: 0 }));
      revealTimerRef.current = setInterval(() => {
        setRevealedWordCounts((current) => ({
          ...current,
          [message.id]: countRevealedWords(message.wordTimings ?? [], player.currentTime)
        }));
      }, 80);
    }

    await new Promise<void>((resolve, reject) => {
      const subscription = player.addListener("playbackStatusUpdate", (status) => {
        if (!status.isLoaded) {
          return;
        }

        if (status.didJustFinish) {
          subscription.remove();
          if (revealTimerRef.current) {
            clearInterval(revealTimerRef.current);
            revealTimerRef.current = null;
          }
          setRevealedWordCounts((current) => ({ ...current, [message.id]: message.wordTimings?.length ?? 0 }));
          player.remove();
          if (playerRef.current === player) {
            playerRef.current = null;
          }
          resolve();
        }
      });

      try {
        player.play();
      } catch (playError) {
        subscription.remove();
        reject(playError instanceof Error ? playError : new Error("The AI response audio could not be played."));
      }
    });
  }

  async function requestFeedback(finalHistory: ConversationMessage[]) {
    if (!scenario) {
      return;
    }

    setSessionState("scoring");
    const response = await authFetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: scenario.id,
        history: JSON.stringify(finalHistory),
        conversationId: conversationIdRef.current ?? undefined
      })
    });
    if (!response.ok) {
      throw new Error(await readApiError(response));
    }

    setFeedback((await response.json()) as FeedbackReport);
    setSessionState("complete");
    await loadScenario();
  }

  if (scenarioLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color="#17201c" />
        <Text style={styles.loadingText}>Loading scenario</Text>
      </View>
    );
  }

  if (!scenario) {
    return (
      <View style={styles.loading}>
        <Text style={styles.loadingText}>{error || "Scenario not found."}</Text>
        <PrimaryButton onPress={() => router.replace("/")}>Back to scenarios</PrimaryButton>
      </View>
    );
  }

  if (selectedFeedback) {
    return (
      <View style={styles.resultsShell}>
        <View style={styles.resultsHeader}>
          <PrimaryButton variant="ghost" onPress={() => router.replace("/")}>Socialign</PrimaryButton>
          <Text style={styles.resultsTitle}>Communication Feedback</Text>
        </View>
        <FeedbackView
          aiRole={scenario.aiRole}
          feedback={selectedFeedback}
          history={selectedHistory}
          onPickScenario={() => router.replace("/")}
          onPracticeAgain={feedback ? resetSession : startSession}
        />
      </View>
    );
  }

  return (
    <ImageBackground resizeMode="cover" source={scenario.imageUrl ? { uri: scenario.imageUrl } : undefined} style={styles.background}>
      <View style={styles.scrim} />
      <View style={styles.topBar}>
        <PrimaryButton variant="ghost" textStyle={styles.topButtonText} onPress={() => router.replace("/")}>Socialign</PrimaryButton>
        <DifficultyChip difficulty={scenario.difficulty} />
      </View>

      <View style={styles.scenarioCopy}>
        <Text style={styles.scenarioTitle}>{scenario.title}</Text>
        <Text style={styles.scenarioMeta}>{scenario.setting}</Text>
        <Text style={styles.scenarioGoal}>{scenario.goal}</Text>
      </View>

      <View style={styles.chatOverlay}>
        <View style={styles.chatHeader}>
          <Text style={styles.chatTitle}>{scenario.aiRole}</Text>
          <Text style={styles.turnPill}>{Math.min(completedUserTurns, MAX_USER_TURNS)} / {MAX_USER_TURNS}</Text>
        </View>

        <ScrollView contentContainerStyle={styles.messages}>
          {history.length === 0 && sessionState === "idle" ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Ready when you are</Text>
              <PrimaryButton onPress={startSession}>Start session</PrimaryButton>
            </View>
          ) : null}

          {history.map((message) => (
            <View key={message.id} style={[styles.message, message.speaker === "user" ? styles.userMessage : styles.aiMessage]}>
              <Text style={styles.speaker}>{message.speaker === "user" ? "You" : scenario.aiRole}</Text>
              {message.speaker === "ai" && message.wordTimings?.length ? (
                <TimedText message={message} revealedCount={revealedWordCounts[message.id]} />
              ) : (
                <Text style={styles.messageText}>{message.text}</Text>
              )}
            </View>
          ))}

          {sessionState === "starting" || sessionState === "ai-speaking" || sessionState === "submitting" || sessionState === "scoring" ? (
            <View style={styles.statusRow}>
              <ActivityIndicator color="#17201c" />
              <Text style={styles.statusText}>{statusLabel(sessionState)}</Text>
            </View>
          ) : null}

          {sessionState === "recording" ? (
            <View style={[styles.message, styles.userMessage]}>
              <Text style={styles.speaker}>You</Text>
              <Text style={styles.messageText}>Recording · {formatTime(elapsedSeconds)}</Text>
              <PrimaryButton variant="secondary" onPress={endTurn}>End turn</PrimaryButton>
            </View>
          ) : null}

          {sessionState === "error" ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error || "Something went wrong."}</Text>
              <PrimaryButton onPress={history.length ? startSession : startSession}>Try again</PrimaryButton>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </ImageBackground>
  );
}

function TimedText({ message, revealedCount }: { message: ConversationMessage; revealedCount?: number }) {
  const words = message.wordTimings ?? [];
  const visibleCount = revealedCount ?? words.length;
  return (
    <Text style={styles.messageText}>
      {words.map((word, index) => (
        <Text key={`${word.word}-${index}`} style={index < visibleCount ? styles.visibleWord : styles.hiddenWord}>
          {word.word}
          {index < words.length - 1 ? " " : ""}
        </Text>
      ))}
    </Text>
  );
}

function countRevealedWords(wordTimings: WordTiming[], currentTime: number) {
  const activeIndex = wordTimings.findIndex((word) => currentTime < word.start);
  return activeIndex === -1 ? wordTimings.length : activeIndex;
}

function statusLabel(state: SessionState) {
  if (state === "starting") {
    return "Starting session";
  }
  if (state === "ai-speaking") {
    return "AI speaking";
  }
  if (state === "submitting") {
    return "Processing your turn";
  }
  if (state === "scoring") {
    return "Analyzing your conversation";
  }
  return "";
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return `${minutes}:${String(remaining).padStart(2, "0")}`;
}

const styles = StyleSheet.create({
  background: {
    backgroundColor: "#17201c",
    flex: 1
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.24)"
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 54
  },
  topButtonText: {
    color: "#ffffff"
  },
  scenarioCopy: {
    gap: 8,
    paddingHorizontal: 18,
    paddingTop: 34
  },
  scenarioTitle: {
    color: "#ffffff",
    fontSize: 32,
    fontWeight: "900",
    lineHeight: 36,
    textShadowColor: "rgba(0,0,0,0.4)",
    textShadowRadius: 10
  },
  scenarioMeta: {
    color: "#edf5ef",
    fontSize: 15,
    lineHeight: 21
  },
  scenarioGoal: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 20
  },
  chatOverlay: {
    backgroundColor: "rgba(246,250,247,0.94)",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    bottom: 0,
    height: "52%",
    left: 0,
    overflow: "hidden",
    position: "absolute",
    right: 0
  },
  chatHeader: {
    alignItems: "center",
    borderBottomColor: "rgba(23,32,28,0.12)",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingVertical: 14
  },
  chatTitle: {
    color: "#17201c",
    fontSize: 18,
    fontWeight: "900"
  },
  turnPill: {
    backgroundColor: "#17201c",
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  messages: {
    gap: 10,
    padding: 14,
    paddingBottom: 32
  },
  emptyState: {
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    minHeight: 180
  },
  emptyTitle: {
    color: "#17201c",
    fontSize: 22,
    fontWeight: "900"
  },
  message: {
    borderRadius: 8,
    gap: 6,
    maxWidth: "88%",
    padding: 12
  },
  aiMessage: {
    alignSelf: "flex-start",
    backgroundColor: "#ffffff"
  },
  userMessage: {
    alignSelf: "flex-end",
    backgroundColor: "#dfeee3"
  },
  speaker: {
    color: "#567267",
    fontSize: 12,
    fontWeight: "900"
  },
  messageText: {
    color: "#17201c",
    fontSize: 15,
    lineHeight: 21
  },
  visibleWord: {
    opacity: 1
  },
  hiddenWord: {
    opacity: 0.2
  },
  statusRow: {
    alignItems: "center",
    alignSelf: "center",
    flexDirection: "row",
    gap: 8,
    padding: 10
  },
  statusText: {
    color: "#405149",
    fontSize: 14,
    fontWeight: "700"
  },
  errorBox: {
    backgroundColor: "#ffe0dc",
    borderRadius: 8,
    gap: 10,
    padding: 12
  },
  errorText: {
    color: "#8f2d1f",
    fontWeight: "700"
  },
  loading: {
    alignItems: "center",
    backgroundColor: "#f6faf7",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24
  },
  loadingText: {
    color: "#17201c",
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center"
  },
  resultsShell: {
    backgroundColor: "#f6faf7",
    flex: 1
  },
  resultsHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 54
  },
  resultsTitle: {
    color: "#17201c",
    flex: 1,
    fontSize: 22,
    fontWeight: "900"
  }
});
