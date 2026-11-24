#Requires -Version 5.1
<#
.SYNOPSIS
Mở đúng 1 rule Windows Firewall inbound TCP 17432 giới hạn riêng trong dải IP nội bộ Tailscale (100.64.0.0/10)
để MacBook / thiết bị Tailscale của Master kết nối trực tiếp tới Fairy III H.D.D Hub trên home-pc.
#>
$ErrorActionPreference = 'Stop'

$RuleName = 'FairyIII_Tailscale_Peer_17432'
$Port = 17432
$TailscaleCidr = '100.64.0.0/10'

$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {
    Write-Host '[CANH BAO] Script nay can chay voi quyen Administrator (Run as Administrator) de tao rule Windows Firewall.' -ForegroundColor Yellow
    Write-Host 'Ban co the chay lai trong PowerShell Admin bang lenh:' -ForegroundColor Cyan
    Write-Host "  powershell -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    exit 1
}

$existing = Get-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
if ($existing) {
    Remove-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
}

New-NetFirewallRule `
    -DisplayName $RuleName `
    -Direction Inbound `
    -Action Allow `
    -Protocol TCP `
    -LocalPort $Port `
    -RemoteAddress $TailscaleCidr `
    -Profile Any `
    -Enabled True `
    -Description 'Allow Fairy III H.D.D cross-device WebSocket & HTTP traffic strictly inside Tailscale CGNAT (100.64.0.0/10).' | Out-Null

Write-Host "FIREWALL_TAILSCALE_RULE_OK ($RuleName TCP $Port <- $TailscaleCidr)" -ForegroundColor Green
Get-NetFirewallRule -DisplayName $RuleName | Format-Table DisplayName, Enabled, Direction, Action -AutoSize
