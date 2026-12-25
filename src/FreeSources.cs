using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Net;
using System.Net.Http;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

partial class Player {
  enum FileProvider { Unknown, Disk, Dropbox, GoogleDrive, PCloud, Archive, Commons, GitHub, Direct }
  const string AudioPath=@"\.(?:mp3|wav|flac|m4a|ogg|opus)$";
  static bool HasAudioName(string path)=>Regex.IsMatch(path,AudioPath,LabelOptions);
  static bool DirectAudio(Uri uri){
    var host=uri.IdnHost;
    if(!HasAudioName(uri.AbsolutePath))return false;
    return StorageFile(uri)||WithinHost(host,"digitaloceanspaces.com")||
      WithinHost(host,"cloudfront.net")||WithinHost(host,"b-cdn.net")||
      WithinHost(host,"backblazeb2.com")||WithinHost(host,"supabase.co")&&uri.AbsolutePath.StartsWith("/storage/v1/object/public/")||
      host=="firebasestorage.googleapis.com"&&uri.AbsolutePath.StartsWith("/v0/b/")||
      host=="files.catbox.moe"||host=="litter.catbox.moe"||
      (host=="cdn.discordapp.com"||host=="media.discordapp.net")&&uri.AbsolutePath.StartsWith("/attachments/")||
      host=="raw.githubusercontent.com"||host=="cdn.jsdelivr.net"&&uri.AbsolutePath.StartsWith("/gh/")||
      Regex.IsMatch(host,@"^download\d*\.mediafire\.com$");
  }
  static FileProvider Provider(Uri uri){
    if(!PublicHttps(uri))return FileProvider.Unknown;
    string host=uri.IdnHost,path=uri.AbsolutePath;
    if(host=="disk.yandex.ru"||host=="disk.yandex.com"||host=="yadi.sk")return FileProvider.Disk;
    if(DropboxHost(host))return FileProvider.Dropbox;
    if(host=="drive.google.com"||host=="drive.usercontent.google.com")return FileProvider.GoogleDrive;
    if(host=="u.pcloud.link"||host=="e.pcloud.link"||host=="my.pcloud.com"||host=="my.pcloud.eu"||
       host=="u.pcloud.com"||host=="e.pcloud.com")return FileProvider.PCloud;
    if(host=="archive.org"||host=="www.archive.org")return FileProvider.Archive;
    if(host=="commons.wikimedia.org"||host=="upload.wikimedia.org")return FileProvider.Commons;
    if(host=="github.com"&&Regex.IsMatch(path,@"^/[\w.-]+/[\w.-]+/releases/(?:latest/)?download/")&&HasAudioName(path))return FileProvider.GitHub;
    return DirectAudio(uri)?FileProvider.Direct:FileProvider.Unknown;
  }
  // Check every redirect, including the final CDN. No general-purpose URL
  // forwarding, cookie jar, confirmation tokens or HTML form handling.
  static bool FileDestination(FileProvider provider,Uri uri,string initialHost){
    if(!PublicHttps(uri))return false;
    string h=uri.IdnHost;
    switch(provider){
      case FileProvider.Disk:return DiskFileHost(h);
      case FileProvider.Dropbox:return DropboxHost(h);
      case FileProvider.GoogleDrive:return h=="drive.google.com"&&uri.AbsolutePath=="/uc"||
        h=="drive.usercontent.google.com"&&uri.AbsolutePath=="/download"||WithinHost(h,"googleusercontent.com");
      case FileProvider.PCloud:return WithinHost(h,"pcloud.com")||WithinHost(h,"pcloud.eu");
      case FileProvider.Archive:return WithinHost(h,"archive.org")&&HasAudioName(uri.AbsolutePath);
      case FileProvider.Commons:return h=="commons.wikimedia.org"&&uri.AbsolutePath.StartsWith("/wiki/Special:FilePath/")||
        h=="upload.wikimedia.org"&&uri.AbsolutePath.StartsWith("/wikipedia/commons/")&&HasAudioName(uri.AbsolutePath);
      case FileProvider.GitHub:return Provider(uri)==FileProvider.GitHub||h=="release-assets.githubusercontent.com"||h=="objects.githubusercontent.com";
      case FileProvider.Direct:return h==initialHost&&DirectAudio(uri);
      default:return false;
    }
  }
  static string Parameter(Uri u,string key){
    foreach(var field in u.Query.TrimStart('?').Split('&')){
      if(field.StartsWith(key+"=",StringComparison.OrdinalIgnoreCase))
        return Uri.UnescapeDataString(field.Substring(key.Length+1));
    }
    return "";
  }
  static Uri DriveFile(Uri uri){
    var m=Regex.Match(uri.AbsolutePath,@"^/file/d/([a-zA-Z0-9_-]+)(?:/view|/preview)?/?$");
    var id=m.Success?m.Groups[1].Value:Regex.IsMatch(uri.AbsolutePath,@"^/(?:open|uc|download)$")?Parameter(uri,"id"):"";
    var key=Parameter(uri,"resourcekey");
    if(!Regex.IsMatch(id,@"^[a-zA-Z0-9_-]{10,180}$")||!Regex.IsMatch(key,@"^[a-zA-Z0-9_-]{0,180}$"))throw new ArtistLinkUnavailable();
    return new Uri("https://drive.google.com/uc?export=download&id="+id+(key==""?"":"&resourcekey="+key));
  }
  static Uri CommonsFile(Uri uri){
    if(uri.IdnHost=="upload.wikimedia.org")return uri;
    var m=Regex.Match(uri.AbsolutePath,@"^/wiki/(?:File:|Special:FilePath/)([^/]+)$",LabelOptions);
    if(!m.Success||!HasAudioName(m.Groups[1].Value))throw new ArtistLinkUnavailable();
    return new Uri("https://commons.wikimedia.org/wiki/Special:FilePath/"+m.Groups[1].Value);
  }
  sealed class PCloudLink {public int? result {get;set;} public string[] hosts {get;set;} public string path {get;set;}}
  sealed class ArchiveEntry {public string name {get;set;} public string source {get;set;} public bool @private {get;set;}}
  sealed class ArchiveItem {public ArchiveEntry[] files {get;set;} public bool is_dark {get;set;}}
  async Task<T> ReadProviderJson<T>(string address,CancellationToken cancel) where T:class {
    using(var request=new HttpRequestMessage(HttpMethod.Get,address)){
      request.Headers.UserAgent.ParseAdd("SoundCloudPlus/1.0.432");
      using(var reply=await artistFiles.SendAsync(request,HttpCompletionOption.ResponseHeadersRead,cancel)){
        if(reply.StatusCode!=HttpStatusCode.OK||reply.Content.Headers.ContentLength>524288)throw new ArtistLinkUnavailable();
        using(var input=await reply.Content.ReadAsStreamAsync())
        using(cancel.Register(input.Dispose))
        using(var buffer=new MemoryStream()){
          var chunk=new byte[8192];int count;
          while((count=await input.ReadAsync(chunk,0,chunk.Length,cancel))>0){
            if(buffer.Length+count>524288)throw new ArtistLinkUnavailable();
            buffer.Write(chunk,0,count);
          }
          return json.Deserialize<T>(Encoding.UTF8.GetString(buffer.ToArray()))??throw new ArtistLinkUnavailable();
        }
      }
    }
  }
  static string PCloudCode(Uri share){
    var code=Parameter(share,"code");
    if(!Regex.IsMatch(share.AbsolutePath,@"^/publink/show/?$")||!Regex.IsMatch(code,@"^[\w-]{4,200}$"))
      throw new ArtistLinkUnavailable();
    return code;
  }
  async Task<Uri> PublicPCloudFile(Uri share,CancellationToken cancel){
    var code=PCloudCode(share);
    var eu=share.IdnHost.StartsWith("e.")||share.IdnHost.EndsWith(".eu");
    var link=await ReadProviderJson<PCloudLink>("https://"+(eu?"eapi":"api")+".pcloud.com/getpublinkdownload?forcedownload=1&code="+Uri.EscapeDataString(code),cancel);
    var host=link.hosts?.FirstOrDefault(h=>h!=null&&Regex.IsMatch(h,@"^[a-zA-Z0-9.-]+\.pcloud\.(?:com|eu)$"));
    if(link.result!=0||host==null||link.path==null||!link.path.StartsWith("/"))throw new ArtistLinkUnavailable();
    return new Uri("https://"+host+link.path);
  }
  static Match ArchivePath(Uri share){
    var m=Regex.Match(share.AbsolutePath,@"^/(details|download)/([A-Za-z0-9_.-]{1,100})(?:/(.*))?$");
    if(!m.Success||m.Groups[3].Length>0&&!HasAudioName(m.Groups[3].Value))throw new ArtistLinkUnavailable();
    return m;
  }
  async Task<Uri> PublicArchiveFile(Uri share,CancellationToken cancel){
    var m=ArchivePath(share);
    string id=m.Groups[2].Value,name=Uri.UnescapeDataString(m.Groups[3].Value);
    if(name==""){
      var item=await ReadProviderJson<ArchiveItem>("https://archive.org/metadata/"+id,cancel);
      if(item.is_dark||item.files==null)throw new ArtistLinkUnavailable();
      // Never pick an arbitrary song from a collection.
      var originals=item.files.Where(f=>f!=null&&!f.@private&&f.source=="original"&&HasAudioName(f.name??"")).Take(2).ToArray();
      if(originals.Length!=1)throw new ArtistLinkUnavailable();
      name=originals[0].name;
    }
    if(!HasAudioName(name)||name.Contains("\\")||name.Split('/').Any(s=>s==""||s==".."||s=="."))throw new ArtistLinkUnavailable();
    return new Uri("https://archive.org/download/"+id+"/"+string.Join("/",name.Split('/').Select(Uri.EscapeDataString)));
  }
  // Used by both the player and the downloader. Never contact an external
  // file host or resolve a signed URL just to paint the button.
  static bool SupportedOffer(string offer,out Uri link){
    link=null;
    try{
      if(offer.Length>2048||!Uri.TryCreate(offer,UriKind.Absolute,out link))return false;
      switch(Provider(link)){
        case FileProvider.Disk:return DiskShare(link);
        case FileProvider.Dropbox:DropboxFile(link);return true;
        case FileProvider.GoogleDrive:DriveFile(link);return true;
        case FileProvider.PCloud:PCloudCode(link);return true;
        case FileProvider.Archive:ArchivePath(link);return true;
        case FileProvider.Commons:return FileDestination(FileProvider.Commons,CommonsFile(link),link.IdnHost);
        case FileProvider.Direct:case FileProvider.GitHub:return true;
        default:return false;
      }
    }catch(Exception e)when(FailedOffer(e)){return false;}
  }
  async Task<Uri> ResolveOffer(FileProvider provider,Uri uri,CancellationToken cancel){
    switch(provider){
      case FileProvider.Disk:return await PublicDiskFile(uri,cancel);
      case FileProvider.Dropbox:return DropboxFile(uri);
      case FileProvider.GoogleDrive:return DriveFile(uri);
      case FileProvider.PCloud:return await PublicPCloudFile(uri,cancel);
      case FileProvider.Archive:return await PublicArchiveFile(uri,cancel);
      case FileProvider.Commons:return CommonsFile(uri);
      case FileProvider.Direct:case FileProvider.GitHub:return uri;
      default:throw new ArtistLinkUnavailable();
    }
  }
}
