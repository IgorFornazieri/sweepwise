// Aviso que só aparece na demonstração web (GitHub Pages): explica que os
// dados são de exemplo e leva para o download do programa de verdade.
import { Box, Button, Typography, alpha } from '@mui/material'
import DownloadIcon from '@mui/icons-material/DownloadRounded'
import InfoIcon from '@mui/icons-material/InfoOutlined'
import { APP_NAME } from '../brand'
import { ui } from '../theme'

export const DOWNLOAD_URL = 'https://github.com/IgorFornazieri/sweepwise/releases/latest'

export function DemoBanner() {
  return (
    <Box
      role="note"
      sx={{
        mb: 4,
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        p: 1.5,
        pl: 2,
        borderRadius: '14px',
        border: `1px solid ${alpha(ui.mint, 0.22)}`,
        background: `linear-gradient(100deg, ${alpha(ui.mint, 0.09)}, ${alpha(ui.green, 0.02)} 60%)`
      }}
    >
      <InfoIcon sx={{ color: ui.mint }} />
      <Box sx={{ flex: 1 }}>
        <Typography sx={{ fontWeight: 600, fontSize: 14 }}>Isto é só uma demonstração</Typography>
        <Typography sx={{ fontSize: 13, color: ui.muted }}>
          No navegador o {APP_NAME} não tem acesso aos seus arquivos: as pastas são de exemplo e nada é apagado. Para
          limpar o seu PC de verdade, baixe o programa.
        </Typography>
      </Box>
      <Button
        variant="contained"
        startIcon={<DownloadIcon />}
        href={DOWNLOAD_URL}
        target="_blank"
        rel="noopener"
        sx={{ whiteSpace: 'nowrap' }}
      >
        Baixar para Windows
      </Button>
    </Box>
  )
}
