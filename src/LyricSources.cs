using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Xml;
using Newtonsoft.Json.Linq;

static partial class SongWords {
  static readonly Regex feature=new Regex(@"(?i)\s+(?:[\[(]\s*)?(?:(?:feat(?:uring)?\.?|ft\.?|при уч(?:астии)?\.?)\s+|w/\s*).{1,100}$");
  static readonly Regex version=new Regex(@"(?i)\b(?:remix|bootleg|sped up|nightcore|slowed|reverb|edit|flip|rework|remake|live|cover|ремикс|кавер|ускоренная|замедленная|instrumental)\b");
  static string BaseTitle(string s){
    var clean=CleanTitle(s??"").Trim();
    return version.IsMatch(clean)?clean:feature.Replace(clean,"").Trim();
  }
  static string Lead(string artist){
    return Regex.Split((artist??"").Trim(),@"(?i)\s*(?:,|;|、)\s*|\s+(?:feat(?:uring)?\.?|ft\.?|w/|&|x|×)\s+")[0].Trim();
  }
  static string WithoutTranslation(string label){
    if(string.IsNullOrEmpty(label)||version.IsMatch(label))return label;
    var match=Regex.Match(label,@"^(.+?)\s+\(([a-zA-Z][a-zA-Z '’!?,.&\-]{0,120})\)$");
    if(!match.Success||!Regex.IsMatch(match.Groups[1].Value,@"[\p{IsCyrillic}\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]"))return label;
    if(Regex.IsMatch(match.Groups[2].Value,@"(?i)\b(?:acoustic|demo|mix|remaster(?:ed)?|radio|extended|bonus|mono|stereo|unplugged|instrumental|version|ost)\b"))return label;
    return match.Groups[1].Value;
  }
  public static bool GeniusNames(string title,string artist,string otherTitle,string otherArtist){
    if(SameNames(title,artist,otherTitle,otherArtist))return true;
    return SameNames(title,artist,WithoutTranslation(otherTitle),WithoutTranslation(otherArtist));
  }
  public static bool SameNames(string title,string artist,string otherTitle,string otherArtist){
    if(string.IsNullOrWhiteSpace(otherTitle)||string.IsNullOrWhiteSpace(otherArtist))return false;
    bool sameArtist=Matches(artist,otherArtist)||Matches(artist,Lead(otherArtist))||Matches(Lead(artist),otherArtist);
    return sameArtist&&Matches(BaseTitle(title),BaseTitle(otherTitle));
  }
  public static Result GeniusText(string text,int duration){
    if(string.IsNullOrWhiteSpace(text)||text.Length>50000)return null;
    text=Regex.Replace(text,@"(?im)^\s*(?:\d+\s+Contributors?|You might also like|Read More|.*? Lyrics|Embed|\[Текст песни [^\]]*\])\s*$","");
    text=Regex.Replace(text,@"(?i)\d*Embed\s*$","");
    var timed=Synced(text,duration);
    if(timed!=null)return new Result("Genius",timed,true);
    var plain=Plain(text);
    return plain==null?null:new Result("Genius",plain);
  }
  static Result LrcText(string source,string raw,int duration){
    if(string.IsNullOrWhiteSpace(raw))return null;
    var lines=Synced(raw,duration);
    if(lines==null)return null;
    return new Result(source,lines,true);
  }
  internal static async Task<Result> NetEase(string title,string artist,int duration,CancellationToken cancel){
    var url="https://music.163.com/api/search/get?type=1&limit=12&offset=0&s="+Escape(artist+" "+title);
    var list=JObject.Parse(await Fetch(url,cancel))["result"]?["songs"] as JArray;
    if(list==null)return null;
    var songs=list.OfType<JObject>().Where(x=>
      SameNames(title,artist,(string)x["name"],(string)x["artists"]?.First?["name"])&&
      Math.Abs((x.Value<long?>("duration")??0)/1000d-duration)<=3)
      .OrderBy(x=>Math.Abs(x.Value<long>("duration")/1000d-duration)).Take(2);
    foreach(var item in songs){
      long id=item.Value<long>("id");if(id<=0)continue;
      var response=JObject.Parse(await Fetch("https://music.163.com/api/song/lyric?lv=1&kv=-1&tv=-1&id="+id,cancel));
      var found=LrcText("NetEase",(string)response["lrc"]?["lyric"],duration);
      if(found!=null)return found;
    }
    return null;
  }
  internal static async Task<Result> Kugou(string title,string artist,int duration,CancellationToken cancel){
    var url="https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword="+Escape(artist+" "+title)+"&duration="+duration*1000;
    var list=JObject.Parse(await Fetch(url,cancel))["candidates"] as JArray;
    if(list==null)return null;
    var items=list.OfType<JObject>().Where(x=>
      SameNames(title,artist,(string)x["song"],(string)x["singer"])&&
      Math.Abs((x.Value<long?>("duration")??0)/1000d-duration)<=3)
      .OrderBy(x=>Math.Abs(x.Value<long>("duration")/1000d-duration)).Take(2);
    foreach(var item in items){
      var id=(string)item["id"];var key=(string)item["accesskey"];
      if(!Regex.IsMatch(id??"",@"^\d{1,22}$")||string.IsNullOrEmpty(key)||key.Length>240)continue;
      var address="https://lyrics.kugou.com/download?ver=1&client=pc&id="+id+"&accesskey="+Escape(key)+"&fmt=lrc&charset=utf8";
      var body=(string)JObject.Parse(await Fetch(address,cancel))["content"];
      if(string.IsNullOrEmpty(body)||body.Length>110000)continue;
      var found=LrcText("KuGou",Encoding.UTF8.GetString(Convert.FromBase64String(body)).TrimStart('\uFEFF'),duration);
      if(found!=null)return found;
    }
    return null;
  }
  static double TimeValue(string raw){
    if(string.IsNullOrEmpty(raw))return -1;
    var ms=raw.EndsWith("ms",StringComparison.Ordinal);
    var parts=raw.TrimEnd('s','m').Split(':');
    if(parts.Length>3)return -1;
    double v=0;
    foreach(var p in parts){
      if(!double.TryParse(p,NumberStyles.AllowDecimalPoint,CultureInfo.InvariantCulture,out double n)||n<0||n>10000000)return -1;
      v=v*60+n;
    }
    return ms?v/1000:v;
  }
  public static Result Ttml(string raw,int duration){
    if(string.IsNullOrEmpty(raw)||raw.Length>700000)return null;
    var doc=new XmlDocument{PreserveWhitespace=true,XmlResolver=null};
    var settings=new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=700000};
    using(var reader=XmlReader.Create(new StringReader(raw),settings))doc.Load(reader);
    var body=doc.SelectSingleNode("//*[local-name()='body']") as XmlElement;
    if(body==null)return null;
    double length=TimeValue(body.GetAttribute("dur"));
    if(length>0&&Math.Abs(duration-length)>3)return null;
    var lrc=new StringBuilder();
    foreach(XmlElement p in body.SelectNodes(".//*[local-name()='p']")){
      string begin=p.GetAttribute("begin");
      if(begin=="")begin=(p.SelectSingleNode(".//*[@begin]") as XmlElement)?.GetAttribute("begin");
      var at=TimeValue(begin);
      if(at<0||at>duration+2)return null;
      var str=Tidy(p.InnerText);
      if(str=="")continue;
      int ms=(int)Math.Round(at*1000);
      lrc.AppendFormat(CultureInfo.InvariantCulture,"[{0:00}:{1:00}.{2:000}]",ms/60000,ms/1000%60,ms%1000).AppendLine(str);
    }
    return LrcText("Better Lyrics",lrc.ToString(),duration);
  }
  internal static async Task<Result> Better(string title,string artist,int duration,CancellationToken cancel){
    var doc=await Fetch("https://api.betterlyrics.org/getLyrics?s="+Escape(title)+"&a="+Escape(artist)+"&d="+duration,cancel);
    return Ttml((string)JObject.Parse(doc)["ttml"],duration);
  }

  // Ordered word trigrams tolerate line wraps, punctuation and split backing vocals.
  static HashSet<string> Sequences(Result r){
    var tokens=Norm(string.Join(" ",r.lines.Select(l=>l.text))).Split(' ');
    var groups=new HashSet<string>();
    for(int i=2;i<tokens.Length;i++)groups.Add(tokens[i-2]+" "+tokens[i-1]+" "+tokens[i]);
    return groups;
  }
  static bool Compatible(Result x,Result y){
    if(Agree(x.lines,y.lines)&&Math.Min(x.lines.Count,y.lines.Count)>=.55*Math.Max(x.lines.Count,y.lines.Count))return true;
    var a=Sequences(x);var b=Sequences(y);
    return Math.Min(a.Count,b.Count)>=10&&a.Intersect(b).Count()>=.68*Math.Max(a.Count,b.Count);
  }
  public static Result WithTiming(Result reference,Result timing){
    if(reference==null||reference.synced||timing==null||!timing.synced||!Compatible(reference,timing))return null;
    // Keep spelling from the reference only when all lyric lines align in order.
    var original=reference.lines.Where(l=>l.text!="").ToList();
    var timed=timing.lines.Where(l=>l.text!="").ToList();
    if(original.Count!=timed.Count||!original.Select(l=>Norm(l.text)).SequenceEqual(timed.Select(l=>Norm(l.text))))return timing;
    int pos=0;
    var rows=timing.lines.Select(l=>new Line(l.text==""?"":original[pos++].text,l.at)).ToList();
    return new Result(reference.source,rows,true){timingSource=timing.source};
  }
  static async Task<Result> Guard(Func<Task<Result>> call,CancellationToken ct){
    try{return await call().ConfigureAwait(false);}
    catch{ct.ThrowIfCancellationRequested();return null;}
  }
  public static async Task<Result> Find(string title,string artist,string path,int duration,CancellationToken cancel,
    Func<string,string,int,CancellationToken,Task<Result>> genius=null,Action<Result> preview=null){
    var split=Regex.Split(title,@"\s+[-–—]\s+");
    if(split.Length==2&&(Matches(split[0],artist)||Matches(split[0],Lead(artist))))title=split[1];
    title=CleanTitle(title);
    bool external=duration>=20&&duration<=1800&&Norm(title).Length>0&&Norm(artist).Length>0&&title.Length<=180&&artist.Length<=120&&
      !Regex.IsMatch(title+artist,@"(?i)https?://|www\.|@|[\\?]")&&!Regex.IsMatch(title,@"(?i)\b(instrumental|инструментал|karaoke|караоке|type beat|dj set)\b");
    using(var linked=CancellationTokenSource.CreateLinkedTokenSource(cancel)){
      linked.CancelAfter(14400);
      var ct=linked.Token;
      Result primary=null,second=null,plain=null,better=null;
      bool shown=false;
      try{
        var desc=Guard(()=>FromTrack(path,duration,ct),ct);
        if(!external)return await desc;
        var catalog=Guard(()=>FromCatalog(title,artist,duration,ct),ct);
        var queryTitle=BaseTitle(title);
        var queryArtist=Regex.Replace(Lead(artist),@"(?:\s+#[\p{L}\d_]+)+\s*$","").Trim();
        var credited=Regex.Replace(queryArtist,@"(?i)\s+[\[(]?(?:archive|архив)[\])]?$","").Trim();
        if(credited.Length>=3)queryArtist=credited;
        if(queryTitle.Length==0||queryArtist.Length==0){queryArtist=artist;queryTitle=title;}
        var first=Task.WhenAll(desc,catalog);
        await Task.WhenAny(first,Task.Delay(900,ct));
        ct.ThrowIfCancellationRequested();
        if(first.IsCompleted){
          var ready=await first;
          if(ready[0]?.synced==true)return ready[0];
          if(ready[1]?.synced==true&&(ready[0]==null||Compatible(ready[0],ready[1])))return ready[1];
          primary=ready[0]??ready[1];
          if(primary!=null){shown=true;preview?.Invoke(primary);}
        }
        // Never stop at an untimed answer. Run independent fallbacks concurrently.
        var calls=new List<Task<Result>>{
          Guard(()=>NetEase(queryTitle,queryArtist,duration,ct),ct),
          Guard(()=>Kugou(queryTitle,queryArtist,duration,ct),ct),
          Guard(()=>Better(queryTitle,queryArtist,duration,ct),ct)
        };
        if(genius!=null)calls.Add(Guard(()=>genius(queryTitle,queryArtist,duration,ct),ct));
        if(queryTitle!=title||queryArtist!=artist)calls.Add(Guard(()=>FromCatalog(queryTitle,queryArtist,duration,ct),ct));
        if(primary==null)calls.Add(Guard(()=>FromOvh(queryTitle,queryArtist,duration,ct),ct));
        var sources=await first;
        primary=sources[0]??sources[1];
        if(primary?.synced==true)return primary;
        if(sources[1]?.synced==true&&Compatible(primary,sources[1]))return sources[1];
        if(!shown&&primary!=null){shown=true;preview?.Invoke(primary);}
        while(calls.Count>0){
          ct.ThrowIfCancellationRequested();
          var finished=await Task.WhenAny(calls);
          calls.Remove(finished);
          var item=await finished;if(item==null)continue;
          if(item.source=="Better Lyrics")better=item;
          else if(item.synced){
            if(primary==null)return item;
            var merged=WithTiming(primary,item);
            if(merged!=null)return merged;
            continue;
          }else if(item.source=="Genius")second=item;
          else plain=item;
          var reference=primary??second??plain;
          if(reference==null)continue;
          if(!shown){shown=true;preview?.Invoke(reference);}
          // TTML lookup is fuzzy and returns no artist. Require corroborating text.
          var combined=WithTiming(reference,better);
          if(combined!=null)return combined;
        }
      }catch(OperationCanceledException)when(!cancel.IsCancellationRequested){}
      finally{linked.Cancel();}
      cancel.ThrowIfCancellationRequested();
      if(primary!=null)return primary;
      if(second!=null&&plain!=null&&!Compatible(second,plain))return null;
      return second??plain;
    }
  }
}
