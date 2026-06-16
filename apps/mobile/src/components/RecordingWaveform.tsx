import { StyleSheet, View } from "react-native";

export const WAVEFORM_SAMPLE_COUNT = 140;
const IDLE_LEVEL = 0.08;
const BAR_COUNT = 48;
export const WAVEFORM_HEIGHT = 68;
const BAR_WIDTH = 3.5;
const MIN_BAR_HEIGHT = 5;

export function createIdleWaveformLevels() {
  return Array.from({ length: WAVEFORM_SAMPLE_COUNT }, () => IDLE_LEVEL);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function meteringToWaveformLevel(metering: number) {
  const clampedDb = clamp(metering, -60, 0);
  const linear = (clampedDb + 60) / 60;
  const shaped = Math.pow(linear, 1.45);
  return clamp(shaped, IDLE_LEVEL, 1);
}

export function advanceWaveformWithMetering(samples: number[], metering: number, tick = 0) {
  const target = meteringToWaveformLevel(metering);
  const last = samples.at(-1) ?? IDLE_LEVEL;
  const next = [...samples];
  const insertCount = 2;

  for (let i = 1; i <= insertCount; i += 1) {
    const progress = i / insertCount;
    const interpolated = last + (target - last) * progress;
    const wobble =
      Math.sin((next.length + tick + i) * 0.82) * 0.06 * interpolated +
      Math.sin((next.length + tick + i) * 2.17) * 0.025 * interpolated;
    next.push(clamp(interpolated + wobble, IDLE_LEVEL, 1));
  }

  while (next.length > WAVEFORM_SAMPLE_COUNT) {
    next.shift();
  }
  while (next.length < WAVEFORM_SAMPLE_COUNT) {
    next.unshift(IDLE_LEVEL);
  }

  return next;
}

export function RecordingWaveform({ levels }: { levels: number[] }) {
  const visibleLevels = levels.slice(-BAR_COUNT);
  const maxBarHeight = WAVEFORM_HEIGHT - 10;

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.wrap}>
      {visibleLevels.map((level, index) => (
        <View key={index} style={styles.barSlot}>
          <View style={[styles.bar, { height: Math.max(MIN_BAR_HEIGHT, level * maxBarHeight) }]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.72)",
    borderColor: "rgba(23,32,28,0.16)",
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    height: WAVEFORM_HEIGHT,
    justifyContent: "space-between",
    minWidth: 180,
    overflow: "hidden",
    paddingHorizontal: 4
  },
  barSlot: {
    alignItems: "center",
    height: WAVEFORM_HEIGHT,
    justifyContent: "center",
    width: BAR_WIDTH
  },
  bar: {
    backgroundColor: "#17201c",
    borderRadius: 999,
    width: BAR_WIDTH
  }
});
