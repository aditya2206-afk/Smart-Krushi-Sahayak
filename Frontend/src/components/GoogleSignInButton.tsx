import { useEffect, useRef, useState } from "react";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleCallbacks {
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard";
              theme?: "outline";
              size?: "large";
              text?: "continue_with";
              shape?: "pill" | "rectangular";
              width?: number;
              logo_alignment?: "left";
            },
          ) => void;
          cancel: () => void;
        };
      };
    };
  }
}

let googleScriptLoadPromise: Promise<void> | null = null;
let initializedClientId: string | null = null;
let activeCallbacks: { current: GoogleCallbacks } | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptLoadPromise) return googleScriptLoadPromise;

  const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity="true"]');
  googleScriptLoadPromise = new Promise<void>((resolve, reject) => {
    const script = existing ?? document.createElement("script");
    const handleLoad = () => {
      if (window.google?.accounts?.id) {
        script.dataset["googleIdentityLoaded"] = "true";
        resolve();
      } else {
        reject(new Error("Google Identity Services loaded without its sign-in API."));
      }
    };
    const handleError = () => reject(new Error("Google Identity Services could not be loaded."));

    if (existing?.dataset["googleIdentityLoaded"] === "true") {
      handleLoad();
      return;
    }

    script.addEventListener("load", handleLoad, { once: true });
    script.addEventListener("error", handleError, { once: true });
    if (!existing) {
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      script.dataset["googleIdentity"] = "true";
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    googleScriptLoadPromise = null;
    throw error;
  });

  return googleScriptLoadPromise;
}

export function GoogleSignInButton({
  onCredential,
  onError,
  disabled = false,
}: {
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scriptReady, setScriptReady] = useState(false);
  const callbacksRef = useRef<GoogleCallbacks>({ onCredential, onError });
  callbacksRef.current = { onCredential, onError };

  useEffect(() => {
    activeCallbacks = callbacksRef;
    return () => {
      if (activeCallbacks === callbacksRef) activeCallbacks = null;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void loadGoogleIdentityScript()
      .then(() => {
        if (active) setScriptReady(true);
      })
      .catch(() => {
        if (active) {
          callbacksRef.current.onError(
            "Google Sign-In could not load. Check your connection and OAuth client configuration.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const clientId = (import.meta.env["VITE_GOOGLE_CLIENT_ID"] as string | undefined)?.trim();
    const googleId = window.google?.accounts?.id;
    if (!clientId) {
      if (scriptReady) callbacksRef.current.onError("Google Sign-In is not configured. Set VITE_GOOGLE_CLIENT_ID.");
      return;
    }
    if (!/^[\w.-]+\.apps\.googleusercontent\.com$/i.test(clientId)) {
      callbacksRef.current.onError(
        `Google Sign-In requires a Google OAuth 2.0 Web application client ID. Authorize ${window.location.origin} as a JavaScript origin.`,
      );
      return;
    }
    if (!scriptReady || !googleId || !containerRef.current) return;
    if (initializedClientId && initializedClientId !== clientId) {
      callbacksRef.current.onError(
        "Google Sign-In was initialized with a different client ID. Reload the page after correcting VITE_GOOGLE_CLIENT_ID.",
      );
      return;
    }

    if (!initializedClientId) {
      googleId.initialize({
        client_id: clientId,
        callback: (response) => {
          const callbacks = activeCallbacks?.current;
          if (!callbacks) return;
          if (!response.credential) {
            callbacks.onError("Google Sign-In did not return a credential. Please try again.");
            return;
          }
          callbacks.onCredential(response.credential);
        },
      });
      initializedClientId = clientId;
    }

    containerRef.current.replaceChildren();
    googleId.renderButton(containerRef.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "continue_with",
      shape: "rectangular",
      logo_alignment: "left",
    });
  }, [scriptReady]);

  return (
    <div
      ref={containerRef}
      aria-disabled={disabled}
      className={`flex min-h-11 w-full justify-center overflow-hidden [&>div]:w-full [&>div>iframe]:w-full ${
        disabled ? "pointer-events-none opacity-60" : ""
      }`}
    />
  );
}
