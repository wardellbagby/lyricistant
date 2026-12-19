export interface BufferFileSystem {
  areHandlesSupported: () => Promise<boolean>;
  saveFile: (
    buffer: ArrayBuffer,
    defaultFileName: string,
    handle?: FileSystemFileHandle,
  ) => Promise<{ handle?: FileSystemFileHandle; cancelled: boolean }>;
  /** @returns The chosen audio file, or undefined if the user cancelled. */
  openAudioFile: () => Promise<
    { name: string; type: string; data: ArrayBuffer } | undefined
  >;
  openFile: () => Promise<{
    path: string;
    data: ArrayBuffer;
    handle?: FileSystemFileHandle;
  }>;
}
