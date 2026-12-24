@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto fallback
if not exist "dist\index.html" (
  if not exist "node_modules\esbuild\package.json" call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 goto fail
  call npm.cmd run build
  if errorlevel 1 goto fail
)
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $url='http://127.0.0.1:4917/'; if($env:FLUX_DOCKING -eq '1'){$url+='?example=docking&workspace=level'}elseif($env:FLUX_DETAILS -eq '1'){$url+='?example=details&workspace=level'}elseif($env:FLUX_PRODUCTION -eq '1'){$url+='?example=production&workspace=sequencer'}elseif($env:FLUX_SHARED_CURVES -eq '1'){$url+='?example=shared'}; $env:PORT='4917'; function TestSwarmFXLocalServer {try{return (Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2).Content.Contains('<title>SwarmFX')}catch{return $false}};if(!(TestSwarmFXLocalServer)){$job=Start-Process -WindowStyle Hidden -FilePath (Get-Command node.exe).Source -ArgumentList 'serve.mjs' -PassThru;for($i=0;$i -lt 30;$i++){Start-Sleep -Milliseconds 250;if(TestSwarmFXLocalServer){break};if($job.HasExited){break}}};if(!(TestSwarmFXLocalServer)){exit 1};Start-Process $url"
if errorlevel 1 goto fallback
exit /b 0
:fallback
if not exist "dist\index.html" goto fail
if "%FLUX_DOCKING%"=="1" (
  powershell.exe -NoProfile -Command "$file=(Resolve-Path -LiteralPath 'dist/index.html').Path; Start-Process (([uri]$file).AbsoluteUri+'?example=docking&workspace=level')"
  if not errorlevel 1 exit /b 0
)
if "%FLUX_DETAILS%"=="1" (
  powershell.exe -NoProfile -Command "$file=(Resolve-Path -LiteralPath 'dist/index.html').Path; Start-Process (([uri]$file).AbsoluteUri+'?example=details&workspace=level')"
  if not errorlevel 1 exit /b 0
)
if "%FLUX_PRODUCTION%"=="1" (
  powershell.exe -NoProfile -Command "$file=(Resolve-Path -LiteralPath 'dist/index.html').Path; Start-Process (([uri]$file).AbsoluteUri+'?example=production&workspace=sequencer')"
  if not errorlevel 1 exit /b 0
)
if "%FLUX_SHARED_CURVES%"=="1" (
  powershell.exe -NoProfile -Command "$file=(Resolve-Path -LiteralPath 'dist/index.html').Path; Start-Process (([uri]$file).AbsoluteUri+'?example=shared')"
  if not errorlevel 1 exit /b 0
)
start "" "%~dp0dist\index.html"
exit /b 0
:fail
echo SwarmFX could not start. Check Node.js and npm, or use the bundled dist\index.html.
pause
exit /b 1
