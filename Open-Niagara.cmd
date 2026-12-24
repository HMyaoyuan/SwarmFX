@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 goto fail
if not exist "node_modules\esbuild\package.json" call npm.cmd ci --no-audit --no-fund
if errorlevel 1 goto fail
if not exist "native\node_modules\@epicgames-ps\lib-pixelstreamingfrontend-ue5.8\package.json" call npm.cmd --prefix native ci --no-audit --no-fund
if errorlevel 1 goto fail
if not exist "dist\index.html" call node.exe build.mjs
if errorlevel 1 goto fail
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; $url='http://127.0.0.1:4838'; try{$s=Invoke-RestMethod ($url+'/api/status') -TimeoutSec 2}catch{$s=$null};if(!$s){$p=Start-Process -WindowStyle Hidden -FilePath (Get-Command node.exe).Source -ArgumentList 'native/server.mjs' -PassThru;for($i=0;$i -lt 35;$i++){Start-Sleep -Milliseconds 350;try{$s=Invoke-RestMethod ($url+'/api/status') -TimeoutSec 1;if($s){break}}catch{};if($p.HasExited){break}}};if(!$s -or $s.version -ne '5.8'){throw 'Cannot start Flux bridge. Check Node.js, UE58_ENGINE and FLUX_PROJECT.'};Start-Process ($url+'/ue')"
if errorlevel 1 goto fail
exit /b 0
:fail
echo Launch failed. Check Node.js 22+, npm, and Unreal Engine 5.8. See native\README.md.
pause
exit /b 1

