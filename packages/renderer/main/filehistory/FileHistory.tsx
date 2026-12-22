import {
  Chunk,
  ChunkLine,
  ParsedHistoryData,
} from '@lyricistant/common/history/ParsedHistoryData';
import { useReadOnlyMode } from '@lyricistant/renderer/app/useReadOnlyMode';
import { useSmallLayout } from '@lyricistant/renderer/app/useSmallLayout';
import { useChannelData } from '@lyricistant/renderer/platform/useChannel';
import {
  alpha,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  Drawer,
  List,
  ListItem,
  ListItemText,
  SxProps,
  Theme,
} from '@mui/material';
import React, { useCallback, useState } from 'react';

interface FileHistoryItemProps {
  data: ParsedHistoryData;
  onClick: () => void;
}

const FileHistoryItem = ({ data, onClick }: FileHistoryItemProps) => (
  <ListItem onClick={onClick}>
    <ListItemText primary={data.time} />
  </ListItem>
);

interface FileHistoryProps {
  open: boolean;
  onClose: () => void;
}

const screenReaderOnly: SxProps = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};

const lineStyles = {
  old: { marker: '−', label: 'In your current lyrics', palette: 'error' },
  new: { marker: '+', label: 'In this version', palette: 'success' },
} as const;

const lineColor = (theme: Theme, type: ChunkLine['type']) =>
  type === 'context' ? null : theme.palette[lineStyles[type].palette].main;

const DiffRow = ({
  type,
  children,
}: {
  type: ChunkLine['type'];
  children: React.ReactNode;
}) => (
  <Box
    sx={(theme) => {
      const color = lineColor(theme, type);
      return {
        display: 'flex',
        alignItems: 'baseline',
        backgroundColor: color ? alpha(color, 0.14) : undefined,
        boxShadow: color ? `inset 3px 0 ${color}` : undefined,
      };
    }}
  >
    <Box
      component={'span'}
      aria-hidden
      sx={(theme) => ({
        width: '2em',
        flexShrink: 0,
        textAlign: 'center',
        fontWeight: 'bold',
        userSelect: 'none',
        color: lineColor(theme, type),
      })}
    >
      {type === 'context' ? '' : lineStyles[type].marker}
    </Box>
    {children}
  </Box>
);

const VisualChunkLine = ({ line }: { line: ChunkLine }) => (
  <DiffRow type={line.type}>
    <Box
      component={'span'}
      sx={{
        paddingY: '3px',
        paddingRight: '12px',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        fontStyle: line.control ? 'italic' : undefined,
        color: line.control ? 'text.secondary' : 'text.primary',
      }}
    >
      {line.type !== 'context' && (
        <Box component={'span'} sx={screenReaderOnly}>
          {`${lineStyles[line.type].label}: `}
        </Box>
      )}
      {line.line}
    </Box>
  </DiffRow>
);

const ChunkSeparator = () => (
  <Box
    aria-hidden
    sx={{
      paddingY: '2px',
      textAlign: 'center',
      color: 'text.secondary',
      backgroundColor: (theme) => alpha(theme.palette.text.primary, 0.06),
      userSelect: 'none',
    }}
  >
    ⋯
  </Box>
);

const VisualChunks = ({ chunks }: { chunks: Chunk[] }) => (
  <Box
    sx={{
      border: 1,
      borderColor: 'divider',
      borderRadius: '12px',
      overflow: 'hidden',
      paddingY: '4px',
    }}
  >
    {chunks.map((chunk, chunkIndex) => (
      <React.Fragment key={chunkIndex}>
        {chunkIndex > 0 && <ChunkSeparator />}
        {chunk.lines.map((line, index) => (
          <VisualChunkLine key={index} line={line} />
        ))}
      </React.Fragment>
    ))}
  </Box>
);

const FileHistoryList = (props: {
  historyData: ParsedHistoryData[];
  onFileHistoryClicked: (history: ParsedHistoryData) => void;
}) => {
  if (props.historyData?.length === 0) {
    return <DialogContentText>No file history.</DialogContentText>;
  }
  if (!props.historyData) {
    return (
      <Box
        sx={{
          width: '100%',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
        }}
      >
        <CircularProgress size={'48px'} variant={'indeterminate'} />
      </Box>
    );
  }
  return (
    <List>
      {props.historyData.map((data, index) => (
        <React.Fragment key={index}>
          <FileHistoryItem
            data={data}
            onClick={() => {
              props.onFileHistoryClicked(data);
            }}
          />
          <Divider />
        </React.Fragment>
      ))}
    </List>
  );
};
/**
 * A dialog that displays file history from the platform and allows the user to
 * select a file history to apply.
 *
 * @param props The props needed to render this component.
 */
export function FileHistory(props: FileHistoryProps) {
  const onClose = useCallback(() => {
    setDisplayedHistory(null);
    props.onClose();
  }, []);

  const [historyData] = useChannelData('file-history', props.open);
  const [displayedHistory, setDisplayedHistory] =
    useState<ParsedHistoryData>(null);
  const isReadOnly = useReadOnlyMode();

  const anchor = useSmallLayout() ? 'bottom' : 'right';

  const paperBounds: SxProps =
    anchor === 'right'
      ? { width: '35%', maxWidth: '400px' }
      : { height: '50%', maxHeight: '500px' };

  return (
    <>
      <Dialog
        open={!!displayedHistory}
        maxWidth={'md'}
        fullWidth
        onClose={() => setDisplayedHistory(null)}
      >
        <DialogTitle>{displayedHistory?.time}</DialogTitle>
        <Divider />
        <DialogContent>
          {displayedHistory && (
            <VisualChunks chunks={displayedHistory.chunks} />
          )}
        </DialogContent>
        <DialogActions sx={{ padding: '12px 20px 16px' }}>
          <Button onClick={() => setDisplayedHistory(null)}>Close</Button>
          {!isReadOnly && (
            <Button
              variant={'contained'}
              onClick={() => {
                platformDelegate.send('apply-file-history', displayedHistory);
                setDisplayedHistory(null);
                onClose();
              }}
            >
              Apply
            </Button>
          )}
        </DialogActions>
      </Dialog>
      <Drawer
        onClose={onClose}
        open={props.open}
        anchor={anchor}
        slotProps={{ paper: { sx: paperBounds } }}
      >
        <DialogTitle>File history</DialogTitle>
        <Divider />
        <DialogContent>
          <FileHistoryList
            historyData={historyData}
            onFileHistoryClicked={setDisplayedHistory}
          />
        </DialogContent>
      </Drawer>
    </>
  );
}
