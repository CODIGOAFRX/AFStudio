$ErrorActionPreference="Stop"
Set-Location $PSScriptRoot
$wv="build/webview"
New-Item -ItemType Directory -Force build | Out-Null
if(!(Test-Path "$wv/lib/net462")){
    Invoke-WebRequest "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3405.78/microsoft.web.webview2.1.0.3405.78.nupkg" -OutFile build/webview.zip
    Expand-Archive -Path build/webview.zip -DestinationPath $wv
}
New-Item -ItemType Directory -Force AFStudio | Out-Null
Copy-Item "$wv/lib/net462/Microsoft.Web.WebView2.Core.dll","$wv/lib/net462/Microsoft.Web.WebView2.WinForms.dll","$wv/runtimes/win-x64/native/WebView2Loader.dll","$wv/NOTICE.txt","$wv/LICENSE.txt" -Destination AFStudio
$rust="$HOME/.cargo/bin/rustc.exe"
& $rust --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C target-feature=+simd128 -C link-arg=-zstack-size=16384 -C strip=symbols -C panic=abort dsp.rs -o studio/dsp.wasm
if($LASTEXITCODE){throw "DSP"}
& $rust --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C target-feature=+simd128 -C link-arg=-zstack-size=16384 -C strip=symbols -C panic=abort plugin.rs -o AFStudio/Amplitud.wasm
if($LASTEXITCODE){throw "Plugin"}
$binary=[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PSScriptRoot/studio/dsp.wasm"))
$worklet=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((Get-Content studio/rack.js -Raw)+"`n"+(Get-Content studio/recorder.js -Raw)))
Set-Content studio/compiled.js "const binary='$binary',workletURL=URL.createObjectURL(new Blob([atob('$worklet')],{type:'text/javascript'}));" -Encoding ascii
Copy-Item studio -Destination AFStudio -Recurse -Force
Copy-Item LICENSE AFStudio/AFStudio-MIT.txt -Force
foreach($doc in 'Guia.txt','Atajos.md','Manual.md','Configuraciones.md'){if(Test-Path $doc){Copy-Item $doc AFStudio -Force}}
Add-Type -AssemblyName System.Drawing
$bmp=[System.Drawing.Bitmap]::new(64,64)
$g=[System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::FromArgb(10,10,10))
$pen=[System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(255,38,147),7)
$pen.StartCap=$pen.EndCap='Round'
$g.SmoothingMode='AntiAlias'
$brush=[System.Drawing.SolidBrush]::new($pen.Color)
$g.TranslateTransform(3,15)
$g.FillPolygon($brush,[Drawing.Point[]]@('0,30','21,2','31,2','29,30','20,30','21,24','14,24','19,17','21,17','22,11','10,30'))
$g.FillPolygon($brush,[Drawing.Point[]]@('32,30','36,2','57,2','56,9','43,9','42,13','54,13','53,20','41,20','40,30'))
$pen.Dispose()
$brush.Dispose()
$icon=[System.Drawing.Icon]::FromHandle($bmp.GetHicon())
$stream=[System.IO.File]::Create("$PSScriptRoot/build/afstudio.ico")
$icon.Save($stream)
$stream.Dispose()
$g.Dispose()
$bmp.Dispose()
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /optimize+ /win32icon:build/afstudio.ico /out:AFStudio/AFStudio.exe /reference:AFStudio/Microsoft.Web.WebView2.Core.dll /reference:AFStudio/Microsoft.Web.WebView2.WinForms.dll AFStudio.cs
if($LASTEXITCODE -ne 0){throw "Error de compilación"}
Compress-Archive -Path AFStudio -DestinationPath AFStudio-Windows-x64.zip -Force


