# Thiet lap va kiem tra truy cap SSH cua AI toi server prod qua alias flex-prod-app (xac thuc bang key, khong dung mat khau).
# Thong tin ket noi (khong bi mat) nam o .local\prod-access.env (gitignore): PROD_HOST, PROD_PORT, PROD_USER.
# Mau: scripts\windows\prod-access.env.example. Co the truyen tham so de ghi de.
# Script KHONG doc, ghi hay in mat khau, va khong dang nhap server de nap key: viec do ban tu lam, script chi in lenh.
# Chay lai nhieu lan an toan (idempotent). Alias do script quan ly, lech thi chay lai de chuan hoa.
# -Check: chi kiem tra, khong thay doi gi (exit 1 neu con lech hoac thieu).
# -NoConnect: bo qua buoc thu ket noi SSH that, chi kiem tra file tai may.
param(
    [switch]$Check,
    [switch]$NoConnect,
    [string]$ProdHost,
    [int]$ProdPort,
    [string]$ProdUser
)

$ErrorActionPreference = 'Stop'
$Alias = 'flex-prod-app'
$BeginMark = '# >>> flex-prod-agent (quan ly boi scripts/windows/setup-prod-access.ps1) >>>'
$EndMark = '# <<< flex-prod-agent <<<'
$problems = New-Object System.Collections.ArrayList

function Write-Ok($message) { Write-Host "[OK]    $message" -ForegroundColor Gray }
function Write-Todo($message) { Write-Host "[THIEU] $message" -ForegroundColor Yellow; [void]$problems.Add($message) }
function Write-Done($message) { Write-Host "[+]     $message" -ForegroundColor Cyan }

# --- 1. Doc va kiem tra thong tin ket noi ---
$envFile = Join-Path $PSScriptRoot '..\..\.local\prod-access.env'
$settings = @{}
if (Test-Path $envFile) {
    foreach ($line in Get-Content $envFile -Encoding UTF8) {
        $trimmed = $line.Trim()
        if ($trimmed -eq '' -or $trimmed.StartsWith('#')) { continue }
        $index = $trimmed.IndexOf('=')
        if ($index -gt 0) { $settings[$trimmed.Substring(0, $index).Trim()] = $trimmed.Substring($index + 1).Trim() }
    }
}
if (-not $ProdHost) { $ProdHost = $settings['PROD_HOST'] }
if (-not $ProdPort -and $settings['PROD_PORT'] -match '^\d+$') { $ProdPort = [int]$settings['PROD_PORT'] }
if (-not $ProdUser) { $ProdUser = $settings['PROD_USER'] }

if (-not $ProdHost -or -not $ProdPort -or -not $ProdUser) {
    Write-Host "Thieu PROD_HOST, PROD_PORT hoac PROD_USER. Tao file $envFile theo mau scripts\windows\prod-access.env.example (hoac truyen tham so)." -ForegroundColor Red
    exit 1
}
if ($ProdHost -notmatch '^[A-Za-z0-9.-]+$' -or $ProdPort -lt 1 -or $ProdPort -gt 65535 -or $ProdUser -notmatch '^[a-z_][a-z0-9_-]*$') {
    Write-Host "Gia tri PROD_HOST, PROD_PORT hoac PROD_USER khong hop le (chi cho phep ky tu chuan cua host, cong 1-65535, ten user Linux)." -ForegroundColor Red
    exit 1
}

$sshKeygen = Get-Command ssh-keygen -ErrorAction SilentlyContinue
$sshExe = Get-Command ssh -ErrorAction SilentlyContinue
if (-not $sshKeygen -or -not $sshExe) {
    Write-Host "Chua co OpenSSH Client (ssh, ssh-keygen). Cai bang: Settings > Apps > Optional features > OpenSSH Client." -ForegroundColor Red
    exit 1
}

$sshDir = Join-Path $env:USERPROFILE '.ssh'
$keyPath = Join-Path $sshDir 'flex_prod_agent'
$configPath = Join-Path $sshDir 'config'
$knownHostsPath = Join-Path $sshDir 'known_hosts'

Write-Host "========== TRUY CAP SSH CHO AI ==========" -ForegroundColor Green
Write-Host "Alias: $Alias   User: $ProdUser   Che do: $(if ($Check) { 'chi kiem tra' } else { 'thiet lap' })"
Write-Host "=========================================="

# --- 2. Key rieng cho AI ---
$keyCreated = $false
if (Test-Path $keyPath) {
    Write-Ok "Key rieng ton tai: $keyPath"
} elseif ($Check) {
    Write-Todo "Chua co key $keyPath (chay lai khong co -Check de tao)"
} else {
    New-Item -ItemType Directory -Force -Path $sshDir | Out-Null
    $keygenArgs = @('-q', '-t', 'ed25519', '-N', '""', '-f', "`"$keyPath`"", '-C', "agent-$ProdUser")
    $process = Start-Process -FilePath $sshKeygen.Source -ArgumentList $keygenArgs -NoNewWindow -Wait -PassThru
    if ($process.ExitCode -ne 0) { Write-Host "ssh-keygen that bai (exit $($process.ExitCode))." -ForegroundColor Red; exit 1 }
    $keyCreated = $true
    Write-Done "Da tao key rieng: $keyPath"
}

# --- 3. Block alias trong ~/.ssh/config ---
$desired = @(
    $BeginMark,
    "Host $Alias",
    "    HostName $ProdHost",
    "    Port $ProdPort",
    "    User $ProdUser",
    "    IdentityFile ~/.ssh/flex_prod_agent",
    "    IdentitiesOnly yes",
    "    BatchMode yes",
    "    ConnectTimeout 10",
    "    ServerAliveInterval 30",
    "    StrictHostKeyChecking yes",
    $EndMark
) -join "`n"

$existing = ''
if (Test-Path $configPath) { $existing = ([IO.File]::ReadAllText($configPath)) -replace "`r`n", "`n" }
$managedPattern = '(?s)' + [regex]::Escape($BeginMark) + '.*?' + [regex]::Escape($EndMark)
$unmanagedPattern = '(?ms)^Host[ \t]+' + [regex]::Escape($Alias) + '[ \t]*\n.*?(?=^Host[ \t]|^# >>>|\z)'
$managed = [regex]::Match($existing, $managedPattern)

if ($managed.Success -and $managed.Value -eq $desired) {
    Write-Ok "Alias $Alias khop voi cau hinh"
} elseif ($Check) {
    if ($managed.Success) { Write-Todo "Alias $Alias lech so voi PROD_* (chay lai khong co -Check de chuan hoa)" }
    elseif ($existing -match $unmanagedPattern) { Write-Todo "Alias $Alias co nhung khong do script quan ly (chay lai khong co -Check de chuan hoa)" }
    else { Write-Todo "Chua co alias $Alias trong $configPath" }
} else {
    New-Item -ItemType Directory -Force -Path $sshDir | Out-Null
    if (Test-Path $configPath) {
        Copy-Item $configPath "$configPath.bak-$(Get-Date -Format yyyyMMddHHmmss)"
    }
    $updated = [regex]::Replace($existing, $managedPattern, '')
    $updated = [regex]::Replace($updated, $unmanagedPattern, '').TrimEnd()
    if ($updated -ne '') { $updated += "`n`n" }
    $updated += $desired + "`n"
    [IO.File]::WriteAllText($configPath, $updated, (New-Object System.Text.UTF8Encoding $false))
    Write-Done "Da ghi alias $Alias vao $configPath (ban sao cu: config.bak-*)"
}

# --- 4. Host key da duoc tin cay ---
$hostKeyName = if ($ProdPort -eq 22) { $ProdHost } else { "[$ProdHost]:$ProdPort" }
$previousPreference = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
$found = $null
if (Test-Path $knownHostsPath) { $found = & $sshKeygen.Source -F $hostKeyName -f $knownHostsPath 2>$null }
$ErrorActionPreference = $previousPreference
if ($found) {
    Write-Ok "Host key da co trong known_hosts"
} else {
    Write-Todo "Host key chua co trong known_hosts: doi chieu fingerprint qua kenh tin cay (bang dieu khien nha cung cap) roi ket noi tay mot lan: ssh $Alias"
}

# --- 5. Thu ket noi that (chi khi may da san sang) ---
$connected = $false
if (-not $NoConnect -and $problems.Count -eq 0) {
    $previousPreference = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    & $sshExe.Source -o BatchMode=yes -o ConnectTimeout=10 $Alias true 2>$null
    $sshExit = $LASTEXITCODE
    $ErrorActionPreference = $previousPreference
    if ($sshExit -eq 0) {
        $connected = $true
        Write-Ok "Ket noi SSH bang key thanh cong"
    } elseif ($Check) {
        Write-Todo "Chua ket noi duoc bang key: key chua duoc nap vao server, hoac user/host khong dung"
    }
}

# --- 6. Huong dan phia server (chi in public key, ban tu chay tren server) ---
if (-not $Check -and -not $connected -and (Test-Path "$keyPath.pub")) {
    $publicKey = (Get-Content "$keyPath.pub" -Encoding UTF8 | Select-Object -First 1)
    $remoteHome = if ($ProdUser -eq 'root') { '/root' } else { "/home/$ProdUser" }
    Write-Host ""
    Write-Host "Viec can lam tren server (ban tu dang nhap va chay; script khong dang nhap thay ban):" -ForegroundColor Cyan
    if ($ProdUser -ne 'root') {
        Write-Host "  adduser --disabled-password --gecos `"`" $ProdUser"
        Write-Host "  usermod -aG adm,systemd-journal $ProdUser"
    }
    Write-Host "  install -d -m 700 -o $ProdUser -g $ProdUser $remoteHome/.ssh"
    Write-Host "  echo 'no-port-forwarding,no-agent-forwarding,no-X11-forwarding $publicKey' >> $remoteHome/.ssh/authorized_keys"
    Write-Host "  chown ${ProdUser}:${ProdUser} $remoteHome/.ssh/authorized_keys && chmod 600 $remoteHome/.ssh/authorized_keys"
    if ($ProdUser -eq 'root') {
        Write-Host "  sshd -T | grep permitrootlogin   # 'no' thi dang nhap root bang key bi tu choi"
        Write-Host "Luu y: root co toan quyen tren server. Uu tien user it quyen (xem skill flex-prod-troubleshooting)." -ForegroundColor Yellow
    }
    Write-Host "Sau do chay lai: scripts\windows\SETUP_PROD_ACCESS.cmd -Check"
}

if ($Check) {
    Write-Host ""
    if ($problems.Count -gt 0) {
        Write-Host "Con lech/thieu: $($problems.Count) muc." -ForegroundColor Yellow
        exit 1
    }
    Write-Host "Tat ca dat." -ForegroundColor Green
}
exit 0
