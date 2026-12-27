using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Shell;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Threading;
using Microsoft.Web.WebView2.Wpf;
using Microsoft.Web.WebView2.Core;
using Forms=System.Windows.Forms;
[assembly:AssemblyTitle("SoundCloud+")]
[assembly:AssemblyProduct("SoundCloud+")]
[assembly:AssemblyFileVersion("1.1.434.0")]
[assembly:AssemblyInformationalVersion("Release 1.1 (Build 434)")]
[assembly:AssemblyDescription("Unofficial SoundCloud desktop player")]
[assembly:AssemblyVersion("1.1.434.0")]

partial class Player {
  const string Home="https://soundcloud.com/discover";
  static readonly string data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"SoundCloudPlayer","Profile");
  static Stream Read(string file)=>Assembly.GetExecutingAssembly().GetManifestResourceStream(file);
  static Window Load(string name){return (Window)XamlReader.Parse(TextFile(name));}
  static T Find<T>(Window w,string name)=>(T)w.FindName(name);
  readonly Window main=Load("Main.xaml"), mini=Load("Mini.xaml");
  readonly WebView2 web=new WebView2{DefaultBackgroundColor=System.Drawing.Color.FromArgb(24,24,24)};
  readonly Forms.NotifyIcon tray=new Forms.NotifyIcon();
  readonly BitmapImage logo=new BitmapImage();
  readonly JavaScriptSerializer json=new JavaScriptSerializer();
  readonly DispatcherTimer timer=new DispatcherTimer();
  CoreWebView2Environment env;
  CoreWebView2 core;
  bool closing,refreshing,firstMini=true;
  string script,lastArt="";
  Forms.ToolStripMenuItem playItem,nextItem,prevItem,sceneItem;
  readonly TaskbarControls mainThumbnails,miniThumbnails;
  Track status=new Track();
  public class Track {
    public double rate=1,playSeconds=0,totalSeconds=0;
    public bool precise=false,local=false;
    public string displayElapsed="00:00",displayDuration="00:00";
    public long sampledAt=0;
    public string title="",artist="",cover="",elapsed="0:00",duration="0:00";
    public bool playing=false,logged=false; public int volume=100;public string path="";
  }
  [STAThread] public static void Main(){
    bool created;
    using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\SoundCloudPlayer.Raise.75A13",out created)){
      if(!created){signal.Set();return;}
      var app=new Application{ShutdownMode=ShutdownMode.OnMainWindowClose};
      try{
        var player=new Player();
        var wait=ThreadPool.RegisterWaitForSingleObject(signal,(state,timeout)=>app.Dispatcher.BeginInvoke(new Action(player.Show)),null,-1,false);
        app.Run(player.main);
        wait.Unregister(null);
      }catch(Exception ex){
        MessageBox.Show(T("Не удалось запустить плеер.")+ "\n"+ex.GetBaseException().Message,"SoundCloud+",MessageBoxButton.OK,MessageBoxImage.Warning);
      }
    }
  }
  void ButtonAction(Window w,string id,Action a){
    var b=Find<Button>(w,id);
    WindowChrome.SetIsHitTestVisibleInChrome(b,true);
    b.Click+=(s,e)=>a();
    System.Windows.Automation.AutomationProperties.SetName(b,Convert.ToString(b.ToolTip??b.Content));
  }
  [System.Runtime.InteropServices.DllImport("dwmapi.dll")]
  static extern int DwmSetWindowAttribute(IntPtr hwnd,int attribute,ref int value,int size);
  void InstallFrame(){
    // Keep the child WebView and caption buttons clear of all resize targets.
    const double edge=8;
    Find<Grid>(main,"Root").Margin=new Thickness(edge);
    var chrome=new WindowChrome{
      CaptionHeight=32,ResizeBorderThickness=new Thickness(edge),UseAeroCaptionButtons=false,
      GlassFrameThickness=new Thickness(0),CornerRadius=new CornerRadius(12)
    };
    WindowChrome.SetWindowChrome(main,chrome);
    main.SourceInitialized+=(s,e)=>{
      const int DWMWA_WINDOW_CORNER_PREFERENCE=33;
      int round=2; // DWMWCP_ROUND
      var hwnd=new System.Windows.Interop.WindowInteropHelper(main).Handle;
      // Let DWM antialias the corners on Windows 11. A nonzero glass strip
      // prevents WPF from applying a window region that blocks DWM rounding.
      // Older systems keep the WindowChrome radius as a fallback.
      if(DwmSetWindowAttribute(hwnd,DWMWA_WINDOW_CORNER_PREFERENCE,ref round,sizeof(int))==0)
        chrome.GlassFrameThickness=new Thickness(0,0,0,1);
    };
  }
  Player(){
    using(var reader=new StreamReader(Read("player.js")))script=reader.ReadToEnd();
    using(var src=Read("icon.png")){
      logo.BeginInit();logo.CacheOption=BitmapCacheOption.OnLoad;logo.StreamSource=src;logo.EndInit();logo.Freeze();
    }
    Application.Current.MainWindow=main;
    main.Icon=mini.Icon=logo;
    mainThumbnails=new TaskbarControls(main,name=>Command(name,false));
    miniThumbnails=new TaskbarControls(mini,name=>Command(name,false));
    Find<Image>(main,"Logo").Source=Find<Image>(mini,"Logo").Source=Find<Image>(main,"Splash").Source=logo;
    Find<ImageBrush>(mini,"Cover").ImageSource=logo;
    main.Width=Math.Min(main.Width,SystemParameters.WorkArea.Width-36);
    main.Height=Math.Min(main.Height,SystemParameters.WorkArea.Height-36);
    main.WindowStartupLocation=WindowStartupLocation.Manual;
    main.Left=SystemParameters.WorkArea.Left+(SystemParameters.WorkArea.Width-main.Width)/2;
    main.Top=SystemParameters.WorkArea.Top+(SystemParameters.WorkArea.Height-main.Height)/2;

    InstallFrame();
    main.StateChanged+=(s,e)=>{
      bool max=main.WindowState==WindowState.Maximized;
      var b=Find<Button>(main,"Max");b.Content=max?"\uE923":"\uE922";b.ToolTip=max?T("Восстановить"):T("Развернуть");
    };
    main.Loaded+=async (s,e)=>{WatchUpdates();await Init();};
    main.Closing+=(s,e)=>stopUpdates.Cancel();
    main.Closing+=(s,e)=>{closing=true;CancelDownload();lyricsRequest?.Cancel();timer.Stop();CloseDiscord();tray.Visible=false;tray.Dispose();mini.Close();DisposeDisk();web.Dispose();};
    main.KeyDown+=Keys;
    main.PreviewKeyDown+=async (sender,args)=>{
      if(args.Key==Key.O&&Keyboard.Modifiers==ModifierKeys.Control){
        args.Handled=true;
        if(!args.IsRepeat&&core!=null&&!onDisk)EnterDisk();
        return;
      }
      if(args.Key==Key.S&&Keyboard.Modifiers==(ModifierKeys.Control|ModifierKeys.Shift)){
        args.Handled=true;
        if(!args.IsRepeat)ToggleSpatial();
        return;
      }
      if((args.Key!=Key.K&&args.Key!=Key.L)||Keyboard.Modifiers!=ModifierKeys.Control||core==null||closing)return;
      args.Handled=true;
      if(args.IsRepeat)return;
      if(onDisk){if(args.Key==Key.K)DiskSend(new {action="search"});return;}
      try{
        if(new Uri(core.Source).Host!="soundcloud.com")return;
        web.Focus();
        var shortcut=args.Key==Key.L?"KeyL":"KeyK";
        await web.ExecuteScriptAsync("window.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,code:'"+shortcut+"',cancelable:true}))");
      }catch(InvalidOperationException){}
    };
    mini.PreviewKeyDown+=Keys;
    mini.MouseLeftButtonDown+=(s,e)=>{if(e.ClickCount==2)Show();else if(e.LeftButton==MouseButtonState.Pressed)mini.DragMove();};
    mini.Closing+=(s,e)=>{if(!closing){e.Cancel=true;Show();}};
    ButtonAction(main,"Exit",main.Close);
    ButtonAction(main,"Min",()=>main.WindowState=WindowState.Minimized);
    ButtonAction(main,"Max",()=>main.WindowState=main.WindowState==WindowState.Maximized?WindowState.Normal:WindowState.Maximized);
    ButtonAction(main,"Compact",Compact);
    ButtonAction(main,"Refresh",Reload);
    ButtonAction(main,"Retry",Reload);
    ButtonAction(main,"LocalFiles",EnterDisk);
    ButtonAction(main,"Back",()=>{if(onDisk)LeaveDisk();else if(core?.CanGoBack==true)core.GoBack();});
    ButtonAction(main,"Forward",()=>{if(core?.CanGoForward==true)core.GoForward();});
    ButtonAction(main,"Home",GoHome);
    ButtonAction(main,"Link",CopyLink);
    foreach(var window in new[]{main,mini}){
      ButtonAction(window,"Tray",Hide);
      ButtonAction(window,"Pin",()=>{
        window.Topmost=!window.Topmost;
        var pin=Find<Button>(window,"Pin");
        pin.Foreground=window.Topmost?Brushes.Coral:Brushes.White;
        if(window==main)Colors();pin.Content=window.Topmost?"\uE77A":"\uE718";
      });
    }
    ButtonAction(mini,"Open",Show);ButtonAction(mini,"Full",Show);
    ButtonAction(mini,"Scene",ToggleSpatial);
    ButtonAction(mini,"Play",()=>Command("play"));ButtonAction(mini,"Previous",()=>Command("prev"));ButtonAction(mini,"Next",()=>Command("next"));
    var menu=new Forms.ContextMenuStrip{ShowImageMargin=false};
    Forms.ToolStripMenuItem add(string label,Action action){
      var item=new Forms.ToolStripMenuItem(T(label)){Tag=label};
      item.Click+=(s,e)=>main.Dispatcher.BeginInvoke(action);
      menu.Items.Add(item);return item;
    }
    add("Открыть SoundCloud",Show);add("Мини-плеер",Compact);
    sceneItem=add("Spatial Audio",ToggleSpatial);sceneItem.Enabled=false;
    InitDiscord(menu);
    menu.Items.Add(new Forms.ToolStripSeparator());
    prevItem=add("Предыдущий трек",()=>Command("prev"));
    playItem=add("Воспроизвести",()=>Command("play"));
    nextItem=add("Следующий трек",()=>Command("next"));
    menu.Items.Add(new Forms.ToolStripSeparator());

    add("Проверить обновления",async ()=>{Show();await CheckUpdates(true);});
    add("Выход",main.Close);
    tray.Icon=System.Drawing.Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
    tray.ContextMenuStrip=menu;tray.MouseClick+=(s,e)=>{if(e.Button==Forms.MouseButtons.Left)Show();};
    tray.Text="SoundCloud+";tray.Visible=true;
    Update(new Track());
    timer.Interval=TimeSpan.FromMilliseconds(850);
    timer.Tick+=async (s,e)=>await Sync();
  }
  void SceneStatus(string value){
    bool omni=value.StartsWith("omni-",StringComparison.Ordinal);
    if(omni)value=value.Substring(5);
    bool unsupported=value=="unsupported",unavailable=value=="unavailable";
    if(!int.TryParse(value,out int depth)&&!unsupported&&!unavailable)return;
    if(depth<0||depth>100)return;
    var button=Find<Button>(mini,"Scene");
    string label="Spatial Audio · "+(unsupported||unavailable?T("Недоступно"):depth==0?T("Стерео"):(omni?"Omnitone · ":"")+depth+"%");
    sceneItem.Text=label;
    sceneItem.Enabled=button.IsEnabled=!unsupported;
    button.Foreground=depth>0?(omni?Brushes.MediumSeaGreen:Brushes.Coral):Brushes.Gainsboro;
    button.ToolTip=label+" (Ctrl + Shift + S)";
    System.Windows.Automation.AutomationProperties.SetName(button,(string)button.ToolTip);
  }
  async void ToggleSpatial(){
    if(diskSource){DiskSend(new {action="scene"});return;}
    if(closing||core==null)return;
    try{await web.ExecuteScriptAsync("if(location.origin==='https://soundcloud.com')window.dispatchEvent(new Event('desk-scene-toggle'))");}
    catch(InvalidOperationException){}
    catch(System.Runtime.InteropServices.COMException){}
  }
  void Keys(object sender,KeyEventArgs e){
    if(sender==mini&&e.Key==Key.S&&Keyboard.Modifiers==(ModifierKeys.Control|ModifierKeys.Shift)){
      e.Handled=true;if(!e.IsRepeat)ToggleSpatial();return;
    }
    if(e.Key==Key.M && Keyboard.Modifiers.HasFlag(ModifierKeys.Control)){
      e.Handled=true;
      if(Keyboard.Modifiers.HasFlag(ModifierKeys.Shift))Hide();else if(mini.IsVisible)Show();else Compact();
    }else if(sender==mini && e.Key==Key.Escape){e.Handled=true;Show();}
    else if(sender==mini && e.Key==Key.Space){e.Handled=true;if(!e.IsRepeat)Command("play");}
    else if(e.Key==Key.F5){e.Handled=true;Reload();}
  }
  void Show(){
    if(closing)return;
    main.Show();if(main.WindowState==WindowState.Minimized)main.WindowState=WindowState.Normal;
    mini.Hide();main.Activate();(onDisk?disk:web).Focus();
  }
  void Compact(){
    if(firstMini){
      var work=SystemParameters.WorkArea;
      mini.WindowStartupLocation=WindowStartupLocation.Manual;
      mini.Left=work.Right-mini.Width-22;mini.Top=work.Bottom-mini.Height-22;firstMini=false;
    }
    mini.Show();main.Hide();mini.Activate();
  }
  void Hide(){main.Hide();mini.Hide();}
  async void CopyLink(){
    if(core==null || !IsSite(core.Source))return;
    var b=Find<Button>(main,"Link");
    try{Clipboard.SetText(core.Source);b.Content="\uE73E";}catch{b.Content="\uE7BA";}
    await Task.Delay(1300);b.Content="\uE71B";
  }
  static bool IsSite(string url)=>Uri.TryCreate(url,UriKind.Absolute,out var uri) && uri.Scheme=="https" && (uri.Host=="soundcloud.com"||uri.Host.EndsWith(".soundcloud.com",StringComparison.OrdinalIgnoreCase));
  async void GoHome(){
    if(onDisk)LeaveDisk();
    if(core==null)return;
    try{
      if(await web.ExecuteScriptAsync("(()=>{const a=document.querySelector('a[href=\"/discover\"]'); if(location.origin==='https://soundcloud.com'&&a){a.click();return true}return false})()")!="true")core.Navigate(Home);
    }catch{}
  }
  async void Reload(){
    if(onDisk){RefreshTags();return;}
    if(core==null){await Init();return;}
    if(web.Visibility!=Visibility.Visible)core.Navigate(Home);else core.Reload();
  }
  void Failure(string hint){
    web.Visibility=Visibility.Hidden;
    Find<StackPanel>(main,"Status").Visibility=onDisk?Visibility.Collapsed:Visibility.Visible;
    Find<Button>(main,"LocalFiles").Visibility=env==null?Visibility.Collapsed:Visibility.Visible;
    Find<TextBlock>(main,"Message").Text=T("Не удалось открыть SoundCloud");
    Find<TextBlock>(main,"Hint").Text=hint;
    Find<Button>(main,"Retry").Visibility=Visibility.Visible;
  }
  async Task Init(){
    try{
      var body=Find<Grid>(main,"Body");
      if(!body.Children.Contains(web))body.Children.Insert(0,web);
      web.Visibility=Visibility.Hidden;
      env=await CoreWebView2Environment.CreateAsync(null,data);
      await web.EnsureCoreWebView2Async(env);
      core=web.CoreWebView2;
      core.Settings.AreHostObjectsAllowed=false;
      core.Settings.IsWebMessageEnabled=true;
      core.Settings.IsStatusBarEnabled=false;
      core.Settings.AreDefaultContextMenusEnabled=true;
      core.IsDocumentPlayingAudioChanged+=(s,e)=>{
        if(!closing&&diskSource&&!onDisk&&core?.IsDocumentPlayingAudio==true)SelectSource(false);
      };
      core.NewWindowRequested+=Popup;
      core.HistoryChanged+=(s,e)=>{
        if(onDisk)return;
        Find<Button>(main,"Back").IsEnabled=core.CanGoBack;
        Find<Button>(main,"Forward").IsEnabled=core.CanGoForward;
      };
      core.NavigationStarting+=(s,e)=>{
        if(IsSite(e.Uri))return;
        e.Cancel=true;
        if(e.IsUserInitiated && Uri.TryCreate(e.Uri,UriKind.Absolute,out var u) && u.Scheme=="https")
          OpenExternal(u);
      };
      core.ContentLoading+=(s,e)=>{lyricsRequest?.Cancel();
        if(onDisk)return;
        if(!closing && !e.IsErrorPage && Uri.TryCreate(core.Source,UriKind.Absolute,out var uri) && uri.Host=="soundcloud.com"){
          web.Visibility=Visibility.Hidden;
          Find<TextBlock>(main,"Message").Text=T("Открываем SoundCloud…");
          Find<TextBlock>(main,"Hint").Text="";
          Find<Button>(main,"Retry").Visibility=Visibility.Collapsed;
          Find<StackPanel>(main,"Status").Visibility=Visibility.Visible;
        }
      };
      core.NavigationCompleted+=async (s,e)=>{
        if(e.IsSuccess){
          if(!await ApplyShell()||closing)return;
          reportedDiscord=null;ReportDiscord();
          Find<StackPanel>(main,"Status").Visibility=Visibility.Collapsed;
          Find<Button>(main,"LocalFiles").Visibility=Find<Button>(main,"Retry").Visibility=Visibility.Collapsed;
          if(onDisk){LayoutPlayers();return;}
          ShowSurface(web);if(diskSource)LayoutPlayers();lastZoom=0;ReportZoom();
        }else if(e.WebErrorStatus!=CoreWebView2WebErrorStatus.OperationCanceled)Failure(T("Проверьте подключение к интернету и повторите попытку.")+ "\n"+e.WebErrorStatus);
      };
      core.ProcessFailed+=(s,e)=>{
        if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)Failure(T("Перезагрузите страницу."));
        if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited){core=null;Failure(T("Закройте приложение и запустите его снова."));}
      };
      
      SetupDesktop();
      await core.AddScriptToExecuteOnDocumentCreatedAsync(TextFile("preload.js"));
      await core.AddScriptToExecuteOnDocumentCreatedAsync(TextFile("spatial-engine.js").Replace("/*SCENE_DSP*/",TextFile("spatial-dsp.js")).Replace("/*OMNITONE*/",TextFile("omnitone.min.js")).Replace("/*REMIX_ENGINE*/",TextFile("remix-engine.js")));
      if(closing)return;
      core.Navigate(Home);
      timer.Start();
    }catch(Exception e){if(!closing)Failure(T("Проверьте установку Microsoft Edge WebView2.")+ "\n"+e.GetBaseException().Message);}
  }
  async void Popup(object sender,CoreWebView2NewWindowRequestedEventArgs e){
    var defer=e.GetDeferral();
    e.Handled=true;
    try{
      if(!e.IsUserInitiated && !IsSite(e.Uri))return;
      if(e.Uri!="" && e.Uri!="about:blank" && (!Uri.TryCreate(e.Uri,UriKind.Absolute,out var link)||link.Scheme!="https"))return;
      var view=new WebView2();
      var popup=new Window{Owner=main,Title="SoundCloud+",Icon=logo,Width=Math.Min(850,main.ActualWidth),Height=Math.Min(780,main.ActualHeight),WindowStartupLocation=WindowStartupLocation.CenterOwner,Content=view};
      popup.Closed+=(s,a)=>view.Dispose();popup.Show();
      await view.EnsureCoreWebView2Async(env);
      var browser=view.CoreWebView2;
      browser.Settings.AreHostObjectsAllowed=false;
      browser.Settings.IsWebMessageEnabled=false;
      browser.NavigationStarting+=(s,a)=>{
        if(a.Uri=="about:blank")return;
        if(!Uri.TryCreate(a.Uri,UriKind.Absolute,out var uri)||uri.Scheme!="https"){a.Cancel=true;return;}
        popup.Title="https://"+uri.IdnHost;
      };
      browser.WindowCloseRequested+=(s,a)=>popup.Close();
      browser.NewWindowRequested+=Popup;
      e.NewWindow=browser;
    }catch{}finally{defer.Complete();}
  }
  async void Command(string name,bool restoreOnFailure=true){
    if(closing)return;
    if(diskSource){DiskSend(new {action=name});return;}
    if(core==null||string.IsNullOrEmpty(status.title)){if(restoreOnFailure)Show();return;}
    try{
      var ok=await web.ExecuteScriptAsync("(()=>{if(location.origin!=='https://soundcloud.com')return false;const b=document.querySelector('.playControls__"+name+"');if(!b||b.classList.contains('disabled'))return false;b.click();return true;})()");
      if(ok!="true"&&restoreOnFailure&&!closing)Show();
      await Task.Delay(180);await Sync();
    }catch{if(restoreOnFailure&&!closing)Show();}
  }
  async Task Sync(){
    if(core==null||closing||refreshing)return;
    refreshing=true;
    try{
      bool local=diskSource;
      var result=local?await disk.ExecuteScriptAsync("window.snapshot?.()"):await web.ExecuteScriptAsync(script);
      if(local!=diskSource)return;
      var t=json.Deserialize<Track>(result);
      if(!closing){
        if(t!=null){t.local=local;Update(t);}
        SyncDiscord(t??new Track());
        if(!local)ReportDiscord();
      }
    }catch{}finally{refreshing=false;}
  }
  static double Seconds(string time){
    double sum=0;foreach(string part in time.Split(':')){if(!int.TryParse(part,out int n))return 0;sum=sum*60+n;}return sum;
  }
  void Update(Track t){
    status=t;
    bool active=!string.IsNullOrWhiteSpace(t.title);
    string caption=active?t.title+(string.IsNullOrEmpty(t.artist)?"":" — "+t.artist):"SoundCloud+";
    if(caption.Length>60)caption=caption.Substring(0,59)+"…";
    if(tray.Text!=caption)tray.Text=caption;
    main.Title=mini.Title=active?caption+" | SoundCloud+":"SoundCloud+";
    prevItem.Enabled=nextItem.Enabled=playItem.Enabled=active;
    mainThumbnails.Update(active,t.playing);
    miniThumbnails.Update(active,t.playing);
    playItem.Text=t.playing?T("Пауза"):T("Воспроизвести");
    Find<StackPanel>(mini,"Controls").Visibility=active?Visibility.Visible:Visibility.Collapsed;
    Find<Button>(mini,"Open").Visibility=active?Visibility.Collapsed:Visibility.Visible;
    Find<Button>(mini,"Play").Content=t.playing?"\uE769":"\uE768";
    Find<TextBlock>(mini,"Track").Text=active?t.title:T("Выберите трек");
    Find<TextBlock>(mini,"Artist").Text=active?t.artist:T("Откройте SoundCloud, чтобы начать");
    Find<TextBlock>(mini,"Track").ToolTip=active?t.title:null;
    Find<TextBlock>(mini,"Artist").ToolTip=active?t.artist:null;
    Find<TextBlock>(mini,"Elapsed").Text=t.displayElapsed;
    Find<TextBlock>(mini,"Duration").Text=t.displayDuration;
    Find<Border>(mini,"Played").Width=Find<Grid>(mini,"Progress").ActualWidth*(t.totalSeconds>0?t.playSeconds/t.totalSeconds:0);
    if(lastArt!=t.cover){
      lastArt=t.cover;
      var art=Find<ImageBrush>(mini,"Cover");art.ImageSource=logo;
      if(t.local&&t.path.StartsWith("local:")&&!string.IsNullOrEmpty(lastArt))MiniArt(t.path.Substring(6),lastArt,art);
      else if(Uri.TryCreate(lastArt,UriKind.Absolute,out Uri u) && u.Scheme=="https" && u.Host.EndsWith(".sndcdn.com",StringComparison.OrdinalIgnoreCase)){
        try{
          var image=new BitmapImage();image.BeginInit();image.DecodePixelWidth=160;image.UriSource=u;
          image.DownloadFailed+=(s,e)=>{if(art.ImageSource==image)art.ImageSource=logo;};
          image.EndInit();art.ImageSource=image;
        }catch{}
      }
    }
  }
}









