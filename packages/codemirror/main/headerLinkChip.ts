import { Extension, RangeSet } from '@codemirror/state';
import {
  Decoration,
  DecorationSet,
  EditorView,
  ViewPlugin,
  ViewUpdate,
  WidgetType,
} from '@codemirror/view';
import {
  DEFAULT_HEADER_LINK_LABEL,
  HeaderLink,
  parseHeaderLink,
} from '@lyricistant/common/files/HeaderLink';

class LinkChipWidget extends WidgetType {
  constructor(
    private readonly link: HeaderLink,
    private readonly isReadOnly: boolean,
  ) {
    super();
  }

  eq(other: LinkChipWidget) {
    return (
      other.link.url === this.link.url &&
      other.link.label === this.link.label &&
      other.isReadOnly === this.isReadOnly
    );
  }

  toDOM(view: EditorView) {
    const chip = document.createElement('span');
    chip.className = 'cm-header-link';
    chip.setAttribute('role', 'link');

    const label = document.createElement('span');
    label.className = 'cm-header-link-label';
    label.textContent = this.link.label.trim() || DEFAULT_HEADER_LINK_LABEL;
    chip.append(label);

    chip.addEventListener('click', (event) => {
      event.preventDefault();
      window.open(this.link.url, '_blank', 'noopener,noreferrer');
    });

    if (!this.isReadOnly) {
      const remove = document.createElement('span');
      remove.className = 'cm-header-link-remove';
      remove.setAttribute('role', 'button');
      remove.setAttribute('aria-label', 'Remove link');
      remove.textContent = '×';
      remove.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const { doc } = view.state;
        const line = doc.line(1);
        view.dispatch({
          changes: { from: line.from, to: Math.min(line.to + 1, doc.length) },
        });
      });
      chip.append(remove);
    }

    return chip;
  }

  ignoreEvent() {
    return true;
  }
}

const buildChip = (view: EditorView): DecorationSet => {
  const { state } = view;
  const line = state.doc.line(1);
  const link = parseHeaderLink(line.text);
  if (!link || line.length === 0) {
    return Decoration.none;
  }
  return RangeSet.of(
    Decoration.replace({
      widget: new LinkChipWidget(link, state.readOnly),
    }).range(line.from, line.to),
  );
};

const chipPlugin = ViewPlugin.fromClass(
  class {
    chips: DecorationSet;

    constructor(view: EditorView) {
      this.chips = buildChip(view);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.startState.readOnly !== update.state.readOnly
      ) {
        this.chips = buildChip(update.view);
      }
    }
  },
  {
    decorations: (plugin) => plugin.chips,
    provide: (plugin) =>
      EditorView.atomicRanges.of(
        (view) => view.plugin(plugin)?.chips ?? Decoration.none,
      ),
  },
);

/**
 * Shows the first line as a chip when it's a comment that's only a link. The
 * chip opens the link when clicked and has a button to remove it. It's atomic,
 * so a single backspace removes the whole line too.
 */
export const headerLinkChip = (): Extension => chipPlugin;
