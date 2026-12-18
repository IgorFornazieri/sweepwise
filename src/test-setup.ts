// Roda antes de cada arquivo de teste (setupFiles do vitest.config.mts).
// Os "discos de mentira" dos testes são criados na hora: a data de criação
// dos arquivos é sempre "agora" e não dá para mudar. Por isso, nos testes,
// só a data de modificação (que o teste ajusta com utimes) conta como uso.
import { activityOptions } from './main/scanner'

activityOptions.useCreationTime = false
