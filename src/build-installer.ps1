# Run in PowerShell on Windows with Inno Setup 6, Windows SDK and .NET developer tools.
# Use -Thumbprint <code-signing certificate in CurrentUser\My> or -LocalTestCertificate.
[CmdletBinding(DefaultParameterSetName='Signing')]
param(
  [Parameter(Mandatory,ParameterSetName='Signing')][ValidatePattern('^[0-9a-fA-F]{40}$')][string]$Thumbprint,
  [Parameter(Mandatory,ParameterSetName='Test')][switch]$LocalTestCertificate,
  [ValidatePattern('^https?://[a-zA-Z0-9./:_-]+$')][string]$TimestampUrl
)
$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try {
  $tools=[Environment]::GetFolderPath('ProgramFilesX86')
  $iscc=Join-Path $tools 'Inno Setup 6\ISCC.exe'
  if(!(Test-Path -LiteralPath $iscc)){ $iscc=(Get-Command ISCC.exe).Source }
  $sdk=Get-ChildItem "$tools\Windows Kits\10\bin\*\x64\signtool.exe" | Sort-Object { [Version]$_.Directory.Parent.Name } -Descending | Select-Object -First 1
  if(!$sdk){throw 'Windows SDK SignTool not found'}
  & .\build.ps1
  if($LASTEXITCODE){throw 'Player build failed'}
  if($LocalTestCertificate){
    $subject='CN=SoundCloud Plus Unofficial Local Build'
    $cert=Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert | Where-Object {
      $_.Subject -eq $subject -and $_.Issuer -eq $subject -and $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date).AddDays(30)
    } | Sort-Object NotAfter -Descending | Select-Object -First 1
    if(!$cert){
      $cert=New-SelfSignedCertificate -Type CodeSigningCert -Subject $subject -FriendlyName 'SoundCloud+ local test signing' -CertStoreLocation Cert:\CurrentUser\My -KeyAlgorithm RSA -KeyLength 3072 -HashAlgorithm SHA256 -KeyExportPolicy NonExportable -NotAfter (Get-Date).AddYears(2)
    }
    $Thumbprint=$cert.Thumbprint
  }
  $sign='$q'+$sdk.FullName+'$q sign /fd SHA256 /s My /sha1 '+$Thumbprint
  if($TimestampUrl){ $sign+=' /tr '+$TimestampUrl+' /td SHA256' }
  & $iscc ('/Sappsign='+$sign+' $f') 'SoundCloudPlus.iss'
  if($LASTEXITCODE){throw 'Setup build failed'}
  foreach($file in 'app\SoundCloud+.exe','dist\SoundCloudPlus-Setup-x64.exe'){
    $result=Get-AuthenticodeSignature -LiteralPath $file
    if($result.SignerCertificate.Thumbprint -ne $Thumbprint){throw "Unexpected signer: $file"}
    if($result.Status -ne 'Valid' -and !($LocalTestCertificate -and $result.Status -in 'UnknownError','NotTrusted' -and $result.StatusMessage -match '0x800B0109|root certificate|корнев')){throw $result.StatusMessage}
    Write-Output "$file Authenticode: $($result.Status) $Thumbprint"
  }
} finally { Pop-Location }
