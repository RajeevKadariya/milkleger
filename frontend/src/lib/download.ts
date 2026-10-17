/**
 * Trigger a browser download for an in-memory blob.
 *
 * Report CSVs are fetched with the bearer token (the export endpoints are
 * authenticated), so we cannot simply point an `<a href>` at the API — we
 * materialise a blob and click a synthetic anchor instead.
 */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Revoke on the next tick so the click has been processed.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
