"use client";

import { useEffect, useState, type FormEvent } from "react";
import { sendMessage, markThreadRead } from "@/app/(portal)/shared/messages-actions";
import { createBrowserClient } from "@/lib/supabase/client";

export interface ThreadMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: string;
}

/**
 * Real-time chat thread for a single booking, shared by the customer and
 * staff portals. Seeded from `initialMessages`, then kept live by a
 * Supabase Realtime subscription on new rows in `messages` scoped to this
 * booking — the RLS policy on that table (see `prisma/setup-realtime.sql`)
 * is what actually limits a client to events it's allowed to see.
 */
export function MessageThread(props: {
  bookingId: string;
  currentUserId: string;
  initialMessages: ThreadMessage[];
}) {
  const { bookingId, currentUserId, initialMessages } = props;
  const [messages, setMessages] = useState(initialMessages);
  const [text, setText] = useState("");

  useEffect(() => {
    markThreadRead(bookingId);
  }, [bookingId]);

  useEffect(() => {
    const supabase = createBrowserClient();
    const channel = supabase
      .channel(`messages-${bookingId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `bookingId=eq.${bookingId}` },
        (payload: { new: { id: string; senderId: string; messageText: string; createdAt: string } }) => {
          setMessages((current) => [
            ...current,
            {
              id: payload.new.id,
              senderId: payload.new.senderId,
              text: payload.new.messageText,
              createdAt: payload.new.createdAt,
            },
          ]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [bookingId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim()) return;
    const result = await sendMessage(bookingId, text);
    if (result && "success" in result) {
      setText("");
    }
  }

  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white">
      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex ${message.senderId === currentUserId ? "justify-end" : "justify-start"}`}
          >
            <p
              className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${
                message.senderId === currentUserId
                  ? "bg-sky-600 text-white"
                  : "bg-slate-50 text-slate-700"
              }`}
            >
              {message.text}
            </p>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2 border-t border-slate-100 p-3">
        <input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Type a message…"
          className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
        />
        <button
          type="submit"
          className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
        >
          Send
        </button>
      </form>
    </div>
  );
}
