/**
 * KebabMenu — MUI Menu-based dropdown.
 *
 * MUI's Menu renders into a Popper that portals to <body>, so it naturally
 * escapes any `overflow:hidden` ancestor. Call sites keep the same JSX shape:
 *   <KebabMenu>
 *     <MenuItem icon={...} onClick={...}>Edit</MenuItem>
 *     <MenuDivider />
 *     <MenuItem icon={...} variant="danger" onClick={...}>Delete</MenuItem>
 *   </KebabMenu>
 */
import { useState, type ReactNode } from 'react';
import {
  IconButton,
  Menu,
  MenuItem as MuiMenuItem,
  ListItemIcon,
  Divider,
  type MenuProps,
} from '@mui/material';
import MoreVertRoundedIcon from '@mui/icons-material/esm/MoreVertRounded';

export const KebabMenu = ({
  children,
  slotProps,
}: {
  children: ReactNode;
  slotProps?: MenuProps['slotProps'];
}) => {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = Boolean(anchor);

  const close = () => setAnchor(null);

  return (
    <>
      <IconButton
        size="small"
        onClick={(e) => { e.stopPropagation(); setAnchor(e.currentTarget); }}
        aria-label="More options"
        sx={{ color: 'text.secondary' }}
      >
        <MoreVertRoundedIcon fontSize="small" />
      </IconButton>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={close}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.5, minWidth: 208, borderRadius: 2,
              border: 1, borderColor: 'divider',
              boxShadow: 6,
            },
          },
          ...slotProps,
        }}
      >
        <KebabContext.Provider value={close}>
          {children}
        </KebabContext.Provider>
      </Menu>
    </>
  );
};

// Context lets a MenuItem close its own parent menu on click without the
// caller having to thread a close handler through every item.
import { createContext, useContext } from 'react';
const KebabContext = createContext<() => void>(() => {});

export const MenuItem = ({
  onClick,
  icon,
  children,
  disabled = false,
  variant = 'default',
}: {
  onClick?: () => void;
  icon?: ReactNode;
  children: ReactNode;
  disabled?: boolean;
  variant?: 'default' | 'danger' | 'warning';
}) => {
  const close = useContext(KebabContext);
  const color = {
    default: 'text.primary',
    danger: 'error.main',
    warning: 'warning.main',
  }[variant];

  return (
    <MuiMenuItem
      onClick={() => { close(); onClick?.(); }}
      disabled={disabled}
      sx={{ color, fontSize: '0.875rem', py: 1, px: 2, gap: 1 }}
    >
      {icon && (
        <ListItemIcon sx={{ minWidth: 24, color: 'inherit', '& svg': { width: 16, height: 16 } }}>
          {icon}
        </ListItemIcon>
      )}
      {children}
    </MuiMenuItem>
  );
};

export const MenuDivider = () => <Divider sx={{ my: 0.5 }} />;
