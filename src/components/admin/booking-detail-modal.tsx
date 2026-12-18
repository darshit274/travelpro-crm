"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  getBookingDetail,
  reassignBookingManager,
  type BookingDetail,
} from "@/app/(portal)/admin/actions";
import { recordPayment } from "@/app/(portal)/admin/payments-actions";
import { uploadDocument } from "@/app/(portal)/admin/documents-actions";
import { Avatar } from "@/components/shared/avatar";
import { Icon } from "@/components/shared/icon";
import { tripStatusBadgeClassName } from "@/lib/trip-status";

const TIMELINE_DOT_CLASSNAME: Record<
  BookingDetail["itinerary"][number]["state"],
  string
> = {
  done: "bg-emerald-500",
  active: "bg-sky-500 ring-4 ring-sky-100",
  upcoming: "bg-slate-300",
};

/**
 * Overlay modal showing a single booking's detail: customer info, itinerary
 * timeline, and assigned manager with a reassign control. Matches the
 * prototype's booking inspector modal (`#modal-timeline` etc). Fetches via
 * `getBookingDetail` whenever `bookingId` changes, and re-fetches after a
 * successful reassignment so the manager info reflects the change.
 */
export function BookingDetailModal(props: {
  bookingId: string | null;
  onClose: () => void;
  managers: Array<{ id: string; name: string }>;
}) {
  const { bookingId, onClose, managers } = props;
  const [detail, setDetail] = useState<BookingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isReassigning, setIsReassigning] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    let cancelled = false;

    if (!bookingId) {
      setDetail(null);
      setError(null);
      return;
    }

    setError(null);
    getBookingDetail(bookingId).then((result) => {
      if (cancelled) return;
      if ("error" in result) {
        setError(result.error);
        setDetail(null);
      } else {
        setDetail(result);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  if (!bookingId) {
    return null;
  }

  async function handleReassign(event: ChangeEvent<HTMLSelectElement>) {
    const newManagerId = event.target.value;
    if (!bookingId) return;

    setIsReassigning(true);
    try {
      const result = await reassignBookingManager(bookingId, newManagerId);

      if ("error" in result) {
        setError(result.error);
        return;
      }

      const refreshed = await getBookingDetail(bookingId);
      if (!("error" in refreshed)) {
        setDetail(refreshed);
      }
    } catch {
      // Guard against an unexpected rejection so the <select> never gets
      // stuck disabled with no feedback.
      setError("Something went wrong reassigning this booking. Please try again.");
    } finally {
      setIsReassigning(false);
    }
  }

  async function handleRecordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookingId) return;

    setIsRecordingPayment(true);
    try {
      const result = await recordPayment(bookingId, Number(paymentAmount));

      if ("error" in result) {
        setError(result.error);
        return;
      }

      setPaymentAmount("");
      const refreshed = await getBookingDetail(bookingId);
      if (!("error" in refreshed)) {
        setDetail(refreshed);
      }
    } catch {
      setError("Something went wrong recording this payment. Please try again.");
    } finally {
      setIsRecordingPayment(false);
    }
  }

  async function handleUploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!bookingId) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    const type = formData.get("type") as "flight" | "hotel" | "excursion";
    const title = formData.get("title") as string;

    setIsUploading(true);
    try {
      const result = await uploadDocument(bookingId, type, title, formData);

      if ("error" in result) {
        setError(result.error);
        return;
      }

      form.reset();
      const refreshed = await getBookingDetail(bookingId);
      if (!("error" in refreshed)) {
        setDetail(refreshed);
      }
    } catch {
      setError("Something went wrong uploading this document. Please try again.");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            {detail ? (
              <Avatar
                name={detail.customer.name}
                avatarUrl={detail.customer.avatarUrl}
                sizeClassName="w-12 h-12"
                roundedClassName="rounded-2xl"
              />
            ) : null}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-900">
                  {detail?.customer.name ?? "Loading…"}
                </h3>
                {detail?.customer.accountStatus === "invited" ? (
                  <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-100 text-amber-700">
                    Pending account setup
                  </span>
                ) : null}
                {detail ? (
                  <span
                    className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full ${tripStatusBadgeClassName(detail.tripStatus)}`}
                  >
                    {detail.tripStatus}
                  </span>
                ) : null}
              </div>
              {detail ? (
                <p className="text-xs text-slate-500">
                  Booking #{detail.bookingCode} &bull; {detail.packageName}
                </p>
              ) : null}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
          >
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>

        {error ? (
          <p role="alert" className="px-6 py-4 text-xs text-red-600">
            {error}
          </p>
        ) : null}

        {detail ? (
          <div className="p-6 overflow-y-auto grid md:grid-cols-5 gap-6">
            <div className="md:col-span-2 space-y-4">
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Customer Details
                </h4>
                <div className="text-xs space-y-2 text-slate-700">
                  <p className="flex items-center gap-2">
                    <Icon name="mail" className="w-3.5 h-3.5 text-slate-400" />
                    <span>{detail.customer.email}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Icon name="phone" className="w-3.5 h-3.5 text-slate-400" />
                    <span>{detail.customer.phone ?? "No phone on file"}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Icon name="users" className="w-3.5 h-3.5 text-slate-400" />
                    <span>{detail.guests}</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Icon
                      name="credit-card"
                      className="w-3.5 h-3.5 text-slate-400"
                    />
                    <span className="font-bold text-emerald-700">
                      {detail.totalPrice} &bull; {detail.paymentStatus}
                    </span>
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Payments
                </h4>
                {detail.payments.length === 0 ? (
                  <p className="text-xs text-slate-500">No payments recorded yet.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {detail.payments.map((payment) => (
                      <li
                        key={payment.id}
                        className="flex items-center justify-between text-xs text-slate-700"
                      >
                        <span className="font-bold text-emerald-700">{payment.amount}</span>
                        <span className="text-slate-400">
                          {payment.paidAt ? new Date(payment.paidAt).toLocaleDateString() : "—"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={handleRecordPayment} className="flex items-end gap-2 pt-2 border-t border-slate-200">
                  <div className="flex-1">
                    <label
                      htmlFor="record-payment-amount"
                      className="block text-[10px] font-bold uppercase text-slate-500 mb-1"
                    >
                      Amount
                    </label>
                    <input
                      id="record-payment-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={paymentAmount}
                      onChange={(event) => setPaymentAmount(event.target.value)}
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isRecordingPayment || !paymentAmount}
                    className="px-3 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl disabled:opacity-50"
                  >
                    Record Payment
                  </button>
                </form>
              </div>

              <div className="p-4 rounded-2xl border border-sky-200 bg-sky-50/50 space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  Assigned Trip Manager
                </h4>
                <div className="flex items-center gap-3">
                  <Avatar
                    name={detail.manager?.name ?? "Unassigned"}
                    avatarUrl={detail.manager?.avatarUrl ?? null}
                    sizeClassName="w-10 h-10"
                  />
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {detail.manager?.name ?? "Unassigned"}
                    </p>
                  </div>
                </div>
                <div className="pt-2 border-t border-sky-200/70">
                  <label className="block text-[10px] font-bold uppercase text-sky-700 mb-1">
                    Reassign Manager (Admin)
                  </label>
                  <select
                    value={detail.manager?.id ?? ""}
                    onChange={handleReassign}
                    disabled={isReassigning}
                    className="w-full text-xs font-semibold bg-white border border-sky-200 rounded-xl px-2.5 py-2 focus:outline-none"
                  >
                    <option value="" disabled>
                      Select a manager
                    </option>
                    {managers.map((manager) => (
                      <option key={manager.id} value={manager.id}>
                        {manager.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-3">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Upload Document
                </h4>
                <form onSubmit={handleUploadDocument} className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="upload-document-type"
                      className="block text-[10px] font-bold uppercase text-slate-500 mb-1"
                    >
                      Document Type
                    </label>
                    <select
                      id="upload-document-type"
                      name="type"
                      defaultValue="flight"
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:outline-none"
                    >
                      <option value="flight">Flight</option>
                      <option value="hotel">Hotel</option>
                      <option value="excursion">Excursion</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="upload-document-title"
                      className="block text-[10px] font-bold uppercase text-slate-500 mb-1"
                    >
                      Title
                    </label>
                    <input
                      id="upload-document-title"
                      name="title"
                      type="text"
                      className="w-full text-xs bg-white border border-slate-200 rounded-xl px-2.5 py-2 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="upload-document-file"
                      className="block text-[10px] font-bold uppercase text-slate-500 mb-1"
                    >
                      File
                    </label>
                    <input
                      id="upload-document-file"
                      name="file"
                      type="file"
                      className="w-full text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isUploading}
                    className="w-full px-3 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 rounded-xl disabled:opacity-50"
                  >
                    Upload Document
                  </button>
                </form>
              </div>
            </div>

            <div className="md:col-span-3">
              <div className="flex items-center justify-between mb-4">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Itinerary
                </h4>
                <span className="text-xs font-bold text-sky-600">
                  {detail.destination}
                </span>
              </div>
              <div className="space-y-4 border-l-2 border-slate-200 ml-3 pl-5">
                {detail.itinerary.map((item) => (
                  <div key={item.id} className="relative">
                    <span
                      className={`absolute -left-[27px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white ${TIMELINE_DOT_CLASSNAME[item.state]}`}
                    />
                    <p
                      className={`text-[11px] font-bold uppercase ${item.state === "active" ? "text-sky-600" : "text-slate-400"}`}
                    >
                      Day {item.dayNumber}
                    </p>
                    <p className="text-xs font-bold text-slate-900 mt-0.5">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.dateTime} &bull; {item.location}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold bg-slate-900 text-white hover:bg-slate-800 rounded-xl transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
