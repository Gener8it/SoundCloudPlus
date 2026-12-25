using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Net.Http;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Threading;
using DiscordRPC;
using Forms=System.Windows.Forms;

partial class Player {
  const string DefaultDiscordId="1585121286579818539";
  sealed class PresenceOptions {
    public string applicationId {get;set;}=DefaultDiscordId;
    public string imageKey {get;set;}="app_icon1";
    public bool enabled {get;set;}=false;
    public bool localCovers {get;set;}=false;
  }
  readonly string discordFile=Path.Combine(Path.GetDirectoryName(data),"discord.json");
  PresenceOptions options=new PresenceOptions();
  DiscordRpcClient rpc;
  volatile bool discordReady;
  Forms.ToolStripMenuItem discordToggle;
  volatile string rpcState="Выключено";
  string sentTrack="",reportedDiscord;
  readonly DispatcherTimer clockTimer=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(240)};
  double sentRate,sentDuration;
  DateTime started,changed;
  bool validId=>Regex.IsMatch(options.applicationId??"",@"^[1-9][0-9]{16,19}$")&&ulong.TryParse(options.applicationId,out _);

  void InitDiscord(Forms.ContextMenuStrip menu){
    try{if(File.Exists(discordFile))options=json.Deserialize<PresenceOptions>(File.ReadAllText(discordFile))??new PresenceOptions();}catch{}
    if(!validId)options.applicationId=DefaultDiscordId;
    clockTimer.Tick+=async(s,e)=>{
      clockTimer.Stop();
      if(refreshing){RequestClockSync();return;}
      if(!closing&&options.enabled)await Sync();
    };
    discordToggle=new Forms.ToolStripMenuItem("Discord Rich Presence");
    discordToggle.Click+=(s,e)=>SwitchDiscord();
    menu.Items.Add(discordToggle);
    AddLocalCoverToggle(menu);
    ConfigureDiscord();
  }
  // Coalesce a slider drag. Read the current player again when it settles,
  // even if the last periodic read was still in flight.
  void RequestClockSync(){
    if(!options.enabled||closing)return;
    clockTimer.Stop();clockTimer.Start();
  }
  void SwitchDiscord(){
    if(closing)return;
    options.enabled=!options.enabled;
    try{Directory.CreateDirectory(Path.GetDirectoryName(discordFile));File.WriteAllText(discordFile,json.Serialize(options));}
    catch{options.enabled=!options.enabled;MessageBox.Show(T("Не удалось сохранить настройки Discord."));return;}
    ConfigureDiscord();
    ReportDiscord();
    if(options.enabled)RequestClockSync();
  }
  void ConfigureDiscord(){
    CloseDiscord();
    reportedDiscord=null;
    discordToggle.Checked=validId&&options.enabled;
    if(!validId){rpcState="Нужен Application ID";return;}
    if(!options.enabled){rpcState="Выключено";return;}
    try{
      rpcState="Подключение…";
      var client=new DiscordRpcClient(options.applicationId){SkipIdenticalPresence=false};
      rpc=client;
      client.OnReady+=(s,e)=>{if(rpc==client){discordReady=true;rpcState="Подключено";}};
      client.OnConnectionFailed+=(s,e)=>{if(rpc==client){discordReady=false;rpcState="Ожидание Discord";}};
      client.OnClose+=(s,e)=>{if(rpc==client){discordReady=false;rpcState="Ожидание Discord";}};
      client.OnError+=(s,e)=>{if(rpc==client)rpcState="Ошибка Discord RPC";};
      client.OnPresenceUpdate+=(s,e)=>{if(rpc==client)rpcState="Подключено";};
      if(!client.Initialize())rpcState="Не удалось подключиться";
    }catch{CloseDiscord();rpcState="Ошибка подключения";}
  }
  void CloseDiscord(){
    clockTimer.Stop();
    var c=rpc;rpc=null;
    discordReady=false;CancelCoverUpload();
    try{if(c!=null&&c.IsInitialized&&sentTrack!="")c.ClearPresence();}catch{}
    try{c?.Dispose();}catch{}
    sentTrack="";
  }
  static string ClipPresence(string s){
    s=Regex.Replace(s??"","\\s+"," ").Trim();
    if(Encoding.UTF8.GetByteCount(s)<=128)return s;
    int len=Math.Min(s.Length,125);
    while(len>0&&(char.IsHighSurrogate(s[len-1])||Encoding.UTF8.GetByteCount(s.Substring(0,len))>125))len--;
    return s.Substring(0,len)+"…";
  }
  // Only public artwork URLs are eligible. Never forward cookies, signed queries or profile links.
  static readonly HttpClient artworkHttp=new HttpClient(new HttpClientHandler{SslProtocols=System.Security.Authentication.SslProtocols.Tls12,UseCookies=false,AllowAutoRedirect=false}){
    Timeout=TimeSpan.FromSeconds(2)
  };
  static string ArtworkSource(string src){
    if(!Uri.TryCreate(src,UriKind.Absolute,out var uri)||uri.Scheme!="https"||!uri.IsDefaultPort||
       !string.IsNullOrEmpty(uri.UserInfo)||!Regex.IsMatch(uri.Host,@"^i[0-9]+\.sndcdn\.com$")||
       !Regex.IsMatch(uri.AbsolutePath,@"^/artworks-[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$",RegexOptions.IgnoreCase))return "";
    var url=uri.GetLeftPart(UriPartial.Path);
    return url.Length<=245?url:"";
  }
  static async Task<bool> IsArtworkAvailable(string url){
    try{
      using(var request=new HttpRequestMessage(HttpMethod.Head,url))
      using(var response=await artworkHttp.SendAsync(request,HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false)){
        return response.IsSuccessStatusCode&&response.Content?.Headers.ContentType?.MediaType?.StartsWith("image/",StringComparison.OrdinalIgnoreCase)==true;
      }
    }catch(HttpRequestException){return false;}catch(TaskCanceledException){return false;}
  }
  static async Task<string> ResolveArtwork(string src){
    var url=ArtworkSource(src);
    if(url=="")return "";
    var large=Regex.Replace(url,@"-(?:t\d+x\d+|large|small|badge|tiny|original|crop|mini)(?=\.[^.]+$)","-t500x500");
    if(await IsArtworkAvailable(large).ConfigureAwait(false))return large;
    return large!=url&&await IsArtworkAvailable(url).ConfigureAwait(false)?url:"";
  }
  // Keep the lookup off the UI thread. Only use the task for the current artwork,
  // even when an older request completes after a skip.
  string pendingSource;
  Task<string> pendingArt;
  DateTime requestedAt;
  string ArtworkFor(Track t,DateTime now){
    string src=ArtworkSource(t.cover);
    if(src=="")return "";
    if(pendingSource!=src||pendingArt==null){
      pendingSource=src;requestedAt=now;
      pendingArt=Task.Run(()=>ResolveArtwork(src));
    }
    if(pendingArt.Status==TaskStatus.RanToCompletion)return pendingArt.Result;
    return !pendingArt.IsCompleted&&(now-requestedAt).TotalSeconds<1.5?null:"";
  }
  // The WebView supplies playback seconds, already adjusted for FX.
  static Timestamps PlaybackClock(Track t,DateTime now){
    var anchor=now;
    if(t.sampledAt>0&&Math.Abs(new DateTimeOffset(now).ToUnixTimeMilliseconds()-t.sampledAt)<3000)
      anchor=DateTimeOffset.FromUnixTimeMilliseconds(t.sampledAt).UtcDateTime;
    var start=anchor.AddSeconds(-t.playSeconds);
    return new Timestamps{Start=start,End=t.totalSeconds>0?(DateTime?)start.AddSeconds(t.totalSeconds):null};
  }
  static RichPresence Activity(Track t,Timestamps clock,string key,string artwork=""){
    return new RichPresence{
      Type=ActivityType.Listening,StatusDisplay=StatusDisplayType.Details,
      Details=ClipPresence(t.title),State=ClipPresence(string.IsNullOrWhiteSpace(t.artist)?(t.local?T("Локальные файлы"):"SoundCloud"):t.artist),
      Timestamps=clock,
      Assets=string.IsNullOrEmpty(artwork)
        ?new Assets{LargeImageKey=key,LargeImageText="SoundCloud+"}
        :new Assets{LargeImageKey=artwork,LargeImageText=ClipPresence(t.title)}
    };
  }
  void SyncDiscord(Track t){
    var client=rpc;
    if(client==null)return;
    try{
      if(!t.local||!t.playing||!discordReady||!options.localCovers)CancelCoverUpload();
      if(!t.playing||string.IsNullOrWhiteSpace(t.title)){
        if(sentTrack!=""){client.ClearPresence();sentTrack="";}
        return;
      }
      if(clockTimer.IsEnabled)return;
      var now=DateTime.UtcNow;
      var art=t.local?LocalDiscordArt(t,now):ArtworkFor(t,now);
      if(art==null)return;
      var clock=PlaybackClock(t,now);
      var start=clock.Start.Value;
      double rate=t.rate,duration=t.totalSeconds;
      string identity=t.path+"\n"+t.title+"\n"+t.artist+"\n"+art;
      if(sentTrack==identity&&rate==sentRate&&Math.Abs(duration-sentDuration)<.1){
        if(Math.Abs((start-started).TotalSeconds)<(t.precise ? .4 : 1.15/rate))return;
        if((now-changed).TotalMilliseconds<550)return;
      }
      var image=Regex.IsMatch(options.imageKey??"","^[a-zA-Z0-9_.-]{1,128}$")?options.imageKey:"app_icon1";
      client.SetPresence(Activity(t,clock,image,art));
      sentRate=rate;sentDuration=duration;
      sentTrack=identity;started=start;changed=now;
    }catch{rpcState="Ошибка обновления";}
  }
  async void ReportDiscord(){
    if(closing||core==null)return;
    var detail=json.Serialize(new {enabled=options.enabled,state=T(rpcState)});
    if(reportedDiscord==detail)return;
    try{
      if(new Uri(core.Source).Host!="soundcloud.com")return;
      reportedDiscord=detail;
      await web.ExecuteScriptAsync("window.dispatchEvent(new CustomEvent('desk-presence',{detail:"+detail+"}))");
    }catch{reportedDiscord=null;}
  }
}


