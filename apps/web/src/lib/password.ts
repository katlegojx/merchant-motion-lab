import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";

import { getFirebase } from "./firebase";

/**
 * Really change the password on the account that is signed in. Firebase wants a
 * fresh sign-in for this, so the current password is checked first.
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const { auth } = getFirebase();
  const user = auth.currentUser;

  if (!user || !user.email) {
    throw new Error("No signed-in email account to change.");
  }

  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}

/** Plain words for the password failures a person can actually fix. */
export function passwordMessage(error: unknown): string {
  const code = (error as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "That current password is not right.";
    case "auth/weak-password":
      return "Use at least six characters for the new password.";
    case "auth/too-many-requests":
      return "Too many tries. Wait a few minutes and try again.";
    case "auth/requires-recent-login":
      return "Sign in again, then change the password.";
    case "auth/network-request-failed":
      return "No connection to the sign-in service. Try again.";
    default:
      return "The password could not be changed. Try again.";
  }
}
