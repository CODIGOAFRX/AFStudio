# Crear el MSI desde la distribución que genera build.ps1.
$ErrorActionPreference='Stop'
Set-Location $PSScriptRoot
if(!(Test-Path AFStudio/AFStudio.exe)){throw 'Ejecuta build.ps1 antes de crear el instalador.'}
$tool = 'build/wix/tools'
if(!(Test-Path "$tool/candle.exe")){
    Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/wix/3.14.1/wix.3.14.1.nupkg' -OutFile build/wix.zip
    if((Get-FileHash build/wix.zip).Hash -ne '15D50463C73DCE31FBEA5440AC33AF47E92D54D4188166D207E9E39577B8FE0F'){throw 'Paquete WiX inesperado'}
    Expand-Archive -Path build/wix.zip -DestinationPath build/wix -Force
}
$version='0.1.0'
$files=@('AFStudio.exe','Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll','Amplitud.wasm','Atajos.md','Manual.md','Configuraciones.md','Guia.txt','NOTICE.txt','LICENSE.txt','AFStudio-MIT.txt')
$assets=Get-ChildItem AFStudio/studio -File | Sort-Object Name | ForEach-Object { 'studio\'+$_.Name }
$components=foreach($name in $files+$assets){
    $hash=[Security.Cryptography.SHA256]::HashData([Text.Encoding]::UTF8.GetBytes("AFStudio/Windows64/$name"))
    $guid=[guid]::new([byte[]]$hash[0..15])
    $id='file_'+($name -replace '[^A-Za-z0-9]','_')
    $dir=if($name.StartsWith('studio\')){'Resources'}else{'AppDir'}
    $lang=if($name.EndsWith('.ttf')){'DefaultLanguage="0"'}else{''}
    $path=[Security.SecurityElement]::Escape("AFStudio\$name")
    @"
    <Component Id="C_$id" Directory="$dir" Guid="$guid" Win64="yes">
      <File Id="$id" Source="$path" $lang />
      <RegistryValue Root="HKCU" Key="Software\Pedro Gomez\AF Studio\Files" Name="$id" Type="string" Value="[#$id]" KeyPath="yes"/>
    </Component>
"@
}
$license=(Get-Content LICENSE -Encoding utf8) -join '\line '
$license=$license.Replace('é','\u233?').Replace('ú','\u250?').Replace('ó','\u243?')
Set-Content build/license.rtf ('{\rtf1\ansi\deff0{\fonttbl{\f0 Segoe UI;}}\f0\fs19 '+$license+'}') -Encoding ascii
@"
<?xml version="1.0" encoding="utf-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi">
  <Product Id="*" Name="AF Studio" Language="3082" Version="$version" Manufacturer="Pedro Gómez" UpgradeCode="D980356E-1550-45FF-B91C-C0743B519C92">
    <Package InstallerVersion="500" Compressed="yes" InstallScope="perUser" InstallPrivileges="limited" Platform="x64" />
    <MajorUpgrade DowngradeErrorMessage="Ya hay una versión más reciente de AF Studio." />
    <MediaTemplate EmbedCab="yes"/>
    <Icon Id="AFStudio.ico" SourceFile="build/afstudio.ico"/>
    <Property Id="ARPPRODUCTICON" Value="AFStudio.ico"/>
    <Property Id="ARPURLINFOABOUT" Value="https://www.pedrogomez.dev/proyecto/af-studio/"/>
    <Directory Id="TARGETDIR" Name="SourceDir">
      <Directory Id="LocalAppDataFolder">
          <Directory Id="AppDir" Name="AF Studio Desktop"><Directory Id="Resources" Name="studio"/></Directory>
      </Directory>
      <Directory Id="ProgramMenuFolder"/>
    </Directory>
    <Feature Id="Complete" Title="AF Studio" Level="1"><ComponentGroupRef Id="Application"/></Feature>
    <UIRef Id="WixUI_Minimal"/>
    <WixVariable Id="WixUILicenseRtf" Value="build/license.rtf"/>
  </Product>
  <Fragment>
   <ComponentGroup Id="Application">
    $($components -join [Environment]::NewLine)
    <Component Id="Menu" Directory="ProgramMenuFolder" Guid="31EC47D2-D85F-4148-9034-B9A362A419C6" Win64="yes">
      <Shortcut Id="LaunchAF" Name="AF Studio" Target="[AppDir]AFStudio.exe" WorkingDirectory="AppDir" Icon="AFStudio.ico"/>
      <RegistryValue Root="HKCU" Key="Software\Pedro Gomez\AF Studio" Name="Version" Value="$version" Type="string" KeyPath="yes"/>
      <RemoveFolder Id="RemoveAssets" Directory="Resources" On="uninstall"/>
      <RemoveFolder Id="RemoveApp" Directory="AppDir" On="uninstall"/>
    </Component>
   </ComponentGroup>
  </Fragment>
</Wix>
"@ | Set-Content build/afstudio.wxs -Encoding utf8
& "$tool/candle.exe" -nologo -arch x64 -out build/afstudio.wixobj build/afstudio.wxs
if($LASTEXITCODE){throw 'Error de compilación WiX'}
& "$tool/light.exe" -nologo -sice:ICE91 -ext WixUIExtension -cultures:es-es -out "build/AFStudio-$version-x64.msi" build/afstudio.wixobj
if($LASTEXITCODE){throw 'Error de empaquetado MSI'}
