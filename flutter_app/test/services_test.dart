import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:starwish/data/schema.dart';
import 'package:starwish/services/gcal.dart';
import 'package:starwish/services/settings.dart';

import 'helpers.dart';

http.Response jsonResponse(Object data, [int status = 200]) => http.Response(
  jsonEncode(data),
  status,
  headers: {'content-type': 'application/json; charset=utf-8'},
);

/// 第一次回傳語音指令，之後回傳合成語音
MockClient geminiClient(
  Map<String, dynamic> command,
  List<http.Request> requests,
) => MockClient((request) async {
  requests.add(request);
  final body = jsonDecode(request.body) as Map;
  if ('${body['model']}'.contains('tts')) {
    return jsonResponse({'error': '語音服務忙碌'}, 503);
  }
  return jsonResponse({'output_text': '```json\n${jsonEncode(command)}\n```'});
});

Map<String, dynamic> event(String id, {String updated = 'v1', String? title}) {
  final now = DateTime.now();
  final start = DateTime(now.year, now.month, now.day, 9);
  return {
    'id': id,
    'summary': title ?? '行程 $id',
    'status': 'confirmed',
    'updated': updated,
    'created': '2026-01-01T00:00:00.000Z',
    'start': {'dateTime': start.toUtc().toIso8601String()},
    'end': {
      'dateTime': start.add(const Duration(hours: 1)).toUtc().toIso8601String(),
    },
  };
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('語音對話會執行待辦指令並記下對話', () async {
    final requests = <http.Request>[];
    final state = await createApp(
      client: geminiClient({
        'transcript': '新增買牛奶，刪除不存在的',
        'actions': [
          {'type': 'add', 'text': '買牛奶'},
          {'type': 'delete', 'target_id': 'nope'},
        ],
        'answer': '好的',
      }, requests),
    );
    state.store.deleteAll();
    await state.chat.startRecording();
    expect(state.chat.recording, isTrue);
    await state.chat.stopRecording();
    expect(state.store.todos.single.summary, '買牛奶');
    expect(state.chat.messages, hasLength(2));
    expect(state.chat.messages.first.text, '新增買牛奶，刪除不存在的');
    expect(state.chat.messages.last.text, contains('已新增「買牛奶」'));
    expect(state.chat.messages.last.text, contains('好的'));
    await pumpEventQueue(); // 語音在背景合成
    // 沒有自己的 Key 時走代理，並附上登入憑證與次數限制
    expect(requests.first.headers['Authorization'], 'Bearer token');
    expect(requests.first.headers['Origin'], 'android-app://com.lexh.starwish');
    expect(state.settings.aiUsed, 2);
    expect(state.chat.canRetryVoice, isTrue);
  });

  test('每日免費次數用完後不再送出請求', () async {
    final requests = <http.Request>[];
    final state = await createApp(
      client: geminiClient({
        'transcript': 'x',
        'actions': <Object>[],
        'answer': 'y',
      }, requests),
    );
    while (state.settings.useAi()) {}
    expect(state.settings.aiUsed, Settings.dailyLimit);
    await state.chat.startRecording();
    await state.chat.stopRecording();
    expect(requests, isEmpty);
    expect(state.chat.status, contains('今日免費次數已用完'));
  });

  test('填了自己的 Key 就直接連 Gemini，不計次數', () async {
    final requests = <http.Request>[];
    final state = await createApp(
      saved: {'starwish_gemini_api_key': 'my-key'},
      client: geminiClient({
        'transcript': 'x',
        'actions': <Object>[],
        'answer': 'y',
      }, requests),
    );
    await state.chat.startRecording();
    await state.chat.stopRecording();
    expect(requests.first.url.host, 'generativelanguage.googleapis.com');
    expect(requests.first.headers['x-goog-api-key'], 'my-key');
    expect(requests.first.headers.containsKey('Authorization'), isFalse);
    expect(state.settings.aiUsed, 0);
  });

  test('日曆：匯入、去重複、更新、刪除後不再出現', () async {
    var events = [event('a'), event('b')];
    final state = await createApp(
      client: MockClient((request) async {
        expect(request.headers['Authorization'], 'Bearer calendar-token');
        return jsonResponse({'items': events});
      }),
    );
    state.store.deleteAll();
    await state.gcal.importNow();
    expect(state.store.todos.map((e) => e.id), ['gcal_a', 'gcal_b']);
    expect(state.store.todos.first.bucket, 'today');
    expect(state.store.todos.first['dtstart'], endsWith('T09:00'));

    state.store.toggle('gcal_a');
    state.store.delete('gcal_b');
    events = [event('a', updated: 'v2', title: '改名'), event('b')];
    await state.gcal.importNow();
    final item = state.store.todos.single;
    expect(item.summary, '改名');
    expect(item.completed, isTrue);
  });

  test('日曆：已授權時每天自動匯入一次', () async {
    var requests = 0;
    final calendar = FakeCalendar()..silent = 'calendar-token';
    final state = await createApp(
      calendar: calendar,
      client: MockClient((_) async {
        requests++;
        return jsonResponse({
          'items': [event('a')],
        });
      }),
    );
    await state.gcal.importNow();
    await state.gcal.checkDaily();
    expect(requests, 1);
    expect(calendar.asks, 1);
  });

  test('全天行程與過期行程', () async {
    final gcal = (await createApp()).gcal;
    final result = gcal.mergeEvents(
      [
        Schema.migrate({
          'id': 'gcal_old',
          'summary': '昨天',
          'gcalEventId': 'old',
          'timeBucket': 'today',
          'dtstart': '2026-12-30T09:00',
          'dtend': '2026-12-30T10:00',
        }),
      ],
      [
        {
          'id': 'day',
          'start': {'date': '2026-12-31'},
          'end': {'date': '2027-01-02'},
          'description': '<b>粗體</b><br>第二行 &amp; 更多',
        },
      ],
      {},
      '2026-12-31',
    );
    expect(result.moved, 1);
    expect(result.list.last.bucket, 'other');
    final day = result.list.first;
    expect(day['allDay'], isTrue);
    expect(day['dtend'], '2027-01-01T23:59');
    expect(day.description, '粗體\n第二行 & 更多');
    expect(day.summary, '（未命名行程）');
    expect(htmlToText('a<p>b</p>'), contains('b'));
  });
}
