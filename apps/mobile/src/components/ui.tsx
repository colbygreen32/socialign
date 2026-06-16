import { Pressable, StyleSheet, Text, View, type PressableProps, type TextStyle, type ViewStyle } from "react-native";
import type React from "react";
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
  fieldLabel: {
    color: "#405149",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 6
  }
});
