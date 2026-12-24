@echo off
setlocal
set "FLUX_SHARED_CURVES=1"
call "%~dp0Open-WebGPU.cmd"
exit /b %errorlevel%
