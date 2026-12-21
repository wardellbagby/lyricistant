import { useReadOnlyMode } from '@lyricistant/renderer/app/useReadOnlyMode';
import { useSmallLayout } from '@lyricistant/renderer/app/useSmallLayout';
import { useChannelData } from '@lyricistant/renderer/platform/useChannel';
import {
  AddCircle,
  AddLink,
  ArrowBack,
  Edit,
  EditOff,
  FolderOpen,
  GetApp,
  History,
  MoreVert,
  Save,
  Settings,
  SvgIconComponent,
} from '@mui/icons-material';
import {
  Box,
  Checkbox,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu as MuiMenu,
  MenuItem,
  Paper,
  SxProps,
  useTheme,
} from '@mui/material';
import React, {
  MouseEvent,
  PropsWithChildren,
  ReactNode,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useDebouncedCallback } from 'use-debounce';

interface MenuIconProps extends PropsWithChildren {
  onClick: (event: MouseEvent) => void;
  ariaLabel: string;
  debounce?: boolean;
  sx?: SxProps;
}
const MenuIcon = ({
  onClick,
  ariaLabel,
  debounce,
  sx,
  children,
}: MenuIconProps) => {
  const debouncedClick = useDebouncedCallback(onClick, 200);

  return (
    <Box
      aria-label={ariaLabel}
      role={'button'}
      sx={[{ padding: '8px' }, ...(Array.isArray(sx) ? sx : [sx])]}
      onClick={debounce ? debouncedClick : onClick}
    >
      <IconButton>{children}</IconButton>
    </Box>
  );
};

interface MenuItemData {
  icon: SvgIconComponent;
  label: string;
  checked?: boolean;
  /**
   * Keep the item's space in the bar without showing it, so that the items
   * around it (e.g., the title) don't move when it comes and goes.
   */
  hidden?: boolean;
  onClick: () => void;
}

interface AppBarProps {
  direction: 'horizontal' | 'vertical';
  leading: MenuItemData[];
  trailing: MenuItemData[];
  /** Shown between the leading and trailing buttons. Horizontal only. */
  center?: ReactNode;
}

const toMenuIcon = (item: MenuItemData) => {
  const icon = (
    <MenuIcon
      key={item.label}
      onClick={item.hidden ? () => undefined : item.onClick}
      ariaLabel={item.label}
    >
      <item.icon />
    </MenuIcon>
  );

  if (item.hidden) {
    return (
      <Box key={item.label} aria-hidden sx={{ visibility: 'hidden' }}>
        {icon}
      </Box>
    );
  }
  return icon;
};

const MenuBar = (props: AppBarProps) => {
  const isHorizontal = props.direction === 'horizontal';
  const [anchor, setAnchor] = useState<Element>(null);
  const onMenuClicked = (event: MouseEvent) => setAnchor(event.currentTarget);

  const shouldTrim = useMemo(
    () => props.leading.length > 3 && isHorizontal,
    [props.leading, isHorizontal],
  );

  const leading: MenuItemData[] = useMemo(() => {
    if (shouldTrim) {
      return props.leading.slice(0, 3);
    }
    return props.leading;
  }, [props.leading, shouldTrim]);

  const trailing: MenuItemData[] = useMemo(() => {
    if (shouldTrim) {
      return [
        ...props.leading.slice(3).filter((item) => !item.hidden),
        ...props.trailing,
      ];
    }
    return props.trailing;
  }, [props.leading, props.trailing, shouldTrim]);

  useEffect(() => {
    setAnchor(null);
  }, [isHorizontal]);

  return (
    <Box
      sx={{
        display: 'flex',
        height: isHorizontal ? 'auto' : '100%',
        width: isHorizontal ? '100%' : 'auto',
        flexDirection: isHorizontal ? 'row' : 'column',
      }}
    >
      {leading.map(toMenuIcon)}
      <Box
        sx={{
          flexGrow: '1',
          flexShrink: '1',
          minWidth: 0,
          display: 'flex',
          alignItems: 'center',
        }}
      >
        {isHorizontal ? props.center : null}
      </Box>
      <MenuIcon
        sx={{ display: isHorizontal ? undefined : 'none' }}
        ariaLabel={'Additional Menu Buttons'}
        onClick={onMenuClicked}
        debounce={false}
      >
        <MoreVert />
      </MenuIcon>
      <MuiMenu
        anchorEl={anchor}
        open={!!anchor}
        anchorOrigin={{
          vertical: 'bottom',
          horizontal: 'left',
        }}
        transformOrigin={{
          vertical: 'top',
          horizontal: 'left',
        }}
        onClose={() => setAnchor(null)}
      >
        {trailing.map((item) => (
          <MenuItem
            key={item.label}
            aria-label={item.label}
            onClick={() => {
              setAnchor(null);
              item.onClick();
            }}
          >
            <ListItemIcon>
              {item.checked !== undefined ? (
                <Checkbox checked={item.checked} edge={'start'} disableRipple />
              ) : (
                <item.icon />
              )}
            </ListItemIcon>
            <ListItemText>{item.label}</ListItemText>
          </MenuItem>
        ))}
      </MuiMenu>
      {isHorizontal ? null : trailing.map(toMenuIcon)}
    </Box>
  );
};

/** The props needed to render {@link Menu}. */
export interface MenuProps {
  /**
   * Invoked when the back to notebook button is clicked. Omit to hide it. In
   * readonly mode, it's hidden but still takes up its space.
   */
  onNotebookClicked?: () => void;
  /**
   * Whether the lyrics being edited live in the notebook. They save on their
   * own and new lyrics are made from the notebook, so the new, open, and save
   * buttons are hidden.
   */
  isNotebookFile?: boolean;
  /** Shown inline in the bar when it's horizontal, e.g., the lyrics' title. */
  title?: ReactNode;
  onReadOnlyToggled: (readOnly: boolean) => void;
  /** Invoked when the new button is clicked */
  onNewClicked: () => void;
  /** Invoked when the open button is clicked */
  onOpenClicked: () => void;
  /** Invoked when the save button is clicked */
  onSaveClicked: () => void;
  /** Invoked when the preferences button is clicked */
  onPreferencesClicked: () => void;
  /** Invoked when the download button is clicked */
  onDownloadClicked: () => void;
  /** Invoked when the file history button is clicked */
  onFileHistoryClicked: () => void;
  /** Invoked when the instrumental link button is clicked */
  onInstrumentalLinkClicked: () => void;
  /** Whether the lyrics already have an instrumental link. */
  hasInstrumentalLink?: boolean;
}

/**
 * Renders a menu, which is a list of buttons.
 *
 * When in small layout, this menu renders horizontally. If there are more than
 * 3 buttons, it will show the extras in an overflow menu.
 *
 * When not in small layout, it renders vertically with spacing between the
 * first 4 buttons and the rest of the button.
 *
 * @param props The props needed to render this component.
 */
export const Menu: React.FC<MenuProps> = (props) => {
  const theme = useTheme();
  const [uiConfig] = useChannelData('ui-config');
  const isSmallLayout = useSmallLayout();
  const direction = isSmallLayout ? 'horizontal' : 'vertical';
  const isReadOnly = useReadOnlyMode();

  const leadingIcons = useMemo(
    () =>
      [
        props.onNotebookClicked && {
          label: 'Back to notebook',
          icon: ArrowBack,
          // Hidden, but still taking up space, so that the title doesn't move.
          hidden: isReadOnly,
          onClick: props.onNotebookClicked,
        },
        !props.isNotebookFile &&
          !isReadOnly && {
            label: 'New file',
            icon: AddCircle,
            onClick: props.onNewClicked,
          },
        !props.isNotebookFile &&
          !isReadOnly &&
          uiConfig?.showOpen && {
            label: 'Open file',
            icon: FolderOpen,
            onClick: props.onOpenClicked,
          },
        !props.isNotebookFile && {
          label: 'Save file',
          icon: Save,
          onClick: props.onSaveClicked,
        },
        !props.isNotebookFile &&
          uiConfig?.showOpen && {
            label: 'View file history',
            icon: History,
            onClick: props.onFileHistoryClicked,
          },
      ].filter((node) => node),
    [uiConfig, props, isReadOnly],
  );
  const trailingIcons = useMemo(
    () =>
      [
        // Lyrics in the notebook keep their history in the overflow menu, since
        // they have no other file buttons.
        props.isNotebookFile && {
          label: 'View file history',
          icon: History,
          onClick: props.onFileHistoryClicked,
        },
        uiConfig?.showDownload && {
          label: 'Download Lyricistant',
          icon: GetApp,
          onClick: props.onDownloadClicked,
        },
        !isReadOnly && {
          label: props.hasInstrumentalLink ? 'Edit link' : 'Add link',
          icon: AddLink,
          onClick: props.onInstrumentalLinkClicked,
        },
        {
          label: 'Enable readonly mode',
          icon: isReadOnly ? EditOff : Edit,
          checked: isReadOnly,
          onClick: () => {
            props.onReadOnlyToggled(!isReadOnly);
          },
        },
        {
          label: 'Open preferences',
          icon: Settings,
          onClick: props.onPreferencesClicked,
        },
      ].filter((value) => !!value),
    [uiConfig, props, isReadOnly],
  );

  return (
    <Box
      sx={{
        paddingTop: '8px',
        paddingLeft: '8px',
        paddingRight: isSmallLayout ? '8px' : undefined,
        paddingBottom: isSmallLayout ? undefined : '8px',
        // The bar's shadow spills past this box. Stack it above the editor,
        // whose background and edge-faded scroller (a stacking context, since
        // it has a mask) would otherwise paint over that shadow and make the
        // two look like they overlap.
        position: 'relative',
        zIndex: 2,
      }}
    >
      <Paper
        color={theme.palette.primary.main}
        sx={{
          backgroundColor: theme.palette.background.paper,
          height: isSmallLayout ? 'auto' : '100%',
          width: isSmallLayout ? '100%' : 'auto',
        }}
      >
        <MenuBar
          direction={direction}
          leading={leadingIcons}
          trailing={trailingIcons}
          center={props.title}
        />
      </Paper>
    </Box>
  );
};
