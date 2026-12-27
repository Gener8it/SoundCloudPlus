using System;
using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Threading.Tasks;
using System.Windows.Media;
using System.Collections.Generic;
partial class Player {
 bool light;
 string shell;
 int lastZoom;
 void Zoom(int delta){
   if(core==null||closing)return;
   double limit=Math.Min(1.75,Math.Min(web.ActualWidth/455,web.ActualHeight/280));
   var zoom=delta==0?1:Math.Round(web.ZoomFactor*10+delta)/10;
   web.ZoomFactor=Math.Max(.65,Math.Min(limit,zoom));
   ReportZoom();
 }
 async void ReportZoom(){
   if(core==null||closing||onDisk||web.ActualWidth<=0||web.ActualHeight<=0)return;
   double limit=Math.Max(.65,Math.Min(1.75,Math.Min(web.ActualWidth/455,web.ActualHeight/280)));
   if(web.ZoomFactor>limit+.001)web.ZoomFactor=limit;
   if(web.ZoomFactor<.649)web.ZoomFactor=.65;
   var percent=(int)Math.Round(web.ZoomFactor*100);
   if(lastZoom==percent)return;
   try{
     if(new Uri(core.Source).Host!="soundcloud.com")return;
     lastZoom=percent;
     await web.ExecuteScriptAsync("window.dispatchEvent(new CustomEvent('desk-scale',{detail:"+percent+"}))");
   }catch{lastZoom=0;}
 }
 static string TextFile(string id){using(var reader=new StreamReader(Read(id)))return Language.Expand(reader.ReadToEnd());}
 static string TrackScript(string id)=>TextFile(id).Replace("/*TRACK_TAGS*/",TextFile("track-tags.js"));
 void Colors(){
   main.Background=Find<Grid>(main,"Bar").Background=new SolidColorBrush(light?Color.FromRgb(250,249,247):Color.FromRgb(16,16,18));
   foreach(string key in new[]{"Compact","Tray","Min","Max","Exit","Pin","Back","Forward","Home","Link","Refresh"}){
     var btn=Find<Button>(main,key);
     btn.Foreground=key=="Pin"&&main.Topmost?Brushes.Coral:light?Brushes.Black:Brushes.White;
   }
 }
 void BuildShell(){
   var path=Path.Combine(Path.GetDirectoryName(data),"desktop.json");
   string prefs="{}";
   try{
     if(File.Exists(path))prefs=json.Serialize(json.DeserializeObject(File.ReadAllText(path)));
   }catch{}
   shell=TextFile("desktop.js").Replace("/*PAGECSS*/",json.Serialize(TextFile("native.css")+TextFile("search.css")+TextFile("feed.css")))
    .Replace("/*CSS*/",json.Serialize(TextFile("style.css")+TextFile("lyrics.css")+TextFile("spatial.css")+TextFile("remix.css")))
    .Replace("/*HTML*/",json.Serialize(TextFile("frame.html").Replace("/*BRAND*/",TextFile("brand.svg"))))
    .Replace("/*LANG*/",json.Serialize(Language.Code))
    .Replace("/*ICONS*/",TextFile("icons.js")).Replace("/*RECORD*/",TextFile("record.js"))
    .Replace("/*MARQUEE*/",TextFile("marquee.js"))
    .Replace("/*PLAYER*/",TextFile("player.js")).Replace("/*CONTROL*/",TextFile("control.js"))
    .Replace("/*SEARCH*/",TextFile("search.js")).Replace("/*WORDS*/",TextFile("lyrics.js"))
    .Replace("/*SPATIAL*/",TextFile("spatial-ui.js"))
    .Replace("/*REMIX-UI*/",TextFile("remix-ui.js"))
    .Replace("/*PAGES*/",TrackScript("pages.js").Replace("/*DETAILCSS*/",json.Serialize(TextFile("pages.css")))).Replace("/*PREFS*/",prefs);
 }
 void SetupDesktop(){
   BuildShell();
   web.ZoomFactorChanged+=(s,e)=>{
     ReportZoom();
     if(!closing&&diskSource&&!onDisk&&disk!=null){disk.ZoomFactor=web.ZoomFactor;LayoutPlayers();}
   };
   web.SizeChanged+=(s,e)=>{if(main.WindowState!=WindowState.Minimized&&web.ActualWidth>300&&web.ActualHeight>200)ReportZoom();};
   // Start as soon as the DOM is available. NavigationCompleted also retries
   // for late redirects and an interrupted first injection.
   core.DOMContentLoaded+=async (sender,args)=>{
     try{
       if(!closing&&Uri.TryCreate(core.Source,UriKind.Absolute,out var page)&&page.Host=="soundcloud.com")
         await web.ExecuteScriptAsync(shell);
     }catch(InvalidOperationException){}
      catch(System.Runtime.InteropServices.COMException){}
   };
   core.WebMessageReceived+=(s,e)=>{
     if(closing||!Uri.TryCreate(e.Source,UriKind.Absolute,out var u)||u.Scheme!="https"||u.Host!="soundcloud.com")return;
     var cmd=e.WebMessageAsJson;if(cmd.StartsWith("\"lyrics:",StringComparison.Ordinal)){LyricsMessage(cmd);return;}
     if(cmd.StartsWith("\"scene:",StringComparison.Ordinal)&&cmd.Length<30){
       cloudScene=e.TryGetWebMessageAsString().Substring("scene:".Length);
       if(!diskSource)SceneStatus(cloudScene);return;
     }
     if(cmd.StartsWith("\"language:",StringComparison.Ordinal)&&cmd.Length<20){
       SelectLanguage(e.TryGetWebMessageAsString().Substring("language:".Length));return;
     }
     if(cmd=="\"mini\"")Compact();
     if(cmd=="\"cloud-started\""&&diskSource&&!onDisk)SelectSource(false);
     if(cmd=="\"local-toggle\""&&diskSource&&!onDisk)Command("play");
     if(cmd=="\"cloud-expand\""&&onDisk&&!diskSource)LeaveDisk();
     if(cmd=="\"library\"")EnterDisk();
     if(cmd=="\"open-downloads\"")EnterDisk(true);
     if(cmd.StartsWith("\"check-offer:",StringComparison.Ordinal)&&cmd.Length<65536){
       CheckArtistOffer(e.TryGetWebMessageAsString().Substring("check-offer:".Length));return;
     }
     if(cmd.StartsWith("\"download:",StringComparison.Ordinal)&&cmd.Length<400)
       StartDownload(e.TryGetWebMessageAsString().Substring("download:".Length));
     if(cmd.StartsWith("\"download-options:",StringComparison.Ordinal)&&cmd.Length<131072){
       var request=e.TryGetWebMessageAsString().Substring("download-options:".Length).Split(new[]{'\n'},2);
       if(request.Length==2)StartDownload(request[0],request[1]);
     }
     if(cmd=="\"cancel-download\"")CancelDownload();
     if(cmd=="\"discord\"")SwitchDiscord();
     if(cmd=="\"update-status\"")UpdateStatus();
     if(cmd=="\"check-update\"")_ = CheckUpdates(true);
     if(cmd=="\"playback-clock\"")RequestClockSync();
     if(cmd=="\"zoom-in\"")Zoom(1);
     if(cmd=="\"zoom-out\"")Zoom(-1);
     if(cmd=="\"zoom-reset\"")Zoom(0);
     if(cmd=="\"light\""||cmd=="\"dark\""){light=cmd=="\"light\"";Colors();}
   };
 }
 async Task<bool> ApplyShell(){
   try{
     if(core!=null&&new Uri(core.Source).Host=="soundcloud.com"){
       var result=await web.ExecuteScriptAsync(shell);
       if(result!="true"){
         if(!closing)Failure(T("Не удалось загрузить интерфейс. Повторите попытку."));
         return false;
       }
     }
     return true;
   }catch{if(!closing)Failure(T("Не удалось открыть интерфейс. Повторите попытку."));return false;}
 }
 void OpenExternal(Uri u){
   var view=new Microsoft.Web.WebView2.Wpf.WebView2();
   var win=new Window{Owner=main,Title=u.GetLeftPart(UriPartial.Authority),Icon=logo,Width=Math.Min(1020,main.ActualWidth),Height=Math.Min(820,main.ActualHeight),WindowStartupLocation=WindowStartupLocation.CenterOwner,Content=view};
   win.Closed+=(s,e)=>view.Dispose();
   win.Loaded+=async(s,e)=>{
     try{
       await view.EnsureCoreWebView2Async(env);
       var b=view.CoreWebView2;b.Settings.AreHostObjectsAllowed=false;b.Settings.IsWebMessageEnabled=false;
       b.NavigationStarting+=(o,a)=>{if(!Uri.TryCreate(a.Uri,UriKind.Absolute,out var uri)||uri.Scheme!="https"){a.Cancel=true;return;}win.Title=uri.GetLeftPart(UriPartial.Authority);};
       b.NewWindowRequested+=Popup;b.Navigate(u.AbsoluteUri);
     }catch{win.Close();}
   };
   win.Show();
 }
}




