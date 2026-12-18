# Opens an SSH tunnel: localhost:15432 -> ora-vpn 127.0.0.1:5432
# Requires the "ora-vpn" host in ~/.ssh/config.
# Keep this window open while developing locally. Ctrl+C closes the tunnel.
param(
    [string]$Vps = "ora-vpn",
    [int]$LocalPort = 15432
)

$sshArgs = @(
    "-N",
    "-L", "${LocalPort}:127.0.0.1:5432",
    $Vps,
    "-o", "ServerAliveInterval=30",
    "-o", "ServerAliveCountMax=3",
    "-o", "ExitOnForwardFailure=yes"
)

Write-Host "SSH tunnel: 127.0.0.1:$LocalPort -> ${Vps} 127.0.0.1:5432 (Ctrl+C to stop)"
ssh @sshArgs
