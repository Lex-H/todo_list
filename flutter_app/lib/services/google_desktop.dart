import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

import '../firebase_options.dart';
import 'gcal.dart';

/// Windows 沒有內建的 Google 登入，改用瀏覽器授權（OAuth 2.0 + PKCE）：
/// 開啟瀏覽器讓使用者同意，Google 再把結果送回這台電腦上的暫時網址。
class DesktopGoogle implements CalendarAccess {
  DesktopGoogle({
    this.clientId = googleDesktopClientId,
    this.clientSecret = googleDesktopClientSecret,
    http.Client? client,
    Future<void> Function(Uri url)? openBrowser,
    this.timeout = const Duration(minutes: 5),
  }) : _http = client ?? http.Client(),
       _open = openBrowser ?? _launch;

  final String clientId;
  final String clientSecret;
  final Duration timeout;
  final http.Client _http;
  final Future<void> Function(Uri url) _open;

  String? _calendarToken;
  DateTime _calendarExpires = DateTime(0);
  HttpServer? _server;

  static Future<void> _launch(Uri url) =>
      launchUrl(url, mode: LaunchMode.externalApplication);

  static String _random() {
    final random = Random.secure();
    return base64Url
        .encode([for (var i = 0; i < 32; i++) random.nextInt(256)])
        .replaceAll('=', '');
  }

  /// 回傳 Google 的 token 回應；使用者拒絕、逾時或重新按了一次時回傳 null
  Future<Map<String, dynamic>?> _authorize(List<String> scopes) async {
    if (clientId.isEmpty) {
      throw Exception('這個版本還沒設定 Windows 的 Google 登入，請先用電子郵件登入。');
    }
    await _server?.close(force: true); // 上一次還沒完成就重來
    final server = _server = await HttpServer.bind(
      InternetAddress.loopbackIPv4,
      0,
    );
    final timer = Timer(timeout, () => server.close(force: true));
    final redirect = 'http://127.0.0.1:${server.port}';
    final verifier = _random();
    final state = _random();
    try {
      await _open(
        Uri.https('accounts.google.com', '/o/oauth2/v2/auth', {
          'client_id': clientId,
          'redirect_uri': redirect,
          'response_type': 'code',
          'scope': scopes.join(' '),
          'state': state,
          'code_challenge': base64Url
              .encode(sha256.convert(ascii.encode(verifier)).bytes)
              .replaceAll('=', ''),
          'code_challenge_method': 'S256',
        }),
      );
      await for (final request in server) {
        final query = request.uri.queryParameters;
        final valid = query['state'] == state;
        request.response
          ..statusCode = valid ? 200 : 404
          ..headers.contentType = ContentType.html
          ..write(
            valid
                ? '<!doctype html><meta charset="utf-8"><title>星願清單</title>'
                      '<p style="font:18px sans-serif;text-align:center;margin-top:20vh">'
                      '可以關閉這個分頁，回到星願清單了。</p>'
                : '',
          );
        await request.response.close();
        if (!valid) continue; // 不是這次授權的回應，例如瀏覽器要 favicon
        final code = query['code'];
        return code == null ? null : await _exchange(code, verifier, redirect);
      }
      return null;
    } finally {
      timer.cancel();
      await server.close(force: true);
    }
  }

  Future<Map<String, dynamic>> _exchange(
    String code,
    String verifier,
    String redirect,
  ) async {
    final response = await _http
        .post(
          Uri.https('oauth2.googleapis.com', '/token'),
          body: {
            'client_id': clientId,
            'client_secret': clientSecret,
            'code': code,
            'code_verifier': verifier,
            'grant_type': 'authorization_code',
            'redirect_uri': redirect,
          },
        )
        .timeout(const Duration(seconds: 30));
    if (response.statusCode != 200) {
      throw Exception('Google 授權失敗（${response.statusCode}）。');
    }
    return jsonDecode(response.body) as Map<String, dynamic>;
  }

  /// 登入用的 ID token；使用者取消時回傳 null
  Future<String?> signIn() async =>
      (await _authorize(['openid', 'email', 'profile']))?['id_token']
          as String?;

  // === 日曆授權：只留在記憶體，重新開啟 App 後要再按一次 ===

  @override
  Future<String?> token({required bool ask}) async {
    if (_calendarToken != null && DateTime.now().isBefore(_calendarExpires)) {
      return _calendarToken;
    }
    if (!ask) return null;
    final result = await _authorize(GoogleCalendarAccess.scopes);
    if (result == null) return null;
    _calendarExpires = DateTime.now().add(
      Duration(seconds: (result['expires_in'] as int? ?? 3600) - 60),
    );
    return _calendarToken = result['access_token'] as String?;
  }

  @override
  Future<void> forget(String token) async => _calendarToken = null;

  @override
  Future<void> revoke(String token) async {
    await forget(token);
    await _http.post(
      Uri.https('oauth2.googleapis.com', '/revoke'),
      body: {'token': token},
    );
  }
}
