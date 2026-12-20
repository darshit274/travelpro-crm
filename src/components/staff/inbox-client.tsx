"use client";

import { useState } from "react";
import { getThreadMessages } from "@/app/(portal)/shared/messages-actions";
import { MessageThread, type ThreadMessage } from "@/components/chat/message-thread";
import { Avatar } from "@/components/shared/avatar";

export interface InboxBooking {
  id: string;
  customerName: string;
  customerAvatarUrl: string | null;
  destination: string;
  lastMessageText?: string | null;
  unreadCount?: number;
}

/**
 * Client half of the staff "Customer Inbox" page: a thread list on the
 * left (one entry per managed booking), and the selected thread's
 * `MessageThread` on the right. Messages for the selected thread are
 * fetched on selection, not up front — `getThreadMessages` is a Server
 * Action, so this stays a plain click handler rather than a route change.
 */
export function InboxClient(props: { bookings: InboxBooking[]; currentUserId: string }) {
  const { bookings, currentUserId } = props;
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ThreadMessage[] | null>(null);
  const [readBookingIds, setReadBookingIds] = useState<Set<string>>(new Set());

  async function selectBooking(bookingId: string) {
    setSelectedBookingId(bookingId);
    setMessages(null);
    setReadBookingIds((prev) => new Set(prev).add(bookingId));
    const result = await getThreadMessages(bookingId);
    setMessages(Array.isArray(result) ? result : []);
  }

  return (
    <div className="grid gap-4 sm:grid-cols-[18rem_1fr]">
      <div className="space-y-2">
        {bookings.map((booking) => {
          const unreadCount = readBookingIds.has(booking.id) ? 0 : booking.unreadCount ?? 0;
          return (
            <button
              key={booking.id}
              type="button"
              onClick={() => selectBooking(booking.id)}
              className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${
                booking.id === selectedBookingId
                  ? "border-sky-400 bg-sky-50"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <Avatar name={booking.customerName} avatarUrl={booking.customerAvatarUrl} sizeClassName="h-9 w-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{booking.customerName}</p>
                <p className="truncate text-xs text-slate-500">
                  {booking.lastMessageText || booking.destination}
                </p>
              </div>
              {unreadCount > 0 && (
                <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-sky-600 px-1.5 text-xs font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div>
        {selectedBookingId && messages ? (
          <MessageThread
            key={selectedBookingId}
            bookingId={selectedBookingId}
            currentUserId={currentUserId}
            initialMessages={messages}
          />
        ) : selectedBookingId ? (
          <p className="flex h-full items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-400">
            Loading conversation…
          </p>
        ) : (
          <p className="flex h-full items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-400">
            Select a conversation to view messages.
          </p>
        )}
      </div>
    </div>
  );
}
