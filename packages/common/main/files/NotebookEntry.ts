/** What the notebook list shows for a single set of lyrics. */
export interface NotebookEntry {
  /**
   * The unique id of the lyrics in the notebook. It's what the lyrics are stored
   * under, and has nothing to do with what the user sees.
   */
  id: string;
  /**
   * The title: the name if there is one, otherwise the first line of the
   * lyrics, otherwise "Untitled".
   */
  name: string;
  /** Whether {@link name} comes from the lyrics' name, rather than derived. */
  hasCustomName: boolean;
  /** When the lyrics were last saved, in milliseconds since the epoch. */
  lastModified: number;
  /**
   * A line of the lyrics to preview under the title: the first non-empty line,
   * or the second if the first is already being used as the title.
   */
  firstLine: string;
}

/** The notebook lyrics that are currently open in the editor. */
export interface NotebookFileInfo {
  /** The unique id of the lyrics in the notebook. */
  id: string;
  /** The name of the lyrics, if any. Otherwise the title is derived. */
  name?: string;
}
