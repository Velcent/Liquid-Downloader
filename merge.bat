@echo off
rem ============================================================
rem  Merge.bat - seret 1 file VIDEO + 1 file AUDIO ke ikon ini
rem  Output : <nama video>-MERGED.<ext> di folder asal video
rem  Log    : Merge.log di folder bat ini
rem ============================================================

rem --- jamin jendela tetap terbuka walau script error/crash ---
if defined MERGE_KEEPOPEN goto :main
set "MERGE_KEEPOPEN=1"
cmd /k ""%~f0" %*"
exit /b

:main
set "MERGE_KEEPOPEN="
setlocal EnableExtensions
title Merge video + audio

set "DELLOG_ON_OK=1"
set "FFMPEG=ffmpeg"
set "FFPROBE=ffprobe"
if exist "%~dp0ffmpeg.exe"  set "FFMPEG=%~dp0ffmpeg.exe"
if exist "%~dp0ffprobe.exe" set "FFPROBE=%~dp0ffprobe.exe"

set "LOG=%~dp0Merge.log"
echo. > "%LOG%" 2>nul
if not exist "%LOG%" set "LOG=%TEMP%\Merge.log"
> "%LOG%" echo ==== MULAI %DATE% %TIME% ====

set "TMPF=%TEMP%\merge_probe_%RANDOM%.txt"

call :log BAT  : "%~f0"
call :log FILE1: "%~1"
call :log FILE2: "%~2"
call :log LOG  : "%LOG%"

if "%~1"=="" goto :usage
if "%~2"=="" goto :usage
if not "%~3"=="" call :log [INFO] Hanya 2 file pertama yang dipakai.

"%FFMPEG%" -hide_banner -version >nul 2>&1
if errorlevel 1 (
    call :log [ERROR] ffmpeg.exe tidak ditemukan atau gagal dijalankan.
    call :log         Taruh ffmpeg.exe di folder bat ini atau di PATH.
    goto :fail
)
call :log FFMPEG: "%FFMPEG%"

set "PROBE_OK=1"
"%FFPROBE%" -hide_banner -version >nul 2>&1
if errorlevel 1 (
    set "PROBE_OK=0"
    call :log [WARN] ffprobe.exe tidak ada, deteksi pakai ekstensi file.
)

set "F1=%~1"
set "F2=%~2"
call :hasVideo "%F1%" V1
call :hasVideo "%F2%" V2
call :log Deteksi video: FILE1=%V1% FILE2=%V2%

set "VIDEO=%F1%"
set "AUDIO=%F2%"
if "%V1%"=="0" if "%V2%"=="1" (
    set "VIDEO=%F2%"
    set "AUDIO=%F1%"
)
if "%V1%"=="0" if "%V2%"=="0" (
    call :log [ERROR] Kedua file tidak punya stream video.
    goto :fail
)

call :hasAudio "%AUDIO%" A1
if "%A1%"=="0" (
    call :log [ERROR] File audio tidak punya stream audio: "%AUDIO%"
    goto :fail
)

for %%I in ("%VIDEO%") do (
    set "OUTDIR=%%~dpI"
    set "BASENAME=%%~nI"
    set "EXT=%%~xI"
)

set "EXTRA="
if /i "%EXT%"==".mp4" set "EXTRA=-movflags +faststart"
if /i "%EXT%"==".m4v" set "EXTRA=-movflags +faststart"
if /i "%EXT%"==".mov" set "EXTRA=-movflags +faststart"

set "OUT=%OUTDIR%%BASENAME%-MERGED%EXT%"
set /a N=1
:unique
if not exist "%OUT%" goto :merge
set /a N+=1
set "OUT=%OUTDIR%%BASENAME%-MERGED(%N%)%EXT%"
goto :unique

:merge
call :log VIDEO : "%VIDEO%"
call :log AUDIO : "%AUDIO%"
call :log OUTPUT: "%OUT%"
call :log ---
call :log [1/3] Coba stream copy...
call :run "%FFMPEG%" -hide_banner -nostats -y -i "%VIDEO%" -i "%AUDIO%" -map 0:v:0 -map 1:a:0 -c:v copy -c:a copy %EXTRA% "%OUT%"
if not errorlevel 1 goto :ok

call :log [2/3] Copy gagal, coba encode audio ke AAC...
call :run "%FFMPEG%" -hide_banner -nostats -y -i "%VIDEO%" -i "%AUDIO%" -map 0:v:0 -map 1:a:0 -c:v copy -c:a aac -b:a 192k %EXTRA% "%OUT%"
if not errorlevel 1 goto :ok

call :log [3/3] Masih gagal, coba wadah MKV...
set "OUT=%OUTDIR%%BASENAME%-MERGED.mkv"
call :run "%FFMPEG%" -hide_banner -nostats -y -i "%VIDEO%" -i "%AUDIO%" -map 0:v:0 -map 1:a:0 -c:v copy -c:a copy "%OUT%"
if not errorlevel 1 goto :ok

call :log [ERROR] Semua percobaan gagal.
if exist "%OUT%" del "%OUT%" >nul 2>&1
goto :fail

:ok
call :log ---
call :log [SUKSES] "%OUT%"
for %%S in ("%OUT%") do call :log Ukuran: %%~zS byte
if exist "%TMPF%" del "%TMPF%" >nul 2>&1
if "%DELLOG_ON_OK%"=="1" if exist "%LOG%" del "%LOG%" >nul 2>&1
exit

:usage
call :log ---
call :log CARA PAKAI: blok 1 video + 1 audio dengan Ctrl+klik, lalu seret ke Merge.bat
call :log Hasil: namafile-MERGED.mp4 di folder asal file video.
goto :end

:fail
echo.
echo ================= ISI LOG =================
type "%LOG%"
echo ===========================================
echo.
echo [GAGAL] Log tersimpan di: "%LOG%"

:end
if exist "%TMPF%" del "%TMPF%" >nul 2>&1
echo.
pause
exit /b

rem ---------------- subroutine ----------------
:log
echo(%*
>>"%LOG%" echo(%*
exit /b

:run
>>"%LOG%" echo.
>>"%LOG%" echo CMD: %*
%* >>"%LOG%" 2>&1
set "RC=%ERRORLEVEL%"
>>"%LOG%" echo EXITCODE: %RC%
exit /b %RC%

:hasVideo
set "%~2=0"
if "%PROBE_OK%"=="0" goto :hvExt
>>"%LOG%" echo PROBE: "%~1"
"%FFPROBE%" -hide_banner -v error -show_entries stream=index,codec_type,codec_name -of csv "%~1" >>"%LOG%" 2>&1
"%FFPROBE%" -v error -select_streams v:0 -show_entries stream=codec_type -of csv=p=0 "%~1" > "%TMPF%" 2>nul
findstr /i /x /c:"video" "%TMPF%" >nul && set "%~2=1"
"%FFPROBE%" -v error -select_streams v:0 -show_entries stream_disposition=attached_pic -of csv=p=0 "%~1" > "%TMPF%" 2>nul
findstr /x /c:"1" "%TMPF%" >nul && set "%~2=0"
exit /b

:hvExt
for %%E in (.mp4 .m4v .mkv .mov .avi .webm .flv .wmv .mpg .mpeg .ts .m2ts .mts .3gp .vob .ogv) do (
    if /i "%~x1"=="%%E" set "%~2=1"
)
exit /b

:hasAudio
set "%~2=0"
if "%PROBE_OK%"=="0" (
    set "%~2=1"
    exit /b
)
"%FFPROBE%" -v error -select_streams a:0 -show_entries stream=codec_type -of csv=p=0 "%~1" > "%TMPF%" 2>nul
findstr /i /x /c:"audio" "%TMPF%" >nul && set "%~2=1"
exit /b