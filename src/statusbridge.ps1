# Usado quando o Node nao esta instalado. Executado pelo Claude Code como "statusLine":
# salva o JSON recebido para o app ler e devolve uma linha curta para o rodape do Claude.
$ErrorActionPreference = 'SilentlyContinue'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
$raw = [Console]::In.ReadToEnd()

$dir = $env:SLINKY_STATUS_DIR
$tab = $env:SLINKY_TAB

# Chamado tambem pelos hooks. Aqui nada pode ir para a saida: o Claude Code juntaria o texto a conversa.
$hook = $null
try { $hook = ($raw | ConvertFrom-Json).hook_event_name } catch { }
if ($hook) {
  if ($dir -and $tab) {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $tmp = Join-Path $dir "$tab.$PID.tmp"
    [System.IO.File]::WriteAllText($tmp, (@{ event = $hook } | ConvertTo-Json -Compress), (New-Object System.Text.UTF8Encoding($false)))
    Move-Item -Force -Path $tmp -Destination (Join-Path $dir "$tab.state")
  }
  exit 0
}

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
