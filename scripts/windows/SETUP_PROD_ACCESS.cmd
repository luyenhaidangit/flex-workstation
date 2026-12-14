@echo off
setlocal
cd /d "%~dp0"

echo flex-workstation / Truy cap SSH cho AI toi server prod (alias flex-prod-app)
echo Tao key rieng, ghi alias vao %%USERPROFILE%%\.ssh\config tu .local\prod-access.env va kiem tra ket noi.
echo Them tham so -Check de chi kiem tra, khong thay doi gi. Them -NoConnect de bo qua buoc thu ket noi.
echo.

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0setup-prod-access.ps1" %*

if errorlevel 1 (
    echo.
    echo [CHU Y] Con muc chua dat, xem cac dong [THIEU] o tren.
    pause
    exit /b 1
)

echo.
pause
