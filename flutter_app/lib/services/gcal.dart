import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../core/i18n.dart';
import '../core/util.dart';
import '../data/schema.dart';
import '../data/todo_store.dart';
import 'toasts.dart';

typedef MergeResult = ({List<Todo> list, int added, int updated, int moved});

/// 取得 Google 日曆的存取憑證；測試時可以換成假的
abstract class CalendarAccess {
  /// [ask] 為 false 時不打擾使用者，沒有授權過就回傳 null。使用者取消時也回傳 null。
  Future<String?> token({required bool ask});

  /// 憑證已失效，下次重新取得
  Future<void> forget(String token);
  Future<void> revoke(String token);
}

class GoogleCalendarAccess implements CalendarAccess {
  static const scopes = [
    'https://www.googleapis.com/auth/calendar.events.owned.readonly',
  ];

  GoogleSignInAuthorizationClient get _client =>
      GoogleSignIn.instance.authorizationClient;

  @override
  Future<String?> token({required bool ask}) async {
    try {
      final authorization = ask
          ? await _client.authorizeScopes(scopes)
          : await _client.authorizationForScopes(scopes);
      return authorization?.accessToken;
    } on GoogleSignInException catch (error) {
      if (!ask || error.code == GoogleSignInExceptionCode.canceled) return null;
      rethrow;
    }
  }

  @override
  Future<void> forget(String token) =>
      _client.clearAuthorizationToken(accessToken: token);

  @override
  Future<void> revoke(String token) async {
    await forget(token);
    await http.post(
      Uri.parse('https://oauth2.googleapis.com/revoke'),
      body: {'token': token},
    );
  }
}

/// 把 Google 主日曆當天的行程匯入「今天」。規則和網頁版 gcal.js 相同：
/// 同一個行程永遠對到同一筆待辦、不蓋掉使用者的修改、刪掉後不會又跑回來。
class GoogleCalendar extends ChangeNotifier {
  GoogleCalendar(
    this._prefs,
    this._i18n,
    this._store,
    this._toasts, {
    CalendarAccess? access,
    http.Client? client,
    this.whenSynced,
  }) : _access = access ?? GoogleCalendarAccess(),
       _http = client ?? http.Client();

  static const _stateKey = 'starwish_gcal';

  final SharedPreferences _prefs;
  final I18n _i18n;
  final TodoStore _store;
  final Toasts _toasts;
  final CalendarAccess _access;
  final http.Client _http;
  final Future<void> Function()? whenSynced;

  bool importing = false;
  ToastItem? _prompt;

  String _t(String key, [Map<String, Object?>? params]) => _i18n.t(key, params);

  // --- 每個帳號各自的狀態：{ connected, importedOn, skippedOn, seen: { 行程id: 結束日 } } ---

  Map<String, dynamic> _readAll() {
    try {
      return jsonDecode(_prefs.getString(_stateKey) ?? '{}')
          as Map<String, dynamic>;
    } catch (_) {
      return {};
    }
  }

  Map<String, dynamic> get _state =>
      (_readAll()[_store.owner ?? ''] as Map<String, dynamic>?) ?? {};

  void _patch(Map<String, dynamic> patch) {
    final all = _readAll();
    all[_store.owner ?? ''] = {..._state, ...patch};
    _prefs.setString(_stateKey, jsonEncode(all));
    notifyListeners();
  }

  bool get connected => _state['connected'] == true;
  bool get importedToday => _state['importedOn'] == localDate(DateTime.now());

  // --- 讀取行程 ---

  Future<List<Map<String, dynamic>>> _fetchToday(String token) async {
    final now = DateTime.now();
    final query = {
      'timeMin': nowIso(DateTime(now.year, now.month, now.day)),
      'timeMax': nowIso(DateTime(now.year, now.month, now.day + 1)),
      'singleEvents': 'true',
      'orderBy': 'startTime',
    };
    final events = <Map<String, dynamic>>[];
    String? page;
    do {
      final response = await _http
          .get(
            Uri.https(
              'www.googleapis.com',
              '/calendar/v3/calendars/primary/events',
              {...query, 'pageToken': ?page},
            ),
            headers: {'Authorization': 'Bearer $token'},
          )
          .timeout(const Duration(seconds: 30));
      Object? data;
      try {
        data = jsonDecode(utf8.decode(response.bodyBytes));
      } on FormatException {
        data = null;
      }
      final body = data is Map<String, dynamic> ? data : <String, dynamic>{};
      if (response.statusCode != 200) {
        if (response.statusCode == 401) await _access.forget(token);
        final error = body['error'];
        throw Exception(
          error is Map ? error['message'] : 'HTTP ${response.statusCode}',
        );
      }
      events.addAll(
        (body['items'] as List? ?? []).cast<Map<String, dynamic>>(),
      );
      page = body['nextPageToken'] as String?;
    } while (page != null);
    return events.where(_isWanted).toList();
  }

  static bool _isWanted(Map<String, dynamic> event) =>
      event['status'] != 'cancelled' &&
      event['eventType'] != 'workingLocation' &&
      !(event['attendees'] as List? ?? []).any(
        (p) => p['self'] == true && p['responseStatus'] == 'declined',
      );

  Map<String, dynamic> _fields(Map<String, dynamic> event) {
    final start = event['start'] as Map;
    final end = event['end'] as Map? ?? start;
    final startDate = start['date'] as String?;
    final String dtstart, dtend;
    if (startDate != null) {
      // Google 的全天行程結束日是「隔天」，換成最後一天
      final endDate = end['date'] as String? ?? startDate;
      final last = DateTime.parse(endDate);
      final lastDay = endDate.compareTo(startDate) > 0
          ? DateTime(last.year, last.month, last.day - 1)
          : last;
      dtstart = '${startDate}T00:00';
      dtend = '${localDate(lastDay)}T23:59';
    } else {
      final from = start['dateTime'] as String;
      dtstart = localDateTime(DateTime.parse(from).toLocal());
      dtend = localDateTime(
        DateTime.parse(end['dateTime'] as String? ?? from).toLocal(),
      );
    }
    final summary = (event['summary'] as String? ?? '').trim();
    return {
      'summary': summary.isEmpty ? _t('（未命名行程）') : summary,
      'description': htmlToText(event['description'] as String? ?? ''),
      'location': event['location'] ?? '',
      'dtstart': dtstart,
      'dtend': dtend,
      'allDay': startDate != null,
      'transp': event['transparency'] == 'transparent'
          ? 'TRANSPARENT'
          : 'OPAQUE',
      'gcalUpdated': event['updated'],
    };
  }

  // --- 合併 ---

  /// 待辦 id 由行程 id 決定，重複匯入或在另一台裝置匯入都會對到同一筆。
  MergeResult mergeEvents(
    List<Todo> list,
    List<Map<String, dynamic>> events,
    Set<String> seen,
    String date,
  ) {
    final now = nowIso();
    final incoming = {for (final event in events) event['id']: event};
    final existing = <Object?>{};
    var updated = 0;
    var moved = 0;
    final kept = <Todo>[];
    for (final item in list) {
      final eventId = item['gcalEventId'];
      if (eventId == null) {
        kept.add(item);
        continue;
      }
      existing.add(eventId);
      final event = incoming[eventId];
      if (event != null) {
        // 只有 Google 那邊改過才更新，不蓋掉使用者在這裡的修改
        if (event['updated'] == null ||
            event['updated'] == item['gcalUpdated']) {
          kept.add(item);
          continue;
        }
        final fields = _fields(event);
        final rescheduled = _day(fields['dtstart']) != _day(item['dtstart']);
        updated++;
        kept.add({
          ...item,
          ...fields,
          if (rescheduled) 'timeBucket': 'today',
          'lastModified': now,
        });
        continue;
      }
      // 前幾天的行程移出「今天」，待辦本身保留
      final lastDay = _day(item['dtend'] ?? item['dtstart']);
      if (item.bucket == 'today' &&
          item.parentId == null &&
          lastDay.isNotEmpty &&
          lastDay.compareTo(date) < 0) {
        moved++;
        kept.add({...item, 'timeBucket': 'other', 'lastModified': now});
      } else {
        kept.add(item);
      }
    }
    final added = [
      for (final event in events)
        if (!existing.contains(event['id']) && !seen.contains(event['id']))
          Schema.migrate({
            'id': 'gcal_${event['id']}',
            'uid': event['iCalUID'],
            ..._fields(event),
            'timeBucket': 'today',
            'gcalCalendarId': 'primary',
            'gcalEventId': event['id'],
            'gcalColorId': event['colorId'],
            // 用行程自己的時間，跨裝置合併時才不會蓋掉另一台已完成的狀態
            'created': event['created'],
            'lastModified': event['updated'],
          }),
    ];
    return (
      list: [...added, ...kept],
      added: added.length,
      updated: updated,
      moved: moved,
    );
  }

  static String _day(Object? time) =>
      time is String && time.length >= 10 ? time.substring(0, 10) : '';

  /// 回傳要顯示的結果；使用者換了帳號時回傳 null
  Future<String?> _import(String token) async {
    final owner = _store.owner;
    final date = localDate(DateTime.now());
    final events = await _fetchToday(token);
    await whenSynced?.call();
    if (_store.owner != owner) return null;
    final seen = Map<String, dynamic>.from(_state['seen'] as Map? ?? {});
    final result = mergeEvents(_store.todos, events, seen.keys.toSet(), date);
    if (result.added + result.updated + result.moved > 0) {
      _store.replaceList(result.list);
    }
    // 記住匯入過的行程，使用者刪掉後不會又跑回來；結束的行程不必再記
    seen.removeWhere((_, end) => '$end'.compareTo(date) < 0);
    for (final event in events) {
      seen[event['id'] as String] = _day(_fields(event)['dtend']);
    }
    _patch({'connected': true, 'importedOn': date, 'seen': seen});
    if (result.added + result.updated == 0) return _t('今天的行程已是最新');
    final message = _t('Google 日曆：新增 {n} 個、更新 {m} 個行程', {
      'n': result.added,
      'm': result.updated,
    });
    _toasts.show(
      ToastItem(
        ToastKind.undo,
        message,
        actionLabel: _t('撤銷'),
        onAction: _store.undo,
      ),
    );
    return message;
  }

  Future<T?> _busy<T>(Future<T?> Function() action) async {
    if (importing) return null;
    importing = true;
    notifyListeners();
    try {
      return await action();
    } finally {
      importing = false;
      notifyListeners();
    }
  }

  /// 使用者按下連結或匯入。回傳結果或錯誤訊息；取消時回傳 null。
  Future<String?> importNow() async {
    _closePrompt();
    try {
      return await _busy(() async {
        final owner = _store.owner;
        final token = await _access.token(ask: true);
        if (token == null || _store.owner != owner) return null;
        return _import(token);
      });
    } catch (error) {
      debugPrint('[gcal] $error');
      return _t('Google 日曆匯入失敗：{msg}', {
        'msg': '$error'.replaceFirst('Exception: ', ''),
      });
    }
  }

  /// 每天第一次打開 App 時：授權還有效就直接匯入，否則問使用者
  Future<void> checkDaily() async {
    final date = localDate(DateTime.now());
    if (_store.owner == null ||
        !connected ||
        importedToday ||
        _state['skippedOn'] == date) {
      _closePrompt();
      return;
    }
    if (importing || _prompt != null) return;
    try {
      final done = await _busy(() async {
        final token = await _access.token(ask: false);
        return token == null ? false : await _import(token) != null;
      });
      if (done != false) return;
    } catch (error) {
      debugPrint('[gcal] $error');
    }
    if (_store.owner == null || _prompt != null) return;
    final prompt = _prompt = ToastItem(
      ToastKind.confirm,
      _t('要匯入今天的 Google 日曆行程嗎？'),
      actionLabel: _t('匯入'),
      skipLabel: _t('略過'),
      onAction: () async {
        _prompt = null;
        final message = await importNow();
        if (message != null && _toasts.message == null) {
          _toasts.show(ToastItem(ToastKind.plain, message));
        }
      },
      onSkip: () {
        _prompt = null;
        _patch({'skippedOn': date});
      },
    );
    _toasts.ask(prompt, autoSkip: false);
  }

  void _closePrompt() {
    final prompt = _prompt;
    _prompt = null;
    if (prompt != null) _toasts.dismiss(prompt);
  }

  Future<void> disconnect() async {
    _closePrompt();
    _patch({'connected': false, 'importedOn': null, 'skippedOn': null});
    try {
      final token = await _access.token(ask: false);
      if (token != null) await _access.revoke(token);
    } catch (error) {
      debugPrint('[gcal] 撤銷授權失敗：$error');
    }
  }

  void onOwnerChanged() {
    _closePrompt();
    notifyListeners();
    unawaited(checkDaily());
  }
}

/// Google 的說明欄可能含 HTML，只留下文字
String htmlToText(String html) {
  const entities = {
    'amp': '&',
    'lt': '<',
    'gt': '>',
    'quot': '"',
    'apos': "'",
    'nbsp': ' ',
  };
  return html
      .replaceAll(
        RegExp(r'<br\s*/?>|</(p|div|li)>', caseSensitive: false),
        '\n',
      )
      .replaceAll(RegExp(r'</?[a-zA-Z][^>]*>'), '')
      .replaceAllMapped(RegExp(r'&(#x[0-9a-fA-F]+|#\d+|\w+);'), (match) {
        final name = match[1]!;
        if (!name.startsWith('#')) return entities[name] ?? match[0]!;
        final code = name.startsWith('#x')
            ? int.parse(name.substring(2), radix: 16)
            : int.parse(name.substring(1));
        return code > 0 && code <= 0x10FFFF
            ? String.fromCharCode(code)
            : match[0]!;
      })
      .trim();
}
