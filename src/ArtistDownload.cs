using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

partial class Player {
  sealed class ArtistLinkUnavailable:Exception{}
  sealed class DifferentRecording:Exception{}
  sealed class DiskLink { public string href { get; set; } }
  static readonly HttpClient artistFiles=new HttpClient(new HttpClientHandler{
    AllowAutoRedirect=false,UseCookies=false,UseDefaultCredentials=false
  }){Timeout=TimeSpan.FromSeconds(25)};
  // Match labels, never arbitrary URLs elsewhere in the artist bio or comments.
  const string Offer=@"(?:free\s*(?:download|d/?l)|download\s*(?:for\s+)?free|direct\s+download|download|скачать(?:\s+трек)?(?:\s+бесплатно)?|бесплатно\s+скачать|бесплатное\s+скачивание|ссылка\s+на\s+скачивание|descargar?(?:\s+gratis)?|baixar(?:\s+grátis)?|télécharger(?:\s+gratuitement)?|téléchargement\s+gratuit|kostenloser\s+download|kostenlos\s+herunterladen|免费下载|無料ダウンロード)";
  const RegexOptions LabelOptions=RegexOptions.IgnoreCase|RegexOptions.CultureInvariant;
  const string Variant=@"(?:mp3|wav|flac|m4a|ogg|opus|320(?:\s*kbps)?|dropbox|google drive|gdrive|яндекс[ .]диск|yandex disk|pcloud|mirror|зеркало|link|here|direct)";
  static bool DownloadLabel(string input){
    var label=input.Replace("🎧","").Replace("🔗","").Replace("👉","").Trim(' ','\t','[',']','(',')','*','!','↓','→',':','：','-','–','—','>','•','⬇','\ufe0f');
    return label.Length<=100&&Regex.IsMatch(label,@"^\s*"+Offer+@"(?:[ :()\[\]_-]+"+Variant+@"){0,3}[\s\]\)]*$",LabelOptions);
  }
  static System.Collections.Generic.IEnumerable<string> LabelledLinks(DownloadInfo info){
    if(DownloadLabel(info.offerTitle??"")&&!string.IsNullOrWhiteSpace(info.offerUrl))yield return info.offerUrl.Trim();
    bool continuation=false;
    foreach(var raw in (info.comment??"").Replace("\r","").Split('\n')){
      var line=raw.Trim();
      if(line.Length==0){continuation=false;continue;}
      var links=Regex.Matches(line,@"https://[^\s<>""\[\]]+",LabelOptions);
      string prefix=links.Count==0?line:line.Substring(0,links[0].Index);
      if(!DownloadLabel(prefix)&&!(continuation&&Regex.IsMatch(prefix,@"^[ \t•:>\-→↓]*(?:"+Variant+@"[ :\-→]*)?$",LabelOptions))){
        continuation=false;continue;
      }
      continuation=true;
      int end=0;
      foreach(Match link in links){
        if(end!=0&&!Regex.IsMatch(line.Substring(end,link.Index-end),@"^[ \t,|/•:\-]*(?:"+Variant+@"[ :\-]*)?$",LabelOptions))break;
        yield return link.Value.TrimEnd('.',',',')','!',';','|','>');
        end=link.Index+link.Length;
      }
    }
  }
  static bool PublicHttps(Uri u)=>u!=null&&u.IsAbsoluteUri&&u.Scheme=="https"&&u.IsDefaultPort&&u.UserInfo==""&&u.HostNameType==UriHostNameType.Dns;
  static bool WithinHost(string host,string suffix)=>host==suffix||host.EndsWith("."+suffix,StringComparison.Ordinal);
  static bool DiskFileHost(string host)=>host=="downloader.disk.yandex.ru"||host=="downloader.disk.yandex.com"||
    host=="downloader.disk.yandex.net"||WithinHost(host,"storage.yandex.net")||WithinHost(host,"storage.yandexcloud.net");
  static bool DropboxHost(string host)=>host=="www.dropbox.com"||host=="dropbox.com"||WithinHost(host,"dropboxusercontent.com");
  static bool StorageFile(Uri u){
    var host=u.IdnHost;
    return (WithinHost(host,"storage.googleapis.com")||WithinHost(host,"storage.yandexcloud.net")||
        WithinHost(host,"blob.core.windows.net")||WithinHost(host,"r2.dev")||
        Regex.IsMatch(host,@"(?:^|\.)s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$"))&&
      Regex.IsMatch(u.AbsolutePath,@"\.(?:mp3|flac|wav|m4a|ogg|opus)$",LabelOptions);
  }
  static Uri DropboxFile(Uri u){
    if(!Regex.IsMatch(u.AbsolutePath,@"^/(?:s|scl/fi)/[A-Za-z0-9_-]+/[^/]+?\.(mp3|flac|wav|m4a|ogg|opus)$",LabelOptions))throw new ArtistLinkUnavailable();
    var query=u.Query.TrimStart('?').Split('&').Where(x=>x.Length>0&&!Regex.IsMatch(x,@"^(?:raw|dl)=",LabelOptions));
    return new UriBuilder(u){Query=string.Join("&",query.Concat(new[]{"dl=1"})),Fragment=""}.Uri;
  }
  static bool DiskShare(Uri share)=>Regex.IsMatch(share.AbsolutePath,@"^/(?:d|i)/[a-zA-Z0-9_-]+/?$");
  async Task<Uri> PublicDiskFile(Uri share,CancellationToken cancel){
    if(!DiskShare(share))throw new ArtistLinkUnavailable();
    var endpoint="https://cloud-api.yandex.net/v1/disk/public/resources/download?public_key="+Uri.EscapeDataString(share.GetLeftPart(UriPartial.Path));
    var result=await ReadProviderJson<DiskLink>(endpoint,cancel);
    if(!Uri.TryCreate(result.href,UriKind.Absolute,out var file)||!PublicHttps(file)||!DiskFileHost(file.IdnHost))
      throw new ArtistLinkUnavailable();
    return file;
  }
  static string AudioSignature(byte[] b){
    if(b[0]=='I'&&b[1]=='D'&&b[2]=='3'||b[0]==255&&(b[1]&0xe6)==0xe2)return ".mp3";
    var s=System.Text.Encoding.ASCII.GetString(b,0,12);
    if(s.StartsWith("fLaC",StringComparison.Ordinal))return ".flac";
    if(s.StartsWith("RIFF",StringComparison.Ordinal)&&s.EndsWith("WAVE",StringComparison.Ordinal))return ".wav";
    if(s.Substring(4)=="ftypM4A ")return ".m4a";
    if(s.StartsWith("OggS",StringComparison.Ordinal))return ".ogg";
    throw new ArtistLinkUnavailable();
  }
  async Task<string> SaveArtistAudio(HttpContent content,string temp,CancellationToken cancel){
    const long cap=512L*1024*1024;
    var total=content.Headers.ContentLength;
    var type=content.Headers.ContentType?.MediaType??"";
    if(total>cap||total<12||!(type==""||type=="application/octet-stream"||type=="binary/octet-stream"||type=="application/ogg"||type.StartsWith("audio/",StringComparison.OrdinalIgnoreCase)))
      throw new ArtistLinkUnavailable();
    using(var input=await content.ReadAsStreamAsync())
    using(cancel.Register(input.Dispose)){
      var buffer=new byte[65536];
      int first=0;
      while(first<12){
        int n=await input.ReadAsync(buffer,first,12-first,cancel);
        if(n==0)throw new ArtistLinkUnavailable();
        first+=n;
      }
      var file=Path.Combine(temp,"source"+AudioSignature(buffer));
      using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None,65536,true)){
        await output.WriteAsync(buffer,0,first,cancel);
        long bytes=first;int prior=-1;
        while(true){
          var n=await input.ReadAsync(buffer,0,buffer.Length,cancel);
          if(n==0)break;
          bytes+=n;if(bytes>cap)throw new ArtistLinkUnavailable();
          await output.WriteAsync(buffer,0,n,cancel);
          if(total.HasValue){
            int progress=(int)(bytes*100/total.Value);
            if(progress!=prior){DownloadStatus("saving","",progress);prior=progress;}
          }
        }
        if(total.HasValue&&bytes!=total.Value)throw new ArtistLinkUnavailable();
      }
      return file;
    }
  }
  static bool FailedOffer(Exception e)=>e is ArtistLinkUnavailable||e is HttpRequestException||e is IOException||
    e is ArgumentException||e is InvalidOperationException||e is FormatException||e is OverflowException||
    e is OperationCanceledException||e is TagLib.CorruptFileException||e is TagLib.UnsupportedFormatException||
    e is WrongTrack||e is DifferentRecording||e is System.Runtime.InteropServices.COMException;

  async Task<string> FetchOffer(Uri link,string temp,CancellationToken cancel){
    var provider=Provider(link);
    var file=await ResolveOffer(provider,link,cancel);
    for(int hops=0;hops<5;hops++){
      if(!FileDestination(provider,file,link.IdnHost))throw new ArtistLinkUnavailable();
      using(var request=new HttpRequestMessage(HttpMethod.Get,file)){
        request.Headers.UserAgent.ParseAdd("SoundCloudPlus/1.0.432");
        using(var response=await artistFiles.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,cancel)){
          int status=(int)response.StatusCode;
          if((status==301||status==302||status==303||status==307||status==308)&&response.Headers.Location!=null){
            file=new Uri(file,response.Headers.Location);continue;
          }
          if(status!=200)throw new ArtistLinkUnavailable();
          return await SaveArtistAudio(response.Content,temp,cancel);
        }
      }
    }
    throw new ArtistLinkUnavailable();
  }
  async Task PrepareArtistFile(DownloadInfo info,string temp,string slug,string staged,CancellationToken cancel){
    var offers=LabelledLinks(info).Distinct(StringComparer.Ordinal).ToList();
    if(offers.Count==0){
      if(info.state=="signed-out")throw new NoDownload("Войдите в SoundCloud, чтобы скачать трек");
      throw new NoDownload("Автор не указал доступную ссылку для скачивания");
    }
    if(info.expectedSeconds<=0)throw new ArtistLinkUnavailable();
    bool mismatch=false,wrongRecording=false;
    int attempts=0;
    using(var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancel)){
      timeout.CancelAfter(TimeSpan.FromMinutes(5));
      var token=timeout.Token;
      foreach(var offer in offers){
        cancel.ThrowIfCancellationRequested();
        if(attempts==5||token.IsCancellationRequested)break;
        if(!SupportedOffer(offer,out var link))continue;
        attempts++;
        try{
          DownloadStatus("saving","Загрузка файла от автора…");
          var file=await FetchOffer(link,temp,token);
          DownloadStatus("tagging","Сохранение MP3 и тегов…");
          await Task.Run(()=>PrepareMp3(file,staged,info,slug,token),token);
          return;
        }catch(Exception e)when(FailedOffer(e)){
          cancel.ThrowIfCancellationRequested();
          mismatch|=e is WrongTrack;
          wrongRecording|=e is DifferentRecording;
          // Only the files owned by this attempt, in its unique staging directory.
          foreach(var ext in new[]{"mp3","wav","flac","m4a","ogg","opus"})
            File.Delete(Path.Combine(temp,"source."+ext));
          File.Delete(staged);
        }
      }
    }
    if(wrongRecording)throw new DifferentRecording();
    if(mismatch)throw new WrongTrack();
    throw new ArtistLinkUnavailable();
  }
}
