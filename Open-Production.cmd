@echo off
setlocal
set "FLUX_PRODUCTION=1"
call "%~dp0Open-WebGPU.cmd"
exit /b %errorlevel%
