using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using NAudio.Wave;

partial class Player {
  sealed class WrongTrack:Exception{}
  sealed class DownloadInfo {
    public double expectedSeconds;
    public string state {get;set;}
    public string offerTitle {get;set;}
    public string offerUrl {get;set;}
    public double originalSeconds {get;set;}
    public string title {get;set;}
    public string artist {get;set;}
    public string album {get;set;}
    public string albumArtist {get;set;}
    public string genre {get;set;}
    public string date {get;set;}
    public string composer {get;set;}
    public string publisher {get;set;}
    public string rights {get;set;}
    public string isrc {get;set;}
    public string key {get;set;}
    public string comment {get;set;}
    public string artwork {get;set;}
    public uint track {get;set;}
    public uint disc {get;set;}
    public uint bpm {get;set;}
  }
  static string SafeTrackName(string artist,string title){
    string name=string.IsNullOrWhiteSpace(artist)?title:artist+" - "+title;
    name=Regex.Replace(name??"", @"[<>:""/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]","_").Trim().TrimEnd('.');
    name=Field(name,116).TrimEnd(' ','.');
    if(name=="")name="SoundCloud";
    if(Regex.IsMatch(name,@"^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)",RegexOptions.IgnoreCase))name="_"+name;
    return name;
  }
  static string DownloadFolder(){
    var root=Environment.GetFolderPath(Environment.SpecialFolder.MyMusic);
    if(string.IsNullOrEmpty(root))root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Music");
    return Path.Combine(root,"SoundCloud+");
  }
  static async Task<TagLib.IPicture> DownloadPicture(string source,CancellationToken cancel){
    var url=ArtworkSource(source);
    if(url=="")return null;
    foreach(var variant in new[]{Regex.Replace(url,@"-(?:t\d+x\d+|large|small|original|crop)(?=\.[^.]+$)","-t500x500"),url}.Distinct()){
      try{
        using(var response=await artworkHttp.GetAsync(variant,HttpCompletionOption.ResponseHeadersRead,cancel)){
          if(!response.IsSuccessStatusCode||response.Content.Headers.ContentLength>5000000)continue;
          using(var input=await response.Content.ReadAsStreamAsync())
          using(var memory=new MemoryStream())
          using(var deadline=CancellationTokenSource.CreateLinkedTokenSource(cancel)){
            deadline.CancelAfter(5000);
            byte[] buf=new byte[32768];int read;
            while((read=await input.ReadAsync(buf,0,buf.Length,deadline.Token))>0){
              memory.Write(buf,0,read);if(memory.Length>5000000)break;
            }
            if(memory.Length<32||memory.Length>5000000)continue;
            var bytes=memory.ToArray();
            if(!(bytes[0]==255&&bytes[1]==216||bytes[0]==137&&bytes[1]==80))continue;
            return new TagLib.Picture(new TagLib.ByteVector(bytes)){Type=TagLib.PictureType.FrontCover};
          }
        }
      }catch(Exception){cancel.ThrowIfCancellationRequested();}
    }
    return null;
  }

  // The encoder reads the staged local original only. MP3 audio is never re-encoded.
  sealed class CancellablePcm:IWaveProvider {
    readonly IWaveProvider input;
    readonly CancellationToken cancel;
    public CancellablePcm(IWaveProvider source,CancellationToken token){input=source;cancel=token;}
    public WaveFormat WaveFormat=>input.WaveFormat;
    public int Read(byte[] data,int offset,int count){cancel.ThrowIfCancellationRequested();return input.Read(data,offset,count);}
  }
  static void EncodeMp3(string source,string output,CancellationToken cancel){
    NAudio.MediaFoundation.MediaFoundationApi.Startup();
    using(var reader=new MediaFoundationReader(source))
    using(var pcm=new MediaFoundationResampler(reader,new WaveFormat(44100,16,2))){
      pcm.ResamplerQuality=60;
      MediaFoundationEncoder.EncodeToMp3(new CancellablePcm(pcm,cancel),output,320000);
    }
  }
  static async Task PrepareMp3(string source,string output,DownloadInfo info,string slug,CancellationToken cancel){
    bool original=Path.GetExtension(source).Equals(".mp3",StringComparison.OrdinalIgnoreCase);
    cancel.ThrowIfCancellationRequested();
    if(original)File.Move(source,output);
    else EncodeMp3(source,output,cancel);
    cancel.ThrowIfCancellationRequested();
    using(var file=TagLib.File.Create(output)){
      if(file.Properties.Duration.TotalSeconds<=0||!file.Properties.MediaTypes.HasFlag(TagLib.MediaTypes.Audio))
        throw new InvalidDataException();
      if(info.expectedSeconds>0&&Math.Abs(file.Properties.Duration.TotalSeconds-info.expectedSeconds)>Math.Max(5,info.expectedSeconds*.025))
        throw new WrongTrack();
      var tag=(TagLib.Id3v2.Tag)file.GetTag(TagLib.TagTypes.Id3v2,true);
      if(!original){
        try{
          using(var src=TagLib.File.Create(source)){
            src.Tag.CopyTo(tag,false);
            if(tag.Pictures.Length==0)tag.Pictures=src.Tag.Pictures;
          }
        }catch(TagLib.UnsupportedFormatException){}catch(TagLib.CorruptFileException){}
      }else if(file.GetTag(TagLib.TagTypes.Id3v1,false) is TagLib.Tag old)old.CopyTo(tag,false);
      // Preserve the artist's original tags and fill missing fields from the track page.
      bool Blank(string value)=>string.IsNullOrWhiteSpace(value);
      string Isrc(string s)=>Regex.Replace(s??"", @"[\s-]", "").ToUpperInvariant();
      if(info.expectedSeconds>0&&!Blank(info.isrc)&&!Blank(tag.ISRC)){
        var a=Isrc(info.isrc);var b=Isrc(tag.ISRC);
        const string valid=@"^[A-Z]{2}[A-Z0-9]{3}\d{7}$";
        if(a!=b&&Regex.IsMatch(a,valid)&&Regex.IsMatch(b,valid))throw new DifferentRecording();
      }
      if(Blank(tag.Title))tag.Title=Field(info.title);
      if(Blank(tag.JoinedPerformers)&&!Blank(info.artist))tag.Performers=new[]{Field(info.artist)};
      if(Blank(tag.Album)&&!Blank(info.album))tag.Album=Field(info.album);
      if(Blank(tag.JoinedAlbumArtists)&&!Blank(info.albumArtist))tag.AlbumArtists=new[]{Field(info.albumArtist)};
      if(Blank(tag.JoinedGenres)&&!Blank(info.genre))tag.Genres=new[]{Field(info.genre)};
      if(Blank(tag.JoinedComposers)&&!Blank(info.composer))tag.Composers=new[]{Field(info.composer)};
      if(Blank(tag.Comment)){
        var existing=TagLib.Id3v2.UserTextInformationFrame.Get(tag,"comment",TagLib.StringType.UTF8,false,false);
        var comment=existing==null?"":string.Join("; ",existing.Text);
        if(!Blank(comment)||!Blank(info.comment))tag.Comment=Field(Blank(comment)?info.comment:comment,3000);
      }
      if(Blank(tag.Copyright)&&!Blank(info.rights))tag.Copyright=Field(info.rights);
      if(Blank(tag.Publisher)&&!Blank(info.publisher))tag.Publisher=Field(info.publisher);
      if(Blank(tag.InitialKey)&&!Blank(info.key))tag.InitialKey=Field(info.key);
      if(Blank(tag.ISRC)&&!Blank(info.isrc))tag.ISRC=Field(info.isrc);
      if(tag.Year==0&&uint.TryParse(Regex.Match(info.date??"",@"^\d{4}").Value,out var year))tag.Year=year;
      if(tag.BeatsPerMinute==0&&info.bpm>0)tag.BeatsPerMinute=info.bpm;
      if(tag.Track==0&&info.track>0)tag.Track=info.track;
      if(tag.Disc==0&&info.disc>0)tag.Disc=info.disc;
      void Extra(string key,string value){
        var frame=TagLib.Id3v2.UserTextInformationFrame.Get(tag,key,TagLib.StringType.UTF8,true,false);
        if(!frame.Text.Any(v=>!Blank(v)))frame.Text=new[]{value};
      }
      Extra("SoundCloud","https://soundcloud.com"+slug);
      var date=Regex.Match(info.date??"",@"^\d{4}-\d{2}-\d{2}").Value;
      if(date.Length==10)Extra("Release date",date);
      if(Front(tag)==null){
        var picture=await DownloadPicture(info.artwork,cancel).ConfigureAwait(false);
        if(picture!=null)tag.Pictures=new[]{picture}.Concat(tag.Pictures).ToArray();
      }
      cancel.ThrowIfCancellationRequested();
      file.Save();
    }
  }
}

