import { createClient } from "@supabase/supabase-js";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing Supabase environment variables. Check .env.local."
  );
}

// Read before createClient, which clears the URL once it has signed the user in
const linkParams = new URLSearchParams(
  typeof window === "undefined" ? "" : window.location.hash.slice(1)
);
/** What an email link or sign-in redirect opened this page for, if one did. */
export const authLink = {
  isAuthLink: linkParams.has("access_token") || linkParams.has("error_description"),
  isPasswordReset: linkParams.get("type") === "recovery",
  error: linkParams.get("error_description"),
};

export const supabase = createClient(
  supabaseUrl,
  supabaseKey
);
