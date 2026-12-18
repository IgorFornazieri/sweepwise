// Tema do MUI: cores, cantos, fontes e o visual padrão de cada componente.
// Visual: escuro (grafite esverdeado) com verde-menta de destaque.
// As cores "de marca" ficam em `ui` para os componentes próprios usarem também.
import { alpha, createTheme } from '@mui/material'
import '@fontsource-variable/geist'
import '@fontsource-variable/geist-mono'

export const ui = {
  bg: '#090c0b',
  panel: '#0f1412',
  raised: '#151c19',
  line: 'rgba(255,255,255,0.07)',
  lineStrong: 'rgba(255,255,255,0.12)',
  text: '#e8eeeb',
  muted: '#8a9892',
  faint: '#5c6964',
  mint: '#5eead4',
  green: '#34d399',
  amber: '#fbbf24',
  lilac: '#a5b4fc',
  danger: '#fb7185',
  /** Degradê da marca: botões principais, anéis, números grandes. */
  gradient: 'linear-gradient(135deg, #5eead4 0%, #34d399 55%, #a3e635 100%)',
  mono: '"Geist Mono Variable", ui-monospace, Consolas, monospace',
  sans: '"Geist Variable", "Segoe UI", system-ui, sans-serif'
}

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: { main: ui.green, contrastText: '#04140d' },
    secondary: { main: ui.mint },
    success: { main: ui.green },
    warning: { main: ui.amber },
    info: { main: ui.lilac },
    error: { main: ui.danger },
    background: { default: ui.bg, paper: ui.panel },
    text: { primary: ui.text, secondary: ui.muted },
    divider: ui.line
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: ui.sans,
    h1: { fontWeight: 650, letterSpacing: '-0.03em' },
    h2: { fontWeight: 650, letterSpacing: '-0.03em' },
    h3: { fontWeight: 650, letterSpacing: '-0.025em' },
    h4: { fontWeight: 650, letterSpacing: '-0.02em' },
    h5: { fontWeight: 600, letterSpacing: '-0.015em' },
    h6: { fontWeight: 600, letterSpacing: '-0.01em' },
    subtitle1: { fontWeight: 600 },
    body2: { lineHeight: 1.55 },
    overline: { fontWeight: 600, letterSpacing: '0.12em', fontSize: '0.68rem', lineHeight: 1.6 },
    button: { textTransform: 'none', fontWeight: 600, letterSpacing: 0 }
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: ui.bg,
          WebkitFontSmoothing: 'antialiased',
          fontVariantNumeric: 'tabular-nums'
        },
        '::selection': { background: alpha(ui.mint, 0.3) },
        // Barra de rolagem fina e discreta
        '*::-webkit-scrollbar': { width: 10, height: 10 },
        '*::-webkit-scrollbar-thumb': {
          background: 'rgba(255,255,255,0.08)',
          borderRadius: 10,
          border: `3px solid ${ui.bg}`
        },
        '*::-webkit-scrollbar-thumb:hover': { background: 'rgba(255,255,255,0.16)' },
        '*::-webkit-scrollbar-track': { background: 'transparent' }
      }
    },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: { backgroundImage: 'none', border: `1px solid ${ui.line}` }
      }
    },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          borderRadius: 10,
          paddingInline: 16,
          minHeight: 38,
          // No MUI 9, o visual de cada variante vai em "variants"
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: {
                background: ui.gradient,
                color: '#04140d',
                boxShadow: `0 0 0 1px ${alpha(ui.mint, 0.35)}, 0 8px 24px -8px ${alpha(ui.green, 0.6)}`,
                '&:hover': { filter: 'brightness(1.08)', background: ui.gradient },
                '&.Mui-disabled': { background: ui.raised, color: ui.faint, boxShadow: 'none' }
              }
            },
            {
              props: { variant: 'outlined' },
              style: {
                borderColor: ui.lineStrong,
                color: ui.text,
                '&:hover': { borderColor: alpha(ui.mint, 0.5), background: alpha(ui.mint, 0.06) }
              }
            },
            {
              props: { variant: 'text' },
              style: { color: ui.muted, '&:hover': { color: ui.text, background: 'rgba(255,255,255,0.04)' } }
            }
          ]
        }
      }
    },
    MuiCheckbox: {
      styleOverrides: {
        root: {
          color: ui.faint,
          '&.Mui-checked': { color: ui.green },
          '&.MuiCheckbox-indeterminate': { color: ui.green }
        }
      }
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          background: ui.panel,
          '& .MuiOutlinedInput-notchedOutline': { borderColor: ui.line },
          '&:hover .MuiOutlinedInput-notchedOutline': { borderColor: ui.lineStrong },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: ui.mint, borderWidth: 1 }
        }
      }
    },
    MuiInputLabel: { styleOverrides: { root: { color: ui.muted, '&.Mui-focused': { color: ui.mint } } } },
    MuiMenu: {
      styleOverrides: {
        paper: { background: ui.raised, border: `1px solid ${ui.lineStrong}`, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }
      }
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          background: ui.raised,
          border: `1px solid ${ui.lineStrong}`,
          borderRadius: 18,
          boxShadow: '0 40px 80px rgba(0,0,0,0.6)'
        }
      }
    },
    MuiBackdrop: { styleOverrides: { root: { backdropFilter: 'blur(6px)', backgroundColor: 'rgba(3,6,5,0.6)' } } },
    MuiTooltip: {
      styleOverrides: {
        tooltip: { background: ui.raised, border: `1px solid ${ui.lineStrong}`, color: ui.text, fontSize: 12 }
      }
    },
    MuiSnackbarContent: {
      styleOverrides: {
        root: { background: ui.raised, color: ui.text, border: `1px solid ${ui.lineStrong}`, borderRadius: 12 }
      }
    },
    MuiLinearProgress: {
      styleOverrides: {
        root: { background: 'rgba(255,255,255,0.06)', borderRadius: 99 },
        bar: { background: ui.gradient, borderRadius: 99 }
      }
    }
  }
})
