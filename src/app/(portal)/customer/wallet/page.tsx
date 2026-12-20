import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/auth/session";
import { getSignedDocumentUrl } from "@/lib/documents/signed-url";
import { Icon, type IconName } from "@/components/shared/icon";
import { PortalEmptyState } from "@/components/shared/empty-state";

const DOCUMENT_TYPE_ICON: Record<string, IconName> = {
  flight: "plane",
  hotel: "map-pin",
  excursion: "compass",
};

const DOCUMENT_TYPE_COLOR: Record<string, string> = {
  flight: "bg-sky-50 text-sky-600",
  hotel: "bg-teal-50 text-teal-600",
  excursion: "bg-amber-50 text-amber-600",
};

/**
 * Customer portal "Tickets & Vouchers" page — every `Document` row
 * attached to any of the customer's bookings (flight e-tickets, hotel
 * vouchers, excursion tickets), newest first.
 */
export default async function Page(): Promise<JSX.Element> {
  const userId = await getSessionUserId();

  const documents = userId
    ? await prisma.document.findMany({
        where: { booking: { customerId: userId, deletedAt: null } },
        include: { booking: true },
        orderBy: { createdAt: "desc" },
      })
    : [];

  if (documents.length === 0) {
    return (
      <PortalEmptyState
        icon="ticket"
        title="No tickets or vouchers yet"
        message="Flight e-tickets, hotel vouchers, and excursion tickets your trip manager uploads will show up here."
      />
    );
  }

  const signedUrls = await Promise.all(
    documents.map((document) => getSignedDocumentUrl(document.fileUrl))
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {documents.map((document, index) => (
        <a
          key={document.id}
          href={signedUrls[index] ?? "#"}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex items-center gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-300 ${signedUrls[index] ? "" : "opacity-50 pointer-events-none"}`}
        >
          <div
            className={`rounded-2xl p-3 ${DOCUMENT_TYPE_COLOR[document.type] ?? "bg-slate-50 text-slate-600"}`}
          >
            <Icon name={DOCUMENT_TYPE_ICON[document.type] ?? "file-text"} className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold text-slate-900">{document.title}</p>
            <p className="text-xs text-slate-500">
              {document.booking.destination} · {document.booking.packageName}
            </p>
          </div>
          <Icon name="download" className="ml-auto h-4 w-4 text-slate-300" />
        </a>
      ))}
    </div>
  );
}
