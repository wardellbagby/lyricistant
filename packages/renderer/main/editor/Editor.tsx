import { EditorView } from '@codemirror/view';
import { Text, useCodeMirror } from '@lyricistant/codemirror/CodeMirror';
import { TextSelectionData } from '@lyricistant/codemirror/textSelection';
import { Font } from '@lyricistant/common/preferences/PreferencesData';
import { useReadOnlyMode } from '@lyricistant/renderer/app/useReadOnlyMode';
import { Diagnostic } from '@lyricistant/renderer/diagnostics/DiagnosticsMachine';
import { useChannelData } from '@lyricistant/renderer/platform/useChannel';
import { styled } from '@mui/material';
import React, { useCallback, useEffect, useRef } from 'react';
import { toPlatformFile } from './to-platform-file';

const fontFamily = (font?: Font) => {
  switch (font) {
    case Font.Roboto:
      return 'Roboto';
    default:
      return 'Roboto Mono';
  }
};
// Fade the text out at the top and bottom edges. This is a mask on the
// scroller, not a gradient laid over it, so the fade always ends exactly where
// the text is clipped. An overlay gets snapped to device pixels separately and
// can leave a row of unfaded text showing below it.
const edgeFade =
  'linear-gradient(to bottom, transparent, black 8px, black calc(100% - 8px), transparent)';

const EditorContainer = styled('div')({
  flex: '1 1 500px',
  minHeight: '50px',
  position: 'relative',
  '& .cm-scroller': {
    WebkitMaskImage: edgeFade,
    maskImage: edgeFade,
  },
});

export interface EditorTextData {
  /** The text to be displayed in the editor. */
  text: Text;
  /**
   * Does this represent a change from the last text data, or should this be
   * considered brand new?
   *
   * TODO This cannot be a good name...
   */
  isTransactional?: boolean;
  cursorPosition?: number;
}

export interface SelectableDiagnostic extends Diagnostic {
  key: unknown;
}

/** The props for the {@link Editor} component. */
export interface EditorProps {
  /** The value to be represented in the editor. */
  value: EditorTextData;
  selectedText?: TextSelectionData;
  diagnostics: Diagnostic[];
  selectedDiagnostic?: SelectableDiagnostic;
  onSelectedDiagnosticRendered: (rect: DOMRect) => void;
  /**
   * Invoked whenever the text changes.
   *
   * @param value The current text data in the editor.
   */
  onTextChanged: (value: EditorTextData) => void;
  /**
   * Invoked whenever the user selects text in the editor.
   *
   * "Selecting text" in this scenario means the more obvious action of the user
   * manually highlighting text and the less obvious action of the user moving
   * their cursor. In the case whether the user has moved their cursor but
   * didn't highlight any text, this will instead be the nearest "word" to their
   * cursor, where word is defined as a sequence of alphabetical characters.
   *
   * @param value The text currently selected by the user.
   */
  onTextSelected: (value: TextSelectionData) => void;
  /**
   * Invoked whenever the modification state changes.
   *
   * Modification state refers to whether the text in the editor has been
   * changed or not since the last value update where {@link isTransactional} is false.
   *
   * @param isModified Whether the editor has been modified or not.
   */
  onModificationStateChanged: (isModified: boolean) => void;
  /**
   * Extra room, in pixels, to leave below the last line, so that the lyrics can
   * be scrolled clear of anything floating over the bottom of the editor.
   */
  bottomInset?: number;
}

export const Editor: React.FC<EditorProps> = (props) => {
  const editor = useRef<HTMLDivElement>(null);
  const [themeData] = useChannelData('theme-updated');
  const onFileDropped = useCallback((item: DataTransferItem | File) => {
    logger.debug('Attempted to drop a file.');
    toPlatformFile(item)
      .then((file) => platformDelegate.send('open-file-attempt', file))
      .catch((reason) => {
        logger.error(reason);
      });
  }, []);

  const onTextChanged = useCallback(
    (text: Text, cursorPosition: number) => {
      props.onTextChanged({
        text,
        cursorPosition,
        isTransactional: true,
      });
    },
    [props.onTextChanged],
  );

  const {
    view,
    isModified,
    resetHistory,
    redo,
    undo,
    openFindReplaceDialog,
    setContainer,
  } = useCodeMirror({
    isReadOnly: useReadOnlyMode(),
    text: props.value.text,
    isTransactional: props.value.isTransactional,
    markedText: props.selectedText && {
      from: props.selectedText.from,
      to: props.selectedText.to,
    },
    cursorPosition: props.value.cursorPosition,
    onTextChanged,
    onFileDropped,
    onTextSelected: props.onTextSelected,
    font: fontFamily(themeData?.font),
    diagnostics: props.diagnostics,
  });

  useEffect(() => {
    if (editor.current) {
      setContainer(editor.current);
    }
  }, [editor.current]);

  useEffect(() => {
    props.onModificationStateChanged(isModified);
  }, [isModified]);
  useEffect(() => {
    if (!props.value.isTransactional) {
      resetHistory();
    }
    /*
    Keyed on the fields we actually read rather than the whole value object,
    which is recreated on every keystroke and so re-ran this on every edit.
     */
  }, [props.value.text, props.value.isTransactional]);

  useEffect(() => {
    if (!view || !props.selectedDiagnostic) {
      return;
    }

    view.dispatch({
      effects: [
        EditorView.scrollIntoView(props.selectedDiagnostic.from, {
          y: 'start',
          yMargin: 20,
        }),
      ],
    });
    const node = view.domAtPos(props.selectedDiagnostic.from).node;
    const range = document.createRange();
    range.selectNode(node);

    const handle = setTimeout(() => {
      // Cheat here so that the scroll finishes from the dispatch earlier.
      props.onSelectedDiagnosticRendered(range.getBoundingClientRect());
    }, 0);

    return () => {
      clearTimeout(handle);
    };
  }, [view, props.selectedDiagnostic]);

  useTextActionEvents(undo, redo, openFindReplaceDialog);
  return (
    <EditorContainer
      ref={editor}
      sx={
        props.bottomInset
          ? {
              // Specific enough to win over CodeMirror's own content padding.
              '& .cm-editor .cm-content': {
                paddingBottom: `${props.bottomInset}px`,
              },
            }
          : undefined
      }
    />
  );
};

const useTextActionEvents = (
  undo: () => void,
  redo: () => void,
  openFindReplaceModal: () => void,
) => {
  useEffect(() => {
    platformDelegate.on('undo', undo);
    platformDelegate.on('redo', redo);
    platformDelegate.on('find', openFindReplaceModal);
    platformDelegate.on('replace', openFindReplaceModal);

    return () => {
      platformDelegate.removeListener('undo', undo);
      platformDelegate.removeListener('redo', redo);
      platformDelegate.removeListener('find', openFindReplaceModal);
      platformDelegate.removeListener('replace', openFindReplaceModal);
    };
  }, [undo, redo, openFindReplaceModal]);
};
