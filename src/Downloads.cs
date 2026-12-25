using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;

partial class Player {
  CancellationTokenSource downloadCancel;
  string downloadSlug;
  CoreWebView2DownloadOperation transfer;
  sealed class OfferProbe {
    public int id {get;set;}
    public string offerTitle {get;set;}
    public string offerUrl {get;set;}
    public string comment {get;set;}
  }
  void CheckArtistOffer(string payload){
    try{
      var p=json.Deserialize<OfferProbe>(payload);
      if(p==null||p.id<1||p.comment?.Length>4096||p.offerTitle?.Length>100||p.offerUrl?.Length>2048)return;
      var offer=new DownloadInfo{offerTitle=p.offerTitle,offerUrl=p.offerUrl,comment=p.comment};
      var available=LabelledLinks(offer).Any(url=>SupportedOffer(url,out _));
      core.PostWebMessageAsJson(json.Serialize(new {offerCheck=p.id,available}));
    }catch(Exception e)when(e is ArgumentException||e is InvalidOperationException||e is System.Runtime.InteropServices.COMException){}
  }
  sealed class NoDownload:Exception{
    public NoDownload(bool disabled=false):base(disabled?"Автор не разрешил скачивание этого трека":"Скачивание недоступно"){}
    public NoDownload(string message):base(message){}
  }
  static bool DownloadHost(string url){
    if(url!=null&&url.StartsWith("blob:https://soundcloud.com/",StringComparison.Ordinal))return true;
    return Uri.TryCreate(url,UriKind.Absolute,out var u)&&u.Scheme=="https"&&u.IsDefaultPort&&u.UserInfo==""&&
      (u.Host=="soundcloud.com"||u.Host.EndsWith(".soundcloud.com")||u.Host.EndsWith(".sndcdn.com"));
  }
  static string OriginalExtension(string name,string mime){
    string ext=Path.GetExtension(name??"").ToLowerInvariant();
    if(formats.ContainsKey(ext)||ext==".aif"||ext==".aiff"||ext==".alac")return ext;
    switch((mime??"").Split(';')[0].ToLowerInvariant()){
      case "audio/mpeg":case "audio/mp3":return ".mp3";
      case "audio/x-wav":case "audio/wav":return ".wav";
      case "audio/flac":case "audio/x-flac":return ".flac";
      case "audio/mp4":return ".m4a";
      default:return "";
    }
  }
  void CancelDownload(){
    downloadCancel?.Cancel();
    try{if(transfer?.State==CoreWebView2DownloadState.InProgress)transfer.Cancel();}catch{}
  }
  void DownloadStatus(string state,string message="",int progress=-1){
    if(closing)return;
    var notice=message==""?"":T(message);
    try{
      if(core!=null&&IsSite(core.Source)){
        var detail=json.Serialize(new {slug=downloadSlug,state,progress,notice});
        _=web.ExecuteScriptAsync("window.dispatchEvent(new CustomEvent('desk-download',{detail:"+detail+"}))");
      }
      DiskSend(new {downloadState=state,progress,notice});
    }catch(InvalidOperationException){}
  }

  // This view uses the signed-in profile and the ordinary Download file menu.
  // It never reads cookies, playback streams or client credentials.
  async Task<Tuple<string,DownloadInfo>> GetOriginal(string slug,string temp,CancellationToken cancel,bool signedIn){
    var controller=await env.CreateCoreWebView2ControllerAsync(new WindowInteropHelper(main).Handle);
    try{
      cancel.ThrowIfCancellationRequested();
      controller.Bounds=new System.Drawing.Rectangle(-1800,0,1440,840);
      controller.IsVisible=true;
      var view=controller.CoreWebView2;
      view.IsMuted=true;
      view.Settings.AreHostObjectsAllowed=false;view.Settings.IsWebMessageEnabled=false;
      view.Settings.AreDefaultScriptDialogsEnabled=false;
      view.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
      view.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.Media);
      view.WebResourceRequested+=(s,e)=>{
        if(e.ResourceContext==CoreWebView2WebResourceContext.Media)
          e.Response=env.CreateWebResourceResponse(null,403,"Media disabled","");
      };
      string source=null;
      bool armed=false;
      view.NavigationStarting+=(s,e)=>{if(!DownloadHost(e.Uri))e.Cancel=true;};
      view.NewWindowRequested+=(s,e)=>{
        e.Handled=true;
        if(armed&&DownloadHost(e.Uri))view.Navigate(e.Uri);
      };
      view.DownloadStarting+=(s,e)=>{
        e.Handled=true;
        var ext=OriginalExtension(e.ResultFilePath,e.DownloadOperation.MimeType);
        if(!armed||cancel.IsCancellationRequested||transfer!=null||ext==""||!DownloadHost(e.DownloadOperation.Uri)){
          e.Cancel=true;return;
        }
        source=Path.Combine(temp,"source"+ext);
        e.ResultFilePath=source;
        transfer=e.DownloadOperation;
      };
      view.Navigate("https://soundcloud.com"+slug);
      var script=TrackScript("official-download.js").Replace("/*AUTHOR_ONLY*/false",signedIn?"false":"true");
      var limit=DateTime.UtcNow.AddSeconds(24);
      DownloadInfo info=null;
      while(transfer==null){
        await Task.Delay(250,cancel);
        if(DateTime.UtcNow>limit)throw new TimeoutException();
        if(info!=null||transfer!=null||!Uri.TryCreate(view.Source,UriKind.Absolute,out var page)||
           page.Host!="soundcloud.com"||page.AbsolutePath.TrimEnd('/')!=slug)continue;
        armed=signedIn;
        var result=await view.ExecuteScriptAsync(script);
        if(result=="null")continue;
        info=json.Deserialize<DownloadInfo>(result);
        if(info?.state=="disabled"||info?.state=="unavailable"||info?.state=="signed-out")
          return Tuple.Create<string,DownloadInfo>(null,info);
        if(info?.state!="requested")info=null;
      }
      if(info==null)throw new InvalidDataException();
      await WaitForFile(source,cancel);
      return Tuple.Create(source,info);
    }finally{
      ReleaseTransfer();controller.Close();
    }
  }
  void ReleaseTransfer(){
    try{if(transfer?.State==CoreWebView2DownloadState.InProgress)transfer.Cancel();}catch{}
    transfer=null;
  }
  async Task WaitForFile(string source,CancellationToken cancel,Action<int> update=null){
      int last=-2;
      while(transfer.State==CoreWebView2DownloadState.InProgress){
        var total=transfer.TotalBytesToReceive;
        int progress=total>0?(int)(transfer.BytesReceived*100.0/total):-1;
        if(last!=progress){DownloadStatus("saving","",progress);update?.Invoke(progress);last=progress;}
        await Task.Delay(250,cancel);
      }
      cancel.ThrowIfCancellationRequested();
      if(transfer.State!=CoreWebView2DownloadState.Completed||!File.Exists(source))throw new IOException();
  }

  void AddDownload(string staged,string slug,DownloadInfo info){
    string folder=DownloadFolder(),stem=SafeTrackName(info.artist,info.title);
    var file=Path.Combine(folder,stem+".mp3");
    for(int n=2;File.Exists(file);n++)file=Path.Combine(folder,stem+" ("+n+").mp3");
    File.Move(staged,file);
    var old=library.Find(i=>i.source==slug);
    object shell=null;
    var item=ReadInfo(file,old?.id??Guid.NewGuid().ToString("N"),Revision(new FileInfo(file)),ref shell);
    item.source=slug;
    CommitCatalog(library.Where(t=>t!=old).Concat(new[]{item}).ToList());
    SendCatalog();
  }
  async void StartDownload(string slug,string pickerTags=null){
    if(closing||downloadCancel!=null||diskSource||!Regex.IsMatch(slug,@"\A/[a-z0-9_-]+/[a-z0-9_-]+\z",RegexOptions.IgnoreCase))return;
    downloadSlug=slug;
    var operation=downloadCancel=new CancellationTokenSource();
    var token=operation.Token;
    string temp=null;
    string noSource=pickerTags==null?"unavailable":"idle";
    try{
      var track=json.Deserialize<Track>(await web.ExecuteScriptAsync(script));
      if(track==null||track.path!=slug||string.IsNullOrWhiteSpace(track.title)){DownloadStatus("idle");return;}
      LoadCatalog();
      if(library.Any(i=>i.source==slug&&File.Exists(i.file))){
        DownloadStatus("done","Трек уже есть в скачанных");return;
      }
      temp=Path.Combine(DownloadFolder(),".partial-"+Guid.NewGuid().ToString("N"));
      string source=null;
      if(pickerTags!=null){
        DownloadStatus("choosing");
        source=await ChooseDownload(track,temp,token);
      }
      token.ThrowIfCancellationRequested();
      DownloadInfo info;
      if(source==null){
        if(!track.logged&&pickerTags!=null){DownloadStatus("idle","Войдите в SoundCloud, чтобы скачать трек");return;}
        DownloadStatus("saving","Подготовка загрузки…");
        Directory.CreateDirectory(temp);
        var original=await GetOriginal(slug,temp,token,track.logged);
        source=original.Item1;
        info=original.Item2;
        if(source==null){
          if(pickerTags!=null)throw new NoDownload(info.state=="disabled");
          info.expectedSeconds=info.originalSeconds>0?info.originalSeconds:track.totalSeconds*track.rate;
        }
      }else{
        info=json.Deserialize<DownloadInfo>(pickerTags)??new DownloadInfo();
        info.expectedSeconds=track.totalSeconds*track.rate;
      }
      if(string.IsNullOrWhiteSpace(info.title))info.title=track.title;
      if(string.IsNullOrWhiteSpace(info.artist))info.artist=track.artist;
      if(string.IsNullOrWhiteSpace(info.artwork))info.artwork=track.cover;
      string staged=Path.Combine(temp,"tagged.mp3");
      if(source==null)await PrepareArtistFile(info,temp,slug,staged,token);
      else{
        DownloadStatus("tagging","Сохранение MP3 и тегов…");
        await Task.Run(()=>PrepareMp3(source,staged,info,slug,token),token);
      }
      token.ThrowIfCancellationRequested();
      AddDownload(staged,slug,info);
      DownloadStatus("done","Сохранено в «Локальные файлы → Скачанные»");
    }catch(OperationCanceledException){DownloadStatus("idle","Загрузка отменена");}
    catch(Exception)when(token.IsCancellationRequested){DownloadStatus("idle","Загрузка отменена");}
    catch(ArtistLinkUnavailable){DownloadStatus(noSource,"По ссылке автора нет доступного аудиофайла");}
    catch(DifferentRecording){DownloadStatus(noSource,"Код ISRC файла не совпадает с треком");}
    catch(WrongTrack){DownloadStatus(noSource,"Длительность MP3 не совпадает с треком. Проверьте ссылку.");}
    catch(TimeoutException){DownloadStatus(noSource,"Скачивание недоступно");}
    catch(NoDownload ex){DownloadStatus(noSource,ex.Message);}
    catch(Exception){DownloadStatus("idle","Не удалось сохранить MP3. Проверьте подключение и доступ к папке «Музыка».");}
    finally{
      downloadCancel=null;operation.Dispose();
      if(temp!=null&&Directory.Exists(temp)){
        try{
          foreach(var file in Directory.EnumerateFiles(temp)){
            if(Regex.IsMatch(Path.GetFileName(file),@"\A(?:source\.[a-z0-9]+|tagged\.mp3)(?:\.crdownload)?\z"))File.Delete(file);
          }
          Directory.Delete(temp,false);
        }catch(IOException){}catch(UnauthorizedAccessException){}
      }
    }
  }
}
