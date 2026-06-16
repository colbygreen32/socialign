import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type {
  Conversation,
  ConversationMessage,
  FeedbackIssueTarget,
  FeedbackReport,
  FillerOccurrence,
  OpeningResponse,
  Scenario,
  ScenarioDetailResponse,
  TurnResponse,
  WordTiming
} from "@socialign/shared/types";
import { assessPacing } from "@socialign/shared/pacing";
import { tipExampleLabel, tipHeading, tipsModalTitle } from "@socialign/shared/feedback-issue-labels";
import { mapUserTurnIndices } from "@socialign/shared/transcript-turns";
import { MIN_RECORDING_MS, NO_SPEECH_TIMEOUT_MS, shouldEndTurnOnSilence } from "@socialign/shared/recording-end";
import { scoreTier } from "@socialign/shared/score";
import { authFetch } from "./auth/api";
import { createLiveSpeechHint } from "./live-speech-hint";
import { DifficultyChip, ScenarioArt } from "./scenario-ui";
import { FeedbackIssueReportModal, FeedbackIssueTrigger } from "./FeedbackIssueControls";

type FeedbackCategoryKey = keyof FeedbackReport["categories"];

type SessionState = "idle" | "starting" | "recording" | "submitting" | "ai-speaking" | "scoring" | "complete" | "error";

const emptyHistory: ConversationMessage[] = [];
const MAX_USER_TURNS = 3;
const SPEECH_THRESHOLD = 0.035;

export default function App() {
  const { scenarioId = "" } = useParams();
  const navigate = useNavigate();
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [bestConversation, setBestConversation] = useState<Conversation | null>(null);
  const [scenarioLoading, setScenarioLoading] = useState(true);
  const [history, setHistory] = useState<ConversationMessage[]>(emptyHistory);
  const [sessionState, setSessionState] = useState<SessionState>("idle");
  const [feedback, setFeedback] = useState<FeedbackReport | null>(null);
  const [error, setError] = useState<string>("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [completedUserTurns, setCompletedUserTurns] = useState(0);
  const [revealedWordCounts, setRevealedWordCounts] = useState<Record<string, number>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const historyRef = useRef<ConversationMessage[]>(emptyHistory);
  const transcriptWindowRef = useRef<HTMLDivElement | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const autoEndingTurnRef = useRef(false);
  const hasDetectedSpeechRef = useRef(false);
  const firstSpeechAtRef = useRef<number | null>(null);
  const lastSpeechAtRef = useRef(0);
  const speechTimingRef = useRef<number | null>(null);
  const recordingStartedAtRef = useRef(0);
  const conversationIdRef = useRef<string | null>(null);
  const liveSpeechHintRef = useRef(createLiveSpeechHint());

  const selectedScenario = scenario;
  const showingPreviousResults = sessionState === "idle" && !feedback && Boolean(bestConversation?.feedback);
  const showingResults = Boolean(feedback) || showingPreviousResults;
  const previousFeedback = bestConversation?.feedback ?? null;
  const previousHistory = bestConversation?.transcript ?? emptyHistory;
  const hideConversationHeader = !feedback;

  useEffect(() => {
    if (!scenarioId) {
      setScenario(null);
      setScenarioLoading(false);
      return;
    }

    setScenarioLoading(true);
    setError("");

    authFetch(`/api/scenarios/${scenarioId}`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(response.status === 404 ? "Scenario not found." : await readApiError(response));
        }

        return response.json() as Promise<ScenarioDetailResponse>;
      })
      .then((data) => {
        setScenario(data.scenario);
        setBestConversation(data.bestConversation);
        setScenarioLoading(false);
      })
      .catch((loadError) => {
        setScenario(null);
        setScenarioLoading(false);
        setError(loadError instanceof Error ? loadError.message : "Could not load this scenario.");
        setSessionState("error");
      });
  }, [scenarioId]);

  useEffect(() => {
    resetSession();
  }, [scenarioId]);

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    if (sessionState !== "recording") {
      return;
    }

    const intervalId = window.setInterval(() => setElapsedSeconds((seconds) => seconds + 1), 1000);
    return () => window.clearInterval(intervalId);
  }, [sessionState]);

  useEffect(() => {
    transcriptWindowRef.current?.scrollTo({
      top: transcriptWindowRef.current.scrollHeight,
      behavior: "smooth"
    });
  }, [history, sessionState]);

  useEffect(() => {
    if (sessionState !== "recording") {
      stopWaveform();
      return;
    }

    if (!streamRef.current) {
      return;
    }

    let cancelled = false;

    const attachWaveform = async () => {
      while (!cancelled && !waveformCanvasRef.current) {
        await new Promise<void>((resolve) => {
          window.requestAnimationFrame(() => resolve());
        });
      }

      if (cancelled || !streamRef.current) {
        return;
      }

      await startWaveform(streamRef.current);
    };

    void attachWaveform();

    return () => {
      cancelled = true;
    };
  }, [sessionState]);

  useEffect(() => {
    return () => {
      stopWaveform();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function startSession() {
    if (!selectedScenario) {
      return;
    }

    setConversationHistory([]);
    setCompletedUserTurns(0);
    setRevealedWordCounts({});
    setFeedback(null);
    setError("");
    setSessionState("starting");

    try {
      const response = await authFetch("/api/opening", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenarioId: selectedScenario.id })
      });

      if (!response.ok) {
        throw new Error(await readApiError(response));
      }

      const opening = (await response.json()) as OpeningResponse;
      conversationIdRef.current = opening.conversationId;
      const openingMessage = createAiMessage(opening.aiText, opening.wordTimings);
      setConversationHistory([openingMessage]);
      setSessionState("ai-speaking");
      await playAiAudio(opening.audioBase64, opening.audioMimeType, openingMessage);
      await startRecording();
    } catch (openingError) {
      setError(openingError instanceof Error ? openingError.message : "Could not start the AI conversation.");
      setSessionState("error");
    }
  }

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        liveSpeechHintRef.current.stop();
        stopWaveform();
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        submitTurn(new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" }));
      };
      setElapsedSeconds(0);
      autoEndingTurnRef.current = false;
      hasDetectedSpeechRef.current = false;
      firstSpeechAtRef.current = null;
      speechTimingRef.current = null;
      const now = performance.now();
      recordingStartedAtRef.current = now;
      lastSpeechAtRef.current = now;
      setSessionState("recording");
      recorder.start();
      liveSpeechHintRef.current.start();
    } catch {
      setError("Microphone access is needed to practice this scenario.");
      setSessionState("error");
    }
  }

  function captureSpeechTiming() {
    if (!hasDetectedSpeechRef.current || firstSpeechAtRef.current === null) {
      speechTimingRef.current = null;
      return;
    }

    speechTimingRef.current = Math.max(1, Math.round(lastSpeechAtRef.current - firstSpeechAtRef.current));
  }

  function endTurn() {
    if (recorderRef.current?.state === "recording" && !autoEndingTurnRef.current) {
      captureSpeechTiming();
      autoEndingTurnRef.current = true;
      liveSpeechHintRef.current.stop();
      setSessionState("submitting");
      recorderRef.current.stop();
    }
  }

  async function submitTurn(audio: Blob) {
    if (!selectedScenario) {
      return;
    }

    try {
      setError("");
      setSessionState("submitting");
      const currentHistory = historyRef.current;
      const formData = new FormData();
      formData.append("scenarioId", selectedScenario.id);
      formData.append("history", JSON.stringify(currentHistory));
      formData.append("audio", audio, "turn.webm");
      if (speechTimingRef.current) {
        formData.append("speechActiveMs", String(speechTimingRef.current));
      }
      if (conversationIdRef.current) {
        formData.append("conversationId", conversationIdRef.current);
      }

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
          ...(speechTimingRef.current ? { speechActiveMs: speechTimingRef.current } : {})
        },
        aiMessage
      );
      setSessionState("ai-speaking");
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

  async function playAiAudio(audioBase64: string, mimeType: string, message?: ConversationMessage) {
    setSessionState("ai-speaking");
    const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
    const animationId = { current: 0 };
    const revealWords = () => {
      if (!message?.wordTimings?.length) {
        return;
      }

      const revealedCount = countRevealedWords(message.wordTimings, audio.currentTime);
      setRevealedWordCounts((current) => ({
        ...current,
        [message.id]: revealedCount
      }));
      animationId.current = window.requestAnimationFrame(revealWords);
    };

    await new Promise<void>((resolve, reject) => {
      audio.onplay = () => {
        if (message?.wordTimings?.length) {
          setRevealedWordCounts((current) => ({ ...current, [message.id]: 0 }));
          animationId.current = window.requestAnimationFrame(revealWords);
        }
      };
      audio.onended = () => {
        if (animationId.current) {
          window.cancelAnimationFrame(animationId.current);
        }
        if (message?.wordTimings?.length) {
          setRevealedWordCounts((current) => ({ ...current, [message.id]: message.wordTimings?.length ?? 0 }));
        }
        resolve();
      };
      audio.onerror = () => {
        if (animationId.current) {
          window.cancelAnimationFrame(animationId.current);
        }
        reject(new Error("The AI response audio could not be played."));
      };
      audio.play().catch((playError) => {
        if (animationId.current) {
          window.cancelAnimationFrame(animationId.current);
        }
        reject(playError);
      });
    });
  }

  async function requestFeedback(finalHistory: ConversationMessage[]) {
    if (!selectedScenario) {
      return;
    }

    setSessionState("scoring");

    const response = await authFetch("/api/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scenarioId: selectedScenario.id,
        history: JSON.stringify(finalHistory),
        conversationId: conversationIdRef.current ?? undefined
      })
    });

    if (!response.ok) {
      throw new Error(await readApiError(response));
    }

    setFeedback((await response.json()) as FeedbackReport);
    setSessionState("complete");
    await refreshBestConversation();
  }

  async function refreshBestConversation() {
    if (!scenarioId) {
      return;
    }

    const response = await authFetch(`/api/scenarios/${scenarioId}`);
    if (!response.ok) {
      return;
    }

    const data = (await response.json()) as ScenarioDetailResponse;
    setBestConversation(data.bestConversation);
  }

  function resetSession() {
    recorderRef.current?.stop();
    liveSpeechHintRef.current.stop();
    stopWaveform();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    recorderRef.current = null;
    streamRef.current = null;
    chunksRef.current = [];
    autoEndingTurnRef.current = false;
    hasDetectedSpeechRef.current = false;
    conversationIdRef.current = null;
    setConversationHistory([]);
    setCompletedUserTurns(0);
    setRevealedWordCounts({});
    setFeedback(null);
    setError("");
    setElapsedSeconds(0);
    setSessionState("idle");
  }

  function returnHome() {
    resetSession();
    navigate("/");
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

    return {
      id,
      speaker: "ai",
      text,
      wordTimings
    };
  }

  async function startWaveform(stream: MediaStream) {
    const canvas = waveformCanvasRef.current;
    if (!canvas) {
      return;
    }

    stopWaveform();

    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }

    const audioContext = new AudioContext();
    if (audioContext.state === "suspended") {
      try {
        await audioContext.resume();
      } catch {
        // Recording still works; waveform and auto-end may stay inactive until resume succeeds.
      }
    }

    const source = audioContext.createMediaStreamSource(stream);
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.82;
    source.connect(analyser);
    audioContextRef.current = audioContext;

    const samples = new Uint8Array(analyser.fftSize);
    const draw = () => {
      const pixelRatio = window.devicePixelRatio || 1;
      const displayWidth = canvas.clientWidth;
      const displayHeight = canvas.clientHeight;
      if (canvas.width !== Math.floor(displayWidth * pixelRatio)) {
        canvas.width = Math.floor(displayWidth * pixelRatio);
        canvas.height = Math.floor(displayHeight * pixelRatio);
      }

      analyser.getByteTimeDomainData(samples);
      handleVoiceActivity(samples);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.lineWidth = 2 * pixelRatio;
      context.strokeStyle = "#17201c";
      context.beginPath();

      const sliceWidth = canvas.width / samples.length;
      for (let index = 0; index < samples.length; index += 1) {
        const x = index * sliceWidth;
        const y = (samples[index] / 255) * canvas.height;
        if (index === 0) {
          context.moveTo(x, y);
        } else {
          context.lineTo(x, y);
        }
      }

      context.stroke();
      animationFrameRef.current = window.requestAnimationFrame(draw);
    };

    draw();
  }

  function handleVoiceActivity(samples: Uint8Array) {
    if (autoEndingTurnRef.current || recorderRef.current?.state !== "recording") {
      return;
    }

    let sumSquares = 0;
    for (const sample of samples) {
      const centeredSample = (sample - 128) / 128;
      sumSquares += centeredSample * centeredSample;
    }

    const volume = Math.sqrt(sumSquares / samples.length);
    const now = performance.now();
    const hasMinimumRecordingTimePassed = now - recordingStartedAtRef.current > MIN_RECORDING_MS;

    if (volume > SPEECH_THRESHOLD) {
      hasDetectedSpeechRef.current = true;
      if (firstSpeechAtRef.current === null) {
        firstSpeechAtRef.current = now;
      }
      lastSpeechAtRef.current = now;
      return;
    }

    const silenceDuration = now - lastSpeechAtRef.current;
    const noSpeechDuration = now - recordingStartedAtRef.current;
    const activeSpeechMs =
      hasDetectedSpeechRef.current && firstSpeechAtRef.current !== null
        ? Math.max(1, Math.round(lastSpeechAtRef.current - firstSpeechAtRef.current))
        : null;

    if (
      hasDetectedSpeechRef.current &&
      hasMinimumRecordingTimePassed &&
      shouldEndTurnOnSilence(silenceDuration, {
        interimText: liveSpeechHintRef.current.getInterimText(),
        activeSpeechMs
      })
    ) {
      endTurn();
    } else if (!hasDetectedSpeechRef.current && noSpeechDuration > NO_SPEECH_TIMEOUT_MS) {
      endTurn();
    }
  }

  function stopWaveform() {
    if (animationFrameRef.current !== null) {
      window.cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    if (waveformCanvasRef.current) {
      drawIdleWaveform(waveformCanvasRef.current);
    }

    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
  }

  if (scenarioLoading) {
    return (
      <main className="app-shell">
        <section className="conversation-panel" aria-label="Loading scenario">
          <div className="session-loading" role="status" aria-live="polite">
            <span className="spinner session-loading-spinner" aria-hidden="true" />
            <span className="session-loading-title">Loading scenario</span>
          </div>
        </section>
      </main>
    );
  }

  if (!selectedScenario) {
    return (
      <main className="app-shell">
        <section className="conversation-panel" aria-label="Scenario unavailable">
          <div className="empty-state">
            <span>{error || "Scenario not found"}</span>
            <p>This practice scenario may have been removed or the link is incorrect.</p>
            <Link className="primary-action" to="/">
              Back to scenarios
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className={`app-shell ${showingResults ? "scoring" : ""}`}>
      <button className="app-logo" onClick={returnHome} type="button">
        Socialign
      </button>

      <section className="scenario-bar" aria-label="Scenario selection">
        <button className="scenario-card selected" onClick={returnHome} type="button">
          <span>{selectedScenario.title}</span>
          <DifficultyChip difficulty={selectedScenario.difficulty} />
          <small>Change scenario</small>
        </button>

        <div className="scenario-detail">
          <div className="scenario-copy-block">
            <span>Scenario</span>
            <p>{selectedScenario.setting}</p>
          </div>
          <div className="scenario-copy-block">
            <span>Goal</span>
            <p>{selectedScenario.goal}</p>
          </div>
        </div>
      </section>

      <section className={`conversation-panel ${showingResults ? "complete" : ""}`} aria-label="Socialign practice session">
        {!hideConversationHeader ? (
          <header className="conversation-header">
            <div>
              <p className="eyebrow">Practice session</p>
              <h2>{feedback ? "Communication Feedback" : selectedScenario.title}</h2>
            </div>
            <div className="turn-pill">
              {Math.min(completedUserTurns, MAX_USER_TURNS)} / {MAX_USER_TURNS} turns
            </div>
          </header>
        ) : null}

        {feedback ? (
          <FeedbackPanel
            aiRole={selectedScenario.aiRole}
            conversationId={conversationIdRef.current ?? bestConversation?.id ?? null}
            feedback={feedback}
            history={history}
            onReset={resetSession}
            onPickDifferentPrompt={returnHome}
            primaryActionLabel="Practice again"
          />
        ) : showingPreviousResults && previousFeedback ? (
          <FeedbackPanel
            aiRole={selectedScenario.aiRole}
            conversationId={bestConversation?.id ?? null}
            feedback={previousFeedback}
            history={previousHistory}
            onReset={startSession}
            onPickDifferentPrompt={returnHome}
            primaryActionLabel="Start new session"
          />
        ) : (
          <>
            <div className="session-stage">
              <ScenarioArt scenario={selectedScenario} variant="session" />
              <div className="transcript-window" ref={transcriptWindowRef}>
              {sessionState === "scoring" ? (
                <div className="session-loading" role="status" aria-live="polite">
                  <span className="spinner session-loading-spinner" aria-hidden="true" />
                  <span className="session-loading-title">Analyzing your conversation</span>
                  <p>Generating feedback on your goal, warmth, fluency, and more.</p>
                </div>
              ) : (
                <>
              {sessionState === "starting" ? (
                <div className="session-loading" role="status" aria-live="polite">
                  <span className="spinner session-loading-spinner" aria-hidden="true" />
                  <span className="session-loading-title">Starting session</span>
                  <p>{selectedScenario.aiRole} is preparing to speak.</p>
                </div>
              ) : (
                <>
              {sessionState === "error" && history.length === 0 ? (
                <div className="empty-state session-error-state" role="alert">
                  <span>Couldn&apos;t start session</span>
                  <p>{error || "Something went wrong while starting the conversation."}</p>
                  <div className="session-error-actions">
                    <button className="primary-action" type="button" onClick={startSession}>
                      Try again
                    </button>
                    <button className="primary-action secondary" type="button" onClick={returnHome}>
                      Back to scenarios
                    </button>
                  </div>
                </div>
              ) : history.length === 0 ? (
                <div className="empty-state">
                  <span>Ready when you are</span>
                  {sessionState === "idle" ? (
                    <button className="primary-action" type="button" onClick={startSession}>
                      Start session
                    </button>
                  ) : null}
                </div>
              ) : (
                <>
                  {history.map((message) => (
                    <article className={`message ${message.speaker}`} key={message.id}>
                      <span className="message-speaker">{message.speaker === "user" ? "You" : selectedScenario.aiRole}</span>
                      {message.speaker === "ai" && message.wordTimings?.length ? (
                        <TimedMessageText message={message} revealedCount={revealedWordCounts[message.id]} />
                      ) : (
                        <p>{message.text}</p>
                      )}
                    </article>
                  ))}

                </>
              )}

              {sessionState === "error" && history.length > 0 ? (
                <div className="session-error-banner" role="alert">
                  <p>{error || "Something went wrong during the session."}</p>
                  <div className="session-error-actions">
                    <button className="primary-action" type="button" onClick={startSession}>
                      Try again
                    </button>
                    <button className="primary-action secondary" type="button" onClick={returnHome}>
                      Back to scenarios
                    </button>
                  </div>
                </div>
              ) : null}

              {sessionState === "recording" || sessionState === "submitting" ? (
                <article className="message user recording-message">
                  <span className="message-speaker">You</span>
                  {sessionState === "recording" ? (
                    <>
                      <div className="recording-bubble-content">
                        <canvas
                          aria-hidden="true"
                          className="waveform-canvas in-message"
                          height="52"
                          ref={waveformCanvasRef}
                          width="520"
                        />
                        <span className="recording-time">{formatTime(elapsedSeconds)}</span>
                      </div>
                      <button className="primary-action secondary recording-end-button" type="button" onClick={endTurn}>
                        End now
                      </button>
                    </>
                  ) : (
                    <div className="submitting-bubble" role="status" aria-live="polite" aria-label="Processing your recording">
                      <span className="spinner submitting-spinner" aria-hidden="true" />
                    </div>
                  )}
                </article>
              ) : null}
                </>
              )}
                </>
              )}
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}

function TimedMessageText({
  message,
  revealedCount
}: {
  message: ConversationMessage;
  revealedCount: number | undefined;
}) {
  const words = message.wordTimings ?? [];
  const visibleCount = revealedCount ?? words.length;

  return (
    <p className="timed-message-text" aria-label={message.text}>
      {words.map((word, index) => (
        <span className={index < visibleCount ? "word visible" : "word"} key={`${word.word}-${index}`}>
          {word.word}
          {index < words.length - 1 ? " " : ""}
        </span>
      ))}
    </p>
  );
}

function countRevealedWords(wordTimings: WordTiming[], currentTime: number) {
  const activeIndex = wordTimings.findIndex((word) => currentTime < word.start);
  if (activeIndex === -1) {
    return wordTimings.length;
  }

  return activeIndex;
}

function drawIdleWaveform(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }

  const width = canvas.width;
  const height = canvas.height;
  context.clearRect(0, 0, width, height);
  context.strokeStyle = "#c8d1c5";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, height / 2);
  context.lineTo(width, height / 2);
  context.stroke();
}

function FeedbackPanel({
  aiRole,
  conversationId,
  feedback,
  history,
  onReset,
  onPickDifferentPrompt,
  primaryActionLabel = "Practice again"
}: {
  aiRole: string;
  conversationId: string | null;
  feedback: FeedbackReport;
  history: ConversationMessage[];
  onReset: () => void;
  onPickDifferentPrompt: () => void;
  primaryActionLabel?: string;
}) {
  const [showFillerModal, setShowFillerModal] = useState(false);
  const [showPacingModal, setShowPacingModal] = useState(false);
  const [showTranscriptModal, setShowTranscriptModal] = useState(false);
  const [activeCategoryTips, setActiveCategoryTips] = useState<FeedbackCategoryKey | null>(null);
  const [activeIssueTarget, setActiveIssueTarget] = useState<FeedbackIssueTarget | null>(null);
  const canReportIssues = Boolean(conversationId);
  const hasFillers = feedback.fillerOccurrences.length > 0;
  const pacing = assessPacing(feedback.pacingWpm ?? null);
  const categoryOrder: FeedbackCategoryKey[] = ["goal", "warmth", "fluency", "concision"];

  function openIssueReport(target: FeedbackIssueTarget) {
    if (!conversationId) {
      return;
    }

    setActiveIssueTarget(target);
  }

  return (
    <section className="feedback-panel" aria-label="Communication feedback">
      <div className="score-summary">
        <div>
          <span>Overall score</span>
          <ScoreBar score={feedback.overallScore} size="large" />
        </div>
        <strong>{formatScore(feedback.overallScore)}</strong>
      </div>

      <div className="category-grid">
        {categoryOrder.map((name) => {
          const category = feedback.categories[name];
          return (
          <article className="score-card" key={name}>
            <FeedbackIssueTrigger
              disabled={!canReportIssues}
              label={`Report an issue with ${labelForCategory(name)} feedback`}
              placement="bottom-right"
              onClick={() => openIssueReport({ type: "category", category: name })}
            />
            <div className="score-card-header">
              <span>{labelForCategory(name)}</span>
              <strong>{formatScore(category.score)}</strong>
            </div>
            <ScoreBar score={category.score} />
            <p className="score-card-note">{category.note}</p>
            <div className="score-card-action">
              {category.score < 10 && category.tips.length > 0 ? (
                <button
                  className="tip-chip"
                  type="button"
                  onClick={() => setActiveCategoryTips(name)}
                >
                  {name === "goal" ? `Missed · ${category.tips.length}` : `Tips · ${category.tips.length}`}
                </button>
              ) : null}
              {name === "fluency" ? (
                <button
                  className={`pacing-chip pacing-chip--${pacing.rating}`}
                  type="button"
                  onClick={() => setShowPacingModal(true)}
                >
                  {pacing.chipLabel}
                </button>
              ) : null}
              {name === "concision" && hasFillers ? (
                <button className="filler-chip" type="button" onClick={() => setShowFillerModal(true)}>
                  Fillers · {feedback.fillerOccurrences.length}
                </button>
              ) : null}
            </div>
          </article>
          );
        })}
      </div>

      <div className="feedback-summary">
        <div className="feedback-summary-block">
          <div className="category-tip-heading feedback-summary-heading">
            <span>What went well</span>
            <FeedbackIssueTrigger
              disabled={!canReportIssues}
              label="Report an issue with what went well feedback"
              placement="inline"
              onClick={() => openIssueReport({ type: "wentWell" })}
            />
          </div>
          <ul className="feedback-bullet-list feedback-bullet-list-positive">
            {feedback.wentWell.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="feedback-summary-block">
          <div className="category-tip-heading feedback-summary-heading">
            <span>Could improve</span>
            <FeedbackIssueTrigger
              disabled={!canReportIssues}
              label="Report an issue with could improve feedback"
              placement="inline"
              onClick={() => openIssueReport({ type: "couldImprove" })}
            />
          </div>
          <ul className="feedback-bullet-list feedback-bullet-list-improve">
            {feedback.couldImprove.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="feedback-actions">
        <button className="primary-action secondary" type="button" onClick={() => setShowTranscriptModal(true)}>
          View transcript
        </button>
        <button className="primary-action secondary" type="button" onClick={onPickDifferentPrompt}>
          Pick a different prompt
        </button>
        <button className="primary-action" type="button" onClick={onReset}>
          {primaryActionLabel}
        </button>
      </div>

      {showFillerModal ? (
        <FillerWordsModal occurrences={feedback.fillerOccurrences} onClose={() => setShowFillerModal(false)} />
      ) : null}

      {showPacingModal ? <PacingModal pacing={pacing} onClose={() => setShowPacingModal(false)} /> : null}

      {activeCategoryTips ? (
        <CategoryTipsModal
          canReportIssues={canReportIssues}
          categoryName={activeCategoryTips}
          tips={
            activeCategoryTips === "fluency"
              ? feedback.categories.fluency.tips
              : feedback.categories[activeCategoryTips].tips
          }
          onClose={() => setActiveCategoryTips(null)}
          onReportIssue={openIssueReport}
        />
      ) : null}

      {showTranscriptModal ? (
        <TranscriptModal
          aiRole={aiRole}
          canReportIssues={canReportIssues}
          history={history}
          onClose={() => setShowTranscriptModal(false)}
          onReportIssue={openIssueReport}
        />
      ) : null}

      {activeIssueTarget && conversationId ? (
        <FeedbackIssueReportModal
          conversationId={conversationId}
          target={activeIssueTarget}
          onClose={() => setActiveIssueTarget(null)}
        />
      ) : null}
    </section>
  );
}

function TranscriptModal({
  aiRole,
  canReportIssues,
  history,
  onClose,
  onReportIssue
}: {
  aiRole: string;
  canReportIssues: boolean;
  history: ConversationMessage[];
  onClose: () => void;
  onReportIssue: (target: FeedbackIssueTarget) => void;
}) {
  const userTurnIndices = mapUserTurnIndices(history);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="transcript-modal-title"
        aria-modal="true"
        className="modal-panel transcript-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="modal-header">
          <div>
            <p className="eyebrow">Full transcript</p>
            <div className="category-tip-heading transcript-modal-heading">
              <h3 id="transcript-modal-title">Your conversation</h3>
              <FeedbackIssueTrigger
                disabled={!canReportIssues}
                label="Report an issue with the transcript"
                placement="inline"
                onClick={() => onReportIssue({ type: "transcript" })}
              />
            </div>
          </div>
          <button aria-label="Close transcript modal" className="modal-close" type="button" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="transcript-window modal-transcript">
          {history.map((message) => {
            const isUser = message.speaker === "user";
            const turnIndex = userTurnIndices.get(message.id);

            return (
            <article className={`message ${message.speaker}`} key={message.id}>
              {isUser ? (
                <div className="category-tip-heading transcript-message-heading">
                  <span className="message-speaker">You</span>
                  {turnIndex ? (
                    <FeedbackIssueTrigger
                      disabled={!canReportIssues}
                      label={`Report an issue with your turn ${turnIndex} in the transcript`}
                      placement="inline"
                      onClick={() =>
                        onReportIssue({
                          type: "transcriptTurn",
                          turnIndex,
                          messageId: message.id
                        })
                      }
                    />
                  ) : null}
                </div>
              ) : (
                <span className="message-speaker">{aiRole}</span>
              )}
              <p>{message.text}</p>
            </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CategoryTipsModal({
  canReportIssues,
  categoryName,
  tips,
  onClose,
  onReportIssue
}: {
  canReportIssues: boolean;
  categoryName: FeedbackCategoryKey;
  tips: FeedbackReport["categories"][FeedbackCategoryKey]["tips"];
  onClose: () => void;
  onReportIssue: (target: FeedbackIssueTarget) => void;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="category-tips-modal-title"
        aria-modal="true"
        className="modal-panel category-tips-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="modal-header">
          <div>
            <p className="eyebrow">{labelForCategory(categoryName)}</p>
            <h3 id="category-tips-modal-title">{tipsModalTitle(categoryName)}</h3>
          </div>
          <button aria-label="Close category tips modal" className="modal-close" type="button" onClick={onClose}>
            Close
          </button>
        </header>

        <ul className="category-tip-list">
          {tips.map((tip, index) => (
            <li className="category-tip" key={`${tip.suggestion}-${tip.insteadOf ?? ""}-${index}`}>
              {tip.insteadOf ? (
                <blockquote className="category-tip-quote category-tip-quote-user">
                  <span>You said</span>
                  <p>{tip.insteadOf}</p>
                </blockquote>
              ) : null}
              <div className="category-tip-heading">
                <span>{tipHeading(tip, categoryName)}</span>
                <FeedbackIssueTrigger
                  disabled={!canReportIssues}
                  label={`Report an issue with ${labelForCategory(categoryName)} tip ${index + 1}`}
                  placement="inline"
                  onClick={() => onReportIssue({ type: "tip", category: categoryName, tipIndex: index })}
                />
              </div>
              {tip.suggestion ? <p className="category-tip-suggestion">{tip.suggestion}</p> : null}
              {tip.example ? (
                <blockquote className="category-tip-quote category-tip-quote-better">
                  <span>{tipExampleLabel(categoryName)}</span>
                  <p>{tip.example}</p>
                </blockquote>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PacingModal({
  pacing,
  onClose
}: {
  pacing: ReturnType<typeof assessPacing>;
  onClose: () => void;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="pacing-modal-title"
        aria-modal="true"
        className="modal-panel pacing-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="modal-header">
          <div>
            <p className="eyebrow">Speaking pace</p>
            <h3 id="pacing-modal-title">{pacing.title}</h3>
          </div>
          <button aria-label="Close pacing modal" className="modal-close" type="button" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="pacing-modal-body">
          <p className="pacing-modal-summary">{pacing.summary}</p>
          <p>{pacing.detail}</p>

          <div className="pacing-range-grid" aria-label="Pace rating guide">
            <div className="pacing-range pacing-range--really_good">
              <strong>Ideal</strong>
              <span>115–155 WPM</span>
            </div>
            <div className="pacing-range pacing-range--good">
              <strong>Good</strong>
              <span>100–114 or 156–170 WPM</span>
            </div>
            <div className="pacing-range pacing-range--medium">
              <strong>Fair</strong>
              <span>80–99 or 171–195 WPM</span>
            </div>
            <div className="pacing-range pacing-range--bad">
              <strong>Off pace</strong>
              <span>Below 80 or above 195 WPM</span>
            </div>
          </div>

          {pacing.deduction > 0 ? (
            <p className="pacing-modal-impact">
              Fair or off-pace delivery reduced your fluency score by {pacing.deduction.toFixed(1)}.
            </p>
          ) : null}

          <p className="pacing-modal-tip">
            <strong>Tip:</strong> {pacing.tip}
          </p>
        </div>
      </div>
    </div>
  );
}

function FillerWordsModal({
  occurrences,
  onClose
}: {
  occurrences: FillerOccurrence[];
  onClose: () => void;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        aria-labelledby="filler-modal-title"
        aria-modal="true"
        className="modal-panel filler-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="modal-header">
          <div>
            <p className="eyebrow">Filler words</p>
            <h3 id="filler-modal-title">From your transcript</h3>
          </div>
          <button aria-label="Close filler words modal" className="modal-close" type="button" onClick={onClose}>
            Close
          </button>
        </header>

        <ul className="filler-occurrence-list">
          {occurrences.map((occurrence, index) => (
            <li className="filler-occurrence" key={`${occurrence.term}-${index}`}>
              <span className="filler-term-pill">{occurrence.term}</span>
              <p className="filler-context">
                {occurrence.before}
                <mark>{occurrence.filler}</mark>
                {occurrence.after}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ScoreBar({ score, size = "compact" }: { score: number; size?: "compact" | "large" }) {
  const normalizedScore = Math.min(10, Math.max(0, score));
  const width = `${normalizedScore * 10}%`;

  return (
    <div
      aria-label={`${formatScore(normalizedScore)} out of 10`}
      aria-valuemax={10}
      aria-valuemin={0}
      aria-valuenow={normalizedScore}
      className={`score-bar ${size} score-bar--${scoreTier(normalizedScore)}`}
      role="progressbar"
    >
      <span style={{ width }} />
    </div>
  );
}

async function readApiError(response: Response) {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error ?? "The server returned an error.";
  } catch {
    return "The server returned an error.";
  }
}

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function labelForCategory(name: string) {
  const labels: Record<string, string> = {
    goal: "Goal",
    warmth: "Warmth",
    fluency: "Fluency",
    concision: "Concision",
    fillerWords: "Filler words"
  };

  return labels[name] ?? name;
}

function formatScore(score: number) {
  return score.toFixed(1);
}
