$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
Add-Type -AssemblyName PresentationCore,WindowsBase
$svg=[xml](Get-Content brand.svg -Raw)
$shape=[Windows.Media.Geometry]::Parse([string]$svg.svg.path.d)
$tile=[Windows.Media.LinearGradientBrush]::new([Windows.Media.Color]::FromRgb(255,136,51),[Windows.Media.Color]::FromRgb(251,77,8),70)
function Render-CloudMark([int]$n) {
 $visual=[Windows.Media.DrawingVisual]::new()
 $dc=$visual.RenderOpen()
 $dc.PushTransform([Windows.Media.ScaleTransform]::new($n/120,$n/120))
 $dc.DrawRoundedRectangle($tile,$null,[Windows.Rect]::new(1,1,118,118),29,29)
 $dc.PushTransform([Windows.Media.TranslateTransform]::new(12,28))
 $dc.DrawGeometry([Windows.Media.Brushes]::White,$null,$shape)
 $dc.Pop();$dc.Pop();$dc.Close()
 $bitmap=[Windows.Media.Imaging.RenderTargetBitmap]::new($n,$n,96,96,[Windows.Media.PixelFormats]::Pbgra32)
 $bitmap.Render($visual)
 $png=[Windows.Media.Imaging.PngBitmapEncoder]::new()
 $png.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
 $buffer=[IO.MemoryStream]::new()
 $png.Save($buffer)
 return ,$buffer.ToArray()
}
[IO.File]::WriteAllBytes((Join-Path $PWD 'icon.png'),(Render-CloudMark 512))
$sizes=@(16,20,24,32,40,48,64,96,128,256)
$data=@{};$pos=6+16*$sizes.Count
$writer=[IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PWD 'sound.ico')))
try{
 foreach($v in 0,1,$sizes.Count){$writer.Write([uint16]$v)}
 foreach($n in $sizes){
   $data[$n]=Render-CloudMark $n
   foreach($v in ($n%256),($n%256),0,0){$writer.Write([byte]$v)}
   $writer.Write([uint16]1);$writer.Write([uint16]32)
   $writer.Write([int]$data[$n].Length);$writer.Write([int]$pos)
   $pos+=$data[$n].Length
 }
 foreach($n in $sizes){$writer.Write([byte[]]$data[$n])}
}finally{$writer.Dispose()}
