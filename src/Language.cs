using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Xml;
using Forms=System.Windows.Forms;

partial class Player {
  // Translate only marked literals in bundled templates. Track metadata, user
  // content and saved preferences are inserted after template expansion.
  static class Language {
    static readonly Dictionary<string,string[]> labels=new Dictionary<string,string[]>(StringComparer.Ordinal);
    static readonly Regex token=new Regex(@"\[\[([А-Яа-яЁё][^\[\]\r\n]{0,135})\]\]");
    static readonly string[] codes;
    static readonly string file=Path.Combine(Path.GetDirectoryName(data),"language.txt");
    static int column=1;
    public static string Code=>codes[column];
    static Language(){
      using(var input=new StreamReader(Read("languages.tsv"))){
        codes=input.ReadLine().Split('\t');
        string line;
        while((line=input.ReadLine())!=null){
          if(line.Length==0)continue;
          var row=line.Split('\t');
          if(row.Length!=codes.Length)throw new FormatException(row[0]);
          labels.Add(row[0],row);
        }
      }
      try{
        int stored=Array.IndexOf(codes,File.ReadAllText(file).Trim());
        if(stored>0)column=stored;
      }catch(IOException){}catch(UnauthorizedAccessException){}
    }
    public static string Get(string key)=>labels.TryGetValue(key,out var row)?row[column]:key;
    public static string Expand(string template)=>token.Replace(template,m=>Get(m.Groups[1].Value));
    public static bool Choose(string code){
      int index=Array.IndexOf(codes,code);
      if(index<=0||index==column)return false;
      Directory.CreateDirectory(Path.GetDirectoryName(file));
      File.WriteAllText(file,code);
      column=index;
      return true;
    }
  }
  internal static string T(string key)=>Language.Get(key);
  void LocalizeWindow(Window window,string file){
    var xml=new XmlDocument{XmlResolver=null};
    xml.LoadXml(TextFile(file));
    foreach(XmlElement el in xml.SelectNodes("//*[@Name]")){
      var name=el.GetAttribute("Name");
      if(!(window.FindName(name) is Button b))continue;
      if(name=="Open"||name=="Retry"||name=="LocalFiles")b.Content=el.GetAttribute("Content");
      if(el.HasAttribute("ToolTip")){
        b.ToolTip=name=="Max"&&main.WindowState==WindowState.Maximized?T("Восстановить"):el.GetAttribute("ToolTip");
      }
      AutomationProperties.SetName(b,Convert.ToString(b.ToolTip??b.Content));
    }
  }
  void SelectLanguage(string code){
    try{
      if(!Language.Choose(code))return;
    }catch(Exception){MessageBox.Show(T("Не удалось сохранить настройки"),"SoundCloud+");return;}
    BuildShell();
    DisposeDisk();
    LocalizeWindow(main,"Main.xaml");LocalizeWindow(mini,"Mini.xaml");
    foreach(Forms.ToolStripItem item in tray.ContextMenuStrip.Items)
      if(item.Tag is string label)item.Text=T(label);
    mainThumbnails.Localize(status.playing);miniThumbnails.Localize(status.playing);
    Update(status);
    reportedDiscord=null;
    core.Reload();
  }
}
