// Tema do MUI: cores, cantos e fontes usados por todos os componentes.
import { createTheme } from '@mui/material'

export const theme = createTheme({
  palette: {
    primary: { main: '#2f7d68' },
    secondary: { main: '#e0a43a' },
    background: { default: '#f3f6f4' }
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: '"Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif',
    button: { textTransform: 'none', fontWeight: 600 }
  }
})
