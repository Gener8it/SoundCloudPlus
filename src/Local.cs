using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms=System.Windows.Forms;

partial class Player {
 const string LibraryOrigin="https://library.invalid/";
 static readonly string catalogPath=Path.Combine(Path.GetDirectoryName(data),"local-tracks.json");
 static readonly Dictionary<string,string> formats=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase){
  {".mp3","audio/mpeg"},{".wav","audio/wav"},{".m4a","audio/mp4"},{".flac","audio/flac"},
  {".aac","audio/aac"},{".ogg","audio/ogg"},{".opus","audio/ogg"}
 };
 readonly List<LocalItem> library=new List<LocalItem>();
 readonly System.Web.Script.Serialization.JavaScriptSerializer diskJson=new System.Web.Script.Serialization.JavaScriptSerializer{MaxJsonLength=64*1024*1024};
 WebView2 disk;
 bool onDisk,loadingDisk,importing,listReady,diskSource;
 int initialVolume=70;
 string diskPage,cloudScene="0",diskScene="0";
 bool Supported(string path){
   return !String.IsNullOrWhiteSpace(path)&&Regex.IsMatch(path,@"^[A-Za-z]:\\")&&formats.ContainsKey(Path.GetExtension(path));
 }
 void LoadCatalog(){
   if(listReady)return;
   if(File.Exists(catalogPath)){
     var stored=diskJson.Deserialize<List<LocalItem>>(File.ReadAllText(catalogPath));
     library.AddRange(stored.Where(t=>t!=null&&Supported(t.file)&&Guid.TryParseExact(t.id,"N",out var _)));
   }
   listReady=true;
 }
 void CommitCatalog(List<LocalItem> entries){
   var temp=catalogPath+".tmp";
   File.WriteAllText(temp,diskJson.Serialize(entries));
   if(File.Exists(catalogPath))File.Replace(temp,catalogPath,null);else File.Move(temp,catalogPath);
   library.Clear();library.AddRange(entries);listReady=true;
 }
 static IEnumerable<string> AudioFiles(string root){
   var stack=new Stack<string>();stack.Push(root);
   while(stack.Count>0){
     var folder=stack.Pop();
     string[] files;
     try{
       foreach(string child in Directory.GetDirectories(folder)){
         if(!Path.GetFileName(child).StartsWith(".partial-")&&(File.GetAttributes(child)&FileAttributes.ReparsePoint)==0)stack.Push(child);
       }
       files=Directory.GetFiles(folder);
     }catch(UnauthorizedAccessException){continue;}catch(IOException){continue;}
     Array.Sort(files,StringComparer.CurrentCultureIgnoreCase);
     foreach(var file in files)if(formats.ContainsKey(Path.GetExtension(file)))yield return file;
   }
 }
 static IEnumerable<string> ImportPaths(IEnumerable<string> paths){
   foreach(string path in paths.Distinct(StringComparer.OrdinalIgnoreCase)){
     if(string.IsNullOrEmpty(path)||!Regex.IsMatch(path,@"^[A-Za-z]:\\"))continue;
     if(!Directory.Exists(path)){yield return path;continue;}
     foreach(string file in AudioFiles(path))yield return file;
   }
 }
 // Shell metadata is optional. The only persisted file references are in the private catalog.
 Task<List<LocalItem>> Scan(string[] paths){
   var result=new TaskCompletionSource<List<LocalItem>>(TaskCreationOptions.RunContinuationsAsynchronously);
   var known=new HashSet<string>(library.Select(t=>t.file),StringComparer.OrdinalIgnoreCase);
   var worker=new Thread(()=>{
     try{
       object shell=null;
       
       var add=new List<LocalItem>();
       foreach(var file in ImportPaths(paths)){
         if(!Supported(file)||!known.Add(file)||!File.Exists(file))continue;
         try{add.Add(ReadInfo(file,Guid.NewGuid().ToString("N"),Revision(new FileInfo(file)),ref shell));}
         catch(IOException){}catch(UnauthorizedAccessException){}

       }
       result.SetResult(add);
     }catch(Exception ex){result.SetException(ex);}
   }){IsBackground=true};
   worker.SetApartmentState(ApartmentState.STA);worker.Start();return result.Task;
 }
 void DiskSend(object message){
   if(!closing&&disk?.CoreWebView2?.Source==LibraryOrigin)disk.CoreWebView2.PostWebMessageAsJson(diskJson.Serialize(message));
 }
 void SendCatalog(int imported=0){
   DiskSend(new {imported,items=library.Select(t=>new {t.id,downloaded=!string.IsNullOrEmpty(t.source),t.title,t.artist,t.seconds,t.album,t.albumArtist,t.genre,t.composer,t.comment,t.publisher,t.copyright,t.remixer,t.isrc,t.key,t.year,t.track,t.tracks,t.disc,t.discs,t.bpm,t.bitrate,t.hz,t.artwork,t.revision,format=Path.GetExtension(t.file).Substring(1).ToUpperInvariant()}).ToArray()});
 }
 async Task AddMusic(bool folder,string[] paths=null){
   if(importing)return;
   importing=true;
   try{
     if(folder){
       using(var d=new Forms.FolderBrowserDialog{Description=T("Добавить папку"),ShowNewFolderButton=false}){
         if(d.ShowDialog(new FormsOwner(main))!=Forms.DialogResult.OK)return;
         paths=new[]{d.SelectedPath};
       }
     }else if(paths==null){
       var picker=new Microsoft.Win32.OpenFileDialog{Title=T("Добавить файлы"),Multiselect=true,
         Filter=T("Локальные файлы")+"|"+string.Join(";",formats.Keys.Select(x=>"*"+x))};
       if(picker.ShowDialog(main)!=true)return;
       paths=picker.FileNames;
     }
     DiskSend(new {busy=true});
     var additions=await Scan(paths);
     if(closing)return;
     var known=new HashSet<string>(library.Select(t=>t.file),StringComparer.OrdinalIgnoreCase);
     additions.RemoveAll(t=>known.Contains(t.file));
     if(additions.Count==0){DiskSend(new {notice=T("Новых аудиофайлов нет")});return;}
     CommitCatalog(library.Concat(additions).ToList());SendCatalog(additions.Count);
   }finally{importing=false;DiskSend(new {busy=false});}
 }
 class FormsOwner:Forms.IWin32Window{
   public IntPtr Handle{get;}
   public FormsOwner(Window owner){Handle=new System.Windows.Interop.WindowInteropHelper(owner).Handle;}
 }
 // No virtual folder mapping. Only the isolated library view can open an opaque track ID.
 void LocalResource(object sender,CoreWebView2WebResourceRequestedEventArgs e){
   const string deny="Cache-Control: no-store\r\nX-Content-Type-Options: nosniff";
   var url=e.Request.Uri;
   if(url==LibraryOrigin){
     e.Response=env.CreateWebResourceResponse(new MemoryStream(Encoding.UTF8.GetBytes(diskPage)),200,"OK",
       "Content-Type: text/html; charset=utf-8\r\nContent-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; base-uri 'none'; form-action 'none'\r\n"+deny);return;
   }
   if(url.StartsWith(LibraryOrigin+"thumb/")||url.StartsWith(LibraryOrigin+"cover/")){ServeCover(e,url);return;}
   FileStream file=null;
   try{
     if(url.StartsWith(LibraryOrigin+"audio/",StringComparison.Ordinal)){
       var item=library.Find(t=>url==LibraryOrigin+"audio/"+t.id);
       if(item!=null&&File.Exists(item.file)){
         file=new FileStream(item.file,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
         long size=file.Length,offset=0;
         string range=e.Request.Headers.Contains("Range")?e.Request.Headers.GetHeader("Range"):"";
         var match=Regex.Match(range,@"^bytes=(\d+)-");
         bool partial=match.Success&&long.TryParse(match.Groups[1].Value,out offset);
         if(size>0&&offset>=0&&offset<size){
           file.Position=offset;
           string headers="Content-Type: "+formats[Path.GetExtension(item.file)]+"\r\nAccept-Ranges: bytes\r\nContent-Length: "+(size-offset)+"\r\n";
           if(partial)headers+="Content-Range: bytes "+offset+"-"+(size-1)+"/"+size+"\r\n";
           e.Response=env.CreateWebResourceResponse(file,partial?206:200,partial?"Partial Content":"OK",headers+deny);
           file=null;return;
         }
       }
     }
   }catch(IOException){}catch(UnauthorizedAccessException){}finally{file?.Dispose();}
   e.Response=env.CreateWebResourceResponse(null,404,"Unavailable",deny);
 }
 string LibraryHtml(){
   string engine=TextFile("spatial-engine.js").Replace("https://soundcloud.com",LibraryOrigin.TrimEnd('/'))
     .Replace("/*SCENE_DSP*/",TextFile("spatial-dsp.js")).Replace("/*OMNITONE*/",TextFile("omnitone.min.js")).Replace("/*REMIX_ENGINE*/",TextFile("remix-engine.js"));
   string ui=TextFile("local.js").Replace("/*ICONS*/",TextFile("icons.js")).Replace("/*MARQUEE*/",TextFile("marquee.js"))
     .Replace("/*SPATIAL*/",TextFile("spatial-ui.js")).Replace("/*REMIX-UI*/",TextFile("remix-ui.js"));
   return "<!doctype html><html class='scdesk' lang='"+Language.Code+"'><meta charset='utf-8'><title>SoundCloud+</title><style>"+
     TextFile("native.css")+TextFile("style.css")+TextFile("spatial.css")+TextFile("remix.css")+TextFile("local.css")+
     "</style><body><div class='shell'>"+TextFile("frame.html").Replace("/*BRAND*/",TextFile("brand.svg"))+
     "</div><script>"+engine+"\n"+ui+"</script></body></html>";
 }
 async void DiskMessage(object sender,CoreWebView2WebMessageReceivedEventArgs e){
   if(closing||e.Source!=LibraryOrigin||sender!=disk?.CoreWebView2)return;
   try{
     string msg=e.TryGetWebMessageAsString();
     if(msg=="ready"){LoadCatalog();SendCatalog();RefreshTags();DiskSend(new {light,initialVolume,layout=LayoutFor(true),showDownloads});showDownloads=false;}
     if(msg.StartsWith("scene:"))diskScene=msg.Substring(6);
     if(msg=="started"&&onDisk&&!diskSource)SelectSource(true);
     if(msg=="expand"&&diskSource&&!onDisk)EnterDisk();
     if(msg=="mini")Compact();
     if(diskSource){
       if(msg=="playback-clock")RequestClockSync();
       if(msg.StartsWith("scene:"))SceneStatus(diskScene);
       if(msg=="sync")await Sync();
     }
     if(!onDisk)return;
     if(msg=="drop"){
       // Only the isolated library can submit native File objects. Never accept paths in JSON.
       var paths=e.AdditionalObjects?.OfType<CoreWebView2File>().Select(file=>file.Path).ToArray();
       if(paths!=null&&paths.Length>0)await AddMusic(false,paths);
       else DiskSend(new {notice=T("Новых аудиофайлов нет")});
       return;
     }
     if(msg=="download-folder"){
       Directory.CreateDirectory(DownloadFolder());
       System.Diagnostics.Process.Start("explorer.exe","\""+DownloadFolder()+"\"");
     }
     if(!diskSource&&msg=="cloud-toggle")Command("play");
     if(msg=="refresh")RefreshTags();
     if(msg=="back")LeaveDisk();
     if(msg=="files"||msg=="folder"){
       // Leave the WebView message callback before opening a modal Windows picker.
       await Task.Yield();
       if(!closing&&onDisk)await AddMusic(msg=="folder");
     }
     if(msg.StartsWith("forget:")&&!importing){
       var removed=library.Find(t=>t.id==msg.Substring(7));
       if(removed==null)return;
       CommitCatalog(library.Where(t=>t!=removed).ToList());SendCatalog();
       if(downloadCancel==null&&removed.source!=null&&removed.source==downloadSlug){
         DownloadStatus("idle");downloadSlug=null;
       }
     }
   }catch(Exception){DiskSend(new {notice=T("Не удалось обновить медиатеку")});}
 }
 // The page and the transport can belong to different sources. Each view
 // renders its own controls and never receives the other view's private data.
 string LayoutFor(bool local)=>onDisk==diskSource?(onDisk==local?"full":"hidden"):(onDisk==local?"page":"strip");
 void LayoutPlayers(){
   if(closing)return;
   void Place(WebView2 view,bool local){
     if(view==null)return;
     string part=LayoutFor(local);
     bool strip=part=="strip";
     Grid.SetRow(view,strip?1:0);
     view.Height=strip?Math.Round(80*view.ZoomFactor):double.NaN;
     if(part=="hidden")view.Visibility=Visibility.Hidden;
     else if(view.Visibility!=Visibility.Visible)ShowSurface(view);
     if(local)DiskSend(new {layout=part,light});
     else if(core!=null&&IsSite(core.Source))_ = web.ExecuteScriptAsync("document.documentElement.dataset.deck='"+part+"'");
   }
   Place(web,false);Place(disk,true);
   (onDisk?disk:web)?.Focus();
 }
 void SelectSource(bool local){
   if(diskSource==local)return;
   diskSource=local;
   if(!local)CancelCoverUpload();
   if(local){
     if(core!=null){
       core.IsMuted=true;
       if(IsSite(core.Source))_ = web.ExecuteScriptAsync("document.querySelector('.playControls__play.playing')?.click()");
     }
     disk.CoreWebView2.IsMuted=false;
   }else{
     if(disk?.CoreWebView2!=null){disk.CoreWebView2.IsMuted=true;DiskSend(new {active=false});}
     if(core!=null)core.IsMuted=false;
   }
   SceneStatus(local?diskScene:cloudScene);
   LayoutPlayers();_ = Sync();
 }
 // A WebView created while hidden may retain zero controller bounds even
 // after WPF has arranged its host. Reflow it after the first visible frame.
 async void ShowSurface(WebView2 view){
   view.Visibility=Visibility.Visible;
   view.Focus();
   view.Margin=new Thickness(0,0,1,1);
   view.UpdateLayout();
   await Task.Delay(120);
   if(!closing&&(view==web||view==disk))view.Margin=new Thickness(0);
 }
 bool showDownloads;
 void EnterDisk()=>EnterDisk(false);
 async void EnterDisk(bool downloads){
   if(downloads&&onDisk){DiskSend(new {showDownloads=true});return;}
   if(onDisk||loadingDisk||closing||env==null)return;
   loadingDisk=true;
   try{
     if(disk==null){
       showDownloads=downloads;
       LoadCatalog();
       initialVolume=Math.Max(0,Math.Min(70,status.volume));
       diskPage=LibraryHtml();
       disk=new WebView2{DefaultBackgroundColor=System.Drawing.Color.FromArgb(16,16,18),Visibility=Visibility.Hidden};
       Find<Grid>(main,"Body").Children.Insert(0,disk);
       await disk.EnsureCoreWebView2Async(env);
       if(closing)return;
       var b=disk.CoreWebView2;b.Settings.AreHostObjectsAllowed=false;b.Settings.AreDefaultContextMenusEnabled=false;b.Settings.IsStatusBarEnabled=false;
       b.NavigationStarting+=(s,e)=>e.Cancel=e.Uri!=LibraryOrigin;
       b.NewWindowRequested+=(s,e)=>e.Handled=true;
       b.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
       b.WebResourceRequested+=LocalResource;b.WebMessageReceived+=DiskMessage;
       b.NavigationCompleted+=(s,e)=>{if(!closing&&onDisk&&disk?.CoreWebView2==s){ShowSurface(disk);LayoutPlayers();}};
       b.Navigate(LibraryOrigin);
     }else{RefreshTags();if(downloads)DiskSend(new {showDownloads=true});}
     if(!diskSource)await Sync();
     if(closing)return;
     onDisk=true;
     Find<StackPanel>(main,"Status").Visibility=Visibility.Collapsed;
     disk.ZoomFactor=web.ZoomFactor;
     if(!diskSource&&!status.playing&&core?.IsDocumentPlayingAudio!=true)SelectSource(true);
     else{disk.CoreWebView2.IsMuted=!diskSource;LayoutPlayers();}
     Find<Button>(main,"Back").IsEnabled=true;
     Find<Button>(main,"Forward").IsEnabled=Find<Button>(main,"Link").IsEnabled=false;
     DiskSend(new {light,active=true});
   }catch(Exception){
     onDisk=false;DisposeDisk();if(core!=null){core.IsMuted=false;LayoutPlayers();}
     MessageBox.Show(main,T("Не удалось обновить медиатеку"),"SoundCloud+");
   }finally{loadingDisk=false;}
 }
 void DisposeDisk(){
   if(disk==null)return;
   if(!closing&&diskSource){onDisk=false;SelectSource(false);}
   Find<Grid>(main,"Body").Children.Remove(disk);disk.Dispose();disk=null;diskPage=null;
 }
 void LeaveDisk(){
   if(!onDisk||closing)return;
   onDisk=false;
   if(diskSource&&!status.playing&&disk.CoreWebView2.IsDocumentPlayingAudio!=true)SelectSource(false);
   else LayoutPlayers();
   Find<Button>(main,"Back").IsEnabled=core?.CanGoBack==true;
   Find<Button>(main,"Forward").IsEnabled=core?.CanGoForward==true;
   Find<Button>(main,"Link").IsEnabled=true;
   if(core==null)return;
   core.IsMuted=false;
   if(!IsSite(core.Source)||Find<Button>(main,"Retry").Visibility==Visibility.Visible){
     Find<StackPanel>(main,"Status").Visibility=Visibility.Visible;core.Navigate(Home);
   }else{_ = Sync();}
 }
}


