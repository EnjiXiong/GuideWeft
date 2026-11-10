using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace SageAoi {
  public class Region { public string id; public string label; public string excerpt; }
  public class Attention { public string source; public string adapter; public Region region; }
  public class State {
    public int protocolVersion;
    public string mode; public bool paused; public string phase; public Attention attention;
    public string sourceLabel; public bool ready; public bool stale;
    public string reply; public string replyFor; public string error; public string model;
    public bool automatic; public string autoNote;
    public bool canFollowUp; public string goal; public bool replyHistorical;
  }
  public class Companion : Window {
    const int GoalMax = 1000, QuestionMax = 1200;
    static string ValidateInput(string value, int limit, string label) {
      string text = (value ?? "").Trim();
      // .NET String.Length counts UTF-16 units, matching the server contract.
      if (text.Length > limit)
        throw new ApplicationException(label + "最多 " + limit + " 个字符（表情可能计作 2 个）。请缩短后重试；原文已保留。");
      return text;
    }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; }
    [DllImport("user32.dll")] static extern bool GetCursorPos(out POINT p);
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hwnd, int id, uint modifiers, uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hwnd, int id);
    readonly HttpClient http = new HttpClient(new HttpClientHandler { UseProxy = false });
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    readonly string origin = Environment.GetEnvironmentVariable("SAGE_AOI_ORIGIN");
    readonly string token = Environment.GetEnvironmentVariable("SAGE_AOI_TOKEN");
    readonly string root = Environment.GetEnvironmentVariable("SAGE_AOI_ROOT");
    readonly TextBlock status = new TextBlock();
    readonly TextBlock badge = new TextBlock();
    readonly TextBlock answer = new TextBlock();
    readonly TextBlock model = new TextBlock();
    readonly TextBox followup = new TextBox();
    readonly Image pet = new Image();
    readonly DispatcherTimer poll = new DispatcherTimer();
    readonly DispatcherTimer blink = new DispatcherTimer();
    readonly DispatcherTimer observe = new DispatcherTimer();
    readonly Stopwatch clock = Stopwatch.StartNew();
    readonly Random random = new Random();
    readonly Brush ink = new SolidColorBrush(Color.FromRgb(39, 57, 84));
    readonly Brush muted = new SolidColorBrush(Color.FromRgb(101, 119, 147));
    BitmapSource eyesOpen, eyesClosed;
    Button ask, pause, automatic;
    State current;
    bool polling, requesting, closing, observing, captureMode;
    int failures;
    IntPtr handle;
    string lastRegion = "";
    string readerHint = "在 Chrome / Edge 的正文上停留约 1.5 秒";
    string candidateKey = "", publishedKey = "";
    long candidateAt, pointerAt, lastReadAt;
    IntPtr pointerWindow;
    BrowserReader.POINT pointerAnchor;
    Task<BrowserSample> readTask;
    BrowserSample published;

    [STAThread] public static void Main(string[] args) {
      bool created;
      // One production companion per Windows logon session, regardless of bridge or plugin reload.
      string suffix = Array.IndexOf(args, "--capture") >= 0 ? ".Verification" : "";
      using (var instance = new Mutex(true, @"Local\SAGEWeb.AoiCompanion" + suffix, out created)) {
      if (!created) return;
      try {
        var app = new Application();
        app.Run(new Companion(args));
      } catch (Exception ex) {
        // Do not log request headers, environment variables, or credentials.
        MessageBox.Show("SAGE 桌面角色无法启动：" + ex.GetType().Name + "。请重新启动插件。",
          "SAGE", MessageBoxButton.OK, MessageBoxImage.Information);
      }
      finally { instance.ReleaseMutex(); }
      }
    }
    public Companion(string[] args) {
      if (String.IsNullOrEmpty(origin) || String.IsNullOrEmpty(token) || String.IsNullOrEmpty(root))
        throw new InvalidOperationException("Missing local bridge.");
      Uri endpoint;
      if (!Uri.TryCreate(origin, UriKind.Absolute, out endpoint) || endpoint.Host != "127.0.0.1" || endpoint.Scheme != "http")
        throw new InvalidOperationException("Expected loopback.");
      http.BaseAddress = endpoint;
      http.Timeout = TimeSpan.FromSeconds(48);
      http.DefaultRequestHeaders.Add("X-Sage-Token", token);
      Title = "SAGE · 大肥鱼关注助手";
      captureMode = Array.IndexOf(args, "--capture") >= 0;
      Width = 340; Height = 540;
      WindowStyle = WindowStyle.None; AllowsTransparency = true; Background = Brushes.Transparent;
      ResizeMode = ResizeMode.NoResize; Topmost = true; ShowInTaskbar = false; ShowActivated = false;
      FontFamily = new FontFamily("Microsoft YaHei UI"); FontSize = 12;
      Left = SystemParameters.WorkArea.Right - Width - 24;
      Top = SystemParameters.WorkArea.Bottom - Height - 18;
      if (captureMode) { Left = SystemParameters.WorkArea.Left + 24; Top = SystemParameters.WorkArea.Top + 24; }
      BuildView();
      SourceInitialized += delegate {
        handle = new WindowInteropHelper(this).Handle;
        HwndSource.FromHwnd(handle).AddHook(OnMessage);
        RegisterHotKey(handle, 1, 0x0002 | 0x0001 | 0x4000, 0x47); // Ctrl Alt G
        RegisterHotKey(handle, 2, 0x0002 | 0x0001 | 0x4000, 0x50); // Ctrl Alt P
      };
      Closed += delegate {
        closing = true; poll.Stop(); blink.Stop(); observe.Stop();
        UnregisterHotKey(handle, 1); UnregisterHotKey(handle, 2); http.Dispose();
      };
      Loaded += async delegate {
        await Refresh();
        poll.Interval = TimeSpan.FromMilliseconds(350);
        poll.Tick += async delegate { await Refresh(); };
        poll.Start();
        if (!captureMode) {
          observe.Interval = TimeSpan.FromMilliseconds(250);
          observe.Tick += async delegate { await ObserveBrowser(); };
          observe.Start();
        }
        blink.Interval = TimeSpan.FromSeconds(3);
        blink.Tick += async delegate {
          blink.Stop(); pet.Source = eyesClosed;
          await Task.Delay(140);
          if (closing) return;
          pet.Source = eyesOpen;
          blink.Interval = TimeSpan.FromMilliseconds(2800 + random.Next(2500)); blink.Start();
        };
        blink.Start();
        if (captureMode) {
          await Task.Delay(1000);
          Directory.CreateDirectory(Path.Combine(root, "verification"));
          var bitmap = new RenderTargetBitmap((int)ActualWidth, (int)ActualHeight, 96, 96, PixelFormats.Pbgra32);
          bitmap.Render(this);
          var encoder = new PngBitmapEncoder(); encoder.Frames.Add(BitmapFrame.Create(bitmap));
          using (var file = File.Create(Path.Combine(root, "verification", "native-window.png"))) encoder.Save(file);
          File.WriteAllText(Path.Combine(root, "verification", "native-capture.json"),
            json.Serialize(new { rendered = true, width = ActualWidth, height = ActualHeight, assetLoaded = eyesOpen != null,
              connected = current != null, mode = current == null ? "" : current.mode,
              verificationWindow = true, left = Left, top = Top, processId = Process.GetCurrentProcess().Id }), Encoding.UTF8);
          Close();
        }
      };
    }
    void BuildView() {
      var layout = new Grid();
      layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(282) });
      layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(210) });
      layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(48) });
      Content = layout;
      var bubble = new Border {
        Background = new SolidColorBrush(Color.FromArgb(248, 248, 251, 255)),
        BorderBrush = new SolidColorBrush(Color.FromRgb(214, 227, 247)), BorderThickness = new Thickness(1),
        CornerRadius = new CornerRadius(18), Padding = new Thickness(17), Margin = new Thickness(4, 4, 4, 0),
      };
      Grid.SetRow(bubble, 0); layout.Children.Add(bubble);
      var panel = new Grid(); bubble.Child = panel;
      panel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(27) });
      panel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(28) });
      panel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(24) });
      panel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
      panel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(19) });
      panel.RowDefinitions.Add(new RowDefinition { Height = new GridLength(45) });
      var title = new DockPanel();
      var close = SmallButton("×", "结束角色；可从 Harness 中重新打开");
      close.Click += delegate { Close(); }; DockPanel.SetDock(close, Dock.Right); title.Children.Add(close);
      var drag = new TextBlock { Text = "SAGE  /  大肥鱼", FontWeight = FontWeights.SemiBold, Foreground = ink, VerticalAlignment = VerticalAlignment.Center };
      drag.MouseLeftButtonDown += delegate { if (Mouse.LeftButton == MouseButtonState.Pressed) DragMove(); };
      title.Children.Add(drag); panel.Children.Add(title);
      status.Text = "等待一个关注区域"; status.Foreground = ink; status.FontSize = 14;
      status.FontWeight = FontWeights.SemiBold; status.TextTrimming = TextTrimming.CharacterEllipsis;
      Grid.SetRow(status, 1); panel.Children.Add(status);
      badge.Foreground = muted; badge.FontSize = 10.5; Grid.SetRow(badge, 2); panel.Children.Add(badge);
      answer.Text = "在 Chrome / Edge 的网页正文上停留约 1.5 秒，我会读取附近文字并给出指导。";
      answer.TextWrapping = TextWrapping.Wrap; answer.Foreground = ink; answer.LineHeight = 22;
      var scroll = new ScrollViewer { Content = answer, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new Thickness(0, 2, 0, 5) };
      Grid.SetRow(scroll, 3); panel.Children.Add(scroll);
      model.Foreground = muted; model.FontSize = 10; model.Text = "由你决定下一步";
      Grid.SetRow(model, 4); panel.Children.Add(model);
      var conversation = new DockPanel { Margin = new Thickness(0, 6, 0, 0) };
      var send = SmallButton("发送", "回答问题，或补充这次想完成的事");
      send.Click += async delegate { await SendFollowup(); }; DockPanel.SetDock(send, Dock.Right); conversation.Children.Add(send);
      followup.Padding = new Thickness(8, 6, 8, 6); followup.VerticalContentAlignment = VerticalAlignment.Center;
      followup.ToolTip = "回复大肥鱼，或告诉她你想做什么（Enter 发送）";
      followup.KeyDown += async delegate(object sender, KeyEventArgs e) { if (e.Key == Key.Enter) { e.Handled = true; await SendFollowup(); } };
      followup.GotKeyboardFocus += async delegate { try { await Post("/api/compose", new { active = true }); } catch {} };
      followup.LostKeyboardFocus += async delegate { try { await Post("/api/compose", new { active = false }); } catch {} };
      conversation.Children.Add(followup); Grid.SetRow(conversation, 5); panel.Children.Add(conversation);
      var source = new BitmapImage();
      source.BeginInit(); source.CacheOption = BitmapCacheOption.OnLoad;
      source.UriSource = new Uri(Path.Combine(root, "assets", "idle-front.png")); source.EndInit(); source.Freeze();
      // Runtime sprite selection only; the upstream image remains byte-for-byte unchanged.
      eyesOpen = new CroppedBitmap(source, new Int32Rect(0, 0, source.PixelWidth / 2, source.PixelHeight));
      eyesClosed = new CroppedBitmap(source, new Int32Rect(source.PixelWidth / 2, 0, source.PixelWidth / 2, source.PixelHeight));
      pet.Source = eyesOpen; pet.Width = 210; pet.Height = 210; pet.Stretch = Stretch.Uniform;
      pet.RenderTransformOrigin = new Point(0.5, 0.9);
      var breathe = new ScaleTransform(1, 1); pet.RenderTransform = breathe;
      breathe.BeginAnimation(ScaleTransform.ScaleYProperty, new DoubleAnimation(1, 1.014, TimeSpan.FromSeconds(1.9)) {
        AutoReverse = true, RepeatBehavior = RepeatBehavior.Forever,
      });
      pet.MouseLeftButtonDown += delegate { if (Mouse.LeftButton == MouseButtonState.Pressed) DragMove(); };
      pet.ToolTip = "拖动角色可移动位置；Ctrl + Alt + G 请求指导";
      Grid.SetRow(pet, 1); layout.Children.Add(pet);
      var controls = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Center };
      ask = SmallButton("帮我看看", "根据刚选定的区域请求一次 DeepSeek 指导");
      ask.Click += async delegate { await Ask(); }; controls.Children.Add(ask);
      automatic = SmallButton("自动：开", "切换停留后自动指导；关闭后仍可手动提问");
      automatic.Click += async delegate {
        try { await Post("/api/automatic", new { enabled = current == null || !current.automatic }); await Refresh(); }
        catch { answer.Text = "切换失败，请检查 Harness 连接。"; }
      }; controls.Children.Add(automatic);
      var more = SmallButton("⋯", "区域文字、暂停与关闭");
      var menu = new ContextMenu();
      var lab = new MenuItem { Header = "打开关注实验页" };
      lab.Click += delegate { Process.Start(origin + "/#" + token); }; menu.Items.Add(lab);
      var context = new MenuItem { Header = "提供区域文字并提问…" };
      context.Click += delegate { ShowContextEditor(); }; menu.Items.Add(context);
      var taskGoal = new MenuItem { Header = "设置 / 清空当前目标…" };
      taskGoal.Click += delegate { ShowGoalEditor(); }; menu.Items.Add(taskGoal);
      var paused = new MenuItem { Header = "暂停 / 恢复关注" };
      paused.Click += async delegate { await TogglePause(); }; menu.Items.Add(paused);
      var credit = new MenuItem { Header = "形象：YunYueSama（查看来源）" };
      credit.Click += delegate { System.Diagnostics.Process.Start("https://github.com/YunYueSama/codex-deepseek-pet"); };
      menu.Items.Add(credit);
      var quit = new MenuItem { Header = "收起角色" }; quit.Click += delegate { Close(); }; menu.Items.Add(quit);
      more.ContextMenu = menu; more.Click += delegate { menu.IsOpen = true; }; controls.Children.Add(more);
      pause = SmallButton("Ⅱ", "暂停 / 恢复关注（Ctrl + Alt + P）");
      pause.Click += async delegate { await TogglePause(); }; controls.Children.Add(pause);
      Grid.SetRow(controls, 2); layout.Children.Add(controls);
    }
    Button SmallButton(string label, string tip) {
      return new Button {
        Content = label, ToolTip = tip, Padding = new Thickness(10, 5, 10, 5),
        Margin = new Thickness(3), Background = new SolidColorBrush(Color.FromRgb(243, 248, 255)),
        Foreground = ink, BorderBrush = new SolidColorBrush(Color.FromRgb(204, 220, 242)),
        BorderThickness = new Thickness(1), Cursor = Cursors.Hand,
      };
    }
    async Task<string> Post(string path, object payload) {
      using (var body = new StringContent(json.Serialize(payload), Encoding.UTF8, "application/json"))
      using (var response = await http.PostAsync(path, body)) {
        var text = await response.Content.ReadAsStringAsync();
        if (!response.IsSuccessStatusCode) {
          try { var error = json.Deserialize<Dictionary<string, object>>(text); throw new ApplicationException(Convert.ToString(error["error"])); }
          catch (ApplicationException) { throw; }
          catch { throw new ApplicationException("请求未完成，请重新选择区域。"); }
        }
        return text;
      }
    }
    async Task Refresh() {
      if (polling || closing) return;
      polling = true;
      try {
        var text = await http.GetStringAsync("/api/state");
        if (closing) return;
        current = json.Deserialize<State>(text); failures = 0; RenderState();
      } catch {
        if (closing) return;
        failures++;
        status.Text = "等待 Harness 连接";
        badge.Text = "当前未连接"; ask.IsEnabled = false;
        if (current == null || String.IsNullOrEmpty(current.reply)) answer.Text = "请保持 Harness 和 SAGE 插件运行。";
        if (failures >= 12) Close();
      } finally { polling = false; }
    }
    void RenderState() {
      var a = current.attention;
      badge.Text = current.sourceLabel + (current.mode == "demo" ? " · 离线演示" : "");
      if (!String.IsNullOrEmpty(current.goal)) { badge.Text += " · 目标已设"; badge.ToolTip = current.goal; }
      ask.IsEnabled = current.ready && !requesting && current.phase != "thinking";
      pause.Content = current.paused ? "▶" : "Ⅱ";
      automatic.Content = current.automatic ? "自动：开" : "自动：关";
      model.Text = current.mode == "demo" ? "离线演示 · 未调用模型" : String.IsNullOrEmpty(current.model) ? "DeepSeek · " + (current.automatic ? "停留后指导" : "手动提问") : current.model;
      model.ToolTip = null;
      if (current.paused) { status.Text = "已暂停关注"; answer.Text = "休息一下。恢复后重新选择区域即可。"; return; }
      status.Text = a == null ? "等待一个关注区域" : (current.stale ? "已过期 · " : "关注 · ") + a.region.label;
      if (!String.IsNullOrEmpty(current.reply)) status.Text = (current.replyHistorical ? "保留回复 · " : "回复 · ") + current.replyFor;
      if (a != null && a.region.id != lastRegion) {
        lastRegion = a.region.id;
        if (a.source == "pointer") {
          POINT p; GetCursorPos(out p);
          var center = PointToScreen(new Point(Width / 2, Height / 2));
          var sx = (ScaleTransform)pet.RenderTransform;
          sx.ScaleX = p.X < center.X ? 1 : -1;
        }
      }
      if (!String.IsNullOrEmpty(current.reply)) {
        answer.Text = current.reply;
        if (current.phase == "thinking") model.Text = "正在准备新回复；上条回复已保留";
        else if (!String.IsNullOrEmpty(current.error)) { model.Text = "本次请求未完成；上条回复已保留"; model.ToolTip = current.error; }
      }
      else if (current.phase == "thinking") answer.Text = "正在结合当前页面和任务找下一步…";
      else if (!String.IsNullOrEmpty(current.error)) answer.Text = current.error;
      else if (a != null) answer.Text = current.stale ? "区域已过期。把鼠标移回正文即可重新读取。" :
        a.adapter == "windows-uia" ? (current.automatic ? current.autoNote : "已读取附近文字。点“帮我看看”即可提问。") : "已收到区域信息。需要时，点“帮我看看”。";
      else answer.Text = readerHint;
    }
    async Task ClearBrowser() {
      candidateKey = "";
      if (String.IsNullOrEmpty(publishedKey)) return;
      string old = publishedKey; publishedKey = ""; published = null;
      await Post("/api/clear", new { adapter = "windows-uia", regionId = old });
    }
    async Task ObserveBrowser() {
      if (observing || closing || current == null) return;
      observing = true;
      try {
        if (current.protocolVersion < 2) { readerHint = "请从托盘完整退出并重开 Harness，以加载网页读取更新。"; return; }
        if (current.paused) { candidateKey = ""; publishedKey = ""; pointerAt = clock.ElapsedMilliseconds; return; }
        BrowserReader.POINT point; BrowserReader.GetCursorPos(out point);
        IntPtr window = BrowserReader.GetForegroundWindow();
        // Keep the last selection briefly while the user presses a companion control.
        if (window == handle || BrowserReader.IsPointerOver(point, handle)) return;
        if (!BrowserReader.IsBrowser(window)) {
          readerHint = "切到 Chrome / Edge，将鼠标停在网页正文上。";
          await ClearBrowser(); return;
        }
        if (window != pointerWindow || Math.Abs(point.X-pointerAnchor.X) > 10 || Math.Abs(point.Y-pointerAnchor.Y) > 10) {
          bool withinRegion = published != null && published.window == window.ToInt64()
            && point.X >= published.screenLeft && point.X <= published.screenRight
            && point.Y >= published.screenTop && point.Y <= published.screenBottom;
          pointerWindow = window; pointerAnchor = point; pointerAt = clock.ElapsedMilliseconds;
          if (!withinRegion) await ClearBrowser();
          return;
        }
        if (clock.ElapsedMilliseconds - pointerAt < 650) return;
        if (readTask == null && clock.ElapsedMilliseconds - lastReadAt >= 650) {
          var at = point; var expectedWindow = window;
          lastReadAt = clock.ElapsedMilliseconds;
          readTask = Task.Run(() => BrowserReader.Read(at, expectedWindow));
        }
        if (readTask == null) return;
        if (!readTask.IsCompleted) {
          if (clock.ElapsedMilliseconds-lastReadAt > 2500) {
            readerHint = "网页暂未提供可读文字；可换一段正文再试。";
            await ClearBrowser();
          }
          return; // At most one UIA worker, even when a browser provider hangs.
        }
        var sample = await readTask; readTask = null;
        // A result read at an older pointer location must not become a new observation.
        BrowserReader.POINT after; BrowserReader.GetCursorPos(out after);
        if (BrowserReader.GetForegroundWindow() != window || sample.window != window.ToInt64() && sample.status == "ok"
            || Math.Abs(after.X-point.X)>10 || Math.Abs(after.Y-point.Y)>10 || pointerAt > lastReadAt) {
          await ClearBrowser(); return;
        }
        if (sample.status != "ok") {
          readerHint = sample.status == "input" ? "鼠标位于输入框；把鼠标移到网页说明文字上即可。" :
            sample.status == "lab" ? "实验页由卡片选择关注区域。浏览其他网页时会自动读取正文。" :
            sample.status == "chrome" ? "请移到网页正文，地址栏和标签栏不会作为关注区域。" :
            "这里暂时没有可读取的网页文字。可以换一段正文试试。";
          await ClearBrowser(); return;
        }
        if (candidateKey != sample.key) {
          await ClearBrowser(); candidateKey = sample.key; candidateAt = clock.ElapsedMilliseconds;
        }
        long dwell = Math.Min(3600000, clock.ElapsedMilliseconds - candidateAt + 750);
        await Post("/api/attention", new {
          version = 1, source = "pointer", adapter = "windows-uia",
          timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), confidence = .85, dwellMs = dwell,
          page = new { id = sample.pageKey, title = sample.title, outline = sample.outline },
          region = new { id = sample.key, label = sample.label, excerpt = sample.text,
            rect = new { x = sample.x, y = sample.y, width = sample.width, height = sample.height } },
        });
        publishedKey = sample.key;
        published = sample;
      } catch { readerHint = "网页读取暂时中断，连接恢复后会继续。"; }
      finally { observing = false; }
    }
    async Task Ask(string question = "") {
      if (requesting) return;
      try { question = ValidateInput(question, QuestionMax, "问题"); }
      catch (ApplicationException e) { ShowRequestError(e.Message); return; }
      requesting = true; ask.IsEnabled = false;
      try { await Post("/api/guide", new { question = question }); await Refresh(); }
      catch (Exception e) { ShowRequestError(e is ApplicationException ? e.Message : "请求未完成，请检查 Harness 连接。"); }
      finally { requesting = false; if (current != null) ask.IsEnabled = current.ready; }
    }
    async Task SendFollowup() {
      if (requesting) return;
      string submittedDraft = followup.Text, question;
      try { question = ValidateInput(submittedDraft, QuestionMax, "问题"); }
      catch (ApplicationException e) { ShowRequestError(e.Message); return; }
      if (question.Length == 0) return;
      requesting = true;
      try {
        await Post("/api/guide", new { question = question, followup = true });
        if (followup.Text == submittedDraft) followup.Clear();
        await Refresh();
      } catch (Exception e) { ShowRequestError(e is ApplicationException ? e.Message : "发送未完成，请检查连接。"); }
      finally { requesting = false; }
    }
    void ShowRequestError(string message) {
      if (current != null && !String.IsNullOrEmpty(current.reply)) { model.Text = message; model.ToolTip = message; }
      else answer.Text = message;
    }
    void ShowGoalEditor() {
      var dialog = new Window { Title = "这次想完成什么", Width = 470, Height = 340,
        Owner = this, Topmost = true, WindowStartupLocation = WindowStartupLocation.CenterOwner,
        Background = Brushes.White, FontFamily = FontFamily, FontSize = 13 };
      var panel = new StackPanel { Margin = new Thickness(18) }; dialog.Content = panel;
      panel.Children.Add(new TextBlock { Text = "可选，留空可清除。最多 1000 个字符；表情可能计作 2 个。", TextWrapping = TextWrapping.Wrap, Margin = new Thickness(0, 0, 0, 10) });
      var input = new TextBox { Text = current == null ? "" : current.goal, Padding = new Thickness(7),
        AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, Height = 130,
        VerticalScrollBarVisibility = ScrollBarVisibility.Auto }; panel.Children.Add(input);
      var error = new TextBlock { TextWrapping = TextWrapping.Wrap, Foreground = Brushes.Firebrick };
      panel.Children.Add(error);
      var save = SmallButton("保存目标", "仅保留在本次运行中");
      bool submitting = false, alive = true;
      dialog.Closed += delegate { alive = false; };
      save.Click += async delegate {
        if (submitting) return;
        string goal;
        try { goal = ValidateInput(input.Text, GoalMax, "任务目标"); }
        catch (ApplicationException e) { error.Text = e.Message; return; }
        submitting = true; save.IsEnabled = false; input.IsReadOnly = true; error.Text = "";
        try {
          await Post("/api/goal", new { goal = goal });
          if (alive) dialog.Close();
          await Refresh();
        } catch (Exception e) {
          if (alive) error.Text = e is ApplicationException ? e.Message : "保存失败，请检查连接；原文已保留。";
        } finally {
          submitting = false;
          if (alive) { save.IsEnabled = true; input.IsReadOnly = false; }
        }
      };
      panel.Children.Add(save); dialog.ShowDialog();
    }
    async Task TogglePause() {
      try { await Post("/api/pause", new { paused = current == null || !current.paused }); await Refresh(); }
      catch { answer.Text = "暂时无法切换，请检查 Harness 连接。"; }
    }
    void ShowContextEditor() {
      var dialog = new Window { Title = "提供当前区域的文字", Width = 470, Height = 520,
        WindowStartupLocation = WindowStartupLocation.CenterScreen, Owner = this, Topmost = true,
        Background = Brushes.White, FontFamily = FontFamily, FontSize = 13 };
      var panel = new StackPanel { Margin = new Thickness(22) }; dialog.Content = panel;
      panel.Children.Add(new TextBlock { Text = "自动读取不可用时，可补充当前页面的文字。", Foreground = ink, Margin = new Thickness(0, 0, 0, 12) });
      var label = new TextBox { Text = "当前网页区域", MaxLength = 120, Margin = new Thickness(0, 0, 0, 12) }; panel.Children.Add(label);
      var excerpt = new TextBox { AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, Height = 205,
        MaxLength = 2400, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
      panel.Children.Add(excerpt);
      var question = new TextBox { Text = "结合当前任务，帮我找到下一步。", Margin = new Thickness(0, 12, 0, 12) };
      panel.Children.Add(question);
      var error = new TextBlock { TextWrapping = TextWrapping.Wrap, Foreground = Brushes.Firebrick };
      panel.Children.Add(error);
      var submit = SmallButton("提交并提问", "发送这段文字给已配置的 DeepSeek 模型；问题最多 1200 个字符");
      bool alive = true;
      dialog.Closed += delegate { alive = false; };
      submit.Click += async delegate {
        if (requesting) return;
        string submittedQuestion;
        try { submittedQuestion = ValidateInput(question.Text, QuestionMax, "问题"); }
        catch (ApplicationException e) { error.Text = e.Message; return; }
        requesting = true; submit.IsEnabled = false; error.Text = "";
        label.IsReadOnly = excerpt.IsReadOnly = question.IsReadOnly = true;
        try {
          if (current != null && current.paused) await Post("/api/pause", new { paused = false });
          if (!alive || closing) return;
          await Post("/api/attention", new {
            version = 1, source = "manual", timestamp = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
            confidence = 1, dwellMs = 0, page = new { title = "用户提供的网页文字" },
            region = new { id = "manual-" + Guid.NewGuid().ToString("N"), label = label.Text, excerpt = excerpt.Text },
          });
          if (!alive || closing) return;
          await Post("/api/guide", new { question = submittedQuestion });
          if (alive) dialog.Close();
          await Refresh();
        } catch (Exception e) {
          if (alive) error.Text = e is ApplicationException ? e.Message : "提交失败，请检查区域名称和本地连接；原文已保留。";
        } finally {
          requesting = false;
          if (alive) { submit.IsEnabled = true; label.IsReadOnly = excerpt.IsReadOnly = question.IsReadOnly = false; }
        }
      };
      panel.Children.Add(submit); dialog.ShowDialog();
    }
    IntPtr OnMessage(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled) {
      if (msg == 0x0312) {
        handled = true;
        if (wParam.ToInt32() == 1) { var ignored = Ask(); }
        if (wParam.ToInt32() == 2) { var ignored = TogglePause(); }
      }
      return IntPtr.Zero;
    }
  }
}
