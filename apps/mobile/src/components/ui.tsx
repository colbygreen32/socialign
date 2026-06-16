import { useEffect, useRef, useState } from "react";
import {
  Animated,
  Dimensions,
  Easing,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type PressableProps,
  type TextStyle,
  type ViewStyle
} from "react-native";
import type React from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Scenario } from "@socialign/shared/types";
import { scoreTier } from "@socialign/shared/score";

export function BrandHeader({
  title,
  subtitle,
  action
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <View style={styles.header}>
      <View>
        <Text style={styles.eyebrow}>Socialign</Text>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {action}
    </View>
  );
}

export function CircleBackButton({
  onPress,
  tone = "light"
}: {
  onPress: () => void;
  tone?: "light" | "overlay";
}) {
  const isOverlay = tone === "overlay";

  return (
    <Pressable
      accessibilityLabel="Back"
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.circleBackButton,
        isOverlay ? styles.circleBackButtonOverlay : styles.circleBackButtonLight,
        pressed ? styles.circleBackButtonPressed : null
      ]}
    >
      <Text
        style={[
          styles.circleBackArrow,
          isOverlay ? styles.circleBackArrowOverlay : styles.circleBackArrowLight
        ]}
      >
        ←
      </Text>
    </Pressable>
  );
}

export function PrimaryButton({
  children,
  variant = "primary",
  style,
  textStyle,
  ...props
}: PressableProps & {
  children: React.ReactNode;
  variant?: "primary" | "secondary" | "ghost";
  style?: ViewStyle;
  textStyle?: TextStyle;
}) {
  return (
    <Pressable
      {...props}
      style={({ pressed }) => [
        styles.button,
        variant === "secondary" ? styles.buttonSecondary : null,
        variant === "ghost" ? styles.buttonGhost : null,
        props.disabled ? styles.buttonDisabled : null,
        pressed ? styles.buttonPressed : null,
        style
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          variant === "secondary" || variant === "ghost" ? styles.buttonTextSecondary : null,
          textStyle
        ]}
      >
        {children}
      </Text>
    </Pressable>
  );
}

export function DifficultyChip({ difficulty }: { difficulty: Scenario["difficulty"] }) {
  return <Text style={[styles.chip, styles[`chip_${difficulty}`]]}>{difficulty}</Text>;
}

export function ScorePill({ score }: { score?: number | null }) {
  if (typeof score !== "number") {
    return <Text style={[styles.scorePill, styles.scorePillEmpty]}>New</Text>;
  }

  return <Text style={[styles.scorePill, styles[`score_${scoreTier(score)}`]]}>{score.toFixed(1)}</Text>;
}

const SCORE_TIER_COLORS: Record<ReturnType<typeof scoreTier>, string> = {
  good: "#77c6a8",
  fair: "#e8b87a",
  low: "#e07a6f"
};

const SCORE_RING_TRACK = "#e3ebe6";

function buildScoreRingLayout(displaySize: number) {
  const renderScale = 2;
  const size = displaySize * renderScale;
  const segmentCount = 200;
  const ringThickness = Math.max(10, Math.round(size * 0.14));
  const ringRadius = size / 2 - ringThickness / 2;
  const segmentWidth = (2 * Math.PI * ringRadius) / segmentCount + renderScale * 1.5;

  return {
    center: size / 2,
    renderScale,
    ringRadius,
    ringThickness,
    segmentCount,
    segmentWidth,
    size
  };
}

function ScoreRingSegment({
  angle,
  center,
  color,
  ringRadius,
  ringThickness,
  segmentWidth
}: {
  angle: number;
  center: number;
  color: string;
  ringRadius: number;
  ringThickness: number;
  segmentWidth: number;
}) {
  const radians = (angle * Math.PI) / 180;
  const left = center + ringRadius * Math.cos(radians) - segmentWidth / 2;
  const top = center + ringRadius * Math.sin(radians) - ringThickness / 2;

  return (
    <View
      style={{
        backgroundColor: color,
        borderRadius: segmentWidth,
        height: ringThickness,
        left,
        position: "absolute",
        top,
        transform: [{ rotate: `${angle + 90}deg` }],
        width: segmentWidth
      }}
    />
  );
}

function ScoreRingDisc({
  activeColor,
  activeSegments,
  layout
}: {
  activeColor: string;
  activeSegments: number;
  layout: ReturnType<typeof buildScoreRingLayout>;
}) {
  const segmentProps = {
    center: layout.center,
    ringRadius: layout.ringRadius,
    ringThickness: layout.ringThickness,
    segmentWidth: layout.segmentWidth
  };

  return (
    <>
      {Array.from({ length: layout.segmentCount }, (_, index) => {
        const angle = (index / layout.segmentCount) * 360 - 90;
        return (
          <ScoreRingSegment
            key={`track-${index}`}
            angle={angle}
            color={SCORE_RING_TRACK}
            {...segmentProps}
          />
        );
      })}
      {Array.from({ length: activeSegments }, (_, index) => {
        const angle = (index / layout.segmentCount) * 360 - 90;
        return (
          <ScoreRingSegment
            key={`progress-${index}`}
            angle={angle}
            color={activeColor}
            {...segmentProps}
          />
        );
      })}
    </>
  );
}

export function ScoreRing({ score, size = 56 }: { score: number; size?: number }) {
  const normalizedScore = Math.min(10, Math.max(0, score));
  const progress = normalizedScore / 10;
  const tier = scoreTier(normalizedScore);
  const activeColor = SCORE_TIER_COLORS[tier];
  const layout = buildScoreRingLayout(size);
  const activeSegments = Math.round(progress * layout.segmentCount);

  return (
    <View
      accessibilityLabel={`Score ${normalizedScore.toFixed(1)} out of 10`}
      accessibilityRole="image"
      style={[styles.scoreRingRoot, { height: size, width: size }]}
    >
      <View
        pointerEvents="none"
        style={[
          styles.scoreRingCanvas,
          {
            height: layout.size,
            left: -size / 2,
            top: -size / 2,
            transform: [{ scale: 1 / layout.renderScale }],
            width: layout.size
          }
        ]}
      >
        <ScoreRingDisc activeColor={activeColor} activeSegments={activeSegments} layout={layout} />
      </View>
      <Text style={styles.scoreRingLabel}>{normalizedScore.toFixed(1)}</Text>
    </View>
  );
}

export function ScoreBar({ score, size = "compact" }: { score: number; size?: "compact" | "large" }) {
  const normalizedScore = Math.min(10, Math.max(0, score));
  const tier = scoreTier(normalizedScore);

  return (
    <View
      accessibilityLabel={`${normalizedScore.toFixed(1)} out of 10`}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 10, now: normalizedScore }}
      style={[styles.scoreBarTrack, size === "large" ? styles.scoreBarLarge : styles.scoreBarCompact]}
    >
      <View style={[styles.scoreBarFill, styles[`scoreBarFill_${tier}`], { width: `${normalizedScore * 10}%` }]} />
    </View>
  );
}

export function FieldLabel({ children }: { children: React.ReactNode }) {
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

const styles = StyleSheet.create({
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 16,
    marginBottom: 18
  },
  eyebrow: {
    color: "#567267",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0,
    textTransform: "uppercase"
  },
  title: {
    color: "#14201a",
    fontSize: 30,
    fontWeight: "800",
    lineHeight: 34,
    marginTop: 4
  },
  subtitle: {
    color: "#53645d",
    fontSize: 15,
    lineHeight: 21,
    marginTop: 8
  },
  button: {
    alignItems: "center",
    backgroundColor: "#17201c",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 13
  },
  buttonSecondary: {
    backgroundColor: "#eef3ef",
    borderColor: "#c8d7ce",
    borderWidth: 1
  },
  buttonGhost: {
    backgroundColor: "transparent",
    minHeight: 38,
    paddingHorizontal: 4
  },
  buttonDisabled: {
    opacity: 0.55
  },
  buttonPressed: {
    opacity: 0.82
  },
  buttonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800"
  },
  buttonTextSecondary: {
    color: "#17201c"
  },
  circleBackButton: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  circleBackButtonLight: {
    backgroundColor: "#ffffff",
    borderColor: "#dfe8e1"
  },
  circleBackButtonOverlay: {
    backgroundColor: "rgba(23,32,28,0.52)",
    borderColor: "rgba(255,255,255,0.28)"
  },
  circleBackButtonPressed: {
    opacity: 0.82
  },
  circleBackArrow: {
    fontSize: 20,
    fontWeight: "700",
    includeFontPadding: false,
    lineHeight: 22,
    marginLeft: -1
  },
  circleBackArrowLight: {
    color: "#17201c"
  },
  circleBackArrowOverlay: {
    color: "#ffffff"
  },
  chip: {
    borderRadius: 999,
    fontSize: 12,
    fontWeight: "800",
    overflow: "hidden",
    paddingHorizontal: 10,
    paddingVertical: 5,
    textTransform: "capitalize"
  },
  chip_easy: {
    backgroundColor: "#dff4e5",
    color: "#1d6730"
  },
  chip_medium: {
    backgroundColor: "#fff0c7",
    color: "#795400"
  },
  chip_hard: {
    backgroundColor: "#ffe0dc",
    color: "#8f2d1f"
  },
  scorePill: {
    borderRadius: 999,
    fontSize: 13,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 6
  },
  scorePillEmpty: {
    backgroundColor: "#e8eee9",
    color: "#5d6b64"
  },
  score_good: {
    backgroundColor: "#dff4e5",
    color: "#1d6730"
  },
  score_fair: {
    backgroundColor: "#fff0c7",
    color: "#795400"
  },
  score_low: {
    backgroundColor: "#ffe0dc",
    color: "#8f2d1f"
  },
  scoreRingRoot: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden"
  },
  scoreRingCanvas: {
    position: "absolute"
  },
  scoreRingLabel: {
    color: "#17201c",
    fontSize: 14,
    fontVariant: ["tabular-nums"],
    fontWeight: "900"
  },
  scoreBarTrack: {
    backgroundColor: "#dbe1d9",
    borderRadius: 999,
    overflow: "hidden",
    width: "100%"
  },
  scoreBarCompact: {
    height: 8
  },
  scoreBarLarge: {
    height: 12
  },
  scoreBarFill: {
    borderRadius: 999,
    height: "100%"
  },
  scoreBarFill_good: {
    backgroundColor: "#77c6a8"
  },
  scoreBarFill_fair: {
    backgroundColor: "#e8b87a"
  },
  scoreBarFill_low: {
    backgroundColor: "#e07a6f"
  },
  fieldLabel: {
    color: "#405149",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 6
  }
});

const SHEET_SLIDE_DISTANCE = 320;
const INITIAL_SHEET_OFFSET = Dimensions.get("window").height;

function runOpenAnimation(
  backdropOpacity: Animated.Value,
  panelTranslateY: Animated.Value,
  slideDistance: number
) {
  backdropOpacity.setValue(0);
  panelTranslateY.setValue(slideDistance);

  return Animated.parallel([
    Animated.timing(backdropOpacity, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true
    }),
    Animated.timing(panelTranslateY, {
      toValue: 0,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true
    })
  ]);
}

function runCloseAnimation(
  backdropOpacity: Animated.Value,
  panelTranslateY: Animated.Value,
  slideDistance: number
) {
  return Animated.parallel([
    Animated.timing(backdropOpacity, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true
    }),
    Animated.timing(panelTranslateY, {
      toValue: slideDistance,
      duration: 280,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true
    })
  ]);
}

export function BottomSheetModal({
  visible,
  onDismissed,
  onRequestClose,
  panelStyle,
  children
}: {
  visible: boolean;
  onDismissed?: () => void;
  onRequestClose: () => void;
  panelStyle?: ViewStyle;
  children: React.ReactNode;
}) {
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const panelTranslateY = useRef(new Animated.Value(INITIAL_SHEET_OFFSET)).current;
  const panelHeightRef = useRef(SHEET_SLIDE_DISTANCE);
  const pendingOpenRef = useRef(false);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const keyboardLift = useRef(new Animated.Value(0)).current;
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [mounted, setMounted] = useState(visible);
  const insets = useSafeAreaInsets();
  const panelTranslateYWithKeyboard = useRef(Animated.add(panelTranslateY, keyboardLift)).current;
  const keyboardFillHeight = keyboardHeight > 0 ? keyboardHeight + insets.bottom : 0;

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    // Wait until the keyboard is fully hidden before dropping the panel so taps on
    // buttons above the keyboard still land while the keyboard is dismissing.
    const hideEvent = "keyboardDidHide";

    const showSubscription = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      Animated.timing(keyboardLift, {
        toValue: -event.endCoordinates.height,
        duration: Platform.OS === "ios" ? event.duration ?? 250 : 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }).start();
    });

    const hideSubscription = Keyboard.addListener(hideEvent, (event) => {
      setKeyboardHeight(0);
      Animated.timing(keyboardLift, {
        toValue: 0,
        duration: Platform.OS === "ios" ? event.duration ?? 220 : 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true
      }).start();
    });

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [keyboardLift]);

  useEffect(() => {
    if (visible) {
      pendingOpenRef.current = true;
      setMounted(true);
      return;
    }

    keyboardLift.setValue(0);
    setKeyboardHeight(0);
  }, [visible, keyboardLift]);

  useEffect(() => {
    if (!mounted || !visible || !pendingOpenRef.current) {
      return;
    }

    const fallbackTimer = setTimeout(() => {
      if (!pendingOpenRef.current) {
        return;
      }

      pendingOpenRef.current = false;
      startOpenAnimation(panelHeightRef.current);
    }, 48);

    return () => clearTimeout(fallbackTimer);
  }, [mounted, visible]);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    if (visible) {
      return;
    }

    animationRef.current?.stop();
    const animation = runCloseAnimation(backdropOpacity, panelTranslateY, panelHeightRef.current);
    animationRef.current = animation;

    animation.start(({ finished }) => {
      if (finished) {
        Keyboard.dismiss();
        keyboardLift.setValue(0);
        setKeyboardHeight(0);
        setMounted(false);
        onDismissed?.();
      }
    });

    return () => {
      animation.stop();
    };
  }, [visible, mounted, backdropOpacity, onDismissed, panelTranslateY]);

  function startOpenAnimation(slideDistance: number) {
    animationRef.current?.stop();
    const animation = runOpenAnimation(backdropOpacity, panelTranslateY, slideDistance);
    animationRef.current = animation;
    animation.start();
  }

  function handlePanelLayout(event: LayoutChangeEvent) {
    const height = event.nativeEvent.layout.height;
    if (height <= 0) {
      return;
    }

    panelHeightRef.current = height;

    if (!visible || !pendingOpenRef.current) {
      return;
    }

    pendingOpenRef.current = false;
    requestAnimationFrame(() => {
      startOpenAnimation(height);
    });
  }

  if (!mounted) {
    return null;
  }

  return (
    <Modal animationType="none" transparent visible onRequestClose={onRequestClose}>
      <View pointerEvents="box-none" style={bottomSheetStyles.root}>
        <Pressable
          accessibilityRole="button"
          style={bottomSheetStyles.backdropPressable}
          onPress={onRequestClose}
        >
          <Animated.View pointerEvents="none" style={[bottomSheetStyles.backdrop, { opacity: backdropOpacity }]} />
        </Pressable>
        <Animated.View
          onLayout={handlePanelLayout}
          style={[
            bottomSheetStyles.panel,
            panelStyle,
            { transform: [{ translateY: panelTranslateYWithKeyboard }] }
          ]}
        >
          <ScrollView
            keyboardDismissMode="none"
            keyboardShouldPersistTaps="always"
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          {keyboardFillHeight > 0 ? (
            <View
              pointerEvents="none"
              style={[
                bottomSheetStyles.keyboardFill,
                { bottom: -keyboardFillHeight, height: keyboardFillHeight }
              ]}
            />
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

const bottomSheetStyles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: "flex-end"
  },
  backdropPressable: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.38)"
  },
  panel: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    maxHeight: "78%",
    overflow: "visible",
    zIndex: 1
  },
  keyboardFill: {
    backgroundColor: "#ffffff",
    left: 0,
    position: "absolute",
    right: 0
  }
});

export function FeedbackIssueButton({
  disabled = false,
  onPress,
  placement = "top-right"
}: {
  disabled?: boolean;
  onPress: () => void;
  placement?: "top-right" | "bottom-right" | "inline";
}) {
  return (
    <Pressable
      accessibilityLabel="Report an issue with this feedback"
      accessibilityRole="button"
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={[
        feedbackIssueButtonStyles.button,
        placement === "inline"
          ? feedbackIssueButtonStyles.buttonInline
          : placement === "bottom-right"
            ? feedbackIssueButtonStyles.buttonBottomRight
            : feedbackIssueButtonStyles.buttonTopRight,
        disabled ? feedbackIssueButtonStyles.buttonDisabled : null
      ]}
    >
      <Text style={feedbackIssueButtonStyles.label}>?</Text>
    </Pressable>
  );
}

const feedbackIssueButtonStyles = StyleSheet.create({
  button: {
    alignItems: "center",
    backgroundColor: "#ffffff",
    borderColor: "#c8d4cb",
    borderRadius: 999,
    borderWidth: 1,
    height: 24,
    justifyContent: "center",
    width: 24,
    zIndex: 1
  },
  buttonTopRight: {
    position: "absolute",
    right: 10,
    top: 10
  },
  buttonBottomRight: {
    bottom: 10,
    position: "absolute",
    right: 10
  },
  buttonInline: {
    height: 22,
    width: 22
  },
  buttonDisabled: {
    opacity: 0.45
  },
  label: {
    color: "#5a7066",
    fontSize: 13,
    fontWeight: "900",
    lineHeight: 15
  }
});
