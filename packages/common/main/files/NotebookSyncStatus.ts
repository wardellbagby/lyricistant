/**
 * Where syncing the notebook with a remote copy (i.e., iCloud) stands.
 *
 * - `syncing`: A sync is in progress.
 * - `synced`: The last sync finished, so the notebook is up to date.
 * - `unavailable`: The notebook isn't being synced right now, either because
 *   the platform doesn't sync, the user isn't signed in, or the last sync
 *   failed. There's nothing to show.
 */
export type NotebookSyncStatus = 'syncing' | 'synced' | 'unavailable';
