"use server";

import { isGoogleOAuthConfigured } from "@/auth";
import { SEU_GOOGLE_SIGNIN_REQUIRED_ERROR } from "@/lib/seu-identity";

export async function getAuthProviders() {
  return { google: isGoogleOAuthConfigured };
}

/**
 * Password-based student registration is disabled to prevent fake @seu.edu.bd IDs.
 * All student accounts are created and verified exclusively via SEU Google Workspace OAuth.
 */
export async function registerUser(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _formData: FormData
): Promise<{ success?: false; error: string }> {
  return {
    error: SEU_GOOGLE_SIGNIN_REQUIRED_ERROR,
  };
}
