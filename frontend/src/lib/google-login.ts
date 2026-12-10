const RETURN_TO_KEY = "trackon:auth-return-to";

export function beginGoogleLogin(returnTo?: string) {
  try {
    if (returnTo) {
      const target = new URL(returnTo, window.location.origin);
      if (target.origin === window.location.origin && target.pathname.startsWith("/betting/upcoming/")) {
        sessionStorage.setItem(RETURN_TO_KEY, `${target.pathname}${target.search}${target.hash}`);
      } else {
        sessionStorage.removeItem(RETURN_TO_KEY);
      }
    } else {
      sessionStorage.removeItem(RETURN_TO_KEY);
    }
  } catch {
    // If browser storage is unavailable, the normal dashboard fallback remains in place.
  }
  const backend = process.env.NEXT_PUBLIC_BACKEND_URL ?? "http://localhost:8080";
  window.location.href = `${backend}/oauth2/authorization/google`;
}

export function consumeAuthReturnTo() {
  try {
    const returnTo = sessionStorage.getItem(RETURN_TO_KEY);
    sessionStorage.removeItem(RETURN_TO_KEY);
    if (returnTo?.startsWith("/betting/upcoming/")) return returnTo;
  } catch {
    // Use the default destination when browser storage is unavailable.
  }
  return "/dashboard";
}
