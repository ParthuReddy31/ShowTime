import { createTheme } from '@mui/material/styles';

export const AVATAR_COLORS: Record<string, string> = {
  teal: '#14b8a6',
  amber: '#f59e0b',
  violet: '#8b5cf6',
  rose: '#f43f5e',
  lime: '#84cc16',
  sky: '#0ea5e9',
};

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: '#2dd4bf', contrastText: '#04201c' },
    secondary: { main: '#f59e0b' },
    background: { default: '#0b0f14', paper: '#141a22' },
    text: { primary: '#e7edf3', secondary: '#9aa7b4' },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h1: { fontWeight: 800, letterSpacing: '-0.02em' },
    h2: { fontWeight: 800, letterSpacing: '-0.02em' },
    h3: { fontWeight: 700 },
    button: { textTransform: 'none', fontWeight: 600 },
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: { backgroundColor: '#0b0f14' },
        '::-webkit-scrollbar': { height: 8, width: 8 },
        '::-webkit-scrollbar-thumb': { background: '#2a3440', borderRadius: 8 },
      },
    },
    MuiButton: { defaultProps: { disableElevation: true } },
  },
});
