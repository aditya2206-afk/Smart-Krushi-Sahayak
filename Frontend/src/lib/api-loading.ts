type ApiLoadingState = {
  pending: number;
  listeners: Set<() => void>;
  originalFetch?: typeof window.fetch;
  installed?: boolean;
};

const loadingState = globalThis as unknown as {
  __sksApiLoading?: ApiLoadingState;
};

const state =
  loadingState.__sksApiLoading ??
  (loadingState.__sksApiLoading = {
    pending: 0,
    listeners: new Set(),
  });

function notify() {
  state.listeners.forEach((listener) => listener());
}

function begin() {
  state.pending += 1;
  notify();
}

function end() {
  state.pending = Math.max(0, state.pending - 1);
  notify();
}

function isApiUrl(input: RequestInfo | URL): boolean {
  const url =
    input instanceof Request
      ? input.url
      : input instanceof URL
        ? input.href
        : typeof input === "string"
          ? input
          : String(input);
  return url === "/api" || url.startsWith("/api/") || url.includes("/api/");
}

function installApiFetchTracking() {
  if (typeof window === "undefined" || state.installed) return;
  state.installed = true;
  state.originalFetch = window.fetch.bind(window);
  const originalFetch = state.originalFetch;

  window.fetch = (async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    if (!isApiUrl(input)) return originalFetch(input, init);
    begin();
    try {
      return await originalFetch(input, init);
    } finally {
      end();
    }
  }) as typeof window.fetch;
}

installApiFetchTracking();

export function getPendingApiRequests() {
  return state.pending;
}

export function subscribeToApiLoading(listener: () => void) {
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}
