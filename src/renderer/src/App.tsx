// Componente raiz: barra do app, resumo, abas e a mensagem de resultado.
import { AppBar, Box, Chip, Container, Snackbar, Tab, Tabs, Toolbar, Tooltip, Typography } from '@mui/material'
import CleaningIcon from '@mui/icons-material/CleaningServicesOutlined'
import { isDemo } from './api'
import { useFaxina, type TabId } from './store'
import { SummaryBar } from './components/SummaryBar'
import { CachePanel } from './components/CachePanel'
import { StalePanel } from './components/StalePanel'
import { FullScanPanel } from './components/FullScanPanel'
import { DemoBanner } from './components/DemoBanner'

export default function App() {
  const tab = useFaxina((s) => s.tab)
  const setTab = useFaxina((s) => s.setTab)
  const message = useFaxina((s) => s.message)
  const dismissMessage = useFaxina((s) => s.dismissMessage)

  return (
    <Box sx={{ minHeight: '100vh' }}>
      <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
        <Toolbar>
          <CleaningIcon color="primary" sx={{ mr: 1.5 }} />
          <Typography variant="h6" sx={{ flex: 1, fontWeight: 700 }}>
            Faxina
          </Typography>
          {isDemo && (
            <Tooltip title="Rodando no navegador: os dados são de exemplo e nada é apagado.">
              <Chip label="Modo demonstração" color="secondary" variant="outlined" />
            </Tooltip>
          )}
        </Toolbar>
      </AppBar>

      <Container maxWidth="md" sx={{ py: 3 }}>
        {isDemo && <DemoBanner />}
        <SummaryBar />
        <Tabs value={tab} onChange={(_e, value: TabId) => setTab(value)} sx={{ mb: 2 }}>
          <Tab value="cache" label="Caches" />
          <Tab value="stale" label="Pastas paradas" />
          <Tab value="full" label="Varredura completa" />
        </Tabs>
        {tab === 'cache' && <CachePanel />}
        {tab === 'stale' && <StalePanel />}
        {tab === 'full' && <FullScanPanel />}
      </Container>

      <Snackbar
        open={message !== null}
        autoHideDuration={6000}
        onClose={dismissMessage}
        message={isDemo && message ? `${message} (Demonstração: nada foi apagado de verdade.)` : message}
      />
    </Box>
  )
}
