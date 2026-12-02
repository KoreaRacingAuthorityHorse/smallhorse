@echo off
setlocal

set "ROOT_DIR=%~dp0"
set "RESTART_BACKEND=0"
set "RESTART_FRONTEND=0"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="-ar" (
    set "RESTART_BACKEND=1"
    set "RESTART_FRONTEND=1"
) else if /i "%~1"=="-fr" (
    set "RESTART_FRONTEND=1"
) else if /i "%~1"=="-br" (
    set "RESTART_BACKEND=1"
) else if /i "%~1"=="-h" (
    goto show_help
) else if /i "%~1"=="--help" (
    goto show_help
) else if "%~1"=="/?" (
    goto show_help
) else (
    echo [ERROR] Unknown option: %~1
    echo Usage: start-dev.bat [-ar ^| -fr ^| -br]
    exit /b 1
)
shift
goto parse_args

:show_help
echo Usage: start-dev.bat [-ar ^| -fr ^| -br]
echo   (none)  Skip servers that are already running; start stopped ones
echo   -ar     Restart both Backend and Frontend if already running
echo   -fr     Restart Frontend if running; skip Backend if already running
echo   -br     Restart Backend if running; skip Frontend if already running
exit /b 0

:args_done

where docker >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Docker CLI not found. Please install Docker Desktop.
    pause
    exit /b 1
)

if not exist "%ROOT_DIR%backend\gradlew.bat" (
    echo [ERROR] backend\gradlew.bat not found.
    pause
    exit /b 1
)

if not exist "%ROOT_DIR%frontend\package.json" (
    echo [ERROR] frontend\package.json not found.
    pause
    exit /b 1
)

set "DOCKER_READY=0"
docker info >nul 2>&1 && set "DOCKER_READY=1"

set "DOCKER_EXE="
if "%DOCKER_READY%"=="1" echo [INFO] Docker is already running.
if "%DOCKER_READY%"=="0" if exist "%LocalAppData%\Programs\DockerDesktop\Docker Desktop.exe" set "DOCKER_EXE=%LocalAppData%\Programs\DockerDesktop\Docker Desktop.exe"
if "%DOCKER_READY%"=="0" if not defined DOCKER_EXE if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" set "DOCKER_EXE=%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
if "%DOCKER_READY%"=="0" if not defined DOCKER_EXE if exist "%ProgramW6432%\Docker\Docker\Docker Desktop.exe" set "DOCKER_EXE=%ProgramW6432%\Docker\Docker\Docker Desktop.exe"
if "%DOCKER_READY%"=="0" if not defined DOCKER_EXE if exist "%LocalAppData%\Programs\Docker\Docker\Docker Desktop.exe" set "DOCKER_EXE=%LocalAppData%\Programs\Docker\Docker\Docker Desktop.exe"
if "%DOCKER_READY%"=="0" if not defined DOCKER_EXE for /f "delims=" %%i in ('where docker 2^>nul') do if exist "%%~dpi..\..\Docker Desktop.exe" set "DOCKER_EXE=%%~dpi..\..\Docker Desktop.exe"

if "%DOCKER_READY%"=="0" if not defined DOCKER_EXE (
    echo [ERROR] Docker is not running and Docker Desktop.exe was not found.
    echo        Please start Docker manually and try again.
    pause
    exit /b 1
)

if "%DOCKER_READY%"=="0" (
    echo [INFO] Docker is not running. Starting Docker Desktop...
    start "" "%DOCKER_EXE%"
    powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){ docker info *> $null; if($LASTEXITCODE -eq 0){ exit 0 }; Start-Sleep -Seconds 2 }; exit 1"
    if errorlevel 1 (
        echo [ERROR] Timed out waiting for Docker to start.
        pause
        exit /b 1
    )
    echo [INFO] Docker is ready.
)

set "DB_RUNNING="
for /f "delims=" %%i in ('docker inspect -f "{{.State.Running}}" trackon-db 2^>nul') do set "DB_RUNNING=%%i"

if /i "%DB_RUNNING%"=="true" (
    echo [INFO] Container "trackon-db" is already running. Skipping Docker Compose step.
) else (
    if not exist "%ROOT_DIR%db\.env" (
        echo [ERROR] db\.env not found.
        echo        See db\README.md: copy db\.env.example to db\.env and set POSTGRES_PASSWORD.
        pause
        exit /b 1
    )
    echo [INFO] Starting trackon-db container ^(docker compose up -d --build^)...
    pushd "%ROOT_DIR%db"
    docker compose up -d --build
    if errorlevel 1 (
        popd
        echo [ERROR] Failed to start trackon-db container.
        pause
        exit /b 1
    )
    popd
    echo [INFO] Waiting for trackon-db to become healthy ^(initial seed may take 20-30s^)...
    powershell -NoProfile -Command "for($i=0;$i -lt 60;$i++){ $s=(docker inspect -f '{{.State.Health.Status}}' trackon-db 2>$null); if($s -eq 'healthy'){ exit 0 }; if($s -eq 'unhealthy'){ exit 2 }; Start-Sleep -Seconds 2 }; exit 1"
    if errorlevel 2 (
        echo [ERROR] trackon-db is unhealthy. Check logs with: docker logs trackon-db
        pause
        exit /b 1
    )
    if errorlevel 1 (
        echo [ERROR] Timed out waiting for trackon-db to become healthy.
        echo        Check logs with: docker logs trackon-db
        pause
        exit /b 1
    )
    echo [INFO] trackon-db is healthy and ready.
)

if not exist "%ROOT_DIR%backend\.env" (
    echo [WARN] backend\.env not found. Using default settings from application.yaml.
    echo        Copy backend\.env.example to backend\.env if you need DB/OAuth settings.
)

if not exist "%ROOT_DIR%frontend\node_modules" (
    echo [INFO] Installing frontend dependencies...
    pushd "%ROOT_DIR%frontend"
    call npm install
    if errorlevel 1 (
        popd
        echo [ERROR] npm install failed.
        pause
        exit /b 1
    )
    popd
)

call :ensure_service "Backend" 8080 %RESTART_BACKEND% "TRACK:ON Backend" "%ROOT_DIR%backend" "gradlew.bat bootRun" "com.trackon.smallhorse.SmallhorseApplication" "gradlew.bat bootRun"
if errorlevel 1 exit /b 1

call :ensure_service "Frontend" 3000 %RESTART_FRONTEND% "TRACK:ON Frontend" "%ROOT_DIR%frontend" "npm run dev" "next\dist\bin\next" "npm run dev"
if errorlevel 1 exit /b 1

echo [INFO] Dev environment ready.
echo        - Frontend: http://localhost:3000
echo        - Backend:  http://localhost:8080
endlocal
exit /b 0

:ensure_service
set "SVC_NAME=%~1"
set "SVC_PORT=%~2"
set "SVC_RESTART=%~3"
set "SVC_TITLE=%~4"
set "SVC_DIR=%~5"
set "SVC_CMD=%~6"
set "SVC_PROC_PATTERN=%~7"
set "SVC_CMD_PATTERN=%~8"

echo [INFO] Checking %SVC_NAME% on port %SVC_PORT%...
powershell -NoProfile -Command "$port = %SVC_PORT%; $restart = %SVC_RESTART%; $procPat = '%SVC_PROC_PATTERN%'; $cmdPat = '%SVC_CMD_PATTERN%'; $appPids = New-Object System.Collections.Generic.HashSet[int]; Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue | ForEach-Object { [void]$appPids.Add([int]$_.OwningProcess) }; $cmdPids = New-Object System.Collections.Generic.HashSet[int]; try { Get-CimInstance Win32_Process -ErrorAction Stop | ForEach-Object { if ($_.CommandLine -like ('*' + $procPat + '*') -and ($_.Name -eq 'java.exe' -or $_.Name -eq 'node.exe')) { [void]$appPids.Add([int]$_.ProcessId) }; if ($_.Name -eq 'cmd.exe' -and $_.CommandLine -like ('*' + $cmdPat + '*')) { [void]$cmdPids.Add([int]$_.ProcessId) } } } catch {}; [void]$appPids.Remove(0); [void]$appPids.Remove($PID); [void]$cmdPids.Remove(0); [void]$cmdPids.Remove($PID); if ($appPids.Count -eq 0) { exit 0 }; if ($restart -eq 0) { exit 2 }; Write-Host ('[INFO] Existing %SVC_NAME% is running. Stopping...'); foreach ($p in $appPids) { taskkill /PID $p /T /F *> $null }; foreach ($p in $cmdPids) { taskkill /PID $p /T /F *> $null }; for ($i = 0; $i -lt 20; $i++) { if (-not (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)) { exit 0 }; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 2 (
    echo [INFO] %SVC_NAME% is already running. Skipping.
    exit /b 0
)
if errorlevel 1 (
    echo [ERROR] Timed out waiting for existing %SVC_NAME% on port %SVC_PORT% to stop.
    pause
    exit /b 1
)
if "%SVC_RESTART%"=="1" taskkill /FI "WINDOWTITLE eq %SVC_TITLE%*" /T /F >nul 2>&1

echo [INFO] Starting %SVC_NAME%...
start "%SVC_TITLE%" /D "%SVC_DIR%" cmd /k "%SVC_CMD%"
exit /b 0
