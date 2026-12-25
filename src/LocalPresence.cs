using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using Forms=System.Windows.Forms;

partial class Player {
  void AddLocalCoverToggle(Forms.ContextMenuStrip menu){
    const string label="Обложки локальных треков в Discord";
    menu.ShowCheckMargin=true;
    var toggle=new Forms.ToolStripMenuItem(T(label)){Tag=label,Checked=options.localCovers};
    menu.Items.Add(toggle);
    toggle.Click+=(s,e)=>main.Dispatcher.BeginInvoke(new Action(()=>{
      if(closing)return;
      if(!options.localCovers&&MessageBox.Show(T("При включённом Rich Presence миниатюра обложки текущего трека загружается на tmpfiles.org. Ссылка доступна всем, у кого она есть, в течение часа. Аудиофайл и теги туда не отправляются. Разрешить загрузку?"),
        T(label),MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)!=MessageBoxResult.Yes)return;
      options.localCovers=!options.localCovers;
      try{
        Directory.CreateDirectory(Path.GetDirectoryName(discordFile));
        File.WriteAllText(discordFile,json.Serialize(options));
      }catch{options.localCovers=!options.localCovers;MessageBox.Show(T("Не удалось сохранить настройки Discord."));return;}
      toggle.Checked=options.localCovers;
      if(!options.localCovers){CancelCoverUpload();coverLinks.Clear();}
      RequestClockSync();
    }));
  }

  static readonly HttpClient coverServer=new HttpClient(new HttpClientHandler{
    SslProtocols=System.Security.Authentication.SslProtocols.Tls12,
    UseCookies=false,AllowAutoRedirect=false
  }){Timeout=TimeSpan.FromSeconds(15),MaxResponseContentBufferSize=65536,
    DefaultRequestHeaders={UserAgent={new ProductInfoHeaderValue("SoundCloudPlus","4.24")},ExpectContinue=false}};
  static string CoverPage(string value){
    var link=(value??"").Trim();
    var match=Regex.Match(link,@"\Ahttps?://tmpfiles\.org/([a-zA-Z0-9_-]{1,40}/[a-zA-Z0-9_-]{1,80}\.jpg)\z");
    return match.Success?"https://tmpfiles.org/"+match.Groups[1].Value:"";
  }
  static string PublicCoverLink(string value){
    return Regex.IsMatch(value??"", @"\Ahttps://tmpfiles\.org/dl/[0-9]{10,12}\.[a-zA-Z0-9_-]{8,64}/[a-zA-Z0-9_-]{1,40}/[a-zA-Z0-9_-]{1,80}\.jpg\z")?value:"";
  }
  // The upload returns a landing page. Read its short-lived preview URL
  // without running page scripts or following third-party redirects.
  static async Task<string> PreviewUrl(string page,CancellationToken cancel){
    using(var response=await coverServer.GetAsync(page,cancel).ConfigureAwait(false)){
      if(!response.IsSuccessStatusCode)return "";
      var html=await response.Content.ReadAsStringAsync().ConfigureAwait(false);
      var url=PublicCoverLink(Regex.Match(html,@"<img\b[^>]*\bid=""img_preview""[^>]*\bsrc=""([^""]+)""",RegexOptions.IgnoreCase).Groups[1].Value);
      return url.EndsWith(new Uri(page).AbsolutePath,StringComparison.Ordinal)?url:"";
    }
  }
  static async Task<string> UploadThumbnail(byte[] jpeg,CancellationToken cancel){
    using(var form=new MultipartFormDataContent()){
      form.Add(new StringContent("3600"),"\"expire\"");
      var part=new ByteArrayContent(jpeg);
      part.Headers.ContentType=new MediaTypeHeaderValue("image/jpeg");
      var fileName=Guid.NewGuid().ToString("N")+".jpg";
      part.Headers.ContentDisposition=new ContentDispositionHeaderValue("form-data"){Name="\"file\"",FileName="\""+fileName+"\""};
      form.Add(part);
      using(var response=await coverServer.PostAsync("https://tmpfiles.org/api/v1/upload",form,cancel).ConfigureAwait(false)){
        if(!response.IsSuccessStatusCode)return "";
        var result=Newtonsoft.Json.Linq.JObject.Parse(await response.Content.ReadAsStringAsync().ConfigureAwait(false));
        return (string)result["status"]=="success"?CoverPage((string)result["data"]?["url"]):"";
      }
    }
  }

  // Session only. Track IDs and tag revisions never leave this process.
  sealed class CoverLink { public string page="",url=""; public DateTime until,refresh; }
  readonly Dictionary<string,CoverLink> coverLinks=new Dictionary<string,CoverLink>();
  CancellationTokenSource coverUpload;
  string uploadKey;
  void CancelCoverUpload(){
    var operation=coverUpload;
    coverUpload=null;uploadKey=null;
    operation?.Cancel();
  }
  string LocalDiscordArt(Track t,DateTime now){
    if(!options.enabled||!options.localCovers||!discordReady||!diskSource)return "";
    var item=library.Find(i=>i.artwork&&t.path=="local:"+i.id);
    var key=item==null?null:item.id+"/"+item.revision;
    if(uploadKey!=key)CancelCoverUpload();
    if(item==null)return "";
    if(!coverLinks.TryGetValue(key,out var link)||now>=link.until)link=new CoverLink();
    if(now<link.refresh)return link.url;
    if(coverUpload==null){
      uploadKey=key;
      coverUpload=new CancellationTokenSource();
      _=PrepareCover(item,key,link,coverUpload);
    }
    return link.url;
  }

  async Task PrepareCover(LocalItem item,string key,CoverLink link,CancellationTokenSource operation){
    var token=operation.Token;
    bool Current()=>!token.IsCancellationRequested&&!closing&&discordReady&&options.enabled&&options.localCovers&&
      diskSource&&status.playing&&status.local&&status.path=="local:"+item.id&&library.Contains(item);
    string url="";
    try{
      // Don't publish the intermediate covers when skipping several songs.
      await Task.Delay(1100,token);
      if(!Current())return;
      if(link.page==""){
        var jpeg=await LocalArt(item,512);
        if(!Current())return;
        if(jpeg!=null&&jpeg.Length>0&&jpeg.Length<=1024*1024)
          link.page=await UploadThumbnail(jpeg,token);
        link.until=DateTime.UtcNow.AddMinutes(link.page==""?2:55);
      }
      if(Current()&&link.page!="")url=await PreviewUrl(link.page,token);
    }catch(OperationCanceledException){}catch(HttpRequestException){}catch(IOException){}
    catch(Exception){ /* A bad picture or network failure must not stop playback. */ }
    finally{
      if(coverUpload==operation){
        coverUpload=null;uploadKey=null;
        if(Current()){
          var now=DateTime.UtcNow;
          foreach(var old in coverLinks.Where(p=>p.Value.until<=now).Select(p=>p.Key).ToArray())coverLinks.Remove(old);
          if(link.until<=now)link.until=now.AddMinutes(2);
          link.url=url;link.refresh=now.AddMinutes(url==""?1:4);
          coverLinks[key]=link;
          if(url!="")RequestClockSync();
        }
      }
      operation.Dispose();
    }
  }
}

