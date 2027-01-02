import { PlatformFile } from '@lyricistant/common/files/PlatformFile';
import JSZip from 'jszip';
import { isEqual } from 'lodash-es';

/** @returns Whether the data starts with a zip's magic number. */
export const isZip = (data: ArrayBuffer): boolean =>
  isEqual(new Uint8Array(data).subarray(0, 4), Uint8Array.from([80, 75, 3, 4]));

/**
 * @returns Whether the data is a whole zip. One that was cut short, e.g., by a
 *   write that was interrupted, is missing the directory at its end.
 */
export const isCompleteZip = async (data: ArrayBuffer): Promise<boolean> => {
  if (!isZip(data)) {
    return false;
  }
  try {
    await JSZip.loadAsync(data);
    return true;
  } catch {
    return false;
  }
};

/**
 * Bundles files into a zip. Each file goes in at its path, and keeps its
 * modified time. The files aren't compressed, since lyrics files are zips
 * already.
 */
export const zipFiles = async (files: PlatformFile[]): Promise<ArrayBuffer> => {
  const zip = new JSZip();
  for (const { metadata, data, lastModified } of files) {
    zip.file(metadata.path, data, {
      date: lastModified === undefined ? undefined : new Date(lastModified),
    });
  }
  return zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' });
};

/**
 * @returns Every file in the zip, at its path, or none if the data isn't a zip.
 */
export const unzipFiles = async (
  data: ArrayBuffer,
): Promise<PlatformFile[]> => {
  if (!isZip(data)) {
    return [];
  }
  const zip = await JSZip.loadAsync(data);
  const entries = zip.filter(
    (path, { dir }) =>
      // macOS adds a metadata file here for each real one when it zips.
      !dir && !path.startsWith('__MACOSX/'),
  );
  return Promise.all(
    entries.map(async (entry) => ({
      metadata: { path: entry.name, name: entry.name.split('/').pop() },
      data: await entry.async('arraybuffer'),
      lastModified: entry.date.getTime(),
    })),
  );
};
