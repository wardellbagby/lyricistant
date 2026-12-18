/**
 * Electron no longer downloads its binary on install; it does so the first
 * time the `electron` module is required. Every Playwright worker requires it,
 * so without this they'd all download and extract the binary at once, and a
 * worker could launch it while another was still writing it (failing with
 * "Process failed to launch!" or ETXTBSY). Require it once here, before any
 * worker starts.
 */
export default async () => {
  await import('electron');
};
