@echo off
setlocal
set "FLUX_DETAILS=1"
call "%~dp0Open-WebGPU.cmd"
exit /b %errorlevel%
