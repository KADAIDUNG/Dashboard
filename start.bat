@echo off
echo Dang khoi dong Ban Dieu Hanh Tong Hop Kho & 3D Dai Dung tai http://localhost:8088 ...
start "" "http://localhost:8088"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0serve.ps1" -Port 8088
