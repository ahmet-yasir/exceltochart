/**
 * Stub that replaces `html2canvas` (and `dompurify`) inside the bundle.
 *
 * jsPDF's `html()` plugin imports both libs unconditionally. We never call
 * `doc.html()` — only `doc.addImage(dataUrl, 'PNG', ...)` — and the brief
 * (§14) forbids `html2canvas` for chart export, so Vite is configured to
 * alias both packages to this module. Calling html2canvas after the alias
 * has been applied throws — which is the correct behaviour: we banned it.
 */
function unsupported(): never {
  throw new Error(
    'html2canvas is disabled in this build (brief §14). Use ECharts ' +
      'getDataURL + jsPDF.addImage for chart export.',
  );
}

const stub: unknown = unsupported;

export default stub;
export const sanitize = unsupported;
