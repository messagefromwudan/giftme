"use client";

import { useActionState } from "react";
import { saveVideoLink, type VideoLinkResult } from "../../actions";

/** Admin: attach a YouTube (Unlisted) or Vimeo link to the order's QR message, instead of a file. */
export function VideoLinkForm({ orderId, hasMessage }: { orderId: string; hasMessage: boolean }) {
  const [state, action, pending] = useActionState<VideoLinkResult, FormData>(saveVideoLink, {});
  return (
    <form action={action} className="mt-4 space-y-2 border-t border-black/10 pt-4">
      <input type="hidden" name="id" value={orderId} />
      <label className="block text-sm font-medium">
        Link video în loc de fișier (pentru videouri peste 50 MB)
        <input
          name="link"
          type="url"
          required
          maxLength={300}
          placeholder="https://youtu.be/…  sau  https://vimeo.com/…"
          className="mt-1 w-full rounded-xl border border-black/25 px-3 py-2 font-normal"
        />
      </label>
      <p className="text-xs text-muted">
        Doar YouTube (youtube.com, youtu.be, setat <strong>Unlisted</strong>) sau Vimeo. Se afișează încorporat, în același design.
        {hasMessage
          ? " Înlocuiește conținutul mesajului actual; codul QR rămâne același."
          : " Se creează mesajul comenzii; codul QR apare mai jos."}
      </p>
      <button className="btn btn-ghost !min-h-10 !py-2 text-sm" disabled={pending}>
        {pending ? "Se salvează…" : "Salvează linkul video"}
      </button>
      {state.error && (
        <p role="alert" className="text-sm font-medium text-red-dark">
          {state.error}
        </p>
      )}
      {state.ok && (
        <p role="status" className="text-sm font-medium text-green-700">
          {state.ok}
        </p>
      )}
    </form>
  );
}
