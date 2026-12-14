using System;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;

namespace StudyTimerSetup {
    internal static class Launcher {
        [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hwnd, int command);
        [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr hwnd);
        [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hwnd);
        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hwnd);
        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern IntPtr CommandLineToArgvW(string command, out int count);
        [DllImport("kernel32.dll")] private static extern IntPtr LocalFree(IntPtr memory);

        private static bool SameDocument(string candidate, Uri expected) {
            Uri actual;
            return Uri.TryCreate(candidate, UriKind.Absolute, out actual) && actual.IsFile &&
                String.Equals(actual.LocalPath, expected.LocalPath, StringComparison.OrdinalIgnoreCase) &&
                actual.Query == expected.Query && actual.Fragment == expected.Fragment;
        }

        private static bool Matches(WindowInfo window, string profile, Uri url, string id) {
            if (window.AppUserModelId != id ||
                !(window.Title == "Study Timer" || Regex.IsMatch(window.Title, @"^\d{2,}:\d{2}(?::\d{2})? \u00b7 .+$"))) return false;

            if (!String.IsNullOrWhiteSpace(window.RelaunchCommand)) {
                int count;
                IntPtr argv = CommandLineToArgvW(window.RelaunchCommand, out count);
                if (argv == IntPtr.Zero) return false;
                try {
                    bool app = false, exactUrl = false;
                    for (int i = 1; i < count; i++) {
                        string arg = Marshal.PtrToStringUni(Marshal.ReadIntPtr(argv, i * IntPtr.Size));
                        if (arg.StartsWith("--profile-directory=") && arg.Substring(20) != profile) return false;
                        if (arg.StartsWith("--app=")) {
                            if (!SameDocument(arg.Substring(6), url)) return false;
                            app = exactUrl = true;
                        }
                        if (arg.StartsWith("--app-id=")) app = true;
                    }
                    if (!app) return false;
                    if (exactUrl) return true;
                } finally { LocalFree(argv); }
            }
            // Chrome's file-app Shell ID can abbreviate the path. Confirm the
            // outer document URL when the relaunch metadata omits the full URL.
            try {
                var root = AutomationElement.FromHandle(new IntPtr(window.Handle));
                var address = root.FindFirst(TreeScope.Descendants,
                    new PropertyCondition(AutomationElement.ClassNameProperty, "OmniboxViewViews"));
                object pattern;
                if (address != null && address.TryGetCurrentPattern(ValuePattern.Pattern, out pattern)) {
                    var location = ((ValuePattern)pattern).Current.Value;
                    if (Regex.IsMatch(location, @"^[a-zA-Z]:/")) location = "file:///" + location;
                    if (!String.IsNullOrEmpty(location)) return SameDocument(location, url);
                }
                var doc = root.FindFirst(TreeScope.Descendants,
                    new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document));
                return doc != null && doc.TryGetCurrentPattern(ValuePattern.Pattern, out pattern) &&
                    SameDocument(((ValuePattern)pattern).Current.Value, url);
            } catch (ElementNotAvailableException) { return false; }
              catch (InvalidOperationException) { return false; }
              catch (COMException) { return false; }
        }

        [STAThread]
        private static int Main(string[] args) {
            try {
                if (args.Length != 5) return 2;
                string chrome = args[0], profile = args[1], id = args[3];
                var url = new Uri(args[2]);
                int timeout = Int32.Parse(args[4]);
                if (!url.IsFile || !File.Exists(url.LocalPath) || !File.Exists(chrome) ||
                    String.IsNullOrEmpty(profile) || profile.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 ||
                    String.IsNullOrEmpty(id) || timeout < 5 || timeout > 120) return 2;

                using (var mutex = new Mutex(false, @"Local\StudyTimer.ChromeApp.Launch")) {
                    try { if (!mutex.WaitOne(TimeSpan.FromSeconds(timeout + 5))) return 3; }
                    catch (AbandonedMutexException) { }
                    try {
                        var elapsed = Stopwatch.StartNew();
                        bool launched = false;
                        do {
                            bool pending = false;
                            foreach (var window in Shell.Windows(chrome)) {
                                if (window.AppUserModelId == id) pending = true;
                                if (!Matches(window, profile, url, id)) continue;
                                var hwnd = new IntPtr(window.Handle);
                                if (IsIconic(hwnd)) ShowWindow(hwnd, 9); // SW_RESTORE
                                ShowWindow(hwnd, 3); // SW_MAXIMIZE
                                SetForegroundWindow(hwnd);
                                if (IsZoomed(hwnd) && !IsIconic(hwnd)) return 0;
                            }
                            if (!pending && !launched) {
                                using (Process.Start(new ProcessStartInfo(chrome,
                                    "--profile-directory=\"" + profile + "\" --app=\"" + url.AbsoluteUri + "\"") {
                                    UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(url.LocalPath)
                                })) { }
                                launched = true;
                            }
                            Thread.Sleep(200);
                        } while (elapsed.Elapsed < TimeSpan.FromSeconds(timeout));
                        return 4;
                    } finally { mutex.ReleaseMutex(); }
                }
            } catch (Exception) { return 1; }
        }
    }
}
