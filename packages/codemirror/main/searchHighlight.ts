import { getSearchQuery } from '@codemirror/search';
import { Extension, RangeSetBuilder } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
} from '@codemirror/view';

/*
CodeMirror only highlights search matches while its own built-in search panel
is open (its highlighter bails out when `panel` is null). Since we drive search
from a React MUI panel instead of opening CodeMirror's panel, we provide our own
highlighter so matches are still marked in the editor. It reuses the active
SearchQuery, so it honors the case/whole-word/regexp options the panel sets.
 */

const matchDecoration = Decoration.mark({ class: 'cm-searchMatch' });
const selectedMatchDecoration = Decoration.mark({
  class: 'cm-searchMatch selected',
});

const buildDecorations = (view: EditorView): DecorationSet => {
  const query = getSearchQuery(view.state);
  const builder = new RangeSetBuilder<Decoration>();

  if (!query.search || !query.valid) {
    return builder.finish();
  }

  const selection = view.state.selection.main;
  for (const { from, to } of view.visibleRanges) {
    const cursor = query.getCursor(view.state, from, to);
    for (let next = cursor.next(); !next.done; next = cursor.next()) {
      const match = next.value;
      const isSelected =
        selection.from === match.from && selection.to === match.to;
      builder.add(
        match.from,
        match.to,
        isSelected ? selectedMatchDecoration : matchDecoration,
      );
    }
  }

  return builder.finish();
};

/**
 * Highlights every match of the current search query in the editor, standing in
 * for CodeMirror's built-in highlighter which only runs while its own search
 * panel is open.
 */
export const searchHighlight = (): Extension =>
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;

      constructor(view: EditorView) {
        this.decorations = buildDecorations(view);
      }

      update(update: ViewUpdate) {
        const queryChanged =
          getSearchQuery(update.startState) !== getSearchQuery(update.state);
        if (
          queryChanged ||
          update.docChanged ||
          update.viewportChanged ||
          update.selectionSet
        ) {
          this.decorations = buildDecorations(update.view);
        }
      }
    },
    {
      decorations: (plugin) => plugin.decorations,
    },
  );
