// FreelanceOS design system (MUI v9, CSS-variables theme, light by default + dark).
// Palette: emerald-teal primary (money / growth), iris secondary reserved for AI features,
// cool-neutral surfaces. All components read colours from theme.vars so both schemes work.
import { alpha, createTheme } from '@mui/material/styles';
import type {} from '@mui/material/themeCssVarsAugmentation';
import type {} from '@mui/x-data-grid/themeAugmentation';
import type {} from '@mui/x-charts/themeAugmentation';

const FONT = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = '"JetBrains Mono Variable", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class', cssVarPrefix: 'fos' },
  colorSchemes: {
    light: {
      palette: {
        primary: { main: '#0E7C66', light: '#16A085', dark: '#0A5E4D', contrastText: '#FFFFFF' },
        secondary: { main: '#5B5BD6', light: '#7C7CF0', dark: '#4343B8', contrastText: '#FFFFFF' },
        success: { main: '#15803D', light: '#22C55E', dark: '#166534' },
        warning: { main: '#C2410C', light: '#F59E0B', dark: '#9A3412' },
        error: { main: '#DC2626', light: '#F87171', dark: '#B91C1C' },
        info: { main: '#0369A1', light: '#38BDF8', dark: '#075985' },
        background: { default: '#F4F6F8', paper: '#FFFFFF' },
        text: { primary: '#101828', secondary: '#475467', disabled: '#98A2B3' },
        divider: '#E4E7EC',
        grey: { 50: '#F9FAFB', 100: '#F2F4F7', 200: '#EAECF0', 300: '#D0D5DD', 400: '#98A2B3', 500: '#667085', 600: '#475467', 700: '#344054', 800: '#1D2939', 900: '#101828' },
      },
    },
    dark: {
      palette: {
        primary: { main: '#34D3B0', light: '#6EE7CB', dark: '#14A68A', contrastText: '#04211B' },
        secondary: { main: '#9C9CFF', light: '#B9B9FF', dark: '#7272E6', contrastText: '#0D0D2B' },
        success: { main: '#4ADE80', light: '#86EFAC', dark: '#16A34A' },
        warning: { main: '#FBBF24', light: '#FCD34D', dark: '#D97706' },
        error: { main: '#F87171', light: '#FCA5A5', dark: '#DC2626' },
        info: { main: '#38BDF8', light: '#7DD3FC', dark: '#0284C7' },
        background: { default: '#0B1014', paper: '#121A20' },
        text: { primary: '#E8EEF2', secondary: '#9AA8B4', disabled: '#5E6B76' },
        divider: '#22303A',
      },
    },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: FONT,
    h1: { fontWeight: 800, letterSpacing: '-0.02em' },
    h2: { fontWeight: 800, letterSpacing: '-0.02em' },
    h3: { fontWeight: 800, letterSpacing: '-0.02em' },
    h4: { fontWeight: 800, fontSize: '1.6rem', letterSpacing: '-0.02em' },
    h5: { fontWeight: 700, fontSize: '1.25rem', letterSpacing: '-0.01em' },
    h6: { fontWeight: 700, fontSize: '1.02rem', letterSpacing: '-0.005em' },
    subtitle1: { fontWeight: 600 },
    subtitle2: { fontWeight: 700, fontSize: '0.875rem' },
    body1: { fontSize: '0.95rem' },
    body2: { fontSize: '0.875rem' },
    caption: { fontSize: '0.75rem' },
    overline: { fontWeight: 700, letterSpacing: '0.08em', fontSize: '0.68rem' },
    button: { textTransform: 'none', fontWeight: 650 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: (t) => ({
        'html, body, #root': { height: '100%' },
        body: { fontFeatureSettings: '"cv11", "ss01"', WebkitFontSmoothing: 'antialiased' },
        '.tnum': { fontVariantNumeric: 'tabular-nums' },
        '::selection': { background: alpha('#0E7C66', 0.18) },
        '*::-webkit-scrollbar': { width: 8, height: 8 },
        '*::-webkit-scrollbar-thumb': { background: t.vars.palette.divider, borderRadius: 8 },
        '*::-webkit-scrollbar-track': { background: 'transparent' },
        '@media (prefers-reduced-motion: reduce)': {
          '*, *::before, *::after': { animationDuration: '0.01ms !important', transitionDuration: '0.01ms !important' },
        },
      }),
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: { borderRadius: 10, paddingInline: 14 },
        sizeSmall: { borderRadius: 8, paddingInline: 10 },
      },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 10 } } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: 'none' }, rounded: { borderRadius: 14 } },
    },
    MuiCard: {
      defaultProps: { variant: 'outlined' },
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 16,
          borderColor: t.vars.palette.divider,
          boxShadow: '0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.04)',
          ...t.applyStyles('dark', { boxShadow: 'none' }),
        }),
      },
    },
    MuiCardHeader: {
      defaultProps: { slotProps: { title: { variant: 'h6' }, subheader: { variant: 'body2' } } },
      styleOverrides: { root: { padding: '16px 20px' }, action: { margin: 0, alignSelf: 'center' } },
    },
    MuiCardContent: { styleOverrides: { root: { padding: 20, '&:last-child': { paddingBottom: 20 } } } },
    MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    MuiSelect: { defaultProps: { size: 'small' } },
    MuiOutlinedInput: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 10,
          backgroundColor: t.vars.palette.background.paper,
        }),
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 650, borderRadius: 8 },
        sizeSmall: { height: 22, fontSize: '0.72rem' },
      },
    },
    MuiTooltip: { defaultProps: { arrow: true }, styleOverrides: { tooltip: { fontSize: '0.75rem', borderRadius: 8 } } },
    MuiAppBar: {
      defaultProps: { elevation: 0, color: 'inherit' },
      styleOverrides: {
        root: ({ theme: t }) => ({
          backgroundColor: alpha('#FFFFFF', 0.85),
          backdropFilter: 'saturate(180%) blur(10px)',
          borderBottom: `1px solid ${t.vars.palette.divider}`,
          ...t.applyStyles('dark', { backgroundColor: alpha('#121A20', 0.85) }),
        }),
      },
    },
    MuiDrawer: {
      styleOverrides: { paper: ({ theme: t }) => ({ borderRight: `1px solid ${t.vars.palette.divider}`, backgroundColor: t.vars.palette.background.paper }) },
    },
    MuiListItemButton: {
      styleOverrides: {
        root: ({ theme: t }) => ({
          borderRadius: 10,
          marginInline: 8,
          paddingBlock: 7,
          '&.Mui-selected': {
            backgroundColor: `rgba(${t.vars.palette.primary.mainChannel} / 0.10)`,
            color: t.vars.palette.primary.main,
            '& .MuiListItemIcon-root': { color: t.vars.palette.primary.main },
            '&:hover': { backgroundColor: `rgba(${t.vars.palette.primary.mainChannel} / 0.14)` },
          },
        }),
      },
    },
    MuiListItemIcon: { styleOverrides: { root: { minWidth: 36 } } },
    MuiTabs: { styleOverrides: { root: { minHeight: 40 }, indicator: { height: 3, borderRadius: 3 } } },
    MuiTab: { styleOverrides: { root: { textTransform: 'none', minHeight: 40, fontWeight: 650, paddingInline: 14 } } },
    MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 650, borderRadius: 10 } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 18 } } },
    MuiDialogTitle: { styleOverrides: { root: { fontWeight: 750, fontSize: '1.1rem', paddingBottom: 6 } } },
    MuiAlert: { styleOverrides: { root: { borderRadius: 12, alignItems: 'center' } } },
    MuiLinearProgress: { styleOverrides: { root: { borderRadius: 99, height: 6 }, bar: { borderRadius: 99 } } },
    MuiSkeleton: { defaultProps: { animation: 'wave' }, styleOverrides: { rounded: { borderRadius: 10 } } },
    MuiTableCell: {
      styleOverrides: {
        head: ({ theme: t }) => ({ fontWeight: 700, fontSize: '0.75rem', color: t.vars.palette.text.secondary, textTransform: 'uppercase', letterSpacing: '0.04em' }),
        root: ({ theme: t }) => ({ borderColor: t.vars.palette.divider }),
      },
    },
    MuiDataGrid: {
      defaultProps: { density: 'standard', disableRowSelectionOnClick: true },
      styleOverrides: {
        root: ({ theme: t }) => ({
          border: 'none',
          '--DataGrid-containerBackground': t.vars.palette.background.default,
          '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: t.vars.palette.text.secondary },
          '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within, & .MuiDataGrid-columnHeader:focus': { outline: 'none' },
        }),
      },
    },
  },
});

/** Semantic status → MUI colour (used by StatusChip across pages). */
export type StatusColor = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info';
