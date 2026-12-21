import {
  DEFAULT_HEADER_LINK_LABEL,
  HeaderLink,
  normalizeLinkUrl,
} from '@lyricistant/common/files/HeaderLink';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
} from '@mui/material';
import React, { FormEvent, useEffect, useState } from 'react';

interface InstrumentalLinkDialogProps {
  open: boolean;
  /** The link being edited, if the lyrics already have one. */
  initialLink?: HeaderLink;
  onClose: () => void;
  onSave: (link: HeaderLink) => void;
}

/** Asks for the URL, and optionally a title, of a link to an instrumental. */
export const InstrumentalLinkDialog = ({
  open,
  initialLink,
  onClose,
  onSave,
}: InstrumentalLinkDialogProps) => {
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState(DEFAULT_HEADER_LINK_LABEL);
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    if (open) {
      setUrl(initialLink?.url ?? '');
      setLabel(initialLink?.label.trim() || DEFAULT_HEADER_LINK_LABEL);
      setShowError(false);
    }
  }, [open]);

  const normalizedUrl = normalizeLinkUrl(url);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!normalizedUrl) {
      setShowError(true);
      return;
    }
    onSave({ url: normalizedUrl, label });
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth={'xs'}>
      <form onSubmit={onSubmit} noValidate>
        <DialogTitle>{initialLink ? 'Edit link' : 'Add link'}</DialogTitle>
        <DialogContent
          sx={{ display: 'flex', flexDirection: 'column', gap: '16px' }}
        >
          <TextField
            autoFocus
            label={'URL'}
            value={url}
            margin={'dense'}
            onChange={(event) => setUrl(event.target.value)}
            error={showError && !normalizedUrl}
            helperText={
              showError && !normalizedUrl ? 'Enter a valid web address' : ' '
            }
            slotProps={{
              htmlInput: {
                inputMode: 'url',
                autoCapitalize: 'none',
                autoCorrect: 'off',
                spellCheck: false,
              },
            }}
          />
          <TextField
            label={'Title'}
            value={label}
            placeholder={DEFAULT_HEADER_LINK_LABEL}
            onChange={(event) => setLabel(event.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type={'submit'}>Save</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
};
