using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;

partial class Player {
  static bool ConverterSite(string address){
    return Uri.TryCreate(address,UriKind.Absolute,out var uri)&&uri.Scheme=="https"&&uri.IsDefaultPort&&
      uri.UserInfo==""&&(uri.Host=="musicverter.com"||uri.Host.EndsWith(".musicverter.com",StringComparison.OrdinalIgnoreCase));
  }
  static bool ConverterMp3(CoreWebView2DownloadStartingEventArgs e){
    var op=e.DownloadOperation;
    var url=op.Uri??"";
    if(!ConverterSite(url.StartsWith("blob:",StringComparison.Ordinal)?url.Substring(5):url))return false;
    string type=(op.MimeType??"").Split(';')[0].Trim().ToLowerInvariant();
    if(type=="audio/mpeg"||type=="audio/mp3"||type=="audio/x-mp3")return true;
    return (type=="application/octet-stream"||type==""||type=="binary/octet-stream"||type=="application/force-download"||type=="application/download")&&
      string.Equals(Path.GetExtension(e.ResultFilePath),".mp3",StringComparison.OrdinalIgnoreCase);
  }

  // The user operates the normal MusicVerter form. No site scripting, shared
  // SoundCloud profile, credentials or WebView message bridge in this window.
  async Task<string> ChooseDownload(Track track,string temp,CancellationToken cancel){
    cancel.ThrowIfCancellationRequested();
    var picker=Load("DownloadPicker.xaml");
    picker.Owner=main;picker.Icon=logo;picker.Title=T("Скачать MP3")+" · SoundCloud+";
    picker.SourceInitialized+=(s,e)=>{
      var handle=new WindowInteropHelper(picker).Handle;
      int dark=1;DwmSetWindowAttribute(handle,20,ref dark,sizeof(int));
    };
    Find<TextBlock>(picker,"TrackName").Text=track.title;
    Find<TextBlock>(picker,"ArtistName").Text=track.artist;
    var choose=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
    var started=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
    Find<Button>(picker,"Convert").Click+=(s,e)=>choose.TrySetResult(true);
    Find<Button>(picker,"Official").Click+=(s,e)=>choose.TrySetResult(false);
    bool closed=false;
    picker.Closed+=(s,e)=>{closed=true;choose.TrySetCanceled();started.TrySetCanceled();};
    picker.PreviewKeyDown+=(s,e)=>{if(e.Key==System.Windows.Input.Key.Escape)picker.Close();};
    WebView2 browser=null;
    using(cancel.Register(()=>{choose.TrySetCanceled();started.TrySetCanceled();}))
    try{
      picker.Show();
      if(!await choose.Task)return null;
      cancel.ThrowIfCancellationRequested();
      if(closed)throw new OperationCanceledException();
      var screen=System.Windows.Forms.Screen.FromHandle(new WindowInteropHelper(picker).Handle).WorkingArea;
      var pixels=PresentationSource.FromVisual(picker).CompositionTarget.TransformFromDevice;
      var area=Rect.Transform(new Rect(screen.Left,screen.Top,screen.Width,screen.Height),pixels);
      picker.SizeToContent=SizeToContent.Manual;picker.ResizeMode=ResizeMode.CanResize;
      picker.MinWidth=460;picker.MinHeight=360;
      picker.Width=Math.Min(980,area.Width-32);picker.Height=Math.Min(800,area.Height-32);
      var bounds=main.WindowState==WindowState.Maximized?area:new Rect(main.Left,main.Top,main.ActualWidth,main.ActualHeight);
      picker.Left=Math.Max(area.Left,Math.Min(area.Right-picker.Width,bounds.Left+(bounds.Width-picker.Width)/2));
      picker.Top=Math.Max(area.Top,Math.Min(area.Bottom-picker.Height,bounds.Top+(bounds.Height-picker.Height)/2));
      picker.Title="MusicVerter · SoundCloud+";
      Find<StackPanel>(picker,"Choices").Visibility=Visibility.Collapsed;
      Find<DockPanel>(picker,"Guide").Visibility=Visibility.Visible;
      var hint=Find<TextBlock>(picker,"Hint");
      var help=hint.Text;
      var copy=Find<Button>(picker,"CopyLink");
      void Copy(){
        try{
          Clipboard.SetText("https://soundcloud.com"+track.path);
          hint.Text=help;
        }catch(System.Runtime.InteropServices.ExternalException){hint.Text="https://soundcloud.com"+track.path;}
      }
      copy.Click+=(s,e)=>Copy();Copy();
      var bar=Find<ProgressBar>(picker,"Progress");
      bar.Visibility=Visibility.Visible;bar.IsIndeterminate=true;
      DownloadStatus("saving");
      browser=new WebView2{DefaultBackgroundColor=System.Drawing.Color.FromArgb(24,24,26)};
      Find<Grid>(picker,"Browser").Children.Add(browser);
      var isolated=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Path.GetDirectoryName(data),"MusicVerter"));
      if(closed||cancel.IsCancellationRequested)throw new OperationCanceledException();
      await browser.EnsureCoreWebView2Async(isolated);
      if(closed||cancel.IsCancellationRequested)throw new OperationCanceledException();
      var view=browser.CoreWebView2;
      view.Settings.AreHostObjectsAllowed=false;view.Settings.IsWebMessageEnabled=false;
      view.Settings.IsPasswordAutosaveEnabled=false;view.Settings.IsGeneralAutofillEnabled=false;
      view.IsMuted=true;
      view.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
      view.NewWindowRequested+=(s,e)=>{
        e.Handled=true;
        if(e.IsUserInitiated&&ConverterSite(e.Uri))view.Navigate(e.Uri);
      };
      view.NavigationStarting+=(s,e)=>{
        if(!ConverterSite(e.Uri)&&!e.Uri.StartsWith("blob:https://www.musicverter.com/",StringComparison.Ordinal))e.Cancel=true;
      };
      view.NavigationCompleted+=(s,e)=>{
        if(transfer!=null)return;
        bar.Visibility=Visibility.Collapsed;
        if(!e.IsSuccess&&e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)hint.Text=T("Проверьте подключение к интернету и повторите попытку.");
      };
      view.ProcessFailed+=(s,e)=>started.TrySetException(new IOException());
      var source=Path.Combine(temp,"source.mp3");
      view.DownloadStarting+=(s,e)=>{
        e.Handled=true;
        if(closed||cancel.IsCancellationRequested||transfer!=null||started.Task.IsCompleted){e.Cancel=true;return;}
        if(!ConverterSite(view.Source)||!ConverterMp3(e)){
          e.Cancel=true;
          hint.Text=T("Выберите скачивание одного трека в формате MP3.");return;
        }
        try{
          Directory.CreateDirectory(temp);
          e.ResultFilePath=source;
          transfer=e.DownloadOperation;
          started.TrySetResult(true);
        }catch(Exception ex){e.Cancel=true;started.TrySetException(ex);}
      };
      view.Navigate("https://www.musicverter.com/");
      await started.Task;
      bar.Visibility=Visibility.Visible;
      copy.Visibility=Visibility.Collapsed;
      hint.Text=T("Сохранение MP3 и тегов…");
      using(var linked=CancellationTokenSource.CreateLinkedTokenSource(cancel)){
        EventHandler stop=(s,e)=>linked.Cancel();
        if(closed)throw new OperationCanceledException();
        picker.Closed+=stop;
        try{await WaitForFile(source,linked.Token,p=>{bar.IsIndeterminate=p<0;bar.Value=Math.Max(0,p);});}
        finally{picker.Closed-=stop;}
      }
      return source;
    }finally{
      ReleaseTransfer();
      if(!closed)picker.Close();
      browser?.Dispose();
    }
  }
}
