import { Button, Stack, Typography } from '@mui/material'
import SearchIcon from '@mui/icons-material/Search'
import { useFaxina } from '../store'
import { ResultsCard } from './ResultsCard'

export function CachePanel() {
  const scan = useFaxina((s) => s.scanCaches)
  const busy = useFaxina((s) => s.busy)
  const items = useFaxina((s) => s.lists.cache)
  const scanned = useFaxina((s) => s.scanned.cache)

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Typography color="text.secondary" sx={{ flex: 1 }}>
          Caches são cópias temporárias que os programas recriam sozinhos quando precisam. Cada item diz o que
          acontece se você limpar.
        </Typography>
        <Button variant="contained" startIcon={<SearchIcon />} onClick={scan} disabled={busy !== null}>
          Procurar caches
        </Button>
      </Stack>
      <ResultsCard
        items={items}
        loading={busy === 'scan'}
        emptyText={
          busy === 'scan'
            ? 'Procurando...'
            : scanned
              ? 'Nenhum cache com arquivos foi encontrado.'
              : 'Clique em "Procurar caches" para começar.'
        }
      />
    </Stack>
  )
}
