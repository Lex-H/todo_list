import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:starwish/services/google_desktop.dart';

/// 假裝成瀏覽器：把 [reply] 的參數送回 App 開的暫時網址
Future<void> browser(Uri url, Map<String, String> reply) async {
  final client = HttpClient();
  final redirect = Uri.parse(url.queryParameters['redirect_uri']!);
  for (final query in [
    {'state': 'forged', 'code': 'bad'}, // 偽造的回應要被忽略
    {'state': url.queryParameters['state']!, ...reply},
  ]) {
    final request = await client.getUrl(
      redirect.replace(queryParameters: query),
    );
    await (await request.close()).drain<void>();
  }
  client.close();
}

void main() {
  late Uri opened;
  final exchanges = <Map<String, String>>[];
  DesktopGoogle google(Map<String, String> reply) {
    exchanges.clear();
    return DesktopGoogle(
      clientId: 'desktop-id',
      clientSecret: 'shh',
      openBrowser: (url) async {
        opened = url;
        browser(url, reply);
      },
      client: MockClient((request) async {
        exchanges.add(request.bodyFields);
        return http.Response(
          jsonEncode({
            'id_token': 'id',
            'access_token': 'access',
            'expires_in': 3600,
          }),
          200,
        );
      }),
    );
  }

  test('瀏覽器授權後拿到 ID token，忽略偽造的回應', () async {
    expect(await google({'code': 'good'}).signIn(), 'id');
    final sent = exchanges.single;
    expect(sent['code'], 'good');
    final challenge = base64Url
        .encode(sha256.convert(ascii.encode(sent['code_verifier']!)).bytes)
        .replaceAll('=', '');
    expect(opened.queryParameters['code_challenge'], challenge);
    expect(sent['redirect_uri'], startsWith('http://127.0.0.1:'));
  });

  test('使用者拒絕時不登入', () async {
    expect(await google({'error': 'access_denied'}).signIn(), isNull);
    expect(exchanges, isEmpty);
  });

  test('日曆授權在有效期內重複使用', () async {
    final access = google({'code': 'good'});
    expect(await access.token(ask: false), isNull);
    expect(await access.token(ask: true), 'access');
    expect(await access.token(ask: false), 'access');
    expect(exchanges, hasLength(1));
    await access.forget('access');
    expect(await access.token(ask: false), isNull);
  });

  test('沒有設定用戶端時給出說明', () {
    expect(DesktopGoogle(clientId: '').signIn(), throwsException);
  });
}
