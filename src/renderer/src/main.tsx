// Ponto de entrada da tela: liga o React na <div id="root"> do index.html.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CssBaseline, ThemeProvider } from '@mui/material'
import { theme } from './theme'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* ThemeProvider: passa as cores e fontes do tema para todos os componentes do MUI. */}
    <ThemeProvider theme={theme}>
      {/* CssBaseline: zera os estilos padrão do navegador (margens, fontes). */}
      <CssBaseline />
      <App />
    </ThemeProvider>
  </StrictMode>
)
