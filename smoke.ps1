$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
$target=New-Item -ItemType Directory -Force build/smoke
Copy-Item AFStudio/* -Destination $target -Recurse -Force
$code=Get-Content AFStudio.cs -Raw
$code=$code.Substring(0,$code.IndexOf('            browser.DownloadStarting'))+$code.Substring($code.IndexOf('            browser.Navigate'))
$probe=@'
            browser.DownloadStarting+=(s,e)=>{
                e.Handled=true;
                string target=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"prueba-"+Guid.NewGuid().ToString("N")+".wav");
                e.ResultFilePath=target;
                var op=e.DownloadOperation;
                op.StateChanged+=(o,a)=>{
                    if(op.State==CoreWebView2DownloadState.Completed){
                        File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"result.txt")," WAV descargado "+new FileInfo(target).Length);
                        BeginInvoke(new Action(Close));
                    }
                };
            };
            browser.NavigationCompleted+=async(s,e)=>{
                await browser.ExecuteScriptAsync(@"(async()=>{
                 try {
                   await document.fonts.ready;
                   if(!document.fonts.check('12px Inter')||document.querySelectorAll('.step').length!==144)throw Error('Interfaz incompleta');
                   const ac=await audioContextFor({...prefs,frames:512,sample:44100});
                   const quantum=ac.renderQuantumSize||128;
                   if(ac.sampleRate!==44100||!shortcuts.length||typeof notes!=='function')throw Error('Configuración incompleta');
                   await ac.close();
                   const wav=await renderAudio(song);
                   const view=new DataView(await wav.slice(0,44).arrayBuffer());
                   chrome.webview.postMessage('test:OK tracks='+song.tracks.length+' channels='+view.getUint16(22,true)+' frames='+quantum+' atajos='+shortcuts.length+' bytes='+wav.size);
                   download(wav,'wav');
                 }catch(e){chrome.webview.postMessage('test:ERROR '+e)}
                })()");
            };
            browser.WebMessageReceived+=(s,e)=>{
                var m=e.TryGetWebMessageAsString();
                if(m.StartsWith("test:")){
                    File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"result.txt"),m);
                    if(m.Contains("ERROR"))BeginInvoke(new Action(Close));
                }
            };
            browser.Navigate(Home+"index.html");
'@
$code=$code.Replace('browser.Navigate(Home+"index.html");',$probe).Replace('WindowState = FormWindowState.Maximized;','ShowInTaskbar=false;WindowState=FormWindowState.Minimized;Opacity=0;').Replace('var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AF Studio","Perfil");','var profile=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"test_profile");')
Set-Content build\smoke\Probe.cs $code
Set-Content build/smoke/result.txt 'Pendiente'
& "$env:WINDIR/Microsoft.NET/Framework64/v4.0.30319/csc.exe" /nologo /codepage:65001 /target:winexe /platform:x64 /out:build/smoke/Probe.exe /reference:AFStudio/Microsoft.Web.WebView2.Core.dll /reference:AFStudio/Microsoft.Web.WebView2.WinForms.dll build\smoke\Probe.cs
if($LASTEXITCODE){throw 'Error de compilación'}
$process=Start-Process -FilePath "$target/Probe.exe" -WindowStyle Hidden -PassThru
if(!$process.WaitForExit(30000)){ $process.Kill();throw 'Tiempo agotado' }
$result=Get-Content build/smoke/result.txt
if($result -notmatch 'test:OK tracks=5 channels=2 frames=\d+ atajos=345 bytes=3739724 WAV descargado 3739724'){throw $result}
$result

