$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..\..')
$srcPath = Join-Path $root 'assets\main.scene'
$dstPath = Join-Path $root 'experiments\lab2-hero-run\assets\main.scene'
$src = [IO.File]::ReadAllText($srcPath)

$typeIdx = $src.IndexOf('"__type__": "cc.SceneGlobals"')
if ($typeIdx -lt 0) { throw 'SceneGlobals marker not found' }
$typeLine = $src.LastIndexOf("`n", $typeIdx) + 1
$objStart = $src.LastIndexOf("`n", [Math]::Max(0, $typeLine - 2)) + 1
$head = $src.Substring(0, $objStart)
$tail = $src.Substring($objStart)

# Scene._globals: 8 -> 9
$head = [regex]::Replace($head, '("_globals":\s*\{\s*"__id__": )8', '${1}9')

# Canvas._components: add the HeroRun component (id 8)
$head = [regex]::Replace($head, '(\{\s*"__id__": 7\s*\}\s*)\],', '$1,
      {
        "__id__": 8
      }
    ],', 1)

$comp = @'
  {
    "__type__": "a3f6cHSe0VOiZwBXS6PSmtw",
    "_name": "",
    "_objFlags": 0,
    "node": {
      "__id__": 2
    },
    "_enabled": true,
    "__prefab": null,
    "_id": "c1a2b3c4d5e6f7g8h9i0jK"
  },
'@
$tail = $comp + $tail

# SceneGlobals and the five info objects: 9..14 -> 10..15
for ($n = 14; $n -ge 9; $n--) {
    $tail = $tail.Replace(('"__id__": ' + $n), ('"__id__": ' + ($n + 1)))
}

$all = $head + $tail
$all = $all.Replace('31daddb7-4bd6-4f54-9ae1-880dd0be19c0', 'b7e2d4f6-1a3c-4e5b-8d9f-0c2a4e6b8d10')
[IO.File]::WriteAllText($dstPath, $all, (New-Object Text.UTF8Encoding($false)))
$json = Get-Content -Raw $dstPath | ConvertFrom-Json
Write-Host ('scene objects: ' + $json.Count)
Write-Host ('Canvas components: ' + (($json[2]._components | ForEach-Object { $_.__id__ }) -join ','))
Write-Host ('Scene globals: ' + $json[1]._globals.__id__)
