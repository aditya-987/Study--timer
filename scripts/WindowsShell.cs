// Windows Shell interop for setup-shortcut.ps1. No window properties are modified.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;

namespace StudyTimerSetup {
    public sealed class WindowInfo {
        public long Handle;
        public string Title, Executable, AppUserModelId, RelaunchCommand, RelaunchIcon;
    }
    public sealed class ShortcutInfo {
        public string Target, Arguments, Icon, AppUserModelId;
        public int IconIndex;
    }
    [StructLayout(LayoutKind.Sequential, Pack = 4)]
    internal struct PropertyKey { public Guid Format; public uint Id; }
    [StructLayout(LayoutKind.Sequential)]
    internal struct CountedArray { public uint Count; public IntPtr Pointer; }
    [StructLayout(LayoutKind.Explicit)]
    internal struct PropVariant {
        [FieldOffset(0)] public ushort Type;
        [FieldOffset(8)] public IntPtr Pointer;
        [FieldOffset(8)] public CountedArray Array;
    }
    [ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IPropertyStore {
        [PreserveSig] int GetCount(out uint count);
        [PreserveSig] int GetAt(uint index, out PropertyKey key);
        [PreserveSig] int GetValue(ref PropertyKey key, out PropVariant value);
        [PreserveSig] int SetValue(ref PropertyKey key, ref PropVariant value);
        [PreserveSig] int Commit();
    }
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    internal class ShellLink { }
    [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    internal interface IShellLinkW {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size, IntPtr findData, uint flags);
        void GetIDList(out IntPtr pidl);
        void SetIDList(IntPtr pidl);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder text, int size);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string text);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string path);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder args, int size);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string args);
        void GetHotkey(out short key);
        void SetHotkey(short key);
        void GetShowCmd(out int command);
        void SetShowCmd(int command);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size, out int index);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
        void Resolve(IntPtr hwnd, uint flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string path);
    }
    public static class Shell {
        private delegate bool EnumProc(IntPtr hwnd, IntPtr param);
        [DllImport("user32.dll")] private static extern bool EnumWindows(EnumProc callback, IntPtr param);
        [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hwnd);
        [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr hwnd);
        [DllImport("user32.dll")] private static extern bool PostMessage(IntPtr hwnd, uint message, IntPtr wparam, IntPtr lparam);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hwnd, StringBuilder text, int size);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hwnd, StringBuilder text, int size);
        [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
        [DllImport("kernel32.dll")] private static extern IntPtr OpenProcess(uint access, bool inherit, uint processId);
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] private static extern bool QueryFullProcessImageName(IntPtr process, uint flags, StringBuilder name, ref uint size);
        [DllImport("kernel32.dll")] private static extern bool CloseHandle(IntPtr handle);
        [DllImport("shell32.dll")] private static extern int SHGetPropertyStoreForWindow(IntPtr hwnd, ref Guid iid, [MarshalAs(UnmanagedType.Interface)] out IPropertyStore store);
        [DllImport("propsys.dll", CharSet = CharSet.Unicode)] private static extern int PSGetPropertyKeyFromName(string name, out PropertyKey key);
        [DllImport("ole32.dll")] private static extern int PropVariantClear(ref PropVariant value);
        private static string Read(IPropertyStore store, string name) {
            PropertyKey key; Marshal.ThrowExceptionForHR(PSGetPropertyKeyFromName(name, out key));
            PropVariant value; Marshal.ThrowExceptionForHR(store.GetValue(ref key, out value));
            try {
                if (value.Type == 0 || value.Type == 1) return null;
                if (value.Type == 31) return Marshal.PtrToStringUni(value.Pointer);
                if (value.Type == 8) return Marshal.PtrToStringBSTR(value.Pointer);
                throw new InvalidOperationException("Unexpected property type for " + name + ": " + value.Type);
            } finally { PropVariantClear(ref value); }
        }
        private static void Write(IPropertyStore store, string name, string text) {
            PropertyKey key; Marshal.ThrowExceptionForHR(PSGetPropertyKeyFromName(name, out key));
            // InitPropVariantFromString is an inline Windows SDK helper, not a DLL export.
            var value = new PropVariant { Type = 31, Pointer = Marshal.StringToCoTaskMemUni(text) };
            try { Marshal.ThrowExceptionForHR(store.SetValue(ref key, ref value)); }
            finally { PropVariantClear(ref value); }
        }
        public static WindowInfo[] Windows(string executable) {
            var windows = new List<WindowInfo>();
            EnumWindows(delegate(IntPtr hwnd, IntPtr unused) {
                if (!IsWindowVisible(hwnd)) return true;
                var cls = new StringBuilder(256); GetClassName(hwnd, cls, cls.Capacity);
                if (!cls.ToString().StartsWith("Chrome_WidgetWin_", StringComparison.Ordinal)) return true;
                uint pid; GetWindowThreadProcessId(hwnd, out pid);
                IntPtr process = OpenProcess(0x1000, false, pid);
                if (process == IntPtr.Zero) return true;
                var path = new StringBuilder(32768); uint length = (uint)path.Capacity;
                try { if (!QueryFullProcessImageName(process, 0, path, ref length)) return true; }
                finally { CloseHandle(process); }
                if (!String.Equals(path.ToString(), executable, StringComparison.OrdinalIgnoreCase)) return true;
                var title = new StringBuilder(4096); GetWindowText(hwnd, title, title.Capacity);
                var info = new WindowInfo { Handle = hwnd.ToInt64(), Title = title.ToString(), Executable = path.ToString() };
                Guid iid = typeof(IPropertyStore).GUID; IPropertyStore store;
                int result = SHGetPropertyStoreForWindow(hwnd, ref iid, out store);
                if (result >= 0) {
                    try {
                        info.AppUserModelId = Read(store, "System.AppUserModel.ID");
                        info.RelaunchCommand = Read(store, "System.AppUserModel.RelaunchCommand");
                        info.RelaunchIcon = Read(store, "System.AppUserModel.RelaunchIconResource");
                    } finally { Marshal.ReleaseComObject(store); }
                }
                windows.Add(info); return true;
            }, IntPtr.Zero);
            return windows.ToArray();
        }
        public static bool WindowExists(long handle) { return IsWindow(new IntPtr(handle)); }
        public static bool RequestClose(long handle) {
            // Graceful close of the one setup-created window; never terminate Chrome.
            return PostMessage(new IntPtr(handle), 0x0010, IntPtr.Zero, IntPtr.Zero);
        }
        public static void CreateShortcut(string file, string executable, string arguments, string directory, string icon, string appId) {
            if (String.IsNullOrWhiteSpace(appId)) throw new ArgumentException("A measured window AppUserModelID is required.");
            object instance = new ShellLink();
            try {
                var link = (IShellLinkW)instance;
                link.SetPath(executable); link.SetArguments(arguments); link.SetWorkingDirectory(directory);
                link.SetDescription("Study Timer - offline Chrome app"); link.SetIconLocation(icon, 0); link.SetShowCmd(1);
                var store = (IPropertyStore)instance;
                Write(store, "System.AppUserModel.ID", appId);
                Marshal.ThrowExceptionForHR(store.Commit());
                ((IPersistFile)instance).Save(file, true);
            } finally { Marshal.ReleaseComObject(instance); }
        }
        public static ShortcutInfo ReadShortcut(string file) {
            object instance = new ShellLink();
            try {
                ((IPersistFile)instance).Load(file, 0);
                var link = (IShellLinkW)instance;
                var target = new StringBuilder(32768); var args = new StringBuilder(32768); var icon = new StringBuilder(32768); int index;
                link.GetPath(target, target.Capacity, IntPtr.Zero, 0);
                link.GetArguments(args, args.Capacity); link.GetIconLocation(icon, icon.Capacity, out index);
                return new ShortcutInfo { Target = target.ToString(), Arguments = args.ToString(), Icon = icon.ToString(), IconIndex = index, AppUserModelId = Read((IPropertyStore)instance, "System.AppUserModel.ID") };
            } finally { Marshal.ReleaseComObject(instance); }
        }
    }
}
