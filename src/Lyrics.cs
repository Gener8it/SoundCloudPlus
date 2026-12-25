using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

partial class Player {
  CancellationTokenSource lyricsRequest;
  DateTime lastLyricsQuery;
  async void LyricsMessage(string raw){
    if(raw.Length>160)return;
    string msg;
    try{msg=json.Deserialize<string>(raw);}catch{return;}
    if(msg=="lyrics:stop"){lyricsRequest?.Cancel();return;}
    if(!Regex.IsMatch(msg??"",@"^lyrics:\d{1,12}$"))return;
    lyricsRequest?.Cancel();
    using(var request=new CancellationTokenSource()){
      lyricsRequest=request;
      var token=request.Token;
      string key="";
      SongWords.Result result=null;
      bool failed=false;
      try{
        var wait=lastLyricsQuery.AddMilliseconds(1200)-DateTime.UtcNow;
        if(wait.TotalMilliseconds>0)await Task.Delay(wait,token);
        token.ThrowIfCancellationRequested();
        if(closing||core==null||new Uri(core.Source).Host!="soundcloud.com")return;
        var t=json.Deserialize<Track>(await web.ExecuteScriptAsync(script));
        if(t!=null&&!string.IsNullOrWhiteSpace(t.title)){
          key=t.path+"\n"+t.title+"\n"+t.artist+"\n"+t.duration;
          lastLyricsQuery=DateTime.UtcNow;
          Action<SongWords.Result> preview=partialResult=>main.Dispatcher.BeginInvoke(new Action(()=>{
            if(lyricsRequest!=request||token.IsCancellationRequested||closing||core==null)return;
            try{
              if(new Uri(core.Source).Host=="soundcloud.com")
                core.PostWebMessageAsJson(JsonConvert.SerializeObject(new {type="song-words",id=msg,key,result=partialResult,pending=true}));
            }catch(InvalidOperationException){}
          }));
          result=await Task.Run(()=>SongWords.Find(t.title,t.artist,t.path,(int)Seconds(t.duration),token,SearchGenius,preview),token);
        }
      }catch(OperationCanceledException)when(token.IsCancellationRequested){return;}
      catch{failed=true;}
      finally{if(lyricsRequest==request)lyricsRequest=null;}
      if(token.IsCancellationRequested||closing||core==null)return;
      try{
        if(new Uri(core.Source).Host=="soundcloud.com")
          core.PostWebMessageAsJson(JsonConvert.SerializeObject(new {type="song-words",id=msg,key,result,failed}));
      }catch(InvalidOperationException){}
    }
  }
}

static partial class SongWords {
  public class Line {
    public double at;
    public string text;
    public Line(string value,double time=-1){text=value;at=time;}
  }
  public class Result {
    public string source,timingSource;
    public bool synced;
    public List<Line> lines;
    public Result(string name,List<Line> data,bool sync=false){source=name;lines=data;synced=sync;}
  }
  static readonly HttpClient http=CreateClient();
  static HttpClient CreateClient(){
    var c=new HttpClient(new HttpClientHandler{
      UseCookies=false,AllowAutoRedirect=false,AutomaticDecompression=DecompressionMethods.GZip|DecompressionMethods.Deflate,
      SslProtocols=System.Security.Authentication.SslProtocols.Tls12
    }){Timeout=TimeSpan.FromSeconds(5),MaxResponseContentBufferSize=1600000};
    c.DefaultRequestHeaders.UserAgent.ParseAdd("SoundCloudDesktop/4.5 (Windows; on-demand lyrics)");
    return c;
  }
  static async Task<string> Fetch(string url,CancellationToken cancel){
    using(var res=await http.GetAsync(url,cancel).ConfigureAwait(false)){
      if(res.StatusCode==HttpStatusCode.NotFound)return "";
      res.EnsureSuccessStatusCode();
      var bytes=await res.Content.ReadAsByteArrayAsync().ConfigureAwait(false);
      return Encoding.UTF8.GetString(bytes).TrimStart('\uFEFF');
    }
  }
  static string Escape(string s)=>Uri.EscapeDataString(s);
  static string Norm(string text){
    var s=(text??"").Normalize(NormalizationForm.FormKC).ToLowerInvariant().Replace('ё','е');
    s=Regex.Replace(s,@"(?<=\p{L})['’ʼ\u200b\u200c\u200d](?=\p{L})","");
    s=Regex.Replace(s,@"\b(featuring|feat|ft)\.?\s+"," feat ");
    return Regex.Replace(s,@"[^\p{L}\p{N}]+"," ").Trim();
  }
  static string CleanTitle(string s){
    // Retain qualifiers such as remix, live, slowed, bootleg, edit and sped up.
    s=Regex.Replace(s,@"(?i)\s*[\[(](?:official (?:audio|video|music video)|lyrics?(?: video)?|prod(?:uced by)?\.?\s+[^\]\)]{1,65}|официальный клип)[\])]\s*$","").Trim();
    if(!version.IsMatch(s))s=Regex.Replace(s,@"(?i)\s+(?:[-–—•|]\s*)?(?:prod(?:uced)?\.?\s+(?:by\s+)?|prod\.\s*)@?[\p{L}\d_.$-]+(?:\s*(?:&|,|\+|x)\s*@?[\p{L}\d_.$-]+){0,3}\s*$","").Trim();
    return s;
  }
  static bool Matches(string a,string b)=>!string.IsNullOrWhiteSpace(a)&&Norm(a)==Norm(b);
  static readonly Regex mark=new Regex(@"(?i)^\s*[\[({«#*_\-]*\s*(?:(?:song\s+)?lyrics?|текст(?:\s+(?:песни|трека))?|слова песни|текстовка|lyric[s]? below|letra|paroles)(?:\s+[«""“][^»""”]+[»""”])?\s*[\])}»:_*\-–—⬇↓]*\s*$");
  static readonly Regex section=new Regex(@"(?i)^\s*[\[(]?\s*(?:verse|pre[- ]?chorus|chorus|refrain|hook|intro|bridge|outro|interlude|instrumental|куплет|предприпев|припев|бридж|проигрыш|вступление|аутро|интро|рефрен)(?:\s+\d+)?(?:\s*[:\-—]\s*[^\]\)]{1,64})?\s*[\])]?\s*:?\s*$");
  static readonly Regex promo=new Regex(@"(?i)(?:https?://|www\.|(?:^|\s)[@#]\w|(?:^|\s)\S+\.(?:ru|com|net|org|io|me|link|gg|cc)(?:\b|/)|\b(?:soundcloud|spotify|youtube|telegram|instagram|tiktok|bandcamp|itunes|vk\.com|apple music|discord|follow me|out now|free download|all rights reserved|подписывай|подпишись|слушать на|все площадки|на всех площадках)\b|^[©℗]|^(?:prod(?:uced)?\.?|beat by|cover art|written by|mixed|mix(?:ing)?\s*(?:&|and|/)|master(?:ed|ing)?|recorded|release date|released by|label|music by|artwork|vocal[s]?|lyrics by|paroles de la chanson|credits|booking|stream|download|links|buy|contact|mix|сведение|мастеринг|обложка|продакшн|продюсер|реклама|музыка|автор|текст|слова)\s*(?:[:\-—]|\bby\b)|^(?:prod\.|released on |provided to |paroles de la chanson |lyrics provided |translated by |contributor[s]?\b))");
  static readonly Regex stamp=new Regex(@"\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]");
  static readonly Regex lrcMeta=new Regex(@"(?i)^\[(?:ar|al|ti|au|by|offset|re|ve|length|tool|id):.*\]$");
  static string Tidy(string line){
    line=Regex.Replace(line,@"<\d{1,3}:\d\d(?:\.\d{1,3})?>|</?(?:i|b|em|strong|br)\s*/?>","",RegexOptions.IgnoreCase);
    line=Regex.Replace(line,@"[\u200B-\u200F\uFEFF\u00AD]","");
    return Regex.Replace(line,@"\s+"," ").Trim();
  }
  static bool Good(List<Line> lines){
    var words=lines.Where(l=>l.text.Length>0).Select(l=>l.text).ToArray();
    if(words.Length<5||words.Length>480||words.Sum(s=>s.Length)<70||words.Any(s=>s.Length>280))return false;
    if(words.Select(Norm).Distinct().Count()<4)return false;
    if(words.Count(s=>s.Length>130)>words.Length/5)return false;
    if(words.Count(s=>Regex.IsMatch(s,@"\p{L}"))<words.Length*.85)return false;
    return !words.Any(s=>Regex.IsMatch(s,@"(?i)^(?:no lyrics|lyrics (?:are )?(?:not available|not found)|instrumental|нет текста|текст не найден|описание трека|треклист|tracklist)\b"));
  }
  public static List<Line> Plain(string value,bool description=false){
    if(string.IsNullOrWhiteSpace(value)||value.Length>50000)return null;
    var parts=value.Replace("\r\n","\n").Replace('\r','\n').Split('\n').Select(Tidy).ToArray();
    int heading=Array.FindIndex(parts,x=>mark.IsMatch(x));
    int firstSection=Array.FindIndex(parts,x=>section.IsMatch(x));
    int start=heading>=0?heading+1:firstSection>=0?firstSection:0;
    var lines=new List<Line>();
    int labels=0;bool gap=false;
    for(int i=start;i<parts.Length;i++){
      string s=parts[i];
      if(stamp.IsMatch(s))s=stamp.Replace(s,"").Trim();
      if(section.IsMatch(s)){labels++;gap=true;continue;}
      if(s==""||mark.IsMatch(s)||lrcMeta.IsMatch(s)||Regex.IsMatch(s,@"^[\-—_=*~\s·.♪♫]+$")){gap=true;continue;}
      if(promo.IsMatch(s)||Regex.IsMatch(s,@"^\[[^\]]{1,70}\]$|^\d{1,2}:\d\d\s|^[\d.]+\s*[-–—]\s|^(?:\d+\.?\s*)?Embed$")){
        if(description&&lines.Count>=5)break;
        continue;
      }
      if(!Regex.IsMatch(s,@"\p{L}"))continue;
      if(gap&&lines.Count>0)lines.Add(new Line(""));
      gap=false;lines.Add(new Line(s));
    }
    if(!Good(lines))return null;
    if(description){
      var content=lines.Where(x=>x.text!="").Select(x=>x.text).ToArray();
      var unique=content.Select(Norm).Distinct().Count();
      if(heading<0&&labels<2){
        // No heading: require an actual repeated refrain and clear stanza breaks.
        if(content.Length<14||content.Length-unique<3||lines.Count-content.Length<2||content.Average(s=>s.Length)>65)return null;
      }
      if(content.Length<7||content.Sum(s=>s.Length)<105||content.Count(s=>s.Contains(" "))<content.Length*.60)return null;
      if(content.Count(s=>Regex.IsMatch(s,@"^\d+[\.\)]|[:|•]|\s[-–—]\s"))>content.Length*.30)return null;
    }
    return lines;
  }
  public static List<Line> Synced(string raw,int duration){
    if(duration<=0||string.IsNullOrWhiteSpace(raw)||raw.Length>70000)return null;
    // Public descriptions sometimes use 1:02, 01:02.30 or (01:02) in place of LRC tags.
    raw=Regex.Replace(raw,@"(?m)^[ \t]*\(?(\d{1,3}:[0-5]\d(?:[.,]\d{1,3})?)\)?[ \t]+(?:[-–—][ \t]+)?(?=\S)",
      m=>"["+m.Groups[1].Value.Replace(',','.')+"]");
    double offset=0;
    var info=Regex.Match(raw,@"(?i)\[offset:\s*([+-]?\d+)\]");
    if(info.Success){
      if(!int.TryParse(info.Groups[1].Value,out var ms)||ms < -10000||ms > 10000)return null;
      offset=ms/1000.0;
    }
    int missed=0;double previous=-1;
    var rows=new List<Line>();
    foreach(var original in raw.Split('\n')){
      var line=original.Trim();if(line==""||lrcMeta.IsMatch(line))continue;
      var times=stamp.Matches(line);
      if(times.Count==0||times[0].Index!=0){
        if(!section.IsMatch(line)&&!mark.IsMatch(line)&&!promo.IsMatch(line)&&Regex.IsMatch(line,@"\p{L}"))missed++;
        continue;
      }
      var body=Tidy(stamp.Replace(line,""));
      if(mark.IsMatch(body)||section.IsMatch(body)||promo.IsMatch(body)||!Regex.IsMatch(body,@"\p{L}")||
         Regex.IsMatch(body,@"^(?:作词|作曲|编曲|制作人|词|曲|原唱|混音|录音|演唱|音乐制作|和声|吉他|监制|发行|出品|翻译|作詞|作曲者)\s*[:：]"))body="";
      foreach(Match m in times){
        double at=int.Parse(m.Groups[1].Value)*60+int.Parse(m.Groups[2].Value)+int.Parse(m.Groups[3].Value.PadRight(3,'0'))/1000.0-offset;
        if(at < -1 ||at>duration+2||rows.Count>=600)return null;
        if(m==times[0]){
          if(at+0.15<previous)return null;
          previous=at;
        }
        rows.Add(new Line(body,Math.Max(0,at)));
      }
    }
    if(missed>Math.Max(1,rows.Count/15))return null;
    var sorted=rows.OrderBy(r=>r.at).GroupBy(r=>r.at)
      .Select(g=>new Line(string.Join(" / ",g.Select(x=>x.text).Where(x=>x!="").Distinct()),g.Key)).ToList();
    var sung=sorted.Where(x=>x.text!="").ToArray();
    if(!Good(sorted)||sung[0].at>duration*.55||sung.Last().at<duration*.48||
       sung.Last().at-sung[0].at<Math.Min(15,duration*.3)||sung.Last().at>=duration+1)return null;
    if(sung.Skip(1).Where((l,i)=>l.at-sung[i].at<.35).Count()>sung.Length/6)return null;
    return sorted;
  }
  static bool Agree(List<Line> a,List<Line> b){
    var x=new HashSet<string>(a.Where(l=>l.text!="").Select(l=>Norm(l.text)));
    var y=new HashSet<string>(b.Where(l=>l.text!="").Select(l=>Norm(l.text)));
    return x.Intersect(y).Count()>=.55*Math.Min(x.Count,y.Count);
  }
  public static Result Description(string html,string path,int duration){
    if(string.IsNullOrEmpty(html))return null;
    var article=Regex.Match(html,@"(?si)<article\b[^>]*MusicRecording[^>]*>(.*?)</article>");
    if(!article.Success)return null;
    var source=article.Groups[1].Value;
    var link=Regex.Match(source,@"<a\s+itemprop=""url""\s+href=""([^""]+)""",RegexOptions.IgnoreCase);
    if(!link.Success||WebUtility.HtmlDecode(link.Groups[1].Value).TrimEnd('/')!=path)return null;
    var data=Regex.Match(source,@"<meta\s+itemprop=""description""\s+content=""([^""]+)""",RegexOptions.IgnoreCase);
    if(!data.Success)return null;
    var text=WebUtility.HtmlDecode(data.Groups[1].Value);
    if(Regex.IsMatch(text,@"(?im)^\s*(?:track\s*list|треклист|таймкоды треков|сетлист)\b")||
       Regex.Matches(text,@"(?m)^\s*[\[(]?\d{1,3}:\d\d[^\n]{1,90}\s[-–—]\s").Count>=4)return null;
    var start=Regex.Match(text,@"(?im)^[ \t]*(?:lyrics|текст(?: песни| трека)?|слова песни)[\s:]*$");
    if(start.Success)text=text.Substring(start.Index+start.Length);
    var timed=Synced(text,duration);
    if(timed!=null)return new Result("SoundCloud",timed,true);
    var plain=Plain(start.Success?"Lyrics:\n"+text:text,true);
    return plain==null?null:new Result("SoundCloud",plain);
  }
  static readonly Regex publicPath=new Regex(@"^/[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+$");
  static async Task<Result> FromTrack(string path,int duration,CancellationToken cancel){
    if(string.IsNullOrEmpty(path)||path.Length>350||!publicPath.IsMatch(path))return null;
    var doc=await Fetch("https://soundcloud.com"+path,cancel);
    return Description(doc,path,duration);
  }
  public static Result SelectLrc(JArray list,string title,string artist,int duration){
    if(duration<=0)return null;
    Result best=null;
    var candidates=list.OfType<JObject>().Where(x=>SameNames(title,artist,(string)x["trackName"],(string)x["artistName"])&&
      x.Value<bool?>("instrumental")!=true&&Math.Abs((x.Value<double?>("duration")??-999)-duration)<=3)
      .OrderBy(x=>Math.Abs(x.Value<double>("duration")-duration));
    foreach(var x in candidates){
      var timed=Synced((string)x["syncedLyrics"],duration);
      var plain=Plain((string)x["plainLyrics"]);
      if(timed!=null&&plain!=null&&!Agree(plain,timed))continue;
      if(timed==null&&plain==null)continue;
      var r=new Result("LRCLIB",timed??plain,timed!=null);
      if(best!=null&&!Agree(best.lines,r.lines))return null;
      if(best==null||(!best.synced&&r.synced))best=r;
    }
    return best;
  }
  static async Task<Result> FromCatalog(string title,string artist,int duration,CancellationToken cancel){
    string args="artist_name="+Escape(artist)+"&track_name="+Escape(title);
    var json=await Fetch("https://lrclib.net/api/search?"+args,cancel);
    return string.IsNullOrWhiteSpace(json)?null:SelectLrc(JArray.Parse(json),title,artist,duration);
  }
  static async Task<Result> FromOvh(string title,string artist,int duration,CancellationToken cancel){
    // The lyrics-only response carries no track identity. Verify it against the catalogue first.
    if(title.Contains("/")||artist.Contains("/")||Regex.IsMatch(title,@"(?i)\b(remix|bootleg|edit|slowed|sped up|nightcore|flip|rework|remake|live|cover|ремикс|кавер)\b"))return null;
    var doc=await Fetch("https://api.lyrics.ovh/suggest/"+Escape(artist+" "+title),cancel);
    if(string.IsNullOrWhiteSpace(doc))return null;
    var items=JObject.Parse(doc)["data"] as JArray;
    if(items==null||!items.OfType<JObject>().Any(x=>Matches((string)x["title"],title)&&Matches((string)x["artist"]?["name"],artist)&&Math.Abs((x.Value<int?>("duration")??-999)-duration)<=3))return null;
    var body=await Fetch("https://api.lyrics.ovh/v1/"+Escape(artist)+"/"+Escape(title),cancel);
    var raw=string.IsNullOrWhiteSpace(body)?null:(string)JObject.Parse(body)["lyrics"];
    var timed=Synced(raw,duration);
    if(timed!=null)return new Result("lyrics.ovh",timed,true);
    var plain=Plain(raw);
    return plain==null?null:new Result("lyrics.ovh",plain);
  }
}

