$ErrorActionPreference = 'SilentlyContinue'
$destDir = 'd:\SafeHut\miniprogram\images\recipes'
New-Item -ItemType Directory -Force -Path $destDir | Out-Null

$list = @(
  'fanqiechaodan|https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&q=80',
  'suanrongxilanhua|https://images.unsplash.com/photo-1459411552884-841db9b3cc2a?w=800&q=80',
  'fanqieniunan|https://images.unsplash.com/photo-1544025162-d76694265947?w=800&q=80',
  'zicaidanhuatang|https://images.unsplash.com/photo-1547592166-23ac45744acd?w=800&q=80',
  'qingchaoshishu|https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=80',
  'hongshaorou|https://images.unsplash.com/photo-1625938145744-533e82c7f3b6?w=800&q=80',
  'dachaofan|https://images.unsplash.com/photo-1603133872878-684f208fb84b?w=800&q=80',
  'gongbaojiding|https://images.unsplash.com/photo-1525755662778-989d0524087e?w=800&q=80',
  'mapodoufu|https://images.unsplash.com/photo-1582576163090-09d3b6f8a969?w=800&q=80',
  'kelejichi|https://images.unsplash.com/photo-1527477396000-e27163b481c2?w=800&q=80',
  'suanlatudousi|https://images.unsplash.com/photo-1518013431117-eb1465fa5752?w=800&q=80',
  'dongguapaigutang|https://images.unsplash.com/photo-1476718406336-bb5a9690ee2a?w=800&q=80',
  'qingjiaorousi|https://images.unsplash.com/photo-1607330289024-1535c6b4e1c1?w=800&q=80',
  'qingzhengyu|https://images.unsplash.com/photo-1611143669185-af224c5e3252?w=800&q=80',
  'liangbanhuanggua|https://images.unsplash.com/photo-1590165482129-1b8b27698780?w=800&q=80',
  'xihongshijidanmian|https://images.unsplash.com/photo-1569718212165-3a8278d5f624?w=800&q=80',
  'xiangjiansanwenyu|https://images.unsplash.com/photo-1467003909585-2f8a72700288?w=800&q=80',
  'yumpaigutang|https://images.unsplash.com/photo-1547592166-23ac45744acd?w=800&q=80',
  'suanrongzhengxia|https://images.unsplash.com/photo-1559737558-2f5a35f4523b?w=800&q=80',
  'rouloudufu|https://images.unsplash.com/photo-1582576163090-09d3b6f8a969?w=800&q=80'
)

$ok = 0; $total = $list.Count
foreach ($item in $list) {
  $parts = $item -split '\|', 2
  $name = $parts[0]
  $url = $parts[1]
  $out = Join-Path $destDir ($name + '.jpg')
  if (Test-Path $out) { $ok++; continue }
  try {
    Invoke-WebRequest -Uri $url -OutFile $out -UseBasicParsing -TimeoutSec 20
    if ((Get-Item $out).Length -gt 1000) { $ok++ } else { Remove-Item $out -Force }
  } catch {}
}
Write-Host ("Done: {0}/{1}" -f $ok, $total)
