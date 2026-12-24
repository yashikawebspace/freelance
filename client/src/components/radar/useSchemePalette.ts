import { useColorScheme, useTheme, type Palette } from '@mui/material';

/**
 * Concrete palette for the active colour scheme. Chart libraries paint SVG `fill`
 * attributes, which can't resolve CSS variables, so they need real colour values.
 */
export function useSchemePalette(): Palette {
  const theme = useTheme();
  const { mode, systemMode } = useColorScheme();
  const resolved = (mode === 'system' ? systemMode : mode) ?? 'light';
  return (theme.colorSchemes?.[resolved]?.palette as Palette | undefined) ?? theme.palette;
}
