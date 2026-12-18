import {
  AlertDialogData,
  DialogData,
  DialogInteractionData,
  FullscreenDialogData,
  SelectionDialogData,
} from '@lyricistant/common/dialogs/Dialog';
import { Markdown } from '@lyricistant/renderer/markdown/Markdown';
import { useChannel } from '@lyricistant/renderer/platform/useChannel';
import { ExpandMore } from '@mui/icons-material';
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  alpha,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  Grow,
  LinearProgress,
  LinearProgressProps,
  MenuItem,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import * as React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const MINIMUM_DIALOG_DISPLAY_MILLIS = 500;

/** Displays dialogs that the platform has requested to be shown. */
export function PlatformDialogs() {
  const [dialogData, setDialogData] = useState<DialogData>(null);
  const [closeDialogTag, setCloseDialogTag] = useState<string>(null);
  const [open, setOpen] = useState(false);
  // Bumped for every dialog shown, so that each one starts fresh instead of
  // keeping the checkbox and text field state of the last one.
  const [showCount, setShowCount] = useState(0);
  const lastOpenedDialogTime = useRef<number | null>(null);

  const onDialogInteraction = useCallback(
    (interactionData: DialogInteractionData) => {
      setOpen(false);
      platformDelegate.send(
        'dialog-interaction',
        dialogData.tag,
        interactionData,
      );
      platformDelegate.send('dialog-closed', dialogData.tag);
    },
    [dialogData],
  );

  const onClosed = useCallback(() => {
    setOpen(false);
    platformDelegate.send('dialog-closed', dialogData.tag);
  }, [dialogData]);

  useChannel('show-dialog', (data) => {
    setDialogData(data);
    setShowCount((count) => count + 1);
    setOpen(true);
  });
  useChannel('close-dialog', setCloseDialogTag);

  useEffect(() => {
    if (dialogData != null) {
      lastOpenedDialogTime.current = performance.now();
    }
  }, [dialogData]);

  useEffect(() => {
    if (closeDialogTag && closeDialogTag === dialogData?.tag) {
      const close = () => {
        setOpen(false);
        setCloseDialogTag(null);
        platformDelegate.send('dialog-closed', dialogData.tag);
      };

      const delta = performance.now() - lastOpenedDialogTime.current;
      // MUI has a bug where showing a full screen dialog for a single frame will keep it displayed but invisible.
      // This gets around that and improves the UX anyway by keeping a dialog open for at least a bit which prevents
      // frame flicker. Only full screens dialogs suffer from this since other types rely on user input and so will
      // exist long enough to be interacted with. As of writing this, anyway.
      if (
        dialogData.type === 'fullscreen' &&
        delta <= MINIMUM_DIALOG_DISPLAY_MILLIS
      ) {
        setTimeout(close, delta);
      } else {
        close();
      }
    }
  }, [closeDialogTag, dialogData]);

  if (!dialogData) {
    return <div />;
  }

  if (dialogData.type === 'alert') {
    return (
      <AlertDialog
        key={showCount}
        open={open}
        dialogData={dialogData}
        onDialogInteraction={onDialogInteraction}
      />
    );
  } else if (dialogData.type === 'fullscreen') {
    return (
      <FullscreenDialog
        key={showCount}
        open={open}
        dialogData={dialogData}
        onCancel={onClosed}
      />
    );
  } else if (dialogData.type === 'selection') {
    return (
      <SelectionDialog
        key={showCount}
        open={open}
        dialogData={dialogData}
        onDialogInteraction={onDialogInteraction}
        onClosed={onClosed}
      />
    );
  }
}

const FullscreenDialog = ({
  open,
  dialogData,
  onCancel,
}: {
  open: boolean;
  dialogData: FullscreenDialogData;
  onCancel: () => void;
}) => (
  <Dialog
    open={open}
    onTransitionCancel={onCancel}
    fullScreen
    sx={{
      overflow: 'none',
    }}
    slotProps={{
      transition: Grow,
      paper: {
        sx: {
          backgroundColor: (theme) =>
            alpha(theme.palette.background.paper, 0.5),
        },
      },
    }}
  >
    <DialogContent
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'column',
        gap: '48px',
      }}
    >
      {dialogData.message && (
        <DialogContentText variant={'h5'}>
          {dialogData.message}
        </DialogContentText>
      )}
      {dialogData.progress &&
        (dialogData.progress === 'indeterminate' ? (
          <CircularProgress
            size={'min(20vmin, 200px)'}
            variant={'indeterminate'}
          />
        ) : (
          <LinearProgressWithLabel value={dialogData.progress} />
        ))}
      {dialogData.cancelable && (
        <Button variant={'outlined'} onClick={onCancel}>
          Cancel
        </Button>
      )}
    </DialogContent>
  </Dialog>
);

const AlertDialog = ({
  open,
  dialogData,
  onDialogInteraction,
}: {
  open: boolean;
  dialogData: AlertDialogData;
  onDialogInteraction: (interactionData: DialogInteractionData) => void;
}) => {
  const [text, setText] = useState<string>(
    dialogData.textField?.defaultValue ?? '',
  );
  const [isChecked, setChecked] = useState(false);

  const isTextFieldValid = useMemo(() => {
    if (dialogData.textField?.validationRegex == null) {
      return true;
    }

    return RegExp(dialogData.textField.validationRegex).test(text);
  }, [dialogData.textField?.validationRegex, text]);

  return (
    <Dialog
      open={open}
      sx={{
        overflow: 'none',
      }}
    >
      <DialogTitle>{dialogData.title}</DialogTitle>
      <DialogContent>
        {dialogData.message && (
          <DialogContentText>{dialogData.message}</DialogContentText>
        )}
        {dialogData.collapsibleMessage && (
          <Accordion elevation={0} square>
            <AccordionSummary
              expandIcon={<ExpandMore />}
              sx={{
                paddingLeft: '0px',
                paddingRight: '0px',
              }}
            >
              <DialogContentText>
                {dialogData.collapsibleMessage.label}
              </DialogContentText>
            </AccordionSummary>
            <AccordionDetails
              sx={{
                overflowY: 'auto',
                wordBreak: 'break-word',
                maxHeight: '300px',
              }}
            >
              <DialogContentText>
                <Markdown text={dialogData.collapsibleMessage.message} />
              </DialogContentText>
            </AccordionDetails>
          </Accordion>
        )}
        {dialogData.progress && (
          <LinearProgressWithLabel value={dialogData.progress} />
        )}
        {dialogData.textField && (
          <TextField
            fullWidth
            margin={'dense'}
            variant={'outlined'}
            label={dialogData.textField.label}
            value={text}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              setText(event.target.value);
            }}
          />
        )}
        {dialogData.checkbox && (
          <FormGroup sx={{ marginTop: 2 }}>
            <FormControlLabel
              control={
                <Checkbox
                  checked={isChecked}
                  onChange={(event) => setChecked(event.target.checked)}
                />
              }
              label={dialogData.checkbox.label}
            />
          </FormGroup>
        )}
      </DialogContent>

      {dialogData.buttons && (
        <DialogActions>
          {dialogData.buttons.map((label, index) => (
            <Button
              key={label}
              onClick={() => {
                onDialogInteraction({
                  selectedButton: label,
                  textField: text,
                  checkboxes: dialogData.checkbox && {
                    [dialogData.checkbox.label]: isChecked,
                  },
                });
              }}
              color="primary"
              disabled={
                index === dialogData.buttons.length - 1 &&
                (!isTextFieldValid ||
                  (dialogData.checkbox?.required === true && !isChecked))
              }
              variant={
                index === dialogData.buttons.length - 1 ? 'contained' : 'text'
              }
            >
              {label}
            </Button>
          ))}
        </DialogActions>
      )}
    </Dialog>
  );
};

const SelectionDialog = ({
  open,
  dialogData,
  onDialogInteraction,
  onClosed,
}: {
  open: boolean;
  dialogData: SelectionDialogData;
  onDialogInteraction: (interactionData?: DialogInteractionData) => void;
  onClosed: () => void;
}) => {
  const [selection, setSelection] = useState<string>(dialogData.options[0]);
  const [isChecked, setChecked] = useState(false);
  return (
    <Dialog open={open}>
      <DialogTitle>{dialogData.title}</DialogTitle>
      <DialogContent>
        <p>
          {dialogData.message && (
            <DialogContentText>{dialogData.message}</DialogContentText>
          )}
        </p>
        <Select
          value={selection}
          fullWidth
          onChange={(event) => setSelection(event.target.value)}
        >
          {dialogData.options.map((option) => (
            <MenuItem key={option} value={option}>
              {option}
            </MenuItem>
          ))}
        </Select>

        {dialogData.checkbox && (
          <FormGroup>
            <FormControlLabel
              control={
                <Checkbox
                  value={isChecked}
                  onChange={(event) => {
                    setChecked(event.target.checked);
                  }}
                />
              }
              label={dialogData.checkbox.label}
            />
          </FormGroup>
        )}
      </DialogContent>

      <DialogActions>
        <Button onClick={() => onClosed()} color="primary" variant={'text'}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            onDialogInteraction({
              selectedButton: 'Confirm',
              selectedOption: selection,
              checkboxes: {
                [dialogData.checkbox.label]: isChecked,
              },
            });
          }}
          color="primary"
          variant={'contained'}
        >
          Confirm
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const LinearProgressWithLabel = (
  props: LinearProgressProps & { value: number },
) => (
  <Box
    sx={{
      display: 'flex',
      alignItems: 'center',
      paddingTop: '16px',
      paddingBottom: '16px',
      paddingLeft: '8px',
      paddingRight: '8px',
    }}
  >
    <Box sx={{ width: '100%', mr: 1 }}>
      <LinearProgress variant="determinate" {...props} />
    </Box>
    <Box sx={{ minWidth: 35 }}>
      <Typography variant="body2" color="textSecondary">{`${Math.round(
        props.value,
      )}%`}</Typography>
    </Box>
  </Box>
);
