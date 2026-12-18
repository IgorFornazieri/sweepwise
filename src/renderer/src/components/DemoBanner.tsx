// Aviso que só aparece na demonstração web (GitHub Pages): explica que os
// dados são de exemplo e leva para o download do programa de verdade.
import { Alert, AlertTitle, Button } from '@mui/material'
import DownloadIcon from '@mui/icons-material/Download'

export const DOWNLOAD_URL = 'https://github.com/IgorFornazieri/faxina/releases/latest'

export function DemoBanner() {
  return (
    <Alert
      severity="info"
      variant="outlined"
      sx={{ mb: 3, bgcolor: 'background.paper', alignItems: 'center' }}
      action={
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
      }
    >
      <AlertTitle>Isto é só uma demonstração</AlertTitle>
      No navegador o Faxina não tem acesso aos seus arquivos: as pastas são de exemplo e nada é apagado. Para limpar o
      seu PC de verdade, baixe o programa.
    </Alert>
  )
}
