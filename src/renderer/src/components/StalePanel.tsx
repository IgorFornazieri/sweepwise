import { Button, Stack, Typography } from '@mui/material'
import FolderIcon from '@mui/icons-material/FolderOutlined'
import SearchIcon from '@mui/icons-material/Search'
import { useFaxina } from '../store'
import { MonthsSelect } from './MonthsSelect'
import { ResultsCard } from './ResultsCard'

export function StalePanel() {
  const folder = useFaxina((s) => s.folder)
  const busy = useFaxina((s) => s.busy)
  const pickFolder = useFaxina((s) => s.pickFolder)
  const scan = useFaxina((s) => s.scanStale)
  const items = useFaxina((s) => s.lists.stale)
  const scanned = useFaxina((s) => s.scanned.stale)

  return (
    <Stack spacing={2}>
      <Typography color="text.secondary">
        Escolha uma pasta (Projetos, Downloads...). O Faxina mostra as subpastas que ninguém mexe há algum tempo.
      </Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <Button variant="outlined" startIcon={<FolderIcon />} onClick={pickFolder} disabled={busy !== null}>
          Escolher pasta
        </Button>
        <Typography sx={{ flex: 1, minWidth: 0 }} noWrap title={folder ?? ''}>
          {folder ?? 'Nenhuma pasta escolhida'}
        </Typography>
        <MonthsSelect />
        <Button variant="contained" startIcon={<SearchIcon />} onClick={scan} disabled={!folder || busy !== null}>
          Procurar
        </Button>
      </Stack>
      <ResultsCard
        items={items}
        loading={busy === 'scan'}
        emptyText={
          busy === 'scan'
            ? 'Procurando...'
            : scanned
              ? 'Nenhuma subpasta parada há tanto tempo. Tudo em uso!'
              : 'Escolha uma pasta e clique em Procurar.'
        }
      />
    </Stack>
  )
}
