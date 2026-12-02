// A layer whose asset could not load (a non-2xx answer, an SVG that does not
// parse, an image or video that fails to load) must not blank the stage. The
// renderer draws a placeholder for that one layer and reports the failure.
// Plain browser JavaScript: it also ships inside each exported project bundle.

/** A failed asset load: the URL, the HTTP status when there was one, and why. */
export class AssetLoadError extends Error {
  constructor({ url, status = null, reason }) {
    super(`Asset ${url} failed to load (${reason}${status === null ? '' : ` ${status}`})`);
    this.name = 'AssetLoadError';
    this.url = url;
    this.status = status;
    this.reason = reason;
  }
}

/** The body of `url` as text, or an AssetLoadError for a failed request or a non-2xx answer. */
export async function fetchAssetText(url) {
  let res;
  try {
    res = await fetch(url);
  } catch (cause) {
    throw new AssetLoadError({ url, reason: cause instanceof Error ? cause.message : 'network error' });
  }
  if (!res.ok) throw new AssetLoadError({ url, status: res.status, reason: 'http-status' });
  return res.text();
}

/** The <svg> root of `text`, or an AssetLoadError when it is not a parsable SVG document. */
export function parseSvg(text, url) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  const isSvg = svg && svg.namespaceURI === 'http://www.w3.org/2000/svg' && svg.localName === 'svg';
  if (!isSvg || doc.getElementsByTagName('parsererror').length > 0) {
    throw new AssetLoadError({ url, reason: 'unparsable-svg' });
  }
  return svg;
}

/** What a failure reports: the layer, its asset id, and the URL and status when known. */
export function describeFailure(obj, error) {
  const isLoadError = error instanceof AssetLoadError;
  return {
    layerId: String(obj.id),
    asset: typeof obj.asset === 'string' ? obj.asset : null,
    url: isLoadError ? error.url : null,
    status: isLoadError ? error.status : null,
    reason: isLoadError ? error.reason : error instanceof Error ? error.message : String(error),
  };
}

/** Hands the failure to the caller's `onAssetError`, or warns in the console (exported bundles). */
export function reportFailure(options, detail) {
  if (typeof options?.onAssetError === 'function') options.onAssetError(detail);
  else console.warn('[scene-renderer] asset failed to load', detail);
}

/** Fills `el` with the visible placeholder of a layer whose asset is missing. */
export function fillPlaceholder(el, obj) {
  const label = `Missing asset: ${typeof obj.asset === 'string' ? obj.asset : obj.id}`;
  el.replaceChildren();
  el.classList.add('asset-placeholder');
  el.dataset.assetError = 'true';
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label);
  el.title = label;
  Object.assign(el.style, {
    minWidth: '48px',
    minHeight: '48px',
    boxSizing: 'border-box',
    border: '2px dashed #c98278',
    background: 'repeating-linear-gradient(45deg, rgba(201,130,120,0.18) 0 8px, rgba(201,130,120,0.06) 8px 16px)',
    color: '#c98278',
    font: '12px/1.3 ui-monospace, monospace',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center',
    padding: '4px',
    overflow: 'hidden',
  });
  const text = document.createElement('span');
  text.textContent = label;
  el.appendChild(text);
  return el;
}

/** A new placeholder element for a layer whose renderer failed. */
export function placeholderFor(obj) {
  const el = document.createElement('div');
  el.style.width = '100%';
  el.style.height = '100%';
  return fillPlaceholder(el, obj);
}

/**
 * Shows the placeholder over a layer whose image or video fails to load.
 * The failed element stays in place, so the page's accessibility tree is the
 * one it had before (an unnamed image); the overlay is visual only. Load
 * errors do not bubble, so the listener captures them on the layer.
 */
export function guardMediaLoads(wrapper, obj, options) {
  const onError = (event) => {
    const target = event.target;
    if (!(target instanceof HTMLImageElement || target instanceof HTMLVideoElement || target instanceof HTMLSourceElement)) return;
    // Only this layer's own media (glyph slots included): a child layer in a group has its own guard and reports its own asset.
    if (target.closest('[data-media-guard]') !== wrapper) return;
    wrapper.removeEventListener('error', onError, true);
    const url = target.currentSrc || target.src || null;
    reportFailure(options, { ...describeFailure(obj, null), url, status: null, reason: 'media-load' });
    const overlay = placeholderFor(obj);
    overlay.removeAttribute('role');
    overlay.removeAttribute('aria-label');
    overlay.setAttribute('aria-hidden', 'true');
    Object.assign(overlay.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    if (getComputedStyle(wrapper).position === 'static') wrapper.style.position = 'relative';
    wrapper.dataset.assetError = 'true';
    wrapper.appendChild(overlay);
  };
  wrapper.dataset.mediaGuard = 'true';
  wrapper.addEventListener('error', onError, true);
}
