using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace Cayzify;

public sealed class MainForm : Form
{
    private const string AppName = "Cayzify";
    private const string VirtualHost = "cayzify.local";

    private static readonly string DataRoot = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Cayzify");

    private static readonly string LogPath = Path.Combine(DataRoot, "startup.log");

    private readonly WebView2 _webView;
    private readonly string? _capturePath;
    private bool _capturing;

    private const int DwmwaUseImmersiveDarkMode = 20;
    private const int DwmwaUseImmersiveDarkModeLegacy = 19;
    private const int DwmwaBorderColor = 34;
    private const int DwmwaCaptionColor = 35;
    private const int DwmwaTextColor = 36;

    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(
        IntPtr hwnd,
        int attribute,
        ref int attributeValue,
        int attributeSize);

    public MainForm(string[] args)
    {
        _capturePath = args
            .FirstOrDefault(a => a.StartsWith("--capture=", StringComparison.OrdinalIgnoreCase))
            ?.Substring("--capture=".Length);

        Text = AppName;
        Width = 1440;
        Height = 900;
        MinimumSize = new Size(1024, 680);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(9, 9, 11);
        DoubleBuffered = true;

        try
        {
            Icon = new Icon(Path.Combine(AppContext.BaseDirectory, "Assets", "app.ico"));
        }
        catch
        {
            // Icon is optional; the window still works without it.
        }

        _webView = new WebView2
        {
            Dock = DockStyle.Fill,
            DefaultBackgroundColor = Color.FromArgb(9, 9, 11),
        };
        Controls.Add(_webView);

        Load += async (_, _) => await InitializeWebViewAsync();
        FormClosed += (_, _) => Log("Form closed");
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        ApplyWindowChrome();
    }

    private void ApplyWindowChrome()
    {
        try
        {
            // 让系统标题栏/窗口边框与左侧导航栏使用同一套深色配色
            var dark = 1;
            if (DwmSetWindowAttribute(Handle, DwmwaUseImmersiveDarkMode, ref dark, sizeof(int)) != 0)
            {
                DwmSetWindowAttribute(Handle, DwmwaUseImmersiveDarkModeLegacy, ref dark, sizeof(int));
            }

            if (OperatingSystem.IsWindowsVersionAtLeast(10, 0, 22000))
            {
                var captionColor = ToColorRef(Color.FromArgb(0x11, 0x13, 0x18));
                var textColor = ToColorRef(Color.White);
                var borderColor = ToColorRef(Color.FromArgb(0x11, 0x13, 0x18));
                DwmSetWindowAttribute(Handle, DwmwaCaptionColor, ref captionColor, sizeof(int));
                DwmSetWindowAttribute(Handle, DwmwaTextColor, ref textColor, sizeof(int));
                DwmSetWindowAttribute(Handle, DwmwaBorderColor, ref borderColor, sizeof(int));
            }
        }
        catch
        {
            // Older Windows builds may not support every DWM attribute.
        }
    }

    private static int ToColorRef(Color color) => color.R | (color.G << 8) | (color.B << 16);

    private static void Log(string message)
    {
        try
        {
            Directory.CreateDirectory(DataRoot);
            File.AppendAllText(LogPath, $"[{DateTime.Now:yyyy-MM-dd HH:mm:ss}] {message}{Environment.NewLine}");
        }
        catch
        {
            // Diagnostics must never crash the app.
        }
    }

    private async Task InitializeWebViewAsync()
    {
        try
        {
            var webViewData = Path.Combine(DataRoot, "WebView2");
            var environment = await CoreWebView2Environment.CreateAsync(null, webViewData);
            await _webView.EnsureCoreWebView2Async(environment);

            var core = _webView.CoreWebView2;
            _webView.ZoomFactor = 1.0;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.IsSwipeNavigationEnabled = false;
            // The desktop workspace uses a fixed layout: block browser zoom,
            // trackpad pinch zoom, and browser-level zoom accelerators.
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsPinchZoomEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;

            core.PermissionRequested += (_, e) =>
            {
                e.State = e.PermissionKind is CoreWebView2PermissionKind.Notifications
                    or CoreWebView2PermissionKind.ClipboardRead
                    ? CoreWebView2PermissionState.Allow
                    : CoreWebView2PermissionState.Deny;
            };

            core.NewWindowRequested += (_, e) =>
            {
                e.Handled = true;
                try
                {
                    if (Uri.TryCreate(e.Uri, UriKind.Absolute, out var uri) &&
                        (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps))
                    {
                        Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true });
                    }
                }
                catch (Exception ex)
                {
                    Log("Open external link failed: " + ex.Message);
                }
            };

            core.DocumentTitleChanged += (_, _) =>
            {
                if (!string.IsNullOrWhiteSpace(core.DocumentTitle))
                {
                    Text = core.DocumentTitle;
                }
            };

            core.NavigationCompleted += async (_, e) =>
            {
                Log($"NavigationCompleted: success={e.IsSuccess}, status={e.WebErrorStatus}");
                if (!e.IsSuccess)
                {
                    MessageBox.Show(
                        this,
                        $"界面加载失败：{e.WebErrorStatus}",
                        AppName,
                        MessageBoxButtons.OK,
                        MessageBoxIcon.Error);
                    return;
                }

                if (!string.IsNullOrWhiteSpace(_capturePath) && !_capturing)
                {
                    _capturing = true;
                    await Task.Delay(8000);
                    await CaptureAndExitAsync(_capturePath!);
                }
            };

            var dist = Path.Combine(AppContext.BaseDirectory, "dist");
            if (!Directory.Exists(dist))
            {
                throw new DirectoryNotFoundException($"找不到界面资源目录：{dist}");
            }

            core.SetVirtualHostNameToFolderMapping(
                VirtualHost,
                dist,
                CoreWebView2HostResourceAccessKind.Allow);

            Log("Navigating to app shell");
            core.Navigate($"https://{VirtualHost}/index.html");
        }
        catch (Exception ex)
        {
            Log("Initialization failed: " + ex);
            MessageBox.Show(
                this,
                "无法启动界面：" + ex.Message,
                AppName,
                MessageBoxButtons.OK,
                MessageBoxIcon.Error);
        }
    }

    private async Task CaptureAndExitAsync(string path)
    {
        try
        {
            var fullPath = Path.GetFullPath(path);
            Directory.CreateDirectory(Path.GetDirectoryName(fullPath)!);
            await using var stream = File.Create(fullPath);
            await _webView.CoreWebView2.CapturePreviewAsync(
                CoreWebView2CapturePreviewImageFormat.Png,
                stream);
            Log("Capture saved: " + fullPath);
        }
        catch (Exception ex)
        {
            Log("Capture failed: " + ex);
        }
        finally
        {
            Close();
        }
    }
}
