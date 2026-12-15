// Placeholder with the agreed signatures. Replaced by the export feature.

/** The open project as a single .zip (every file of the project tree). */
export async function exportArchive(): Promise<Blob> {
  throw new Error('Not implemented');
}

/** Read a project archive, store it as a new browser project, and open it. */
export async function importArchive(_file: Blob): Promise<void> {
  throw new Error('Not implemented');
}
