// SVG presentation attributes can't resolve CSS variables, so charts use concrete colours
// from the active colour scheme (light/dark) instead of theme.vars.
import { useColorScheme, useTheme } from '@mui/material';

export interface ChartPalette {
  primary: string;
  secondary: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  text: string;
  muted: string;
  grid: string;
  categorical: string[];
}

const LIGHT_CATEGORICAL = ['#0E7C66', '#5B5BD6', '#D97706', '#0284C7', '#DB2777', '#65A30D', '#7C3AED'];
const DARK_CATEGORICAL = ['#34D3B0', '#9C9CFF', '#FBBF24', '#38BDF8', '#F472B6', '#A3E635', '#C4B5FD'];

export function useChartPalette(): ChartPalette {
  const theme = useTheme();
  const { mode, systemMode } = useColorScheme();
  const scheme = (mode === 'system' ? systemMode : mode) === 'dark' ? 'dark' : 'light';
  const p = theme.colorSchemes[scheme]?.palette ?? theme.palette;
  return {
    primary: p.primary.main,
    secondary: p.secondary.main,
    success: p.success.main,
    warning: p.warning.main,
    error: p.error.main,
    info: p.info.main,
    text: p.text.primary,
    muted: p.text.secondary,
    grid: p.divider,
    categorical: scheme === 'dark' ? DARK_CATEGORICAL : LIGHT_CATEGORICAL,
  };
}

/** ₹1.2L / ₹45k / ₹900 compact axis labels (en-IN units). */
export const inrCompact = (rupees: number): string => {
  const a = Math.abs(rupees);
  const sign = rupees < 0 ? '−' : '';
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(0)}k`;
  return `${sign}₹${Math.round(a)}`;
};

export const usdCompact = (dollars: number): string => {
  const a = Math.abs(dollars);
  if (a >= 1e6) return `$${(dollars / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `$${(dollars / 1e3).toFixed(1)}k`;
  return `$${Math.round(dollars)}`;
};
