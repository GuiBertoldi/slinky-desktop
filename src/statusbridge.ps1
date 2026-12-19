# Usado quando o Node nao esta instalado. Executado pelo Claude Code como "statusLine":
# salva o JSON recebido para o app ler e devolve uma linha curta para o rodape do Claude.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$raw = [Console]::In.ReadToEnd()

$dir = $env:SLINKY_STATUS_DIR
$tab = $env:SLINKY_TAB
if ($dir -and $tab) {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  $tmp = Join-Path $dir "$tab.tmp"
  [System.IO.File]::WriteAllText($tmp, $raw, (New-Object System.Text.UTF8Encoding($false)))
  Move-Item -Force -Path $tmp -Destination (Join-Path $dir "$tab.json")
}

try {
  $p = $raw | ConvertFrom-Json
  $name = 'Claude'
  if ($p.model.display_name) { $name = $p.model.display_name } elseif ($p.model.id) { $name = $p.model.id }
  $pct = ''
  if ($null -ne $p.context_window.used_percentage) { $pct = ' | ctx ' + [math]::Round($p.context_window.used_percentage) + '%' }
  [Console]::Out.Write($name + $pct)
} catch {
  [Console]::Out.Write('Claude')
}
