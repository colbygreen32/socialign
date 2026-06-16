import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Dimensions,
  ImageBackground,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle
} from "react-native";
import {
  AudioModule,
  createAudioPlayer,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type RecordingOptions
} from "expo-audio";
import * as FileSystem from "expo-file-system/legacy";
import { Fredoka_400Regular, Fredoka_600SemiBold, useFonts } from "@expo-google-fonts/fredoka";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import type {
  Conversation,
  ConversationMessage,
  FeedbackReport,
  OpeningResponse,
  Scenario,
  ScenarioDetailResponse,
  WordTiming
} from "@socialign/shared/types";
import { MIN_RECORDING_MS, NO_SPEECH_TIMEOUT_MS, shouldEndTurnOnSilence } from "@socialign/shared/recording-end";
import { authFetch, readApiError, uploadTurnRecording } from "@/auth/api";
import { useAuth } from "@/auth/AuthProvider";
import { DifficultyChip, CircleBackButton, PrimaryButton, ScoreRing } from "@/components/ui";
import { FeedbackView } from "@/components/FeedbackView";
import {
  RecordingWaveform,
  advanceWaveformWithMetering,
  createIdleWaveformLevels
} from "@/components/RecordingWaveform";

type SessionState = "idle" | "starting" | "recording" | "submitting" | "ai-speaking" | "scoring" | "complete" | "error";

const MAX_USER_TURNS = 3;
const emptyHistory: ConversationMessage[] = [];

function createNativeRecordingOptions(options: RecordingOptions) {
  const common = {
    extension: options.extension,
    sampleRate: options.sampleRate,
    numberOfChannels: options.numberOfChannels,
    bitRate: options.bitRate,
    isMeteringEnabled: options.isMeteringEnabled ?? false
  };

  if (Platform.OS === "ios") {
    return { ...common, ...options.ios };
  }
  if (Platform.OS === "android") {
    return { ...common, ...options.android };
  }
  return { ...common, ...options.web };
}

const turnRecordingOptions = createNativeRecordingOptions({
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  numberOfChannels: 1
});
// Room noise often sits around -50 dB; only treat louder levels as speech so silence can accumulate.
const SPEECH_METERING_THRESHOLD_DB = -38;
const METERING_POLL_MS = 50;

const windowHeight = Dimensions.get("window").height;
const CHAT_ZONE_HEIGHT_RATIO = 0.75;
const CHAT_FADE_HEIGHT = 96;

type MessageLayout = { y: number; height: number };

function fadeOpacityForLayout(layout: MessageLayout | undefined, scrollY: number, fadeHeight: number) {
  if (!layout) {
    return 1;
  }

  const topInViewport = layout.y - scrollY;
  if (topInViewport >= fadeHeight) {
    return 1;
  }
  if (topInViewport + layout.height <= 0) {
    return 0;
  }

  return Math.max(0, Math.min(1, topInViewport / fadeHeight));
}

function ChatBubble({
  messageId,
  scrollY,
  layoutsRef,
  fadeHeight,
  style,
  children,
  onLayoutChange
}: {
  messageId: string;
  scrollY: number;
  layoutsRef: React.MutableRefObject<Record<string, MessageLayout>>;
  fadeHeight: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  onLayoutChange?: () => void;
}) {
  const [layout, setLayout] = useState<MessageLayout | null>(null);
  const resolvedLayout = layout ?? layoutsRef.current[messageId];
  const opacity = fadeOpacityForLayout(resolvedLayout, scrollY, fadeHeight);

  return (
    <View
      onLayout={(event) => {
        const { y, height } = event.nativeEvent.layout;
        const nextLayout = { y, height };
        layoutsRef.current[messageId] = nextLayout;
        setLayout((current) =>
          current?.y === nextLayout.y && current.height === nextLayout.height ? current : nextLayout
        );
        onLayoutChange?.();
      }}
      style={[style, { opacity }]}
    >
      {children}
    </View>
  );
}

export default function ScenarioScreen() {
  useFonts({
    Fredoka_400Regular,
    Fredoka_600SemiBold
  });

  const { loading, user } = useAuth();
  const insets = useSafeAreaInsets();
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
  const [sessionStarted, setSessionStarted] = useState(false);
  const [hidePreviousResults, setHidePreviousResults] = useState(false);
  const [waveformLevels, setWaveformLevels] = useState(createIdleWaveformLevels);
  const historyRef = useRef<ConversationMessage[]>(emptyHistory);
  const conversationIdRef = useRef<string | null>(null);
  const recordingRef = useRef<InstanceType<typeof AudioModule.AudioRecorder> | null>(null);
  const playerRef = useRef<AudioPlayer | null>(null);
  const recordingStartedAtRef = useRef(0);
  const revealTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const meteringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoEndingTurnRef = useRef(false);
  const hasDetectedSpeechRef = useRef(false);
  const firstSpeechAtRef = useRef<number | null>(null);
  const lastSpeechAtRef = useRef(0);
  const speechTimingRef = useRef<number | null>(null);
  const chatScrollRef = useRef<ScrollView>(null);
  const chatViewportHeightRef = useRef(0);
  const chatContentHeightRef = useRef(0);
  const messageLayoutsRef = useRef<Record<string, MessageLayout>>({});
  const [chatScrollY, setChatScrollY] = useState(0);
  const chatZoneHeight = windowHeight * CHAT_ZONE_HEIGHT_RATIO;

  const scrollChatToBottom = useCallback((animated = false) => {
    requestAnimationFrame(() => {
      const viewportHeight = chatViewportHeightRef.current;
      const contentHeight = chatContentHeightRef.current;

      if (viewportHeight > 0 && contentHeight > viewportHeight) {
        chatScrollRef.current?.scrollTo({ y: contentHeight - viewportHeight, animated });
        return;
      }

      chatScrollRef.current?.scrollToEnd({ animated });
    });
  }, []);

  const selectedFeedback = feedback ?? bestConversation?.feedback ?? null;
  const selectedHistory = feedback ? history : bestConversation?.transcript ?? history;
  const showingPreviousResults =
    !hidePreviousResults && sessionState === "idle" && !feedback && Boolean(bestConversation?.feedback);
  const showingResults = Boolean(feedback) || showingPreviousResults;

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
    setSessionStarted(false);
    setHidePreviousResults(false);
  }, [scenarioId]);

  useEffect(() => {
    if (!sessionStarted) {
      return;
    }

    scrollChatToBottom(false);
  }, [sessionStarted, history, sessionState, revealedWordCounts, scrollChatToBottom]);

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
      if (meteringIntervalRef.current) {
        clearInterval(meteringIntervalRef.current);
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

  function stopMeteringMonitor() {
    if (meteringIntervalRef.current) {
      clearInterval(meteringIntervalRef.current);
      meteringIntervalRef.current = null;
    }
  }

  function captureSpeechTiming() {
    if (!hasDetectedSpeechRef.current || firstSpeechAtRef.current === null) {
      speechTimingRef.current = null;
      return;
    }

    speechTimingRef.current = Math.max(1, lastSpeechAtRef.current - firstSpeechAtRef.current);
  }

  function pushWaveformSample(metering: number) {
    setWaveformLevels((current) => advanceWaveformWithMetering(current, metering, Date.now()));
  }

  function resetWaveformLevels() {
    setWaveformLevels(createIdleWaveformLevels());
  }

  function handleRecorderMetering(metering: number) {
    if (autoEndingTurnRef.current || !recordingRef.current) {
      return;
    }

    const now = Date.now();
    const hasMinimumRecordingTimePassed = now - recordingStartedAtRef.current > MIN_RECORDING_MS;

    if (metering > SPEECH_METERING_THRESHOLD_DB) {
      hasDetectedSpeechRef.current = true;
      if (firstSpeechAtRef.current === null) {
        firstSpeechAtRef.current = now;
      }
      lastSpeechAtRef.current = now;
    }

    pushWaveformSample(metering);

    if (metering > SPEECH_METERING_THRESHOLD_DB) {
      return;
    }

    const silenceDuration = now - lastSpeechAtRef.current;
    const noSpeechDuration = now - recordingStartedAtRef.current;

    if (
      hasDetectedSpeechRef.current &&
      hasMinimumRecordingTimePassed &&
      shouldEndTurnOnSilence(silenceDuration, {})
    ) {
      void endTurn();
      return;
    }

    if (!hasDetectedSpeechRef.current && noSpeechDuration > NO_SPEECH_TIMEOUT_MS) {
      void endTurn();
    }
  }

  function startMeteringMonitor() {
    stopMeteringMonitor();
    meteringIntervalRef.current = setInterval(() => {
      const recording = recordingRef.current;
      if (!recording || autoEndingTurnRef.current) {
        return;
      }

      const status = recording.getStatus();
      if (!status.isRecording || typeof status.metering !== "number") {
        return;
      }

      handleRecorderMetering(status.metering);
    }, METERING_POLL_MS);
  }

  function resetSession() {
    stopMeteringMonitor();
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
    autoEndingTurnRef.current = false;
    hasDetectedSpeechRef.current = false;
    firstSpeechAtRef.current = null;
    speechTimingRef.current = null;
    resetWaveformLevels();
    messageLayoutsRef.current = {};
    setChatScrollY(0);
    setSessionStarted(false);
    setSessionState("idle");
  }

  function prepareForPractice() {
    resetSession();
    setHidePreviousResults(true);
  }

  function handleBack() {
    router.replace("/");
  }

  function handleIntroStart() {
    setSessionStarted(true);
    void beginLiveSession();
  }

  async function beginLiveSession() {
    if (!scenario) {
      return;
    }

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

    const recording = new AudioModule.AudioRecorder(turnRecordingOptions);
    await recording.prepareToRecordAsync();
    recording.record();
    recordingRef.current = recording;
    autoEndingTurnRef.current = false;
    hasDetectedSpeechRef.current = false;
    firstSpeechAtRef.current = null;
    speechTimingRef.current = null;
    const now = Date.now();
    recordingStartedAtRef.current = now;
    lastSpeechAtRef.current = now;
    resetWaveformLevels();
    setElapsedSeconds(0);
    setSessionState("recording");
    startMeteringMonitor();
  }

  async function endTurn() {
    const recording = recordingRef.current;
    if (!recording || autoEndingTurnRef.current || !recording.getStatus().isRecording) {
      return;
    }

    autoEndingTurnRef.current = true;
    stopMeteringMonitor();
    captureSpeechTiming();
    setSessionState("submitting");
    try {
      await recording.stop();
      const uri = recording.uri;
      recordingRef.current = null;
      if (!uri) {
        throw new Error("Could not save your recording.");
      }
      const speechActiveMs =
        speechTimingRef.current ?? Math.max(1, Date.now() - recordingStartedAtRef.current);
      await submitTurn(uri, speechActiveMs);
    } catch (recordingError) {
      autoEndingTurnRef.current = false;
      setError(recordingError instanceof Error ? recordingError.message : "Could not finish the recording.");
      setSessionState("error");
    }
  }

  async function submitTurn(uri: string, speechActiveMs: number) {
    if (!scenario) {
      return;
    }

    const fileUri = uri.startsWith("file://") ? uri : `file://${uri}`;
    const fileInfo = await FileSystem.getInfoAsync(fileUri);
    if (!fileInfo.exists || !("size" in fileInfo) || fileInfo.size < 512) {
      throw new Error("Could not save your recording. Try speaking a little longer before ending the turn.");
    }

    try {
      const turn = await uploadTurnRecording(fileUri, {
        scenarioId: scenario.id,
        history: JSON.stringify(historyRef.current),
        speechActiveMs: String(speechActiveMs),
        ...(conversationIdRef.current ? { conversationId: conversationIdRef.current } : {})
      });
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
      <SafeAreaView edges={["top"]} style={styles.loading}>
        <ActivityIndicator color="#17201c" />
        <Text style={styles.loadingText}>Loading scenario</Text>
      </SafeAreaView>
    );
  }

  if (!scenario) {
    return (
      <SafeAreaView edges={["top"]} style={styles.loading}>
        <Text style={styles.loadingText}>{error || "Scenario not found."}</Text>
        <PrimaryButton onPress={() => router.replace("/")}>Back to scenarios</PrimaryButton>
      </SafeAreaView>
    );
  }

  if (showingResults && selectedFeedback) {
    return (
      <SafeAreaView edges={["top"]} style={styles.resultsShell}>
        <View style={styles.resultsHeader}>
          <CircleBackButton onPress={handleBack} />
          <ScoreRing score={selectedFeedback.overallScore} />
        </View>
        <FeedbackView
          aiRole={scenario.aiRole}
          conversationId={conversationIdRef.current ?? bestConversation?.id ?? null}
          feedback={selectedFeedback}
          history={selectedHistory}
          onPracticeAgain={prepareForPractice}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.screen}>
      <ImageBackground
        resizeMode="cover"
        source={scenario.imageUrl ? { uri: scenario.imageUrl } : undefined}
        style={[styles.fullBleedBackground, { height: windowHeight }]}
      />
      <View pointerEvents="none" style={[styles.scrim, { height: windowHeight }]} />

      <View style={styles.foreground}>
        <View style={[styles.scenarioHeader, { paddingTop: insets.top + 8 }]}>
          <View style={styles.topBar}>
            <CircleBackButton onPress={handleBack} tone="overlay" />
            {sessionStarted ? (
              <Text style={styles.turnPill}>
                {Math.min(completedUserTurns, MAX_USER_TURNS)} / {MAX_USER_TURNS}
              </Text>
            ) : (
              <DifficultyChip difficulty={scenario.difficulty} />
            )}
          </View>
          <Text style={styles.scenarioTitle}>{scenario.title}</Text>
        </View>

        {!sessionStarted ? (
          <View style={[styles.introCopy, { paddingBottom: insets.bottom + 24 }]}>
            <View style={styles.introCard}>
              <Text style={styles.introMetaLabel}>Scenario</Text>
              <Text style={styles.introMetaText}>{scenario.setting}</Text>
              <Text style={styles.introMetaLabel}>Goal</Text>
              <Text style={styles.introMetaText}>{scenario.goal}</Text>
              <PrimaryButton style={styles.introStartButton} onPress={handleIntroStart}>Start</PrimaryButton>
            </View>
          </View>
        ) : (
          <View style={[styles.chatZone, { height: chatZoneHeight, bottom: -insets.bottom, paddingBottom: insets.bottom }]}>
            <ScrollView
              ref={chatScrollRef}
              contentContainerStyle={styles.messages}
              scrollEventThrottle={16}
              showsVerticalScrollIndicator={false}
              onContentSizeChange={(_width, height) => {
                chatContentHeightRef.current = height;
                if (sessionStarted) {
                  scrollChatToBottom(false);
                }
              }}
              onLayout={(event) => {
                chatViewportHeightRef.current = event.nativeEvent.layout.height;
              }}
              onScroll={(event) => setChatScrollY(event.nativeEvent.contentOffset.y)}
            >
              {history.map((message) => {
                const revealedCount = revealedWordCounts[message.id];
                const awaitingFirstWord =
                  message.speaker === "ai" && message.wordTimings?.length && revealedCount === 0;

                if (awaitingFirstWord) {
                  return null;
                }

                return (
                <ChatBubble
                  key={message.id}
                  fadeHeight={CHAT_FADE_HEIGHT}
                  layoutsRef={messageLayoutsRef}
                  messageId={message.id}
                  onLayoutChange={scrollChatToBottom}
                  scrollY={chatScrollY}
                  style={[styles.message, message.speaker === "user" ? styles.userMessage : styles.aiMessage]}
                >
                  {message.speaker === "ai" && message.wordTimings?.length ? (
                    <TimedText message={message} revealedCount={revealedCount} />
                  ) : (
                    <Text style={styles.messageText}>{message.text}</Text>
                  )}
                </ChatBubble>
                );
              })}

              {sessionState === "starting" || sessionState === "scoring" ? (
                <ChatBubble
                  fadeHeight={CHAT_FADE_HEIGHT}
                  layoutsRef={messageLayoutsRef}
                  messageId="status-indicator"
                  onLayoutChange={scrollChatToBottom}
                  scrollY={chatScrollY}
                  style={styles.statusRow}
                >
                  <ActivityIndicator color="#17201c" />
                  <Text style={styles.statusText}>{statusLabel(sessionState)}</Text>
                </ChatBubble>
              ) : null}

              {sessionState === "recording" || sessionState === "submitting" ? (
                <ChatBubble
                  fadeHeight={CHAT_FADE_HEIGHT}
                  layoutsRef={messageLayoutsRef}
                  messageId="active-user-turn"
                  onLayoutChange={scrollChatToBottom}
                  scrollY={chatScrollY}
                  style={[styles.message, styles.userMessage, styles.recordingUserMessage]}
                >
                  {sessionState === "recording" ? (
                    <View style={styles.recordingBubbleContent}>
                      <RecordingWaveform levels={waveformLevels} />
                      <Text style={styles.recordingTime}>{formatTime(elapsedSeconds)}</Text>
                    </View>
                  ) : (
                    <View style={styles.submittingBubble}>
                      <ActivityIndicator color="#17201c" />
                    </View>
                  )}
                </ChatBubble>
              ) : null}

              {sessionState === "error" ? (
                <ChatBubble
                  fadeHeight={CHAT_FADE_HEIGHT}
                  layoutsRef={messageLayoutsRef}
                  messageId="session-error"
                  onLayoutChange={scrollChatToBottom}
                  scrollY={chatScrollY}
                  style={styles.errorBox}
                >
                  <Text style={styles.errorText}>{error || "Something went wrong."}</Text>
                  <PrimaryButton onPress={() => void beginLiveSession()}>Try again</PrimaryButton>
                </ChatBubble>
              ) : null}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  );
}

function TimedText({ message, revealedCount }: { message: ConversationMessage; revealedCount?: number }) {
  const words = message.wordTimings ?? [];
  const visibleCount = revealedCount ?? words.length;
  const visibleWords = words.slice(0, visibleCount);

  if (!visibleWords.length) {
    return null;
  }

  return (
    <Text accessibilityLabel={message.text} style={styles.messageText}>
      {visibleWords.map((word, index) => (
        <Text key={`${word.word}-${index}`}>
          {word.word}
          {index < visibleWords.length - 1 ? " " : ""}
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
  screen: {
    backgroundColor: "#17201c",
    flex: 1
  },
  fullBleedBackground: {
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  scrim: {
    backgroundColor: "rgba(0,0,0,0.24)",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  foreground: {
    flex: 1
  },
  scenarioHeader: {
    gap: 8,
    paddingHorizontal: 16
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  scenarioTitle: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900",
    lineHeight: 32
  },
  introCopy: {
    flex: 1,
    justifyContent: "flex-end",
    paddingHorizontal: 18
  },
  introCard: {
    backgroundColor: "rgba(246,250,247,0.92)",
    borderRadius: 16,
    gap: 8,
    padding: 18
  },
  introMetaLabel: {
    color: "#567267",
    fontSize: 12,
    fontWeight: "900",
    marginTop: 8,
    textTransform: "uppercase"
  },
  introMetaText: {
    color: "#405149",
    fontSize: 15,
    lineHeight: 21
  },
  introStartButton: {
    marginTop: 16
  },
  chatZone: {
    bottom: 0,
    left: 0,
    overflow: "hidden",
    position: "absolute",
    right: 0
  },
  turnPill: {
    backgroundColor: "rgba(23,32,28,0.72)",
    borderRadius: 999,
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  messages: {
    flexGrow: 1,
    gap: 10,
    justifyContent: "flex-end",
    paddingBottom: 32,
    paddingHorizontal: 14,
    paddingTop: CHAT_FADE_HEIGHT
  },
  recordingBubbleContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minWidth: 240,
    width: "100%"
  },
  recordingTime: {
    color: "#17201c",
    flexShrink: 0,
    fontFamily: "Fredoka_600SemiBold",
    fontSize: 14,
    minWidth: 42
  },
  submittingBubble: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 68,
    paddingVertical: 8
  },
  message: {
    borderRadius: 18,
    gap: 8,
    maxWidth: "78%",
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  aiMessage: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.94)"
  },
  userMessage: {
    alignSelf: "flex-end",
    backgroundColor: "rgba(223,238,227,0.94)"
  },
  recordingUserMessage: {
    minWidth: "62%"
  },
  messageText: {
    color: "#17201c",
    fontFamily: "Fredoka_400Regular",
    fontSize: 16,
    letterSpacing: 0.15,
    lineHeight: 23
  },
  statusRow: {
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.88)",
    borderRadius: 18,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  statusText: {
    color: "#405149",
    fontFamily: "Fredoka_600SemiBold",
    fontSize: 14
  },
  errorBox: {
    alignSelf: "center",
    backgroundColor: "rgba(255,224,220,0.94)",
    borderRadius: 18,
    gap: 10,
    maxWidth: "88%",
    padding: 14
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
    justifyContent: "space-between",
    paddingBottom: 18,
    paddingHorizontal: 16,
    paddingTop: 0
  }
});
