param(
    [string]$IdentityFile = 'C:\__FROM_FRU_MAC\my_ssh\Users\vikbite\.ssh\id_ed25519',
    [string]$KnownHostsFile = 'C:\__FROM_FRU_MAC\my_ssh\Users\vikbite\.ssh\known_hosts',
    [string]$RemoteHost = 'deploy@169.58.233.64'
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $MyInvocation.MyCommand.Path
$identity = [IO.Path]::GetFullPath($IdentityFile)
$knownHosts = [IO.Path]::GetFullPath($KnownHostsFile)

if (-not (Test-Path -LiteralPath $identity -PathType Leaf)) {
    throw "SSH identity file not found: $identity"
}
if (-not (Test-Path -LiteralPath $knownHosts -PathType Leaf)) {
    throw "Known hosts file not found: $knownHosts"
}

& python (Join-Path $repo 'tools\build_site.py')
if ($LASTEXITCODE -ne 0) { throw 'Site build failed.' }

$publishPaths = @(
    'index.html',
    'es/index.html',
    'ru/index.html',
    'assets/mark.svg',
    'assets/portrait.jpg',
    'robots.txt',
    'sitemap.xml'
)
foreach ($path in $publishPaths) {
    if (-not (Test-Path -LiteralPath (Join-Path $repo $path) -PathType Leaf)) {
        throw "Publish file missing: $path"
    }
}

$stamp = Get-Date -Format 'yyyyMMddHHmmss'
$archiveName = "vikbite-site-$stamp.tar.gz"
$archive = Join-Path $env:TEMP $archiveName
$keyDir = Join-Path $env:TEMP ("vikbite-key-" + [guid]::NewGuid().ToString('N'))
$keyCopy = Join-Path $keyDir 'id_ed25519'

try {
    New-Item -ItemType Directory -Path $keyDir | Out-Null
    Copy-Item -LiteralPath $identity -Destination $keyCopy
    $currentUser = "${env:USERDOMAIN}\${env:USERNAME}:(M)"
    & icacls $keyCopy /inheritance:r /grant:r $currentUser 'NT AUTHORITY\SYSTEM:(F)' 'BUILTIN\Administrators:(F)' | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not restrict permissions on the temporary SSH key.' }

    & tar -czf $archive -C $repo @publishPaths
    if ($LASTEXITCODE -ne 0) { throw 'Could not package the site files.' }

    $sshOptions = @(
        '-F', 'NUL',
        '-o', 'BatchMode=yes',
        '-o', 'ConnectTimeout=8',
        '-o', 'StrictHostKeyChecking=yes',
        '-o', "UserKnownHostsFile=$knownHosts",
        '-o', 'IdentitiesOnly=yes',
        '-i', $keyCopy
    )

    $remoteArchive = "/tmp/$archiveName"
    & scp @sshOptions $archive "${RemoteHost}:$remoteArchive"
    if ($LASTEXITCODE -ne 0) { throw 'Upload to the web server failed.' }

    $sitePath = '/opt/platform/sites/vikbite'
    $stagePath = "/opt/platform/sites/.vikbite.new.$stamp"
    $backupPath = "/opt/platform/sites/vikbite.backup.$stamp"
    $remoteCommand = @"
set -eu
sudo -n test -d '$sitePath'
sudo -n mkdir -m 755 '$stagePath'
sudo -n tar -xzf '$remoteArchive' -C '$stagePath'
sudo -n chown -R runner:deploy '$stagePath'
sudo -n find '$stagePath' -type d -exec chmod 755 {} +
sudo -n find '$stagePath' -type f -exec chmod 644 {} +
sudo -n mv '$sitePath' '$backupPath'
if ! sudo -n mv '$stagePath' '$sitePath'; then
    sudo -n mv '$backupPath' '$sitePath'
    exit 1
fi
sudo -n rm -f '$remoteArchive'
printf 'Published vikbite.eu; backup: %s\n' '$backupPath'
"@

    & ssh @sshOptions $RemoteHost $remoteCommand
    if ($LASTEXITCODE -ne 0) { throw 'Server-side publish failed; the prior site was kept or restored.' }
}
finally {
    if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
    if (Test-Path -LiteralPath $keyCopy) { Remove-Item -LiteralPath $keyCopy -Force }
    if (Test-Path -LiteralPath $keyDir -PathType Container) { Remove-Item -LiteralPath $keyDir -Force }
}
