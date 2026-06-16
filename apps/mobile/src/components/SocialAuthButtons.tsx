import { Image, Pressable, StyleSheet, Text, View } from "react-native";

const googleIcon = require("../../assets/auth/google.png");
const appleIcon = require("../../assets/auth/apple.png");

type SocialAuthButtonsProps = {
  onGoogle: () => void;
  onApple: () => void;
  disabled?: boolean;
};

export function SocialAuthButtons({ onGoogle, onApple, disabled = false }: SocialAuthButtonsProps) {
  return (
    <View style={styles.social}>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onGoogle}
        style={({ pressed }) => [styles.button, styles.buttonGoogle, pressed && !disabled ? styles.buttonGooglePressed : null, disabled ? styles.buttonDisabled : null]}
      >
        <Image accessibilityIgnoresInvertColors source={googleIcon} style={styles.googleIcon} />
        <Text style={styles.buttonTextGoogle}>Continue with Google</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onApple}
        style={({ pressed }) => [styles.button, styles.buttonApple, pressed && !disabled ? styles.buttonApplePressed : null, disabled ? styles.buttonDisabled : null]}
      >
        <Image accessibilityIgnoresInvertColors source={appleIcon} style={styles.appleIcon} />
        <Text style={styles.buttonTextApple}>Continue with Apple</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  social: {
    gap: 10
  },
  button: {
    alignItems: "center",
    borderRadius: 8,
    flexDirection: "row",
    gap: 12,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  buttonGoogle: {
    backgroundColor: "#ffffff",
    borderColor: "#dadce0",
    borderWidth: 1
  },
  buttonGooglePressed: {
    backgroundColor: "#f8f9fa",
    borderColor: "#d2e3fc"
  },
  buttonApple: {
    backgroundColor: "#000000",
    borderColor: "#000000",
    borderWidth: 1
  },
  buttonApplePressed: {
    backgroundColor: "#1a1a1a",
    borderColor: "#1a1a1a"
  },
  buttonDisabled: {
    opacity: 0.65
  },
  googleIcon: {
    height: 20,
    width: 20
  },
  appleIcon: {
    height: 20,
    width: 17
  },
  buttonTextGoogle: {
    color: "#3c4043",
    fontSize: 15,
    fontWeight: "600"
  },
  buttonTextApple: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "600"
  }
});
