import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:url_launcher/url_launcher.dart';

void main() => runApp(const MaterialApp(
  debugShowCheckedModeBanner: false,
  home: FamilyHome(),
));

class FamilyHome extends StatefulWidget {
  const FamilyHome({super.key});
  @override
  State<FamilyHome> createState() => _FamilyHomeState();
}

class _FamilyHomeState extends State<FamilyHome> {
  HttpServer? server;
  WebViewController? view;
  String? message;

  @override
  void initState() {
    super.initState();
    start();
  }

  Future<void> files(WebViewController web, JavaScriptMessage msg) async {
    try {
      if (msg.message == 'restore' || msg.message == 'ical') {
        final result = await FilePicker.platform.pickFiles(withData: true);
        if (result == null) return;
        final data = result.files.single.bytes!;
        if (data.length > (msg.message == 'ical' ? 1000000 : 6000000)) throw const FormatException();
        final function = msg.message == 'ical' ? 'importCalendar' : 'restore';
        await web.runJavaScript('$function(${jsonEncode(utf8.decode(data))})');
      } else {
        final input = jsonDecode(msg.message) as Map;
        if (input['action'] == 'external') {
          final uri = Uri.parse(input['url'] as String);
          if (uri.scheme != 'https' || uri.host.isEmpty || uri.userInfo.isNotEmpty) throw const FormatException();
          if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) throw const FormatException();
          return;
        }
        final name = input['name'] == 'family.ics' ? 'family.ics' : 'family.json';
        await FilePicker.platform.saveFile(
          fileName: name, bytes: utf8.encode(input['raw'] as String),
        );
      }
    } catch (_) {
      await web.runJavaScript("toast('Ошибка выбора или записи файла')");
    }
  }

  Future<void> start() async {
    try {
      final page = await rootBundle.loadString('assets/index.html');
      final random = Random.secure();
      final path = '/${base64Url.encode(List.generate(24, (_) => random.nextInt(256)))}';
      final local = await HttpServer.bind(InternetAddress.loopbackIPv4, 38467);
      server = local;
      final uri = Uri.parse('http://127.0.0.1:38467$path');
      local.listen((request) async {
        if (request.method == 'GET' && request.uri.path == path &&
            request.headers.value('host') == uri.authority) {
          request.response.headers.contentType = ContentType.html;
          request.response.headers.set('Cache-Control', 'no-store');
          request.response.headers.set('X-Frame-Options', 'DENY');
          request.response.write(page);
        } else {
          request.response.statusCode = 404;
        }
        await request.response.close();
      });
      final web = WebViewController();
      await web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await web.setNavigationDelegate(NavigationDelegate(
        onNavigationRequest: (r) => r.url == uri.toString()
            ? NavigationDecision.navigate : NavigationDecision.prevent,
        onWebResourceError: (e) {
          if (e.isForMainFrame == true && mounted) {
            setState(() => message = 'Не удалось открыть локальную страницу.');
          }
        },
      ));
      await web.addJavaScriptChannel('FamilyFiles', onMessageReceived: (m) => files(web, m));
      await web.setOnJavaScriptConfirmDialog((r) async =>
        await showDialog<bool>(context: context, builder: (c) => AlertDialog(
          content: Text(r.message), actions: [
            TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Отмена')),
            TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Да')),
          ],
        )) ?? false);
      if (!mounted) { await local.close(force: true); return; }
      setState(() => view = web);
      await web.loadRequest(uri);
    } catch (_) {
      if (mounted) setState(() => message = 'Перезапустите приложение. Проверьте WebView и доступность порта 38467.');
    }
  }

  @override
  void dispose() {
    server?.close(force: true);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(body: SafeArea(
    child: message != null ? Center(child: Text(message!)) :
      view == null ? const Center(child: CircularProgressIndicator()) :
      WebViewWidget(controller: view!),
  ));
}
