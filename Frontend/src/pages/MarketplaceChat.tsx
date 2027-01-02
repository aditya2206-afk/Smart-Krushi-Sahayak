import {
  FormEvent,
  UIEvent,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ImagePlus, LockKeyhole, Search, Send } from "lucide-react";
import { io, type Socket } from "socket.io-client";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { PageHeader } from "@/components/skl/common";
import { cn } from "@/lib/utils";
import { t } from "@/lib/skl/i18n";
import { API_BASE_URL, getStoredToken, getStoredUser } from "@/lib/skl/auth";

interface Conversation {
  id: number;
  buyerId: number;
  sellerId: number;
  productId: number;
  buyer: { id: number; name: string };
  seller: { id: number; name: string; sellerProfile?: { businessName?: string | null } | null };
  product: { id: number; name: string; sellerId: number };
  unread: number;
  lastMessageAt: string | null;
  latestMessage: {
    id: number;
    content: string | null;
    type: "TEXT" | "IMAGE";
    createdAt: string;
    senderId: number;
  } | null;
}
interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  content: string | null;
  type: "TEXT" | "IMAGE";
  isRead: boolean;
  createdAt: string;
  attachment?: { secureUrl: string } | null;
}

function authHeaders() {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/chat${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || body.success === false)
    throw new Error(body.message || "Chat request failed.");
  return body as T;
}
function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2);
}
function time(value: string) {
  return new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

export function MarketplaceChatPage({
  as,
  startProductId,
}: {
  as: "buyer" | "seller";
  startProductId?: number;
}) {
  const currentUserId = getStoredUser()?.id ?? 0;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [typing, setTyping] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const selectedIdRef = useRef<number | null>(null);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const fileRef = useRef<HTMLInputElement>(null);
  selectedIdRef.current = selectedId;

  const selected = conversations.find((conversation) => conversation.id === selectedId);
  const person = selected
    ? as === "buyer"
      ? selected.seller.sellerProfile?.businessName?.trim() || selected.seller.name
      : selected.buyer.name
    : "";
  const filtered = useMemo(
    () =>
      conversations.filter((conversation) => {
        const name =
          as === "buyer"
            ? conversation.seller.sellerProfile?.businessName?.trim() || conversation.seller.name
            : conversation.buyer.name;
        return `${name} ${conversation.product.name}`.toLowerCase().includes(search.toLowerCase());
      }),
    [as, conversations, search],
  );
  const viewport = () =>
    messageScrollRef.current?.querySelector<HTMLElement>("[data-radix-scroll-area-viewport]") ??
    null;
  const bottom = () => {
    const element = viewport();
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: "auto" });
  };
  const handleScroll = (event: UIEvent<HTMLElement>) => {
    const element = event.target as HTMLElement;
    nearBottomRef.current =
      element.scrollHeight - element.scrollTop - element.clientHeight <= 150;
  };

  const loadConversations = async () => {
    const body = await api<{ conversations: Conversation[] }>("/conversations");
    setConversations(body.conversations);
    return body.conversations;
  };
  const loadMessages = async (id: number) => {
    const body = await api<{ messages: Message[] }>(`/conversations/${id}/messages?limit=50`);
    setMessages(body.messages);
  };
  const startConversation = async (productId: number) => {
    const body = await api<{ conversation: Conversation }>("/marketplace/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId }),
    });
    setConversations((items) =>
      items.some((item) => item.id === body.conversation.id)
        ? items
        : [body.conversation, ...items],
    );
    setSelectedId(body.conversation.id);
  };

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const items = await loadConversations();
        if (as === "buyer" && startProductId) {
          const existing = items.find((item) => item.productId === startProductId);
          if (existing) setSelectedId(existing.id);
          else await startConversation(startProductId);
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Unable to load chat.");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks-exhaustive-deps
  }, [as, startProductId]);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const socket = io(API_BASE_URL, { auth: { token }, transports: ["websocket", "polling"] });
    socketRef.current = socket;
    socket.on("connect", () => {
      setConnected(true);
      const id = selectedIdRef.current;
      if (id) socket.emit("conversation:join", id, () => socket.emit("read:mark", id));
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("message:new", (message: Message) => {
      if (message.conversationId === selectedIdRef.current) {
        setMessages((items) =>
          items.some((item) => item.id === message.id) ? items : [...items, message],
        );
      }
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
    socket.on("typing:start", (payload: { conversationId: number; userId: number }) => {
      if (payload.conversationId === selectedIdRef.current && payload.userId !== currentUserId)
        setTyping(true);
    });
    socket.on("typing:stop", (payload: { conversationId: number; userId: number }) => {
      if (payload.conversationId === selectedIdRef.current && payload.userId !== currentUserId)
        setTyping(false);
    });
    socket.on("read:receipt", (receipt: { conversationId: number; messageIds: number[] }) => {
      if (receipt.conversationId !== selectedIdRef.current) return;
      setMessages((items) =>
        items.map((item) =>
          receipt.messageIds.includes(item.id)
            ? { ...item, isRead: true }
            : item,
        ),
      );
    });
    socket.on("unread:update", (payload: { conversationId: number; reset?: boolean }) => {
      setConversations((items) =>
        items.map((item) =>
          item.id === payload.conversationId
            ? { ...item, unread: payload.reset ? 0 : item.unread + 1 }
            : item,
        ),
      );
    });
    return () => {
      socket.disconnect();
    };
  }, [currentUserId]);

  useEffect(() => {
    if (!selectedId) return;
    setMessages([]);
    void loadMessages(selectedId).catch((caught) =>
      setError(caught instanceof Error ? caught.message : "Unable to load messages."),
    );
    socketRef.current?.emit("conversation:join", selectedId, (result: { success?: boolean }) => {
      if (result?.success) {
        socketRef.current?.emit("read:mark", selectedId);
        setConversations((items) =>
          items.map((item) => (item.id === selectedId ? { ...item, unread: 0 } : item)),
        );
      }
    });
  }, [selectedId]);

  useLayoutEffect(() => {
    if (selectedId) {
      nearBottomRef.current = true;
    }
  }, [selectedId]);
  useLayoutEffect(() => {
    if (messages.length > 0 && nearBottomRef.current) bottom();
  }, [messages]);

  const uploadImage = (conversationId: number, file: File): Promise<number> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const form = new FormData();
      form.append("file", file);
      xhr.addEventListener("load", () => {
        try {
          const body = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) resolve(body.attachment.id);
          else reject(new Error(body.message || "Image upload failed."));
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
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedId || (!text.trim() && !pendingImage)) return;
    const content = text.trim();
    const image = pendingImage;
    const clientRequestId = crypto.randomUUID();
    let attachmentId: number | undefined;
    try {
      if (image) attachmentId = await uploadImage(selectedId, image);
      const payload = {
        conversationId: selectedId,
        ...(content ? { content } : {}),
        type: image ? "IMAGE" : "TEXT",
        ...(attachmentId ? { attachmentId } : {}),
        clientRequestId,
        tempId: clientRequestId,
      };
      const socket = socketRef.current;
      if (socket?.connected) {
        socket.emit("message:send", payload, (result: { success?: boolean; message?: Message }) => {
          if (result?.message)
            setMessages((items) =>
              items.some((item) => item.id === result.message!.id)
                ? items
                : [...items, result.message!],
            );
          else setError("Message failed to send.");
        });
      } else {
        const body = await api<{ message: Message }>(`/conversations/${selectedId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        setMessages((items) => [...items, body.message]);
      }
      setText("");
      setPendingImage(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Message failed to send.");
    }
  };

  return (
    <>
      <PageHeader
        title={as === "buyer" ? t("Chat with Seller") : t("Chat with Buyer")}
        subtitle={
          as === "buyer"
            ? t("Start a private conversation from a produce listing.")
            : t("Reply to buyers about your produce listings.")
        }
        breadcrumb={[t(as === "buyer" ? "Buyer" : "Seller"), t("Chat")]}
      />
      <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
        <LockKeyhole className="size-4 text-primary" />
        <span>{t("Private and Secure Chat")}</span>
        <Badge variant={connected ? "secondary" : "outline"} className="ml-auto">
          {connected ? t("Connected") : t("Disconnected")}
        </Badge>
      </div>
      {error && <p className="mb-3 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {loading ? (
        <Card className="grid h-[560px] place-items-center">{t("Loading conversations...")}</Card>
      ) : (
        <Card className="grid h-[calc(100vh-260px)] min-h-[540px] gap-0 overflow-hidden p-0 md:grid-cols-[19rem_1fr]">
          <aside className="min-h-0 border-r md:flex md:flex-col">
            <div className="border-b p-3">
              <div className="relative">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input value={search} onChange={(event) => setSearch(event.target.value)} className="pl-9" placeholder={t("Search conversations")} />
              </div>
            </div>
            <ScrollArea className="min-h-0 flex-1">
              {filtered.map((conversation) => {
                const name =
                  as === "buyer"
                    ? conversation.seller.sellerProfile?.businessName?.trim() || conversation.seller.name
                    : conversation.buyer.name;
                return (
                  <button key={conversation.id} onClick={() => setSelectedId(conversation.id)} className={cn("flex w-full items-center gap-3 border-b px-3 py-3 text-left hover:bg-muted/60", selectedId === conversation.id && "bg-pale/60")}>
                    <Avatar className="size-9"><AvatarFallback className="bg-pale text-forest">{initials(name)}</AvatarFallback></Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{conversation.product.name}</span>
                      <span className="flex items-center gap-2 text-[10px] text-muted-foreground">
                        <span className="truncate">{conversation.latestMessage?.content ?? t("New conversation")}</span>
                        {conversation.unread > 0 && <Badge className="ml-auto rounded-full">{conversation.unread}</Badge>}
                        {conversation.latestMessage && <span>{time(conversation.latestMessage.createdAt)}</span>}
                      </span>
                    </span>
                  </button>
                );
              })}
              {filtered.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{t("No conversations yet")}</p>}
            </ScrollArea>
          </aside>
          <section className="min-h-0 flex flex-col">
            {selected ? (
              <>
                <header className="flex items-center gap-3 border-b p-3">
                  <Avatar><AvatarFallback className="bg-pale text-forest">{initials(person)}</AvatarFallback></Avatar>
                  <div><p className="font-semibold">{person}</p><p className="text-xs text-muted-foreground">{selected.product.name}</p></div>
                </header>
                <ScrollArea ref={messageScrollRef} onScrollCapture={handleScroll} className="min-h-0 flex-1 bg-pale/25">
                  <div className="space-y-3 p-4 sm:p-6">
                    {messages.map((message) => (
                      <div key={message.id} className={cn("flex", message.senderId === currentUserId ? "justify-end" : "justify-start")}>
                        <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm shadow-soft", message.senderId === currentUserId ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-card")}>
                          {message.attachment?.secureUrl && <img src={message.attachment.secureUrl} alt={t("Attachment")} className="mb-2 max-h-72 rounded-lg object-cover" />}
                          {message.content && <p className="break-words">{message.content}</p>}
                          <p className="mt-1 text-[10px] text-muted-foreground">{time(message.createdAt)}{message.senderId === currentUserId && message.isRead ? ` • ${t("Read")}` : ""}</p>
                        </div>
                      </div>
                    ))}
                    {typing && <p className="text-xs text-muted-foreground">{t("Typing...")}</p>}
                  </div>
                </ScrollArea>
                <form onSubmit={(event) => void send(event)} className="flex items-center gap-2 border-t p-3">
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => setPendingImage(event.target.files?.[0] ?? null)} />
                  <Button type="button" variant="ghost" size="icon" onClick={() => fileRef.current?.click()} aria-label={t("Attach image")}><ImagePlus className="size-5" /></Button>
                  <Input value={text} onChange={(event) => setText(event.target.value)} maxLength={1000} placeholder={t("Type your message...")} />
                  <Button type="submit" size="icon" disabled={!text.trim() && !pendingImage} aria-label={t("Send message")}><Send className="size-4" /></Button>
                </form>
              </>
            ) : (
              <div className="grid h-full place-items-center p-8 text-center"><div><p className="font-medium">{t("Select a conversation")}</p><p className="mt-1 text-sm text-muted-foreground">{as === "buyer" ? t("Choose a seller conversation or start one from a produce listing.") : t("Choose a buyer conversation.")}</p></div></div>
            )}
          </section>
        </Card>
      )}
    </>
  );
}
