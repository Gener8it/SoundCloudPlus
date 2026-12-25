using System;
using System.IO;
using System.Net.Http;
using System.Diagnostics;
using System.Reflection;
using System.Security.Cryptography;
using System.Security.Cryptography.Pkcs;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using Newtonsoft.Json.Linq;

partial class Player {
  internal sealed class Release {
    internal const string Repository="Gener8it/SoundCloudPlus";
    internal const string Installer="SoundCloudPlus-Setup-x64.exe";
    internal const string Signer="6384F3D5F79F447FD6175667A52926F33754FC88287751FBF76E4D16E3920C98";
    internal static readonly Version Current=typeof(Player).Assembly.GetName().Version;
    internal static string Label(Version v)=>"Release "+v.Major+"."+v.Minor+" (Build "+v.Build+")";
    internal readonly Version Version;
    readonly string tag,hash;
    readonly int size;
    Release(Version v,string t,string h,int bytes){Version=v;tag=t;hash=h;size=bytes;}
    internal static Release Parse(string json){
      var doc=JObject.Parse(json);
      if((bool?)doc["draft"]!=false||(bool?)doc["prerelease"]!=false)throw new InvalidDataException();
      var tag=(string)doc["tag_name"]??"";
      var m=Regex.Match(tag,@"\Av([0-9]{1,5})\.([0-9]{1,5})-build\.([0-9]{1,5})\z");
      if(!m.Success)throw new InvalidDataException();
      var version=new Version(int.Parse(m.Groups[1].Value),int.Parse(m.Groups[2].Value),int.Parse(m.Groups[3].Value),0);
      string digest=null;
      bool signed=false;
      int bytes=0;
      foreach(var asset in (JArray)doc["assets"]){
        if((string)asset["state"]!="uploaded")continue;
        if((string)asset["name"]==Installer){digest=(string)asset["digest"];bytes=(int)asset["size"];}
        if((string)asset["name"]==Installer+".p7s")signed=true;
      }
      if(!signed||bytes<1||bytes>64*1024*1024||!Regex.IsMatch(digest??"",@"\Asha256:[a-fA-F0-9]{64}\z"))throw new InvalidDataException();
      return new Release(version,tag,digest.Substring(7).ToUpperInvariant(),bytes);
    }
    static string Hash(byte[] bytes){
      using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","");
    }
    internal void Verify(byte[] payload,byte[] signature){
      if(payload.Length!=size||Hash(payload)!=hash)throw new InvalidDataException();
      var content=new ContentInfo(Encoding.ASCII.GetBytes(Installer+"\n"+tag+"\n"+hash));
      var cms=new SignedCms(content,true);
      cms.Decode(signature);
      if(cms.SignerInfos.Count!=1||Hash(cms.SignerInfos[0].Certificate.RawData)!=Signer||
          cms.SignerInfos[0].DigestAlgorithm.Value!="2.16.840.1.101.3.4.2.1")throw new CryptographicException();
      // Verify against the pinned release signer independently of machine-wide trust.
      cms.CheckSignature(true);
    }
    static async Task<byte[]> Fetch(string url,int limit,CancellationToken cancel){
      using(var client=new HttpClient(new HttpClientHandler{UseCookies=false,MaxAutomaticRedirections=4,
        SslProtocols=System.Security.Authentication.SslProtocols.Tls12})){
        client.Timeout=TimeSpan.FromSeconds(90);
        client.MaxResponseContentBufferSize=limit;
        client.DefaultRequestHeaders.UserAgent.ParseAdd("SoundCloudPlus/"+Current.ToString(3));
        using(var response=await client.GetAsync(url,cancel).ConfigureAwait(false)){
          response.EnsureSuccessStatusCode();
          var uri=response.RequestMessage.RequestUri;
          if(uri.Scheme!="https"||!(uri.Host=="api.github.com"||uri.Host=="github.com"||uri.Host.EndsWith(".githubusercontent.com",StringComparison.OrdinalIgnoreCase)))throw new InvalidDataException();
          return await response.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
        }
      }
    }
    internal static async Task<Release> Latest(CancellationToken cancel){
      var bytes=await Fetch("https://api.github.com/repos/"+Repository+"/releases/latest",1024*1024,cancel).ConfigureAwait(false);
      return Parse(Encoding.UTF8.GetString(bytes));
    }
    internal async Task<byte[]> Download(CancellationToken cancel){
      string url="https://github.com/"+Repository+"/releases/download/"+tag+"/"+Installer;
      var sig=await Fetch(url+".p7s",65536,cancel).ConfigureAwait(false);
      var bytes=await Fetch(url,size,cancel).ConfigureAwait(false);
      Verify(bytes,sig);
      return bytes;
    }
  }

  readonly CancellationTokenSource stopUpdates=new CancellationTokenSource();
  bool checkingUpdates;
  string updateState="idle";
  Release pendingRelease;
  async void UpdateStatus(){
    if(closing||core==null)return;
    try{
      var details=new { version=Release.Label(Release.Current),state=updateState,
        next=pendingRelease==null?"":Release.Label(pendingRelease.Version) };
      await web.ExecuteScriptAsync("window.dispatchEvent(new CustomEvent('desk-update',{detail:"+json.Serialize(details)+"}))");
    }catch(Exception){}
  }
  async void WatchUpdates(){
    try{
      await Task.Delay(TimeSpan.FromSeconds(10),stopUpdates.Token);
      var stamp=Path.Combine(Path.GetDirectoryName(data),"updates.checked");
      while(!closing){
        var age=DateTime.UtcNow-File.GetLastWriteTimeUtc(stamp);
        if(age>=TimeSpan.FromDays(1)||age<TimeSpan.Zero)await CheckUpdates(false);
        await Task.Delay(TimeSpan.FromHours(1),stopUpdates.Token);
      }
    }catch(OperationCanceledException){}catch(IOException){}catch(UnauthorizedAccessException){}
  }
  async Task CheckUpdates(bool manual){
    if(closing||checkingUpdates)return;
    checkingUpdates=true;
    try{
      updateState="checking";UpdateStatus();
      var latest=await Release.Latest(stopUpdates.Token);
      if(closing)return;
      pendingRelease=latest.Version>Release.Current?latest:null;
      updateState=pendingRelease==null?"current":"ready";
      UpdateStatus();
      if(pendingRelease==null){
        try{File.WriteAllText(Path.Combine(Path.GetDirectoryName(data),"updates.checked"),"");}catch(IOException){}catch(UnauthorizedAccessException){}
        if(manual)MessageBox.Show(main,Release.Label(Release.Current)+"\n"+T("Установлена последняя версия"),"SoundCloud+",MessageBoxButton.OK,MessageBoxImage.Information);
        return;
      }
      if(!manual)return;
      if(MessageBox.Show(main,Release.Label(latest.Version)+"\n\n"+T("Загрузить обновление с GitHub? После проверки плеер закроется и запустится установщик."),"SoundCloud+",MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
      updateState="downloading";UpdateStatus();
      var bytes=await latest.Download(stopUpdates.Token);
      if(closing)return;
      string dir=Path.Combine(Path.GetDirectoryName(data),"Updates");
      Directory.CreateDirectory(dir);
      string path=Path.Combine(dir,"Setup-"+latest.Version.ToString(3)+"-"+Guid.NewGuid().ToString("N")+".exe");
      using(var stream=new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.None))stream.Write(bytes,0,bytes.Length);
      using(var locked=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read)){
        if(!System.Linq.Enumerable.SequenceEqual(bytes,File.ReadAllBytes(path)))throw new InvalidDataException();
        Process.Start(new ProcessStartInfo(path){UseShellExecute=false,WorkingDirectory=dir});
      }
      main.Close();
    }catch(Exception){
      if(closing)return;
      updateState=manual?"error":"idle";UpdateStatus();
      if(manual)MessageBox.Show(main,T("Не удалось получить или проверить обновление. Повторите попытку позже."),"SoundCloud+",MessageBoxButton.OK,MessageBoxImage.Warning);
    }finally{checkingUpdates=false;}
  }
}
