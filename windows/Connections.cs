using System;
using System.Diagnostics;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

internal static partial class Connections
{
    [GeneratedRegex(@"^[a-z][a-z0-9_]*\.[a-z0-9_]+$")]
    private static partial Regex EntityPattern();

    internal static bool TryHttps(string? text, bool originOnly, out Uri? uri)
    {
        uri = null;
        if (text is null || text.Length > 20000 ||
            !Uri.TryCreate(text, UriKind.Absolute, out var u) || u.Scheme != Uri.UriSchemeHttps ||
            !string.IsNullOrEmpty(u.UserInfo) || string.IsNullOrEmpty(u.Host)) return false;
        if (originOnly && (u.AbsolutePath != "/" || u.Query.Length > 0 || u.Fragment.Length > 0)) return false;
        uri = u;
        return true;
    }

    internal static void OpenExternal(JsonElement msg)
    {
        if (!TryHttps(msg.GetProperty("url").GetString(), false, out var u)) return;
        Process.Start(new ProcessStartInfo(u!.AbsoluteUri) { UseShellExecute = true });
    }

    internal record State(string entity, string state);
    internal static async Task<List<State>> ReadAsync(JsonElement msg, CancellationToken cancel, HttpMessageHandler? testHandler = null)
    {
        if (!TryHttps(msg.GetProperty("url").GetString(), true, out var origin))
            throw new ArgumentException("HTTPS");
        var token = msg.GetProperty("token").GetString() ?? "";
        var entities = msg.GetProperty("entities").Deserialize<string[]>() ?? [];
        if (entities.Length is < 1 or > 10 || entities.Any(i => i is null || i.Length > 120 || !EntityPattern().IsMatch(i)) ||
            token.Length is < 1 or > 2000 || token.Any(c => char.IsWhiteSpace(c))) throw new ArgumentException("Input");
        using var handler = testHandler ?? new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false };
        using var client = new HttpClient(handler) { MaxResponseContentBufferSize = 96 * 1024, Timeout = TimeSpan.FromSeconds(10) };
        using var total = CancellationTokenSource.CreateLinkedTokenSource(cancel);
        total.CancelAfter(TimeSpan.FromSeconds(20));
        var result = new List<State>();
        // Only GETs to the explicit HTTPS origin and validated entity IDs. No redirects or commands.
        foreach (var entity in entities.Distinct())
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, new Uri(origin!, "/api/states/" + entity));
            req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
            using var res = await client.SendAsync(req, HttpCompletionOption.ResponseContentRead, total.Token);
            if (res.StatusCode == System.Net.HttpStatusCode.NotFound) { result.Add(new(entity, "не найдено")); continue; }
            if (!res.IsSuccessStatusCode) throw new HttpRequestException("API");
            using var doc = JsonDocument.Parse(await res.Content.ReadAsStringAsync(total.Token));
            var body = doc.RootElement;
            if (body.GetProperty("entity_id").GetString() != entity) throw new FormatException("Entity");
            var state = body.GetProperty("state").GetString() ?? "—";
            result.Add(new(entity, state.Length > 160 ? state[..160] : state));
        }
        return result;
    }
}
