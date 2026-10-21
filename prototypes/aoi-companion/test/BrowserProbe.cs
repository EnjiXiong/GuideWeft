using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;
using SageAoi;

public class BrowserProbe {
  delegate bool EnumProc(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc callback, IntPtr p);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder b, int n);
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
  [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] static extern bool AttachThreadInput(uint from,uint to,bool attach);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int command);
  [MTAThread] public static void Main(string[] args) {
    IntPtr target = IntPtr.Zero, previous = BrowserReader.GetForegroundWindow();
    BrowserReader.POINT old; BrowserReader.GetCursorPos(out old);
    try {
      EnumWindows(delegate(IntPtr h, IntPtr p) {
        var b = new StringBuilder(512); GetWindowText(h,b,512);
        if (b.ToString().StartsWith(args[3]) && IsWindowVisible(h) && BrowserReader.IsBrowser(h)) { target=h; return false; }
        return true;
      }, IntPtr.Zero);
      if (target == IntPtr.Zero) throw new Exception("Fixture window not found.");
      uint pid; uint foregroundThread=GetWindowThreadProcessId(previous,out pid), mine=GetCurrentThreadId();
      bool attached=AttachThreadInput(mine,foregroundThread,true);
      ShowWindow(target,9);
      bool activated=SetForegroundWindow(target);
      if(attached) AttachThreadInput(mine,foregroundThread,false);
      Thread.Sleep(300);
      var root = AutomationElement.FromHandle(target);
      if (BrowserReader.GetForegroundWindow()!=target) { try { root.SetFocus(); } catch {} Thread.Sleep(300); }
      AutomationElement element = null;
      for (int i=0;i<10 && element==null;i++) {
        element=root.FindFirst(TreeScope.Descendants,new PropertyCondition(AutomationElement.NameProperty,args[0]));
        if(element==null) Thread.Sleep(300);
      }
      if(element==null) throw new Exception("Fixture element not found.");
      var rect=element.Current.BoundingRectangle;
      var point=new BrowserReader.POINT { X=(int)(rect.Left+Math.Min(20,rect.Width/2)),Y=(int)(rect.Top+rect.Height/2) };
      // Moves only onto a named element in the isolated verification page.
      SetCursorPos(point.X,point.Y);
      var result=BrowserReader.Read(point,target);
      File.WriteAllText(args[1], new JavaScriptSerializer().Serialize(result),Encoding.UTF8);
      File.WriteAllText(args[1]+".diagnostic",new JavaScriptSerializer().Serialize(new { activated=activated,
        attached=attached, mine=mine, foregroundThread=foregroundThread,
        target=target.ToInt64(), foreground=BrowserReader.GetForegroundWindow().ToInt64(),
        process=BrowserReader.ProcessName(BrowserReader.GetForegroundWindow()), pointX=point.X,pointY=point.Y }),Encoding.UTF8);
      if(args.Length>2) Thread.Sleep(Int32.Parse(args[2]));
    } catch(Exception ex) { File.WriteAllText(args[1], new JavaScriptSerializer().Serialize(new {error=ex.GetType().Name,message=ex.Message}),Encoding.UTF8); Environment.ExitCode=1; }
    finally {
      BrowserReader.POINT now; BrowserReader.GetCursorPos(out now);
      if(BrowserReader.GetForegroundWindow()==target) { SetCursorPos(old.X,old.Y);SetForegroundWindow(previous); }
    }
  }
}
