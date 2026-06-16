export function isAlreadySignedInError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    error.name === "UserAlreadyAuthenticatedException" ||
    error.message.includes("There is already a signed in user")
  );
}
