using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Media.Imaging;
using Microsoft.Web.WebView2.Core;

partial class Player {
 public class LocalItem {
   public string id,file,title,artist,album,albumArtist,genre,composer,comment,publisher,copyright,remixer,isrc,key,revision;
   public uint year,track,tracks,disc,discs,bpm;
   public int bitrate,hz;
   public bool artwork;
   public string source;
   public double seconds;
 }
 static string Revision(FileInfo f)=>f.LastWriteTimeUtc.Ticks.ToString("x")+"-"+f.Length.ToString("x");
 static string Field(string value,int max=512){
   value=(value??"").Trim().Replace("\0","");
   if(value.Length<=max)return value;
   return value.Substring(0,char.IsHighSurrogate(value[max-1])?max-1:max);
 }
 static TagLib.IPicture Front(TagLib.Tag tag){
   return tag.Pictures.Where(p=>p!=null&&p.Type!=TagLib.PictureType.NotAPicture&&p.Data!=null&&p.Data.Count>0&&p.Data.Count<=24*1024*1024)
     .OrderByDescending(p=>p.Type==TagLib.PictureType.FrontCover).FirstOrDefault();
 }
 static LocalItem ReadInfo(string path,string id,string revision,ref object shell){
   var t=new LocalItem{id=id,file=path,title=Path.GetFileNameWithoutExtension(path),artist="",revision=revision};
   int dash=t.title.IndexOf(" - ",StringComparison.Ordinal);
   if(dash>0&&dash+3<t.title.Length){t.artist=t.title.Substring(0,dash);t.title=t.title.Substring(dash+3);}
   try{
     using(var media=TagLib.File.Create(path)){
       var tag=media.Tag;
       if(!String.IsNullOrWhiteSpace(tag.Title))t.title=Field(tag.Title);
       t.albumArtist=Field(tag.JoinedAlbumArtists);
       if(!String.IsNullOrWhiteSpace(tag.JoinedPerformers))t.artist=Field(tag.JoinedPerformers);
       else if(t.albumArtist!="")t.artist=t.albumArtist;
       t.album=Field(tag.Album);t.year=tag.Year;t.genre=Field(tag.JoinedGenres);
       t.track=tag.Track;t.tracks=tag.TrackCount;t.disc=tag.Disc;t.discs=tag.DiscCount;
       t.bpm=tag.BeatsPerMinute;t.composer=Field(tag.JoinedComposers);t.remixer=Field(tag.RemixedBy);
       t.publisher=Field(tag.Publisher);t.copyright=Field(tag.Copyright);t.comment=Field(tag.Comment,3000);
       t.key=Field(tag.InitialKey);t.isrc=Field(tag.ISRC);t.artwork=Front(tag)!=null;
       t.seconds=media.Properties.Duration.TotalSeconds;
       t.bitrate=media.Properties.AudioBitrate;t.hz=media.Properties.AudioSampleRate;
       if(t.comment==""&&media.GetTag(TagLib.TagTypes.Id3v2,false) is TagLib.Id3v2.Tag id3){
         var text=TagLib.Id3v2.UserTextInformationFrame.Get(id3,"comment",TagLib.StringType.UTF8,false,false);
         if(text!=null)t.comment=Field(string.Join("; ",text.Text),3000);
       }
       if(t.seconds>0&&!Regex.IsMatch(path,@"\.(mp3|aac|opus)$",RegexOptions.IgnoreCase))return t;
     }
   }catch(Exception){}
   // Unsupported and incomplete tags still get a shell / filename fallback.
   try{
     if(shell==null)shell=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
     dynamic info=((dynamic)shell).NameSpace(Path.GetDirectoryName(path)).ParseName(Path.GetFileName(path));
     double length=Convert.ToDouble(info.ExtendedProperty("System.Media.Duration"))/10000000;
     if(t.seconds>0){if(length>0)t.seconds=length;return t;}
     t.seconds=length;
     string name=info.ExtendedProperty("System.Title") as string;
     if(!String.IsNullOrWhiteSpace(name))t.title=Field(name);
     object artists=info.ExtendedProperty("System.Music.Artist");
     string artist=artists is string[] names?String.Join(", ",names):artists as string;
     if(!String.IsNullOrWhiteSpace(artist))t.artist=Field(artist);
   }catch{}
   return t;
 }
 // Re-read legacy entries and externally edited files without changing their queue IDs.
 bool readingTags,refreshAgain;
 async void RefreshTags(){
   if(closing||!listReady)return;
   if(readingTags){refreshAgain=true;return;}
   readingTags=true;
   try{
     var before=library.ToArray();
     var updated=await Task.Run(()=>{
       var changes=new Dictionary<string,LocalItem>();object shell=null;
       foreach(var old in before){
         if(closing)break;
         try{
           var info=new FileInfo(old.file);if(!info.Exists)continue;
           var rev=Revision(info);
           if(rev!=old.revision){
             var item=ReadInfo(old.file,old.id,rev,ref shell);
             item.source=old.source;changes[old.id]=item;
           }
         }catch(IOException){}catch(UnauthorizedAccessException){}
       }
       return changes;
     });
     if(!closing&&updated.Count>0){
       CommitCatalog(library.Select(t=>updated.TryGetValue(t.id,out var item)?item:t).ToList());
       SendCatalog();
     }
   }catch(Exception){DiskSend(new {notice=T("Не удалось обновить медиатеку")});}
   finally{readingTags=false;if(refreshAgain){refreshAgain=false;RefreshTags();}}
 }
 // Decode only the requested picture, limit concurrent decoders, and return a
 // raster preview. Neither source paths nor the image bytes go into the catalog.
 readonly SemaphoreSlim artSlots=new SemaphoreSlim(2);
 readonly Dictionary<string,byte[]> previews=new Dictionary<string,byte[]>();
 readonly Queue<string> previewKeys=new Queue<string>();
 int previewBytes;
 async Task<byte[]> LocalArt(LocalItem item,int width){
   string key=item.id+"/"+item.revision+"/"+width;
   if(previews.TryGetValue(key,out var hit))return hit;
   await artSlots.WaitAsync();
   try{
     if(closing)return null;
     if(previews.TryGetValue(key,out hit))return hit;
     var bytes=await Task.Run(()=>{
       using(var file=TagLib.File.Create(item.file,TagLib.ReadStyle.None)){
         var pic=Front(file.Tag);
         if(pic==null)return null;
         using(var input=new MemoryStream(pic.Data.Data,false))
         using(var output=new MemoryStream()){
           var dimensions=BitmapFrame.Create(input,BitmapCreateOptions.DelayCreation|BitmapCreateOptions.IgnoreColorProfile,BitmapCacheOption.None);
           if(dimensions.PixelWidth<1||dimensions.PixelHeight<1||(long)dimensions.PixelWidth*dimensions.PixelHeight>64000000)return null;
           input.Position=0;
           var image=new BitmapImage();
           image.BeginInit();image.StreamSource=input;image.CacheOption=BitmapCacheOption.OnLoad;
           if(dimensions.PixelHeight>dimensions.PixelWidth)image.DecodePixelHeight=width;else image.DecodePixelWidth=width;
           image.EndInit();image.Freeze();
           var encoder=new JpegBitmapEncoder{QualityLevel=90};
           encoder.Frames.Add(BitmapFrame.Create(image));encoder.Save(output);
           return output.ToArray();
         }
       }
     });
     if(bytes!=null&&!previews.ContainsKey(key)){
       previews[key]=bytes;previewKeys.Enqueue(key);previewBytes+=bytes.Length;
       while(previewBytes>16*1024*1024||previewKeys.Count>350){
         var evict=previewKeys.Dequeue();previewBytes-=previews[evict].Length;previews.Remove(evict);
       }
     }
     return bytes;
   }catch(Exception){return null;}finally{artSlots.Release();}
 }
 async void ServeCover(CoreWebView2WebResourceRequestedEventArgs e,string url){
   var defer=e.GetDeferral();
   try{
     var uri=new Uri(url);
     var parts=uri.AbsolutePath.Split('/');
     var item=parts.Length==3?library.Find(x=>x.artwork&&x.id==parts[2]):null;
     var jpeg=item==null?null:await LocalArt(item,parts[1]=="thumb"?120:680);
     if(!closing)e.Response=jpeg==null?env.CreateWebResourceResponse(null,404,"Unavailable",""):
       env.CreateWebResourceResponse(new MemoryStream(jpeg,false),200,"OK","Content-Type: image/jpeg\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
   }catch(Exception){}finally{defer.Complete();}
 }
 async void MiniArt(string id,string token,System.Windows.Media.ImageBrush target){
   var item=library.Find(t=>t.id==id&&t.artwork);
   if(item==null)return;
   var bytes=await LocalArt(item,120);
   if(closing||lastArt!=token||bytes==null)return;
   using(var stream=new MemoryStream(bytes,false)){
     var image=new BitmapImage();image.BeginInit();image.CacheOption=BitmapCacheOption.OnLoad;
     image.StreamSource=stream;image.EndInit();image.Freeze();target.ImageSource=image;
   }
 }
}
