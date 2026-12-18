// Seletor "Parada há mais de...", usado nas telas de pastas paradas e de varredura completa.
import { MenuItem, TextField } from '@mui/material'
import { MONTH_OPTIONS } from '../../../shared/rules'
import { useSweepwise } from '../store'

// As opções vêm de shared/rules, porque o processo principal recusa qualquer outra.

export function MonthsSelect({ disabled }: { disabled?: boolean }) {
  const months = useSweepwise((s) => s.months)
  const setMonths = useSweepwise((s) => s.setMonths)

  return (
    <TextField
      select
      size="small"
      label="Parada há mais de"
      value={months}
      disabled={disabled}
      onChange={(e) => setMonths(Number(e.target.value))}
      sx={{ width: 180 }}
    >
      {MONTH_OPTIONS.map((m) => (
        <MenuItem key={m} value={m}>
          {m < 12 ? `${m} meses` : m === 12 ? '1 ano' : `${m / 12} anos`}
        </MenuItem>
      ))}
    </TextField>
  )
}
