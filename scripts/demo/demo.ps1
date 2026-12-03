[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Preparar','Iniciar','Comprobar','Detener','Respaldo')]
    [string]$Accion,
    [ValidatePattern('^[a-z][a-z0-9-]{0,30}$')][string]$Perfil = 'presentacion',
    [ValidateRange(1024,65535)][int]$Puerto = 4200,
    [ValidateRange(1024,65535)][int]$PuertoMySql = 43372,
    [string]$MySqlBin = '',
    [switch]$SinCompilar
)
$ErrorActionPreference = 'Stop'
$raiz = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$demo = Join-Path $raiz '.demo-capstone'
$estado = Join-Path $demo $Perfil
$datos = Join-Path $estado 'mysql'
$configPath = Join-Path $estado 'config.privado.json'
$runner = Join-Path $raiz 'backend\tools\demo-capstone.js'
$compilaciones = Join-Path $demo 'compilaciones'
$env:DOTENV_CONFIG_QUIET = 'true'
$node = (Get-Command node.exe -ErrorAction Stop).Source

function Invoke-Capstone {
    param([string[]]$Argumentos)
    & $node $runner @Argumentos
    if ($LASTEXITCODE -ne 0) { throw "Falló Capstone ($($Argumentos[0])). Consulta los registros en $estado." }
}

function Resolve-MySql {
    if ($MySqlBin) { return (Get-Item -LiteralPath (Join-Path $MySqlBin 'mysqld.exe')).FullName }
    $instalado = Get-Command mysqld.exe -ErrorAction SilentlyContinue
    if ($instalado) { return $instalado.Source }
    $encontrado = Get-ChildItem -Path "$env:ProgramFiles\MySQL\MySQL Server *\bin\mysqld.exe" -File -ErrorAction SilentlyContinue |
        Sort-Object { $_.VersionInfo.FileMajorPart }, { $_.VersionInfo.FileMinorPart } -Descending |
        Select-Object -First 1
    if (!$encontrado) { throw 'Instala MySQL Server o indica -MySqlBin.' }
    return $encontrado.FullName
}

function Confirmar-PuertoLibre([int]$numero) {
    $p = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, $numero)
    try { $p.Start() }
    catch { throw "El puerto local $numero ya está en uso. El script conserva el servicio existente." }
    finally { $p.Stop() }
}

function Get-ProcesoDemo([string]$nombre) {
    $archivo = Join-Path $estado "$nombre.proceso.json"
    if (!(Test-Path -LiteralPath $archivo)) { return }
    $info = Get-Content -LiteralPath $archivo -Raw | ConvertFrom-Json
    $proceso = Get-Process -Id $info.pid -ErrorAction SilentlyContinue
    if ($proceso -and $proceso.Path -eq $info.exe -and
        [string]$proceso.StartTime.ToUniversalTime().Ticks -eq $info.inicio) { return $proceso }
}

function Start-ProcesoDemo([string]$nombre, [string]$exe, [string[]]$argumentos) {
    $opciones = @{
        FilePath = $exe; ArgumentList = $argumentos; WorkingDirectory = $raiz; WindowStyle = 'Hidden'; PassThru = $true
        RedirectStandardOutput = (Join-Path $estado "$nombre.stdout.log")
        RedirectStandardError = (Join-Path $estado "$nombre.stderr.log")
    }
    $proceso = Start-Process @opciones
    @{ pid = $proceso.Id; inicio = [string]$proceso.StartTime.ToUniversalTime().Ticks; exe = $exe } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $estado "$nombre.proceso.json") -Encoding UTF8
}

function Wait-MySql([int]$numero) {
    $espera = [Diagnostics.Stopwatch]::StartNew()
    while ($espera.Elapsed.TotalSeconds -lt 60) {
        if (!(Get-ProcesoDemo 'mysql')) { break }
        $cliente = [Net.Sockets.TcpClient]::new()
        try { $cliente.Connect('127.0.0.1', $numero); return }
        catch { Start-Sleep -Milliseconds 250 }
        finally { $cliente.Dispose() }
    }
    throw "MySQL no arrancó. Revisa $estado\mysql.log y mysql.stderr.log."
}

function Start-MySqlDemo {
    if (!(Get-ProcesoDemo 'mysql')) {
        Confirmar-PuertoLibre $config.dbPort
        $mysql = Resolve-MySql
        if (!(Test-Path -LiteralPath (Join-Path $datos 'mysql'))) {
            if (Test-Path -LiteralPath $datos) { throw "El directorio MySQL existe sin esquema de sistema. Usa otro perfil para conservarlo: $datos" }
            & $mysql --no-defaults --initialize-insecure "--datadir=$datos" "--log-error=$estado\mysql-init.log"
            if ($LASTEXITCODE -ne 0) { throw "MySQL no pudo inicializarse. Revisa $estado\mysql-init.log." }
        }
        Start-ProcesoDemo 'mysql' $mysql @('--no-defaults', "--datadir=""$datos""", '--bind-address=127.0.0.1',
            "--port=$($config.dbPort)", '--mysqlx=OFF', '--secure-file-priv=NULL', "--log-error=""$estado\mysql.log""")
    }
    Wait-MySql $config.dbPort
}

function Comprobar-Demo {
    if (!(Get-ProcesoDemo 'mysql') -or !(Get-ProcesoDemo 'web')) { throw "Falta un proceso del perfil $Perfil. Ejecuta Iniciar." }
    $url = "http://127.0.0.1:$($config.appPort)"
    $identidad = Invoke-RestMethod -Uri "$url/__capstone" -TimeoutSec 3
    if ($identidad.entorno -ne 'ditecsa_capstone_demo' -or $identidad.mysql -ne $config.dbPort) { throw 'La aplicación no corresponde a este perfil.' }
    foreach ($ruta in '/api/health','/api/health/db') {
        if (!(Invoke-RestMethod -Uri "$url$ruta" -TimeoutSec 3).success) { throw "Error de salud en $ruta." }
    }
    $login = Invoke-WebRequest -UseBasicParsing -Uri "$url/login" -TimeoutSec 3
    if ($login.StatusCode -ne 200 -or $login.Content -notmatch "<app-root") { throw 'La ruta de login no sirve la aplicación Angular.' }
    Invoke-Capstone @('verificar-db', $Perfil)
    Write-Host "Oficina $url/login"
    Write-Host "API $url/api/health"
    Write-Host "Android mediante adb reverse tcp:$($config.appPort) tcp:$($config.appPort)"
    Write-Host "Cuentas y claves sintéticas privadas en $configPath"
    Write-Host "Excel en $estado\artefactos\lecturas-ditecsa-demo.xlsx"
    Write-Host "APK en $compilaciones\sistema-trabajos-capstone.apk"
}

function New-MedidorSintetico {
    $archivo = Join-Path $estado "artefactos\medidor-sintetico.jpg"
    if (Test-Path -LiteralPath $archivo) { return }
    Add-Type -AssemblyName System.Drawing
    $bitmap = [Drawing.Bitmap]::new(1000, 550)
    $grafico = [Drawing.Graphics]::FromImage($bitmap)
    $numeros = [Drawing.Font]::new('Consolas', 105, [Drawing.FontStyle]::Bold)
    $rotulo = [Drawing.Font]::new('Arial', 30)
    try {
        $grafico.Clear([Drawing.Color]::White)
        $grafico.FillRectangle([Drawing.Brushes]::Black, 45, 130, 910, 240)
        $grafico.DrawString("012345", $numeros, [Drawing.Brushes]::White, 240, 162)
        $grafico.DrawString("Medidor sintético de demostración", $rotulo, [Drawing.Brushes]::Black, 50, 45)
        $grafico.DrawString("M-TERRENO-DITECSA", $rotulo, [Drawing.Brushes]::Black, 50, 390)
        $bitmap.Save($archivo, [Drawing.Imaging.ImageFormat]::Jpeg)
    } finally {
        $rotulo.Dispose(); $numeros.Dispose(); $grafico.Dispose(); $bitmap.Dispose()
    }
}

function Build-Capstone {
    $npm = (Get-Command npm.cmd -ErrorAction Stop).Source
    if (!$env:JAVA_HOME) { $env:JAVA_HOME = Join-Path $env:ProgramFiles 'Android\Android Studio\jbr' }
    if (!$env:ANDROID_HOME) { $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
    if (!(Test-Path -LiteralPath "$env:JAVA_HOME\bin\java.exe")) { throw 'Configura JAVA_HOME con un JDK compatible.' }
    if (!(Test-Path -LiteralPath "$env:ANDROID_HOME\platform-tools\adb.exe")) { throw 'Configura ANDROID_HOME con el Android SDK.' }

    New-Item -ItemType Directory -Path $compilaciones -Force | Out-Null
    Push-Location (Join-Path $raiz 'web-oficina')
    try {
        & $npm run build -- --configuration development,local --output-path (Join-Path $demo 'build-web')
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo compilar Angular local.' }
    } finally { Pop-Location }
    Push-Location (Join-Path $raiz 'Android\ProyectoGas')
    try {
        & .\gradlew.bat --offline --console=plain :app:assembleDebug '-PsistemaTrabajosDemo=true' "-PsistemaTrabajosApiUrl=http://127.0.0.1:$($config.appPort)/"
        if ($LASTEXITCODE -ne 0) { throw 'No se pudo generar el APK Capstone.' }
        $apk = Join-Path $compilaciones 'sistema-trabajos-capstone.apk'
        Copy-Item -LiteralPath 'app/build/outputs/apk/debug/app-debug.apk' -Destination $apk
    } finally { Pop-Location }
    $commit = & git -C $raiz rev-parse HEAD
    $modificado = [bool](& git -C $raiz status --porcelain --untracked-files=no)
    @{ commit = $commit; cambiosVersionados = $modificado; api = "http://127.0.0.1:$($config.appPort)/";
       sha256 = (Get-FileHash $apk -Algorithm SHA256).Hash } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $compilaciones 'manifest.json') -Encoding UTF8
}

if ($Accion -eq 'Preparar') {
    if (!(Test-Path -LiteralPath (Join-Path $raiz 'backend\node_modules\mysql2'))) { throw 'Ejecuta npm ci en backend.' }
    if (!$SinCompilar -and !(Test-Path -LiteralPath (Join-Path $raiz 'web-oficina\node_modules\@angular\cli'))) {
        throw 'Ejecuta npm ci en web-oficina.'
    }
    Invoke-Capstone @('configurar', $Perfil, [string]$Puerto, [string]$PuertoMySql)
}
if (!(Test-Path -LiteralPath $configPath)) { throw "Ejecuta Preparar para el perfil $Perfil." }
$config = Get-Content -LiteralPath $configPath -Raw | ConvertFrom-Json
if ($config.entorno -ne 'ditecsa_capstone_demo' -or $config.dbPort -eq 3306) { throw 'Configuración de demo inesperada.' }

switch ($Accion) {
    'Preparar' {
        Start-MySqlDemo
        Invoke-Capstone @('preparar', $Perfil)
        New-MedidorSintetico
        if (!$SinCompilar) { Build-Capstone }
        Write-Host "Perfil $Perfil preparado. Ejecuta Iniciar."
    }
    'Iniciar' {
        if (!(Test-Path -LiteralPath (Join-Path $estado 'semilla-lista.json'))) { throw 'Falta preparar la base del perfil.' }
        if (!(Test-Path -LiteralPath (Join-Path $demo 'build-web\browser\index.html'))) { throw 'Falta compilar la web local con Preparar.' }
        Start-MySqlDemo
        Invoke-Capstone @('verificar-db', $Perfil)
        if (!(Get-ProcesoDemo 'web')) {
            Confirmar-PuertoLibre $config.appPort
            Start-ProcesoDemo 'web' $node @("""$runner""", 'servir', $Perfil)
        }
        for ($intento = 0; $intento -lt 30; $intento++) {
            if (!(Get-ProcesoDemo 'web')) { throw "La web terminó durante el arranque. Revisa $estado\web.stderr.log." }
            try {
                Invoke-RestMethod -Uri "http://127.0.0.1:$($config.appPort)/__capstone" -TimeoutSec 1 | Out-Null
                break
            } catch { Start-Sleep -Milliseconds 250 }
        }
        Comprobar-Demo
    }
    'Comprobar' { Comprobar-Demo }
    'Detener' {
        $web = Get-ProcesoDemo 'web'
        if ($web) {
            Stop-Process -InputObject $web
            if (!$web.WaitForExit(10000)) { throw 'El servidor web todavía está cerrando.' }
        }
        $mysql = Get-ProcesoDemo 'mysql'
        if ($mysql) {
            Invoke-Capstone @('apagar-db', $Perfil)
            if (!$mysql.WaitForExit(30000)) { throw 'MySQL todavía está cerrando; revisa mysql.log antes de iniciar.' }
        }
        Write-Host "Perfil $Perfil detenido. Sus archivos y datos se conservan."
    }
    'Respaldo' {
        if (!(Get-ProcesoDemo 'mysql')) { throw 'Inicia el perfil antes de respaldar.' }
        Invoke-Capstone @('verificar-db', $Perfil)
        $marca = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
        $destino = Join-Path $estado "respaldos\$marca"
        New-Item -ItemType Directory -Path $destino -Force | Out-Null
        $dump = Join-Path (Split-Path (Resolve-MySql)) 'mysqldump.exe'
        $opciones = Join-Path $estado 'mysql-client.privado.cnf'
        @('[client]', 'user=root', "password=$($config.dbPassword)") | Set-Content -LiteralPath $opciones -Encoding ASCII
        & $dump "--defaults-file=$opciones" --protocol=TCP --host=127.0.0.1 "--port=$($config.dbPort)" --single-transaction --no-tablespaces --set-gtid-purged=OFF --skip-add-drop-table --skip-triggers "--result-file=$destino\capstone.sql" ditecsa_capstone_demo
        if ($LASTEXITCODE -ne 0) { throw 'El respaldo SQL falló.' }
        $evidencias = Join-Path $estado 'evidencias'
        if (Test-Path -LiteralPath $evidencias) { Copy-Item -LiteralPath $evidencias -Destination $destino -Recurse }
        Write-Host "Respaldo privado en $destino"
    }
}
