// Componente raiz: barra lateral, área principal com a tela da vez,
// a barra flutuante de seleção e a mensagem de resultado.
import { useEffect } from 'react'
import { Box, Snackbar } from '@mui/material'
import { bridgeMissing, isDemo } from './api'
import { useSweepwise } from './store'
import { ui } from './theme'
import { Sidebar } from './components/Sidebar'
import { SummaryBar } from './components/SummaryBar'
import { CachePanel } from './components/CachePanel'
import { StalePanel } from './components/StalePanel'
import { FullScanPanel } from './components/FullScanPanel'
import { DemoBanner } from './components/DemoBanner'
import { dragRegion } from './components/ui'
import { Typography } from '@mui/material'

export default function App() {
  const tab = useSweepwise((s) => s.tab)
  const message = useSweepwise((s) => s.message)
  const dismissMessage = useSweepwise((s) => s.dismissMessage)
  const loadDrives = useSweepwise((s) => s.loadDrives)

  // Ao abrir, pergunta ao processo principal quais discos existem.
  useEffect(() => {
    loadDrives()
  }, [loadDrives])

  if (bridgeMissing) {
    return (
      <Box sx={{ height: '100vh', display: 'grid', placeItems: 'center', bgcolor: ui.bg, p: 4 }} role="alert">
        <Box sx={{ maxWidth: 480, textAlign: 'center' }}>
          <Typography variant="h5">O Sweepwise não conseguiu acessar o disco</Typography>
          <Typography sx={{ mt: 1.5, color: ui.muted }}>
            Uma parte do programa não carregou, então nada foi procurado nem limpo. Reinstale o Sweepwise pela página de
            downloads do projeto no GitHub.
          </Typography>
        </Box>
      </Box>
    )
  }

  return (
    <Box sx={{ display: 'flex', height: '100vh', overflow: 'hidden', bgcolor: ui.bg }}>
      <Sidebar />

      <Box
        component="main"
        sx={{
          position: 'relative',
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          // Brilho verde suave no alto da tela
          background: `radial-gradient(900px 420px at 75% -8%, rgba(52,211,153,0.10), transparent 65%),
                       radial-gradient(600px 300px at 0% 0%, rgba(94,234,212,0.05), transparent 70%)`
        }}
      >
        {/* Faixa do topo: arrasta a janela; à direita ficam os botões do Windows */}
        <Box sx={{ height: 40, flexShrink: 0 }} style={dragRegion} />

        <Box sx={{ flex: 1, overflowY: 'auto', px: { xs: 3, md: 5 }, pb: 16 }}>
          <Box sx={{ maxWidth: 980, mx: 'auto' }}>
            {isDemo && <DemoBanner />}
            {tab === 'full' && <FullScanPanel />}
            {tab === 'cache' && <CachePanel />}
            {tab === 'stale' && <StalePanel />}
          </Box>
        </Box>

        <SummaryBar />
      </Box>

      <Snackbar
        open={message !== null}
        autoHideDuration={6000}
        onClose={dismissMessage}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
        sx={{ top: { xs: 56, sm: 56 } }}
        message={isDemo && message ? `${message} (Demonstração: nada foi apagado de verdade.)` : message}
      />
    </Box>
  )
}
