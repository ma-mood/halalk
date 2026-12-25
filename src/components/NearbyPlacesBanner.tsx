import { BadgeCheck, MapPin, X } from 'lucide-react';
import { getCopy } from '../lib/i18n';
import type { VerifiedPlace } from '../lib/verifiedPlaces';
import type { Language } from '../types/halal';

/** In-app banner: verified places added near the user since the last visit. */
export function NearbyPlacesBanner({
  lang,
  places,
  onOpenMap,
  onDismiss,
}: {
  lang: Language;
  places: VerifiedPlace[];
  onOpenMap: () => void;
  onDismiss: () => void;
}) {
  const t = getCopy(lang);
  if (places.length === 0) return null;
  return (
    <section role="status" className="mb-5 rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-extrabold text-amber-950 flex items-center gap-1.5">
          <BadgeCheck className="w-4 h-4 text-amber-600" aria-hidden="true" />
          {t.nearbyNewTitle}
        </h2>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t.nearbyDismiss}
          className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center hover:bg-amber-100"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
      <ul className="text-sm text-amber-950 space-y-0.5">
        {places.slice(0, 3).map((p) => (
          <li key={p.id} className="font-jp font-semibold truncate">
            • {p.name}
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onOpenMap}
        className="min-h-[40px] px-3 rounded-xl bg-amber-500 text-amber-950 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-amber-400"
      >
        <MapPin className="w-4 h-4" aria-hidden="true" />
        {t.nearbyShowMap}
      </button>
    </section>
  );
}
