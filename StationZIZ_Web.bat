@echo off
TITLE Lancement Station ZIZ Web
cd /d "c:\Users\user\Desktop\gestion ziz"

echo Nettoyage du port 3001...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :3001') do (
    taskkill /F /PID %%a /T >nul 2>&1
)

echo Demarrage du serveur Station ZIZ...
start /min cmd /c "node server.js"

echo Attente du demarrage (3s)...
timeout /t 3 /nobreak >nul

echo Ouverture du site web...
start http://localhost:3001

exit
