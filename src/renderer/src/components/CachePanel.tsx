// Tela "Caches": mede os caches conhecidos do Windows e dos programas.
import { Box, Button } from '@mui/material'
import BoltIcon from '@mui/icons-material/BoltRounded'
import SearchIcon from '@mui/icons-material/SearchRounded'
import SparkleIcon from '@mui/icons-material/AutoAwesomeRounded'
import { CACHE_CATALOG } from '../../../shared/catalog'
import { useSweepwise } from '../store'
import { ResultsCard } from './ResultsCard'
import { ResultsSummary, ScanningCard } from './ScanVisuals'
import { EmptyState, PageHeader } from './ui'

export function CachePanel() {
  const scan = useSweepwise((s) => s.scanCaches)
  const busy = useSweepwise((s) => s.busy)
  const items = useSweepwise((s) => s.lists.cache)
  const scanned = useSweepwise((s) => s.scanned.cache)

  return (
    <Box>
      <PageHeader
        overline="Caches"
        title="Cópias temporárias"
        description="Arquivos que os programas guardam para abrir mais rápido e recriam sozinhos quando precisam. Cada item diz o que acontece se você limpar."
        action={
          scanned && (
            <Button variant="outlined" startIcon={<SearchIcon />} onClick={scan} disabled={busy !== null}>
              Procurar de novo
            </Button>
          )
        }
      />

      {busy === 'cache' && <ScanningCard title="Medindo os caches" detail="Windows, navegadores, Discord, jogos..." />}

      {busy !== 'cache' && !scanned && (
        <EmptyState
          icon={<BoltIcon />}
          title={`${CACHE_CATALOG.length} tipos de cache conhecidos`}
          text="Arquivos temporários do Windows, navegadores, Discord, Spotify, CapCut, shaders de jogos, npm e outros."
          action={
            <Button variant="contained" size="large" startIcon={<SearchIcon />} onClick={scan} disabled={busy !== null}>
              Procurar caches
            </Button>
          }
        />
      )}

      {busy !== 'cache' && scanned && items.length === 0 && (
        <EmptyState icon={<SparkleIcon />} title="Nenhum cache com arquivos" text="Está tudo limpo por aqui." />
      )}

      {busy !== 'cache' && items.length > 0 && (
        <>
          <ResultsSummary items={items} />
          <ResultsCard items={items} title="Caches encontrados" />
        </>
      )}
    </Box>
  )
}
