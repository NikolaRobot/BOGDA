using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Reflection;
using System.Text.Json;
using System.Threading;

internal static class Program
{
    private const string Home = "https://family.example/START.html";

    [STAThread]
    static void Main()
    {
        using var instance = new Mutex(true, "Local\\FamilyAssistant21", out var first);
        if (!first) { MessageBox.Show("Ежедневник уже открыт. Найдите его на панели задач."); return; }
        ApplicationConfiguration.Initialize();
        using var window = new Form {
            Text = "BOGDA — Семья в своём ритме", Width = 1220, Height = 850,
            MinimumSize = new Size(370, 500), StartPosition = FormStartPosition.CenterScreen,
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath)
        };
        using var tray = new NotifyIcon { Icon = window.Icon, Text = "BOGDA" };
        void Reveal() { window.WindowState = FormWindowState.Normal; window.Activate(); }
        tray.DoubleClick += (_, _) => Reveal();
        tray.BalloonTipClicked += (_, _) => Reveal();
        var due = new SortedSet<long>();
        using var clock = new System.Windows.Forms.Timer { Interval = 15000 };
        clock.Tick += (_, _) => {
            var now = DateTimeOffset.Now.ToUnixTimeMilliseconds();
            if (due.Count == 0 || due.Min > now) return;
            var count = due.RemoveWhere(at => at <= now);
            if (count > 0 && tray.Visible)
                tray.ShowBalloonTip(9000, "BOGDA", "Пора проверить план дня.", ToolTipIcon.Info);
        };
        clock.Start();
        var view = new WebView2 { Dock = DockStyle.Fill, AllowExternalDrop = false };
        window.Controls.Add(view);
        window.Shown += async (_, _) => {
            try {
                var dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Family20", "Profile");
                var env = await CoreWebView2Environment.CreateAsync(null, dir);
                await view.EnsureCoreWebView2Async(env);
                var web = view.CoreWebView2;
                web.Settings.AreDevToolsEnabled = false;
                web.Settings.IsStatusBarEnabled = false;
                web.Settings.IsPasswordAutosaveEnabled = false;
                web.Settings.IsGeneralAutofillEnabled = false;
                web.Settings.AreHostObjectsAllowed = false;
                web.AddWebResourceRequestedFilter(Home, CoreWebView2WebResourceContext.Document);
                web.WebResourceRequested += (_, e) => {
                    if (e.Request.Uri != Home) return;
                    var data = Assembly.GetExecutingAssembly().GetManifestResourceStream("Family.Home")
                        ?? throw new FileNotFoundException("Family.Home");
                    e.Response = env.CreateWebResourceResponse(data, 200, "OK",
                        "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Frame-Options: DENY");
                };
                web.NavigationStarting += (_, e) => e.Cancel = e.Uri != Home;
                web.NewWindowRequested += (_, e) => e.Handled = true;
                bool reading = false;
                web.WebMessageReceived += async (_, e) => {
                    if (e.Source != Home) return;
                    try {
                        using var message = JsonDocument.Parse(e.WebMessageAsJson);
                        if (message.RootElement.ValueKind == JsonValueKind.Object) {
                            var msg = message.RootElement;
                            var type = msg.GetProperty("type").GetString();
                            if (type == "openExternal") { Connections.OpenExternal(msg); return; }
                            if (type == "haRead") {
                                var request = msg.GetProperty("request").GetString();
                                if (request is null || !Guid.TryParse(request, out Guid requestId) || reading) return;
                                reading = true;
                                try {
                                    var states = await Connections.ReadAsync(msg, CancellationToken.None);
                                    if (!window.IsDisposed) web.PostWebMessageAsJson(JsonSerializer.Serialize(new {type="haResult", request, states}));
                                } catch {
                                    if (!window.IsDisposed) web.PostWebMessageAsJson(JsonSerializer.Serialize(new {type="haResult", request, error=true}));
                                } finally { reading = false; }
                            }
                            return;
                        }
                        var times = JsonSerializer.Deserialize<long[]>(e.WebMessageAsJson);
                        due.Clear();
                        tray.Visible = times != null;
                        if (times == null) return;
                        var now = DateTimeOffset.Now.ToUnixTimeMilliseconds();
                        foreach (var at in times)
                            if (at > now) due.Add(at);
                    } catch (Exception) { return; }
                };
                web.ProcessFailed += (_, e) => {
                    if (window.IsDisposed || e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited) return;
                    if (MessageBox.Show(window, "Окно ежедневника закрылось. Открыть его заново? Несохранённые изменения могут быть потеряны.",
                        "BOGDA", MessageBoxButtons.YesNo) == DialogResult.Yes) web.Reload();
                };
                web.Navigate(Home);
            } catch (Exception ex) {
                MessageBox.Show("Проверьте установку WebView2 Runtime. Можно открыть START.html в браузере.\n" + ex.Message);
                window.Close();
            }
        };
        Application.Run(window);
    }
}
