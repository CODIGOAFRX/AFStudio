using System;
using System.IO;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class AFStudio : Form {
    [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int value,int size);
    protected override void OnHandleCreated(EventArgs args){
        base.OnHandleCreated(args);
        int dark=1, caption=0x000a0a0a;
        DwmSetWindowAttribute(Handle,20,ref dark,sizeof(int));
        DwmSetWindowAttribute(Handle,35,ref caption,sizeof(int));
    }
    readonly WebView2 view = new WebView2();
    bool dirty, recording;
    const string Home = "https://afstudio.local/";
    [STAThread] static void Main(){
        Application.EnableVisualStyles();
        Application.Run(new AFStudio());
    }
    AFStudio(){
        Text = "AF Studio";
        BackColor = Color.FromArgb(10,10,10);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        MinimumSize = new Size(960,660);
        Size = new Size(1440,900);
        StartPosition = FormStartPosition.CenterScreen;
        WindowState = FormWindowState.Maximized;
        view.Dock = DockStyle.Fill;
        view.DefaultBackgroundColor = BackColor;
        Controls.Add(view);
        Shown += LoadStudio;
        FormClosing += (s,e)=>{
            if(recording || dirty){
                var msg = recording ? "Hay una grabación en curso. ¿Cerrar y perder la toma?" : "Hay cambios sin guardar. ¿Cerrar sin guardarlos?";
                e.Cancel = MessageBox.Show(this,msg,"AF Studio", MessageBoxButtons.YesNo, MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes;
            }
        };
    }
    async void LoadStudio(object sender,EventArgs args){
        try {
            var profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"AF Studio","Perfil");
            var env=await CoreWebView2Environment.CreateAsync(null,profile);
            await view.EnsureCoreWebView2Async(env);
            var browser=view.CoreWebView2;
            browser.SetVirtualHostNameToFolderMapping("afstudio.local", Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"studio"),CoreWebView2HostResourceAccessKind.Deny);
            browser.Settings.AreDefaultContextMenusEnabled=false;
            browser.Settings.AreDevToolsEnabled=false;
            browser.Settings.IsStatusBarEnabled=false;
            browser.Settings.IsZoomControlEnabled=false;
            browser.Settings.AreBrowserAcceleratorKeysEnabled=false;
            browser.NavigationStarting+=(s,e)=>{ e.Cancel=!e.Uri.StartsWith(Home,StringComparison.Ordinal); };
            browser.NewWindowRequested+=(s,e)=>{e.Handled=true;};
            browser.PermissionRequested+=(s,e)=>{
                e.SavesInProfile=false;
                e.State=e.Uri.StartsWith(Home,StringComparison.Ordinal) && e.PermissionKind==CoreWebView2PermissionKind.Microphone &&
                    MessageBox.Show(this,"¿Permitir a AF Studio usar el micrófono como entrada de audio?","Entrada de audio",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes
                    ?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;
            };
            browser.WebMessageReceived+=(s,e)=>{
                if(!e.Source.StartsWith(Home,StringComparison.Ordinal))return;
                var m=e.TryGetWebMessageAsString();
                if(m=="dirty")dirty=true;
                if(m=="clean")dirty=false;
                recording=m=="rec" || (recording && m!="idle");
            };
            browser.DownloadStarting+=(s,e)=>{
                var deferral=e.GetDeferral();
                BeginInvoke(new Action(()=>{
                    try {
                        var op=e.DownloadOperation;
                        bool project=e.ResultFilePath.EndsWith(".afstudio",StringComparison.OrdinalIgnoreCase);
                        e.Handled=true;
                        using(var dlg=new SaveFileDialog()){
                            dlg.FileName=Path.GetFileName(e.ResultFilePath);
                            bool midi=e.ResultFilePath.EndsWith(".mid",StringComparison.OrdinalIgnoreCase);
                            dlg.Filter=project ? "Proyecto de AF Studio|*.afstudio" : midi ? "Notas MIDI|*.mid" : "Audio WAV|*.wav";
                            if(dlg.ShowDialog(this)!=DialogResult.OK){e.Cancel=true;browser.PostWebMessageAsString("cancel");return;}
                            e.ResultFilePath=dlg.FileName;
                            op.StateChanged+=(o,a)=>{
                                if(op.State==CoreWebView2DownloadState.Completed) browser.PostWebMessageAsString(project?"saved":midi?"mid":"wav");
                                if(op.State==CoreWebView2DownloadState.Interrupted) browser.PostWebMessageAsString("failed");
                            };
                        }
                    } finally {deferral.Complete();}
                }));
            };
            browser.Navigate(Home+"index.html");
        } catch(Exception ex){
            MessageBox.Show("No se pudo iniciar AF Studio. Comprueba Microsoft Edge WebView2 Runtime.\n"+ex.Message);
            Close();
        }
    }
}

