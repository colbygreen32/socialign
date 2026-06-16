import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { autoSignIn, confirmResetPassword, resetPassword, signIn, signInWithRedirect, signUp } from "aws-amplify/auth";
import { configureAmplify } from "@/auth/amplify";
import { useAuth } from "@/auth/AuthProvider";
import { isAlreadySignedInError } from "@/auth/errors";
import { BrandHeader, FieldLabel, PrimaryButton } from "@/components/ui";
import { SocialAuthButtons } from "@/components/SocialAuthButtons";

type Mode = "sign-in" | "sign-up" | "forgot" | "reset";

export default function LoginScreen() {
  const { configured, loading, refreshUser, user } = useAuth();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [confirmationCode, setConfirmationCode] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <SafeAreaView edges={["top"]} style={styles.loadingShell}>
        <ActivityIndicator color="#17201c" size="large" />
        <Text style={styles.loadingText}>Checking your session</Text>
      </SafeAreaView>
    );
  }

  if (user) {
    return <Redirect href="/" />;
  }

  async function submit() {
    setError("");
    setMessage("");
    setSubmitting(true);

    try {
      configureAmplify();

      if (mode === "sign-in") {
        const result = await signIn({ username: email.trim(), password });
        if (!result.isSignedIn && result.nextStep.signInStep !== "DONE") {
          setError("Additional verification is required to finish signing in.");
          return;
        }

        await refreshUser();
        router.replace("/");
        return;
      }

      if (mode === "sign-up") {
        const trimmedEmail = email.trim();
        const result = await signUp({
          username: trimmedEmail,
          password,
          options: {
            userAttributes: {
              email: trimmedEmail,
              given_name: firstName.trim(),
              family_name: lastName.trim()
            },
            autoSignIn: true
          }
        });

        if (result.isSignUpComplete) {
          const signInResult = await signIn({ username: trimmedEmail, password });
          if (signInResult.isSignedIn) {
            await refreshUser();
            router.replace("/");
          }
          return;
        }

        if (result.nextStep.signUpStep === "COMPLETE_AUTO_SIGN_IN") {
          const signInResult = await autoSignIn();
          if (signInResult.isSignedIn) {
            await refreshUser();
            router.replace("/");
          }
          return;
        }

        setMode("sign-in");
        setMessage("Account created. Sign in to continue.");
        return;
      }

      if (mode === "forgot") {
        await resetPassword({ username: email.trim() });
        setMode("reset");
        setMessage("Enter the code from your email and a new password.");
        return;
      }

      await confirmResetPassword({
        username: email.trim(),
        confirmationCode: confirmationCode.trim(),
        newPassword: password
      });
      setMode("sign-in");
      setMessage("Password updated. Sign in with your new password.");
    } catch (submitError) {
      if (isAlreadySignedInError(submitError)) {
        await refreshUser();
        router.replace("/");
        return;
      }

      setError(submitError instanceof Error ? submitError.message : "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  async function social(provider: "Google" | "Apple") {
    setError("");
    try {
      configureAmplify();
      await signInWithRedirect({ provider });
    } catch (socialError) {
      if (isAlreadySignedInError(socialError)) {
        await refreshUser();
        router.replace("/");
        return;
      }

      setError(socialError instanceof Error ? socialError.message : "Social sign-in failed.");
    }
  }

  return (
    <SafeAreaView edges={["top"]} style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.shell}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <BrandHeader title={mode === "sign-up" ? "Create your account" : "Sign in to practice"} subtitle="Use email, Google, or Apple." />

        {!configured ? <Text style={styles.error}>Missing mobile Cognito environment variables.</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {message ? <Text style={styles.message}>{message}</Text> : null}

        {mode === "sign-up" ? (
          <View style={styles.row}>
            <View style={styles.fieldHalf}>
              <FieldLabel>First name</FieldLabel>
              <TextInput autoCapitalize="words" onChangeText={setFirstName} style={styles.input} value={firstName} />
            </View>
            <View style={styles.fieldHalf}>
              <FieldLabel>Last name</FieldLabel>
              <TextInput autoCapitalize="words" onChangeText={setLastName} style={styles.input} value={lastName} />
            </View>
          </View>
        ) : null}

        {mode !== "reset" ? (
          <View>
            <FieldLabel>Email</FieldLabel>
            <TextInput autoCapitalize="none" keyboardType="email-address" onChangeText={setEmail} style={styles.input} value={email} />
          </View>
        ) : null}

        {mode === "sign-in" || mode === "sign-up" || mode === "reset" ? (
          <View>
            <FieldLabel>{mode === "reset" ? "New password" : "Password"}</FieldLabel>
            <TextInput onChangeText={setPassword} secureTextEntry style={styles.input} value={password} />
          </View>
        ) : null}

        {mode === "reset" ? (
          <View>
            <FieldLabel>Verification code</FieldLabel>
            <TextInput onChangeText={setConfirmationCode} style={styles.input} value={confirmationCode} />
          </View>
        ) : null}

        <PrimaryButton disabled={submitting || !configured} onPress={submit}>
          {submitting ? "Working..." : mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : mode === "forgot" ? "Send reset code" : "Reset password"}
        </PrimaryButton>

        {mode === "sign-in" || mode === "sign-up" ? (
          <SocialAuthButtons
            disabled={submitting || !configured}
            onApple={() => social("Apple")}
            onGoogle={() => social("Google")}
          />
        ) : null}

        <View style={styles.links}>
          {mode === "sign-in" ? (
            <>
              <PrimaryButton variant="ghost" onPress={() => setMode("sign-up")}>Create account</PrimaryButton>
              <PrimaryButton variant="ghost" onPress={() => setMode("forgot")}>Forgot password?</PrimaryButton>
            </>
          ) : (
            <PrimaryButton variant="ghost" onPress={() => setMode("sign-in")}>Back to sign in</PrimaryButton>
          )}
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  loadingShell: {
    alignItems: "center",
    backgroundColor: "#f6faf7",
    flex: 1,
    gap: 12,
    justifyContent: "center"
  },
  loadingText: {
    color: "#17201c",
    fontSize: 16,
    fontWeight: "800"
  },
  safeArea: {
    backgroundColor: "#f6faf7",
    flex: 1
  },
  shell: {
    backgroundColor: "#f6faf7",
    flex: 1
  },
  content: {
    gap: 14,
    justifyContent: "center",
    minHeight: "100%",
    padding: 22
  },
  row: {
    flexDirection: "row",
    gap: 10
  },
  fieldHalf: {
    flex: 1
  },
  input: {
    backgroundColor: "#ffffff",
    borderColor: "#c8d7ce",
    borderRadius: 8,
    borderWidth: 1,
    color: "#17201c",
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 12
  },
  links: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "center"
  },
  error: {
    backgroundColor: "#ffe0dc",
    borderRadius: 8,
    color: "#8f2d1f",
    fontWeight: "700",
    padding: 12
  },
  message: {
    backgroundColor: "#dff4e5",
    borderRadius: 8,
    color: "#1d6730",
    fontWeight: "700",
    padding: 12
  }
});
