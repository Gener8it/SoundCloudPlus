using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Interop;
using Microsoft.Web.WebView2.Core;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

partial class Player {
  Task<SongWords.Result> SearchGenius(string title,string artist,int duration,CancellationToken cancel){
    return main.Dispatcher.InvokeAsync(()=>GeniusSearch.Read(env,new WindowInteropHelper(main).Handle,title,artist,duration,cancel)).Task.Unwrap();
  }
}

static class GeniusSearch {
  const string Cards=@"(()=>{
    if(location.hostname!=='genius.com'||location.pathname!=='/search')return [];
    return Array.from(document.querySelectorAll('a.mini_card[href$=""-lyrics""]')).slice(0,30).map(a=>({
      path:a.pathname,title:a.querySelector('.mini_card-title')?.textContent?.trim(),
      artist:a.querySelector('.mini_card-subtitle')?.textContent?.trim()
    }))
  })()";
  const string Song=@"(()=>{
    if(location.hostname!=='genius.com')return null;
    const boxes=Array.from(document.querySelectorAll('[data-lyrics-container=true]'));
    if(!boxes.length)return null;
    const words=boxes.map(box=>{
      const copy=box.cloneNode(true);
      copy.querySelectorAll('script,style,noscript,svg,button,aside,form,iframe,[hidden],[class*=""LyricsHeader""],[class*=""ContributorsCredit""],[class*=""LyricsFooter""],[class*=""Lyrics__Ad""],[class*=""Annotation__""],[data-exclude-from-selection]').forEach(x=>x.remove());
      copy.querySelectorAll('br').forEach(x=>x.replaceWith('\n'));
      return copy.textContent.trim()
    }).filter(Boolean).join('\n\n');
    return {path:location.pathname,words:words.slice(0,50001)}
  })()";
  static bool Allowed(string url){
    return Uri.TryCreate(url,UriKind.Absolute,out var u)&&u.Scheme=="https"&&u.Host=="genius.com"&&u.IsDefaultPort&&
      (u.AbsolutePath=="/search"||SongPath(u.AbsolutePath));
  }
  static bool SongPath(string path)=>path!=null&&Regex.IsMatch(path,@"^/[\p{L}\d%._~'-]{1,280}-lyrics$");
  public static async Task<SongWords.Result> Read(CoreWebView2Environment env,IntPtr parent,string title,string artist,int duration,CancellationToken cancel){
    CoreWebView2Controller controller=null;
    using(var limit=CancellationTokenSource.CreateLinkedTokenSource(cancel)){
      limit.CancelAfter(9500);
      var ct=limit.Token;
      try{
        ct.ThrowIfCancellationRequested();
        var profile=env.CreateCoreWebView2ControllerOptions();
        profile.ProfileName="SongWords";profile.IsInPrivateModeEnabled=true;
        controller=await env.CreateCoreWebView2ControllerAsync(parent,profile);
        controller.IsVisible=false;
        controller.Bounds=new System.Drawing.Rectangle(0,0,1100,800);
        var page=controller.CoreWebView2;
        page.IsMuted=true;
        page.Settings.IsWebMessageEnabled=false;
        page.Settings.AreHostObjectsAllowed=false;
        page.Settings.AreDefaultScriptDialogsEnabled=false;
        page.NewWindowRequested+=(s,e)=>e.Handled=true;
        page.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
        page.DownloadStarting+=(s,e)=>e.Cancel=true;
        page.NavigationStarting+=(s,e)=>{if(!Allowed(e.Uri))e.Cancel=true;};
        ct.ThrowIfCancellationRequested();
        page.Navigate("https://genius.com/search?q="+Uri.EscapeDataString(artist+" "+title));
        string path=null;
        for(int pass=0;pass<21;pass++){
          await Task.Delay(235,ct);
          var raw=await page.ExecuteScriptAsync(Cards);
          if(raw=="null")continue;
          var cards=JArray.Parse(raw);
          var hits=cards.OfType<JObject>().Where(x=>SongPath((string)x["path"])&&
              SongWords.GeniusNames(title,artist,(string)x["title"],(string)x["artist"]))
              .Select(x=>(string)x["path"]).Distinct().ToList();
          if(hits.Count>1)return null;
          if(hits.Count==1){path=hits[0];break;}
          if(cards.Count>0&&pass>=6)return null;
        }
        if(path==null)return null;
        ct.ThrowIfCancellationRequested();
        page.Navigate("https://genius.com"+path);
        string previous=null;
        for(int pass=0;pass<23;pass++){
          await Task.Delay(220,ct);
          var response=await page.ExecuteScriptAsync(Song);
          if(response=="null")continue;
          var data=JObject.Parse(response);
          var text=(string)data["words"];
          if((string)data["path"]!=path||string.IsNullOrWhiteSpace(text))continue;
          if(previous!=text){previous=text;continue;}
          return SongWords.GeniusText(text,duration);
        }
        return null;
      }finally{controller?.Close();}
    }
  }
}
