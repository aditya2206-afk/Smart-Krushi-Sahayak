import {
  ChangeEvent,
  FormEvent,
  UIEvent,
  useEffect,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ArrowLeft, ImagePlus, LockKeyhole, Search, Send, X } from "lucide-react";
import { io, type Socket } from "socket.io-client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PageHeader } from "@/components/skl/common";
import { cn } from "@/lib/utils";
import { t } from "@/lib/skl/i18n";
import { API_BASE_URL, getStoredToken, getStoredUser } from "@/lib/skl/auth";

interface Officer {
  id: number;
  name: string;
  officerProfile: {
    designation?: string | null;
    specialization?: string | null;
    district?: string | null;
    state?: string | null;
  } | null;
}
interface Conversation {
  id: number;
  farmerId: number;
  officerId: number;
  farmer: {
    id: number;
    name: string;
    farmerProfile?: {
      village?: string | null;
      district?: string | null;
      state?: string | null;
    } | null;
  };
  officer: { id: number; name: string; officerProfile?: Officer["officerProfile"] };
  unread: number;
  lastMessageAt: string | null;
  updatedAt: string;
  latestMessage: {
    id: number;
    content: string | null;
    type: "TEXT" | "IMAGE";
    createdAt: string;
    senderId: number;
    attachment?: { secureUrl: string } | null;
  } | null;
}
interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  content: string | null;
  type: "TEXT" | "IMAGE";
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  attachment?: {
    id: number;
    secureUrl: string;
    mimeType: string;
    originalName: string;
    bytes: number;
  } | null;
}
interface Person {
  id: number;
  name: string;
  role: string;
  online: boolean;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2);
}
function time(value: string) {
  return new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}
function authHeaders() {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
class ChatRequestError extends Error {
  readonly statusCode: number | null;
  constructor(message: string, statusCode: number | null) {
    super(message);
    this.name = "ChatRequestError";
    this.statusCode = statusCode;
  }
}
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${API_BASE_URL}/api/chat${path}`, {
      ...init,
      headers: { ...authHeaders(), ...(init.headers ?? {}) },
      signal: controller.signal,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.success === false) {
      if (response.status === 401)
        throw new ChatRequestError("Your session expired or is invalid. Log in again.", 401);
      if (response.status === 403)
        throw new ChatRequestError(
          body.message || "You are not authorized to access this chat.",
          403,
        );
      if (response.status >= 500)
        throw new ChatRequestError(
          "The chat server encountered an error. Please try again.",
          response.status,
        );
      throw new ChatRequestError(body.message || "Chat request failed.", response.status);
    }
    return body as T;
  } catch (caught) {
    if (caught instanceof ChatRequestError) throw caught;
    if (caught instanceof Error && caught.name === "AbortError")
      throw new ChatRequestError("The chat request timed out. Please try again.", null);
    if (caught instanceof TypeError)
      throw new ChatRequestError(
        `Cannot reach the backend at ${API_BASE_URL}. Check that the backend is running and VITE_API_URL uses its actual port.`,
        null,
      );
    throw caught;
  } finally {
    window.clearTimeout(timeout);
  }
}

function PersonIdentity({ person, compact = false }: { person: Person; compact?: boolean }) {
  return (
    <>
      <span className="relative shrink-0">
        <Avatar className={compact ? "size-9" : "size-11"}>
          <AvatarFallback className="bg-pale text-xs font-semibold text-forest">
            {initials(person.name)}
          </AvatarFallback>
        </Avatar>
        <span
          className={cn(
            "absolute right-0 bottom-0 size-3 rounded-full border-2 border-card",
            person.online ? "bg-emerald-500" : "bg-muted-foreground",
          )}
        />
      </span>
      <span className="min-w-0 text-left">
        <span className="block truncate text-sm font-semibold">{person.name}</span>
        {!compact && (
          <span className="block truncate text-xs text-muted-foreground">{person.role}</span>
        )}
      </span>
    </>
  );
}

export function ChatPage({ as }: { as: "farmer" | "officer" }) {
  const user = getStoredUser();
  const currentUserId = user?.id ?? 0;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authExpired, setAuthExpired] = useState(false);
  const [connected, setConnected] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [pendingImage, setPendingImage] = useState<{ file: File; url: string } | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [sendRetry, setSendRetry] = useState(false);
  const [typing, setTyping] = useState(false);
  const [presence, setPresence] = useState<Record<number, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const selectedConversationRef = useRef<Conversation | null>(null);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const scrollIntentRef = useRef<"bottom" | "prepend" | null>(null);
  const preserveScrollRef = useRef<{ height: number; top: number } | null>(null);
  const previousMessagesRef = useRef<Message[]>([]);
  const pendingSendRef = useRef<{
    clientRequestId: string;
    conversationId: number;
    content?: string;
    type: "TEXT" | "IMAGE";
    attachmentId?: number;
    file?: File;
  } | null>(null);
  const getMessageViewport = (): HTMLElement | null =>
    messageScrollRef.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ??
    null;
  const scrollToBottom = (viewport: HTMLElement) =>
    viewport.scrollTo({ top: viewport.scrollHeight, behavior: "auto" });
  const handleScroll = (event: UIEvent<HTMLElement>) => {
    const viewport = event.target as HTMLElement;
    isNearBottomRef.current =
      viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 150;
  };
  const handleImageLoad = () => {
    const viewport = getMessageViewport();
    if (viewport && isNearBottomRef.current) scrollToBottom(viewport);
  };
  const reportChatError = useCallback((caught: unknown) => {
    const message =
      caught instanceof Error ? caught.message : "Unable to complete the chat request.";
    if (caught instanceof ChatRequestError && caught.statusCode === 401) {
      setAuthExpired(true);
      setError("Your session expired or is invalid. Log in again.");
      return;
    }
    setError(message);
  }, []);
  const selectedConversation = conversations.find((conversation) => conversation.id === selectedId);
  selectedIdRef.current = selectedId;
  selectedConversationRef.current = selectedConversation ?? null;
  const selectedPerson = useMemo<Person | null>(() => {
    if (!selectedConversation) return null;
    if (as === "farmer") {
      const officer = selectedConversation.officer;
      return {
        id: officer.id,
        name: officer.name,
        role:
          officer.officerProfile?.designation ||
          officer.officerProfile?.specialization ||
          "Verified Krushi Adhikari",
        online: presence[officer.id] ?? false,
      };
    }
    return {
      id: selectedConversation.farmer.id,
      name: selectedConversation.farmer.name,
      role:
        [
          selectedConversation.farmer.farmerProfile?.village,
          selectedConversation.farmer.farmerProfile?.district,
        ]
          .filter(Boolean)
          .join(", ") || "Farmer",
      online: presence[selectedConversation.farmer.id] ?? false,
    };
  }, [as, presence, selectedConversation]);

  const filteredOfficers = useMemo(
    () =>
      officers.filter((officer) =>
        `${officer.name} ${officer.officerProfile?.designation ?? ""} ${officer.officerProfile?.specialization ?? ""}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [officers, search],
  );
  const filteredConversations = useMemo(
    () =>
      conversations.filter((conversation) => {
        const name = as === "farmer" ? conversation.officer.name : conversation.farmer.name;
        return name.toLowerCase().includes(search.toLowerCase());
      }),
    [as, conversations, search],
  );

  const loadConversations = async () => {
    setError("");
    const body = await api<{ conversations: Conversation[] }>("/conversations");
    setConversations(body.conversations);
  };
  const loadOfficers = async () => {
    const body = await api<{ officers: Officer[] }>("/officers");
    setOfficers(body.officers);
  };
  const loadMessages = async (conversationId: number, cursor?: number) => {
    const viewport = getMessageViewport();
    const preserve =
      cursor && viewport ? { height: viewport.scrollHeight, top: viewport.scrollTop } : null;
    if (preserve) {
      scrollIntentRef.current = "prepend";
      preserveScrollRef.current = preserve;
    }
    const body = await api<{ messages: Message[]; nextCursor: number | null }>(
      `/conversations/${conversationId}/messages?limit=50${cursor ? `&cursor=${cursor}` : ""}`,
    );
    setMessages((items) => (cursor ? [...body.messages, ...items] : body.messages));
    setNextCursor(body.nextCursor);
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await loadConversations();
        if (as === "farmer") await loadOfficers();
      } catch (caught) {
        if (!cancelled) reportChatError(caught);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [as, reportChatError]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const socket = io(API_BASE_URL, {
      auth: { token },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnected(true);
      const conversationId = selectedIdRef.current;
      if (conversationId)
        socket.emit("conversation:join", conversationId, (result: { success?: boolean }) => {
          if (result?.success) socket.emit("read:mark", conversationId);
        });
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (caught: Error) => {
      setConnected(false);
      if (/authentication|required|invalid/i.test(caught.message)) {
        setAuthExpired(true);
        setError("Socket authentication failed. Log in again.");
      } else {
        setError("Real-time connection unavailable. Reconnecting...");
      }
    });
    socket.on("message:new", (message: Message) => {
      setMessages((items) =>
        items.some((item) => item.id === message.id) ? items : [...items, message],
      );
      setConversations((items) =>
        items.map((item) =>
          item.id === message.conversationId
            ? {
                ...item,
                latestMessage: message,
                lastMessageAt: message.createdAt,
                unread:
                  message.senderId !== currentUserId &&
                  selectedIdRef.current !== message.conversationId
                    ? item.unread + 1
                    : item.unread,
              }
            : item,
        ),
      );
    });
    socket.on("read:receipt", (receipt: { conversationId: number; messageIds: number[] }) => {
      setMessages((items) =>
        items.map((item) =>
          receipt.messageIds.includes(item.id)
            ? { ...item, isRead: true, readAt: new Date().toISOString() }
            : item,
        ),
      );
    });
    socket.on("typing:start", (payload: { conversationId: number; userId: number }) => {
      if (payload.conversationId === selectedIdRef.current && payload.userId !== currentUserId)
        setTyping(true);
    });
    socket.on("typing:stop", (payload: { conversationId: number; userId: number }) => {
      if (payload.conversationId === selectedIdRef.current && payload.userId !== currentUserId)
        setTyping(false);
    });
    socket.on("presence:status", (payload: { userId: number; online: boolean }) =>
      setPresence((items) => ({ ...items, [payload.userId]: payload.online })),
    );
    socket.on(
      "unread:update",
      (payload: { conversationId: number; increment?: number; reset?: boolean }) => {
        setConversations((items) =>
          items.map((item) =>
            item.id === payload.conversationId
              ? { ...item, unread: payload.reset ? 0 : item.unread + (payload.increment ?? 1) }
              : item,
          ),
        );
      },
    );
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [currentUserId]);

  useEffect(() => {
    const selectedConversation = selectedConversationRef.current;
    if (!selectedConversation || !socketRef.current) return;
    const socket = socketRef.current;
    socket.emit("conversation:join", selectedConversation.id, (result: { success?: boolean }) => {
      if (result?.success) {
        socket.emit("read:mark", selectedConversation.id);
        setConversations((items) =>
          items.map((item) =>
            item.id === selectedConversation.id ? { ...item, unread: 0 } : item,
          ),
        );
      }
    });
    loadMessages(selectedConversation.id).catch(reportChatError);
    const ids =
      as === "farmer" ? [selectedConversation.officer.id] : [selectedConversation.farmer.id];
    socket.emit(
      "presence:query",
      ids,
      (result: { statuses?: { userId: number; online: boolean }[] }) => {
        setPresence((items) => {
          const next = { ...items };
          result?.statuses?.forEach((status) => {
            next[status.userId] = status.online;
          });
          return next;
        });
      },
    );
    // selectedConversationRef tracks the current object without reloading on unread updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [as, selectedId]);

  useLayoutEffect(() => {
    if (!selectedId) return;
    scrollIntentRef.current = "bottom";
    isNearBottomRef.current = true;
  }, [selectedId]);

  useLayoutEffect(() => {
    const viewport = getMessageViewport();
    if (!viewport || messages.length === 0) return;
    const previous = previousMessagesRef.current;
    const intent = scrollIntentRef.current;
    if (intent === "bottom") {
      scrollToBottom(viewport);
      scrollIntentRef.current = null;
    } else if (intent === "prepend" && preserveScrollRef.current) {
      const delta = viewport.scrollHeight - preserveScrollRef.current.height;
      viewport.scrollTop = preserveScrollRef.current.top + delta;
      preserveScrollRef.current = null;
      scrollIntentRef.current = null;
    } else if (
      previous.length > 0 &&
      messages.length > previous.length &&
      messages[messages.length - 1]?.id !== previous[previous.length - 1]?.id &&
      isNearBottomRef.current
    ) {
      scrollToBottom(viewport);
    }
    previousMessagesRef.current = messages;
  }, [messages]);

  const selectConversation = (conversation: Conversation) => {
    setSelectedId(conversation.id);
    setMobileOpen(true);
    setMessages([]);
  };
  const selectOfficer = async (officer: Officer) => {
    const existing = conversations.find((conversation) => conversation.officerId === officer.id);
    if (existing) {
      selectConversation(existing);
      return;
    }
    try {
      const body = await api<{ conversation: Conversation }>("/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ officerId: officer.id }),
      });
      setConversations((items) => [body.conversation, ...items]);
      setSelectedId(body.conversation.id);
      setMobileOpen(true);
      setMessages([]);
    } catch (caught) {
      reportChatError(caught);
    }
  };
  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Only JPEG, PNG and WebP crop images are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Crop image must be 5 MB or smaller.");
      return;
    }
    if (pendingImage) URL.revokeObjectURL(pendingImage.url);
    setPendingImage({ file, url: URL.createObjectURL(file) });
  };
  const uploadAttachment = (
    conversationId: number,
    file: File,
    clientRequestId: string,
  ): Promise<number> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file);
      form.append("clientRequestId", clientRequestId);
      xhr.upload.addEventListener("progress", (event) => {
        if (event.lengthComputable)
          setUploadProgress(Math.round((event.loaded / event.total) * 100));
      });
      xhr.addEventListener("load", () => {
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(body.attachment.id);
          else {
            if (xhr.status === 401) setAuthExpired(true);
            reject(new Error(body.message || "Image upload failed."));
          }
        } catch {
          reject(new Error("Image upload failed."));
        }
      });
      xhr.addEventListener("error", () => reject(new Error("Network error during image upload.")));
      xhr.open("POST", `${API_BASE_URL}/api/chat/conversations/${conversationId}/attachments`);
      const token = getStoredToken();
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
      xhr.send(form);
    });
  const clearPendingSend = () => {
    pendingSendRef.current = null;
    setSendRetry(false);
    setText("");
    setPendingImage(null);
    setUploadProgress(0);
    if (fileRef.current) fileRef.current.value = "";
  };
  const submitSend = async (pending: {
    clientRequestId: string;
    conversationId: number;
    content?: string;
    type: "TEXT" | "IMAGE";
    attachmentId?: number;
  }) => {
    scrollIntentRef.current = "bottom";
    const payload = {
      conversationId: pending.conversationId,
      content: pending.content,
      type: pending.type,
      attachmentId: pending.attachmentId,
      clientRequestId: pending.clientRequestId,
      tempId: pending.clientRequestId,
    };
    const socket = socketRef.current;
    if (socket?.connected) {
      socket.emit("message:send", payload, (result: { success?: boolean; message?: Message }) => {
        if (!result?.success) {
          setError("Message failed to send. Retry send.");
          setSendRetry(true);
          return;
        }
        if (result.message)
          setMessages((items) =>
            items.some((item) => item.id === result.message!.id)
              ? items
              : [...items, result.message!],
          );
        clearPendingSend();
      });
      return;
    }
    const body = await api<{ message: Message }>(
      `/conversations/${pending.conversationId}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: pending.content,
          type: pending.type,
          attachmentId: pending.attachmentId,
          clientRequestId: pending.clientRequestId,
        }),
      },
    );
    setMessages((items) =>
      items.some((item) => item.id === body.message.id) ? items : [...items, body.message],
    );
    clearPendingSend();
  };
  const retrySend = async () => {
    const pending = pendingSendRef.current;
    if (!pending) return;
    setError("");
    try {
      if (pending.type === "IMAGE" && !pending.attachmentId && pending.file) {
        pending.attachmentId = await uploadAttachment(
          pending.conversationId,
          pending.file,
          pending.clientRequestId,
        );
      }
      await submitSend(pending);
    } catch (caught) {
      reportChatError(caught);
      setSendRetry(true);
    }
  };
  const sendMessage = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedConversation || (!text.trim() && !pendingImage)) return;
    const conversationId = selectedConversation.id;
    const content = text.trim();
    const image = pendingImage;
    const clientRequestId = crypto.randomUUID();
    const pending: NonNullable<typeof pendingSendRef.current> = {
      clientRequestId,
      conversationId,
      ...(content ? { content } : {}),
      type: (image ? "IMAGE" : "TEXT") as "TEXT" | "IMAGE",
      ...(image ? { file: image.file } : {}),
    };
    pendingSendRef.current = pending;
    setSendRetry(false);
    setError("");
    try {
      if (image) {
        setUploadProgress(0);
        pending.attachmentId = await uploadAttachment(conversationId, image.file, clientRequestId);
      }
      await submitSend(pending);
    } catch (caught) {
      reportChatError(caught);
      setSendRetry(true);
    }
  };
  const typingEvent = (active: boolean) => {
    if (!selectedId || !socketRef.current?.connected) return;
    socketRef.current.emit(active ? "typing:start" : "typing:stop", selectedId);
  };
  const latestMessage = (conversation: Conversation) => conversation.latestMessage;
  const retry = async () => {
    if (authExpired) {
      localStorage.removeItem("authToken");
      localStorage.removeItem("authUser");
      window.location.assign("/login");
      return;
    }
    if (sendRetry && pendingSendRef.current) {
      await retrySend();
      return;
    }
    setLoading(true);
    try {
      await loadConversations();
      if (as === "farmer") await loadOfficers();
    } catch (caught) {
      reportChatError(caught);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        title={as === "farmer" ? t("Chat with Expert") : t("Chat Inbox")}
        subtitle={
          as === "farmer"
            ? t("Private, quick conversations with verified Krushi Adhikaris.")
            : t("Reply to conversations initiated by farmers.")
        }
        breadcrumb={["Dashboard", as === "farmer" ? "Chat with Expert" : "Chat Inbox"]}
      />
      <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
        <LockKeyhole className="size-4 text-primary" />
        <span>{t("Private and Secure Chat")}</span>
        <Badge variant={connected ? "secondary" : "outline"} className="ml-auto text-[10px]">
          {connected ? t("Connected") : t("Disconnected")}
        </Badge>
      </div>
      {error && (
        <div className="mb-3 flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          <span className="flex-1">{error}</span>
          <Button variant="ghost" size="sm" onClick={() => void retry()}>
            {authExpired ? t("Log in again") : sendRetry ? t("Retry send") : t("Retry")}
          </Button>
        </div>
      )}
      {loading ? (
        <Card className="grid h-[560px] place-items-center">
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <span className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            {t("Loading conversations...")}
          </div>
        </Card>
      ) : (
        <Card className="grid h-[calc(100vh-260px)] min-h-[540px] gap-0 overflow-hidden p-0 md:grid-cols-[19rem_1fr]">
          <aside
            className={cn("min-h-0 border-r md:flex md:flex-col", mobileOpen && "hidden md:flex")}
          >
            <div className="border-b p-3">
              <div className="relative">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  className="pl-9"
                  placeholder={
                    as === "farmer" ? t("Search verified officers") : t("Search farmers")
                  }
                />
              </div>
            </div>
            {as === "farmer" && (
              <div className="border-b p-2">
                <p className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {t("Verified Krushi Adhikaris")}
                </p>
                <ScrollArea className="max-h-44">
                  {filteredOfficers.length === 0 ? (
                    <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                      {t("No officers found")}
                    </p>
                  ) : (
                    filteredOfficers.map((officer) => (
                      <button
                        key={officer.id}
                        onClick={() => void selectOfficer(officer)}
                        className="flex w-full items-center gap-3 rounded-lg px-2 py-2 hover:bg-muted"
                      >
                        <PersonIdentity
                          person={{
                            id: officer.id,
                            name: officer.name,
                            role:
                              officer.officerProfile?.designation ||
                              officer.officerProfile?.specialization ||
                              "Verified Krushi Adhikari",
                            online: presence[officer.id] ?? false,
                          }}
                          compact
                        />
                      </button>
                    ))
                  )}
                </ScrollArea>
              </div>
            )}
            <ScrollArea className="min-h-0 flex-1">
              <p className="px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {as === "farmer" ? t("Recent conversations") : t("Farmer conversations")}
              </p>
              {conversations.length === 0 ? (
                <p className="p-6 text-center text-sm text-muted-foreground">
                  {t("No conversations yet")}
                </p>
              ) : (
                filteredConversations.map((conversation) => {
                  const person: Person =
                    as === "farmer"
                      ? {
                          id: conversation.officer.id,
                          name: conversation.officer.name,
                          role:
                            conversation.officer.officerProfile?.designation ||
                            "Verified Krushi Adhikari",
                          online: presence[conversation.officer.id] ?? false,
                        }
                      : {
                          id: conversation.farmer.id,
                          name: conversation.farmer.name,
                          role: "Farmer",
                          online: presence[conversation.farmer.id] ?? false,
                        };
                  const latest = latestMessage(conversation);
                  return (
                    <button
                      key={conversation.id}
                      onClick={() => selectConversation(conversation)}
                      className={cn(
                        "flex w-full items-center gap-3 border-b px-3 py-3 text-left hover:bg-muted/60",
                        selectedId === conversation.id && "bg-pale/60",
                      )}
                    >
                      <PersonIdentity person={person} compact />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-xs text-muted-foreground">
                            {latest?.content ??
                              (latest?.type === "IMAGE" ? t("Crop image") : t("New conversation"))}
                          </span>
                          {conversation.unread > 0 && (
                            <Badge className="ml-auto h-5 min-w-5 justify-center rounded-full px-1.5">
                              {conversation.unread}
                            </Badge>
                          )}
                        </span>
                        <span className="block text-[10px] text-muted-foreground">
                          {latest ? time(latest.createdAt) : ""}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
            </ScrollArea>
          </aside>
          <section className={cn("min-h-0 flex-col", mobileOpen ? "flex" : "hidden md:flex")}>
            {selectedConversation && selectedPerson ? (
              <>
                <header className="flex items-center gap-3 border-b p-3">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    onClick={() => setMobileOpen(false)}
                    aria-label={t("Back to conversations")}
                  >
                    <ArrowLeft className="size-5" />
                  </Button>
                  <PersonIdentity person={selectedPerson} />
                  <span
                    className={cn(
                      "ml-auto text-xs",
                      selectedPerson.online ? "text-emerald-600" : "text-muted-foreground",
                    )}
                  >
                    {selectedPerson.online ? t("Online") : t("Offline")}
                  </span>
                </header>
                <ScrollArea
                  ref={messageScrollRef}
                  onScrollCapture={handleScroll}
                  className="min-h-0 flex-1 bg-pale/25"
                >
                  <div className="space-y-3 p-4 sm:p-6">
                    {messages.length === 0 && (
                      <div className="mx-auto max-w-sm py-16 text-center">
                        <p className="text-sm font-medium">{t("Start this conversation")}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t("Send a quick question or a crop image.")}
                        </p>
                      </div>
                    )}
                    {nextCursor && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="mx-auto block"
                        onClick={() => void loadMessages(selectedConversation.id, nextCursor)}
                      >
                        {t("Load earlier messages")}
                      </Button>
                    )}
                    {messages.map((message) => (
                      <div
                        key={message.id}
                        className={cn(
                          "flex",
                          message.senderId === currentUserId ? "justify-end" : "justify-start",
                        )}
                      >
                        <div
                          className={cn(
                            "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-soft sm:max-w-[70%]",
                            message.senderId === currentUserId
                              ? "rounded-br-sm bg-primary text-primary-foreground"
                              : "rounded-bl-sm bg-card",
                          )}
                        >
                          {message.attachment?.secureUrl && (
                            <img
                              src={message.attachment.secureUrl}
                              alt={t("Crop attachment")}
                              className="mb-2 max-h-72 w-full rounded-lg object-cover"
                              onLoad={handleImageLoad}
                            />
                          )}
                          {message.content && <p className="break-words">{message.content}</p>}
                          <p
                            className={cn(
                              "mt-1 text-[10px]",
                              message.senderId === currentUserId
                                ? "text-white/70"
                                : "text-muted-foreground",
                            )}
                          >
                            {time(message.createdAt)}
                            {message.senderId === currentUserId && message.isRead
                              ? ` • ${t("Read")}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    ))}
                    {typing && <p className="text-xs text-muted-foreground">{t("Typing...")}</p>}
                  </div>
                </ScrollArea>
                {pendingImage && (
                  <div className="flex items-center gap-3 border-t px-3 py-2">
                    <img
                      src={pendingImage.url}
                      alt={t("Selected crop preview")}
                      className="size-14 rounded-lg object-cover"
                    />
                    <span className="min-w-0 truncate text-xs">{pendingImage.file.name}</span>
                    {uploadProgress > 0 && <span className="text-xs">{uploadProgress}%</span>}
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        URL.revokeObjectURL(pendingImage.url);
                        setPendingImage(null);
                      }}
                      aria-label={t("Remove attachment")}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                )}
                <form
                  onSubmit={(event) => void sendMessage(event)}
                  className="flex items-center gap-2 border-t p-3"
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={chooseImage}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => fileRef.current?.click()}
                    aria-label={t("Attach crop image")}
                  >
                    <ImagePlus className="size-5" />
                  </Button>
                  <Input
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      typingEvent(Boolean(event.target.value));
                    }}
                    onBlur={() => typingEvent(false)}
                    maxLength={1000}
                    placeholder={t("Type your message...")}
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={!text.trim() && !pendingImage}
                    aria-label={t("Send message")}
                  >
                    <Send className="size-4" />
                  </Button>
                </form>
              </>
            ) : (
              <div className="grid h-full place-items-center p-8 text-center">
                <div>
                  <p className="font-medium">{t("Select a conversation")}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {as === "farmer"
                      ? t("Choose a verified officer to start a private chat.")
                      : t("Choose an initiated farmer conversation.")}
                  </p>
                </div>
              </div>
            )}
          </section>
        </Card>
      )}
    </>
  );
}
