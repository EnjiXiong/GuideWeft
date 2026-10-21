using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Text;

namespace SageAoi {
  public class BrowserSample {
    public string status, title, label, text, key, pageKey;
    public double x, y, width, height;
    public double screenLeft, screenTop, screenRight, screenBottom;
    public long window;
    public string[] outline;
  }
  // Read-only UIA calls. Run on a worker thread, never on the WPF dispatcher.
  public static class BrowserReader {
    static string outlinePage = "";
    static DateTime outlineAt;
    static string[] outlineCache = new string[0];
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT point);
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(POINT point);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hwnd, uint flags);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
    public static string ProcessName(IntPtr hwnd) {
      uint pid; GetWindowThreadProcessId(hwnd, out pid);
      try { using (var p = Process.GetProcessById((int)pid)) return p.ProcessName.ToLowerInvariant(); }
      catch { return ""; }
    }
    public static bool IsBrowser(IntPtr hwnd) {
      string name = ProcessName(hwnd);
      return name == "chrome" || name == "msedge";
    }
    public static bool IsPointerOver(POINT point, IntPtr window) {
      return GetAncestor(WindowFromPoint(point), 2) == window;
    }
    public static string Clean(string text, int max) {
      text = Regex.Replace(text ?? "", @"[\s\uFFFC]+", " ").Trim();
      return text.Length <= max ? text : text.Substring(0, max);
    }
    static bool Sensitive(AutomationElement element) {
      var info = element.Current;
      // Never obtain ValuePattern.Value or any edit/password field contents.
      if (info.IsPassword || info.ControlType == ControlType.Edit || info.ControlType == ControlType.ComboBox)
        return true;
      object raw;
      return element.TryGetCurrentPattern(ValuePattern.Pattern, out raw) && !((ValuePattern)raw).Current.IsReadOnly;
    }
    static string Hash(string text) {
      using (var hash = SHA256.Create())
        return BitConverter.ToString(hash.ComputeHash(Encoding.UTF8.GetBytes(text))).Replace("-", "").Substring(0, 32);
    }
    static string[] Outline(AutomationElement doc, Rect viewport, string pageKey) {
      if (outlinePage == pageKey && DateTime.UtcNow - outlineAt < TimeSpan.FromSeconds(3)) return outlineCache;
      var labels = new List<string>(); var queue = new Queue<AutomationElement>();
      queue.Enqueue(doc); var time = Stopwatch.StartNew(); int inspected = 0;
      while (queue.Count > 0 && inspected < 100 && labels.Count < 12 && time.ElapsedMilliseconds < 350) {
        var parent = queue.Dequeue();
        for (var node = TreeWalker.ControlViewWalker.GetFirstChild(parent); node != null && inspected < 100 && time.ElapsedMilliseconds < 350;
             node = TreeWalker.ControlViewWalker.GetNextSibling(node)) {
          inspected++;
          var info = node.Current;
          if (info.IsOffscreen || !info.BoundingRectangle.IntersectsWith(viewport) || Sensitive(node)) continue;
          var type = info.ControlType;
          if (type == ControlType.Text || type == ControlType.Hyperlink || type == ControlType.Button
              || type == ControlType.Header || type == ControlType.TabItem) {
            string label = Clean(info.Name, 100);
            if (label.Length > 0) {
              string cue = type.ProgrammaticName.Replace("ControlType.", "") + ": " + label;
              if (!labels.Contains(cue)) labels.Add(cue);
              if (labels.Count == 12) break;
            }
          } else queue.Enqueue(node);
        }
      }
      outlinePage = pageKey; outlineAt = DateTime.UtcNow; outlineCache = labels.ToArray(); return outlineCache;
    }
    public static BrowserSample Read(POINT point, IntPtr window) {
      var result = new BrowserSample { status = "unavailable" };
      try {
        if (GetForegroundWindow() != window || !IsBrowser(window)) { result.status = "inactive"; return result; }
        if (GetAncestor(WindowFromPoint(point), 2) != window) { result.status = "covered"; return result; }
        var hit = AutomationElement.FromPoint(new Point(point.X, point.Y));
        AutomationElement doc = null, target = hit;
        // Locate the document along the hit-test path; a bounded visible outline is read below.
        for (int depth = 0; target != null && depth < 32; depth++) {
          if (Sensitive(target)) { result.status = "input"; return result; }
          if (target.Current.ControlType == ControlType.Document) { doc = target; break; }
          target = TreeWalker.RawViewWalker.GetParent(target);
        }
        if (doc == null || doc.Current.IsOffscreen) { result.status = "chrome"; return result; }
        if ((doc.Current.Name ?? "").StartsWith("SAGE · 关注实验室")) { result.status = "lab"; return result; }
        Rect viewport = doc.Current.BoundingRectangle;
        if (viewport.IsEmpty || viewport.Width <= 0 || viewport.Height <= 0 || !viewport.Contains(point.X, point.Y)) return result;
        string excerpt = "";
        Rect region = hit.Current.BoundingRectangle;
        object rawPattern;
        if (doc.TryGetCurrentPattern(TextPattern.Pattern, out rawPattern)) {
          var range = ((TextPattern)rawPattern).RangeFromPoint(new Point(point.X, point.Y));
          range.ExpandToEnclosingUnit(TextUnit.Paragraph);
          var enclosing = range.GetEnclosingElement();
          if (enclosing != null && Sensitive(enclosing)) { result.status = "input"; return result; }
          // A paragraph containing an embedded editor must not include its user-entered text.
          var children = range.GetChildren();
          if (children.Length > 64) { result.status = "no-text"; return result; }
          foreach (var child in children) {
            if (Sensitive(child)) { result.status = "input"; return result; }
          }
          var boxes = range.GetBoundingRectangles();
          Rect bounds = Rect.Empty;
          bool near = false;
          foreach (var box in boxes) {
            if (box.IsEmpty) continue;
            var tolerance = box; tolerance.Inflate(10, 6);
            if (tolerance.Contains(point.X, point.Y)) near = true;
            bounds.Union(box);
          }
          // RangeFromPoint finds the nearest text even over blank space: require a real hit.
          if (near && !bounds.IsEmpty && bounds.Height <= Math.Max(220, viewport.Height * .7)) {
            excerpt = Clean(range.GetText(2400), 2400); region = bounds;
          }
        }
        if (String.IsNullOrWhiteSpace(excerpt)) {
          var type = hit.Current.ControlType;
          if (type != ControlType.Text && type != ControlType.Hyperlink && type != ControlType.Button
              && type != ControlType.ListItem && type != ControlType.CheckBox && type != ControlType.RadioButton) {
            result.status = "no-text"; return result;
          }
          excerpt = Clean(hit.Current.Name, 2400);
        }
        if (excerpt.Length < 2) { result.status = "no-text"; return result; }
        region.Intersect(viewport);
        if (region.IsEmpty || region.Width <= 0 || region.Height <= 0) return result;
        // Recheck focus after all cross-process calls; navigation may have occurred during UIA.
        if (GetForegroundWindow() != window) { result.status = "inactive"; return result; }
        result.status = "ok"; result.text = excerpt;
        result.title = Clean(doc.Current.Name, 200);
        result.label = Clean(excerpt, 48);
        result.window = window.ToInt64();
        // Document runtime ID separates tabs/navigation even when titles match. Hash only leaves process.
        string documentId = String.Join("-", doc.GetRuntimeId());
        result.pageKey = "page-" + Hash(window.ToInt64() + "|" + documentId + "|" + result.title);
        result.outline = Outline(doc, viewport, result.pageKey);
        result.key = "uia-" + Hash(window.ToInt64() + "|" + documentId + "|" + result.title + "|" + excerpt);
        result.x = Math.Max(0, (region.Left - viewport.Left) / viewport.Width);
        result.y = Math.Max(0, (region.Top - viewport.Top) / viewport.Height);
        result.width = Math.Min(1 - result.x, region.Width / viewport.Width);
        result.height = Math.Min(1 - result.y, region.Height / viewport.Height);
        result.screenLeft = region.Left; result.screenTop = region.Top;
        result.screenRight = region.Right; result.screenBottom = region.Bottom;
        return result;
      } catch (ElementNotAvailableException) { result.status = "changed"; }
      catch (Exception) { result.status = "unavailable"; }
      return result;
    }
  }
}
