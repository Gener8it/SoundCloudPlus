param([Parameter(Mandatory)][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$Thumbprint)
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$dist=Join-Path $PSScriptRoot 'dist'
$installer=Join-Path $dist 'SoundCloudPlus-Setup-x64.exe'
$zip=Join-Path $dist 'SoundCloudPlus-Windows-x64.zip'
$version=[Reflection.AssemblyName]::GetAssemblyName((Resolve-Path 'app\SoundCloud+.exe').Path).Version
$tag="v$($version.Major).$($version.Minor)-build.$($version.Build)"
$cert=Get-Item "Cert:\CurrentUser\My\$Thumbprint"
if(!$cert.HasPrivateKey -or $cert.GetCertHashString('SHA256') -ne '6384F3D5F79F447FD6175667A52926F33754FC88287751FBF76E4D16E3920C98'){ throw 'Missing release key' }
foreach($target in $installer,'app\SoundCloud+.exe'){
  if((Get-AuthenticodeSignature -LiteralPath $target).SignerCertificate.Thumbprint -ne $cert.Thumbprint){throw 'Wrong signer'}
}
$parts=Get-ChildItem app -File|Where-Object {$_.Name -match '^(LICENSE.*\.txt|LICENSE-TagLibSharp-source.zip|NOTICE.txt|SoundCloud\+\.exe|DiscordRPC\.dll|Microsoft\.Web\.WebView2\.(Core|Wpf)\.dll|NAudio\.(Core|Wasapi)\.dll|Newtonsoft\.Json\.dll|TagLibSharp\.dll|WebView2Loader\.dll)$'}
if($parts.Count -ne 17){throw 'Unexpected portable file count'}
Compress-Archive -LiteralPath ($parts.FullName+@((Resolve-Path 'Guide.txt').Path,(Resolve-Path '..\LICENSE').Path)) -DestinationPath $zip -Force
$hash=(Get-FileHash $installer).Hash
$bytes=[Text.Encoding]::ASCII.GetBytes(('SoundCloudPlus-Setup-x64.exe',$tag,$hash -join [char]10))
$content=[Security.Cryptography.Pkcs.ContentInfo]::new($bytes)
$cms=[Security.Cryptography.Pkcs.SignedCms]::new($content,$true)
$signer=[Security.Cryptography.Pkcs.CmsSigner]::new($cert)
$signer.IncludeOption=[Security.Cryptography.X509Certificates.X509IncludeOption]::EndCertOnly
$signer.DigestAlgorithm=[Security.Cryptography.Oid]::new('2.16.840.1.101.3.4.2.1')
$cms.ComputeSignature($signer)
$cms.CheckSignature($true)
[IO.File]::WriteAllBytes("$installer.p7s",$cms.Encode())
Get-FileHash -LiteralPath $installer,"$installer.p7s",$zip | ForEach-Object {$_.Hash.ToLowerInvariant()+'  '+[IO.Path]::GetFileName($_.Path)} | Set-Content (Join-Path $dist 'SHA256SUMS.txt') -Encoding ascii
Get-Content (Join-Path $dist 'SHA256SUMS.txt')

