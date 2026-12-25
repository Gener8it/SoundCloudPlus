using System;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shell;

// A window owns its own thumbnail toolbar. Only the frozen artwork is shared.
sealed class TaskbarControls {
  static readonly ImageSource Previous=Icon("M3,4 H6 V20 H3 Z M20,4 L7,12 20,20 Z",false);
  static readonly ImageSource Next=Icon("M18,4 H21 V20 H18 Z M4,4 L17,12 4,20 Z",false);
  static readonly ImageSource Play=Icon("M9,5.8 L18.5,12 9,18.2 Z",true);
  static readonly ImageSource Pause=Icon("M7.5,6.5 H10.6 V17.5 H7.5 Z M13.4,6.5 H16.5 V17.5 H13.4 Z",true);
  readonly ThumbButtonInfo previous,toggle,next;

  static ImageSource Icon(string path,bool accent){
    var group=new DrawingGroup();
    using(var dc=group.Open()){
      dc.DrawRectangle(Brushes.Transparent,null,new Rect(0,0,24,24));
      if(accent)dc.DrawEllipse(new SolidColorBrush(Color.FromRgb(255,111,48)),null,new Point(12,12),11.5,11.5);
      var outline=new Pen(new SolidColorBrush(Color.FromArgb(190,25,25,27)),1.6){LineJoin=PenLineJoin.Round};
      dc.DrawGeometry(accent?Brushes.Black:Brushes.White,accent?null:outline,Geometry.Parse(path));
    }
    var image=new DrawingImage(group);image.Freeze();return image;
  }
  sealed class TransportCommand:ICommand {
    readonly Action<string> send;
    public TransportCommand(Action<string> handler){send=handler;}
    public bool CanExecute(object parameter)=>true;
    public void Execute(object parameter)=>send((string)parameter);
    public event EventHandler CanExecuteChanged {add{} remove{}}
  }
  public TaskbarControls(Window owner,Action<string> handler){
    var command=new TransportCommand(handler);
    ThumbButtonInfo Make(string name,string label,ImageSource icon)=>new ThumbButtonInfo{
      CommandParameter=name,Command=command,Description=label,ImageSource=icon,
      DismissWhenClicked=false,IsEnabled=false,Visibility=Visibility.Visible
    };
    previous=Make("prev",Player.T("Предыдущий трек"),Previous);
    toggle=Make("play",Player.T("Воспроизвести"),Play);
    next=Make("next",Player.T("Следующий трек"),Next);
    owner.TaskbarItemInfo=new TaskbarItemInfo{
      ThumbButtonInfos=new ThumbButtonInfoCollection{previous,toggle,next}
    };
  }
  public void Localize(bool playing){
    previous.Description=Player.T("Предыдущий трек");
    next.Description=Player.T("Следующий трек");
    toggle.Description=playing?Player.T("Пауза"):Player.T("Воспроизвести");
  }
  public void Update(bool available,bool playing){
    if(toggle.IsEnabled!=available)previous.IsEnabled=toggle.IsEnabled=next.IsEnabled=available;
    var image=available&&playing?Pause:Play;
    if(toggle.ImageSource==image)return;
    toggle.ImageSource=image;
    toggle.Description=available&&playing?Player.T("Пауза"):Player.T("Воспроизвести");
  }
}
