import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../data/schema.dart';
import '../data/todo_store.dart';

/// 鬧鐘鈴聲：檔案在 assets/audio
const ringtones = {'bgm_morning': '晨光', 'bgm_night': '星夜', 'bgm_rain': '雨聲'};

/// 一次要發生的提醒
class Reminder {
  Reminder({
    required this.todoId,
    required this.trigger,
    required this.at,
    required this.title,
    required this.isAlarm,
  });

  factory Reminder.fromJson(Map json) => Reminder(
    todoId: json['todoId'] as String,
    trigger: json['trigger'] as String,
    at: DateTime.fromMillisecondsSinceEpoch(json['at'] as int),
    title: json['title'] as String,
    isAlarm: json['isAlarm'] as bool,
  );

  final String todoId;
  final String trigger;
  final DateTime at;
  final String title;
  final bool isAlarm; // 響鈴直到按停止；否則只跳通知

  /// 系統用的編號：同一筆待辦的同一個提醒永遠是同一個，改時間時會蓋掉舊的
  late final int id = _hash('$todoId|$trigger');
  String get key => '$todoId|$trigger|${at.millisecondsSinceEpoch}';

  Map<String, Object> toJson() => {
    'todoId': todoId,
    'trigger': trigger,
    'at': at.millisecondsSinceEpoch,
    'title': title,
    'isAlarm': isAlarm,
  };

  Reminder postponed(DateTime time) => Reminder(
    todoId: todoId,
    trigger: trigger,
    at: time,
    title: title,
    isAlarm: isAlarm,
  );

  // FNV-1a，取 31 位元正數
  static int _hash(String text) {
    var hash = 0x811c9dc5;
    for (final byte in utf8.encode(text)) {
      hash = ((hash ^ byte) * 0x01000193) & 0xffffffff;
    }
    return (hash & 0x7fffffff).clamp(1, 0x7ffffffe);
  }
}

/// 提醒以哪個時間為準；規則和網頁版 reminders.js 相同：
/// 有開始時間用開始時間，只有日期（全天或截止日）時用當天早上 9 點
DateTime? reminderBase(Todo todo) {
  final start = todo['dtstart'] as String? ?? '';
  if (start.length > 10 && todo['allDay'] != true) {
    return DateTime.tryParse(start)?.toLocal();
  }
  final day = start.isNotEmpty ? start : todo['due'] as String? ?? '';
  return day.length < 10
      ? null
      : DateTime.tryParse('${day.substring(0, 10)}T09:00');
}

/// 一筆待辦最多幾個提醒
const maxReminders = 5;

/// 待辦剛有時間時自動加上的提醒，規則和網頁版相同。[minutes] 是設定裡的「預設提醒」，null 為不要提醒。
/// 只有日期的待辦在前一天晚上八點提醒。有時間但已來不及提前的，改成準時提醒。
String? defaultTrigger(Todo todo, int? minutes) {
  final base = reminderBase(todo);
  if (base == null || minutes == null) return null;
  final now = DateTime.now();
  final hasTime =
      (todo['dtstart'] as String? ?? '').length > 10 && todo['allDay'] != true;
  final before = hasTime ? minutes : 13 * 60; // 早上九點往前 13 小時
  if (base.subtract(Duration(minutes: before)).isAfter(now)) {
    return '-PT${before}M';
  }
  return hasTime && base.isAfter(now) ? '-PT0M' : null;
}

/// iCal 期間字串，例如 -PT15M、-P1D
Duration? parseTrigger(String trigger) {
  final match = RegExp(
    r'^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$',
  ).firstMatch(trigger);
  if (match == null) return null;
  int part(int index) => int.parse(match[index] ?? '0');
  final duration = Duration(
    days: part(2) * 7 + part(3),
    hours: part(4),
    minutes: part(5),
    seconds: part(6),
  );
  return match[1] == '-' ? -duration : duration;
}

/// 還沒完成的待辦在 [since] 之後的所有提醒，早的在前
List<Reminder> remindersOf(Iterable<Todo> todos, DateTime since) => [
  for (final todo in todos)
    if (!todo.completed)
      if (reminderBase(todo) case final base?)
        for (final alarm in (todo['valarm'] as List).cast<Map>())
          if (parseTrigger(alarm['trigger'] as String) case final offset?)
            if (base.add(offset) case final at when at.isAfter(since))
              Reminder(
                todoId: todo.id,
                trigger: alarm['trigger'] as String,
                at: at,
                title: todo.summary,
                isAlarm: alarm['action'] == 'AUDIO',
              ),
]..sort((a, b) => a.at.compareTo(b.at));

/// 交給作業系統準時執行的部分；Android 和 Windows 各有一份
abstract class ReminderBackend {
  /// 系統會自己響鈴（Android）。否則由 App 打開後播放音樂（Windows）
  bool get ringsNatively;

  /// 系統正在響的鬧鐘，[ringsNatively] 時才有
  Stream<List<Reminder>> get ringing;

  Future<void> init();

  /// 詢問通知權限；[alarm] 時一併要求可以在鎖定畫面顯示。回傳能不能通知
  Future<bool> askPermission({required bool alarm});
  Future<void> schedule(Reminder reminder, String ringtone);
  Future<void> cancel(int id);

  /// 全部安排完後呼叫，[alarms] 是接下來會響的鬧鐘
  Future<void> commit(List<Reminder> alarms);
}

/// 依待辦的內容安排提醒，並記錄哪些鬧鐘正在響
class Reminders extends ChangeNotifier {
  Reminders(this._prefs, this._store, this._backend, {this.playRingtone}) {
    _store.addListener(sync);
    unawaited(_start());
  }

  static const _knownKey = 'sw_reminders_known';
  static const _doneKey = 'sw_alarm_rung';
  static const _snoozeKey = 'sw_alarm_snooze';
  static const _ringtoneKey = 'sw_alarm_ringtone';
  static const snoozeTime = Duration(minutes: 10);

  /// 超過這段時間才打開 App，就不再補響
  static const _ringWindow = Duration(minutes: 10);

  /// Android 每個 App 最多 500 個；較晚的下次打開 App 時再排
  static const _maxScheduled = 200;

  final SharedPreferences _prefs;
  final TodoStore _store;
  final ReminderBackend? _backend; // 瀏覽器版沒有

  /// 播放或停止（null）鬧鐘音樂；Android 由系統播放時不會呼叫
  final void Function(String? ringtone)? playRingtone;

  List<Reminder> ringing = const [];

  /// 使用者不允許通知
  bool blocked = false;

  bool get supported => _backend != null;

  String get ringtone {
    final saved = _prefs.getString(_ringtoneKey);
    return ringtones.containsKey(saved) ? saved! : ringtones.keys.first;
  }

  set ringtone(String value) {
    _prefs.setString(_ringtoneKey, value);
    _scheduled.clear(); // 鈴聲跟著鬧鐘一起交給系統，換了要重新安排
    sync();
    notifyListeners();
  }

  final Map<int, String> _scheduled = {}; // 這次開啟 App 後已安排的內容
  StreamSubscription<List<Reminder>>? _nativeRinging;
  Timer? _timer;
  bool _ready = false;
  bool _asked = false;
  bool _disposed = false;
  Future<void> _queue = Future.value();

  Map<String, dynamic> _readMap(String key) {
    try {
      return jsonDecode(_prefs.getString(key) ?? '{}') as Map<String, dynamic>;
    } catch (_) {
      return {};
    }
  }

  Future<void> _start() async {
    final backend = _backend;
    if (backend == null) return;
    try {
      await backend.init();
    } catch (error) {
      debugPrint('[reminders] 無法啟動：$error');
      return;
    }
    if (_disposed) return;
    _ready = true;
    if (backend.ringsNatively) {
      _nativeRinging = backend.ringing.listen(_setRinging);
    }
    sync();
  }

  Reminder? _test;

  /// 十秒後響一次，讓使用者確認這台裝置會不會響
  void testAlarm(String title) {
    _test = Reminder(
      todoId: 'test',
      trigger: '${DateTime.now().millisecondsSinceEpoch}',
      at: DateTime.now().add(const Duration(seconds: 10)),
      title: title,
      isAlarm: true,
    );
    sync();
  }

  /// 目前有效的提醒；延後的鬧鐘換成新的時間
  List<Reminder> _live(DateTime since) {
    final snoozed = _readMap(_snoozeKey);
    return [
        ?_test,
        for (final item in remindersOf(
          _store.todos,
          since.subtract(const Duration(days: 1)),
        ))
          if (snoozed[item.key] case final int time)
            item.postponed(DateTime.fromMillisecondsSinceEpoch(time))
          else
            item,
      ].where((item) => item.at.isAfter(since)).toList()
      ..sort((a, b) => a.at.compareTo(b.at));
  }

  void sync() {
    if (!_ready || _disposed) return;
    _checkRinging();
    _queue = _queue.then((_) => _apply()).catchError((Object error) {
      debugPrint('[reminders] 安排失敗：$error');
    });
  }

  /// 等目前的安排完成；測試用
  @visibleForTesting
  Future<void> get settled => _queue;

  Future<void> _apply() async {
    final backend = _backend!;
    final now = DateTime.now();
    final wanted = _live(now).take(_maxScheduled).toList();
    if (wanted.isNotEmpty && !_asked) {
      _asked = true;
      blocked = !await backend.askPermission(
        alarm: wanted.any((item) => item.isAlarm),
      );
      notifyListeners();
    }
    final ids = {for (final item in wanted) item.id};
    // 剛到時間、待辦也還在的不要取消，否則會把正在響的鬧鐘關掉
    final current = {
      for (final item in _live(now.subtract(const Duration(days: 1)))) item.id,
    };
    for (final id in _readMap(_knownKey).keys.map(int.parse)) {
      if (ids.contains(id)) continue;
      _scheduled.remove(id);
      if (!current.contains(id)) await backend.cancel(id);
    }
    // 先記下編號再安排，中途被關掉也還找得到要取消的
    await _prefs.setString(
      _knownKey,
      jsonEncode({for (final id in ids) '$id': 1}),
    );
    var changed = false;
    for (final item in wanted) {
      final content = jsonEncode([item.toJson(), item.isAlarm ? ringtone : '']);
      if (_scheduled[item.id] == content) continue;
      await backend.schedule(item, ringtone);
      _scheduled[item.id] = content;
      changed = true;
    }
    final alarms = wanted.where((item) => item.isAlarm).toList();
    if (changed || alarms.length != _committed) {
      _committed = alarms.length;
      await backend.commit(alarms);
    }
  }

  int _committed = -1;

  // === 響鈴 ===

  void _setRinging(List<Reminder> items) {
    final before = {for (final item in ringing) item.key};
    if (setEquals(before, {for (final item in items) item.key})) return;
    ringing = items;
    if (!_backend!.ringsNatively) {
      playRingtone?.call(items.isEmpty ? null : ringtone);
      // 改由 App 播放音樂，收掉系統通知的鈴聲
      for (final item in items) {
        if (!before.contains(item.key)) unawaited(_backend.cancel(item.id));
      }
    }
    notifyListeners();
  }

  /// 找出該響的鬧鐘，並等到下一個。待辦完成、刪除或改時間後就停止
  void _checkRinging() {
    final backend = _backend!;
    final now = DateTime.now();
    final live = {
      for (final item in _live(now.subtract(const Duration(days: 1))))
        if (item.isAlarm) item.key: item,
    };
    if (backend.ringsNatively) {
      for (final item in ringing) {
        if (!live.containsKey(item.key)) unawaited(backend.cancel(item.id));
      }
      return;
    }
    final done = _readMap(_doneKey);
    final already = {for (final item in ringing) item.key};
    _setRinging([
      for (final item in live.values)
        if (!item.at.isAfter(now) &&
            !done.containsKey(item.key) &&
            (already.contains(item.key) ||
                now.difference(item.at) < _ringWindow))
          item,
    ]);
    _timer?.cancel();
    final next = live.values.where((item) => item.at.isAfter(now)).firstOrNull;
    if (next != null) {
      final wait = next.at.difference(now);
      // 電腦睡眠時計時器會停，所以最多等一分鐘就重新檢查
      _timer = Timer(
        wait < const Duration(minutes: 1) ? wait : const Duration(minutes: 1),
        _checkRinging,
      );
    }
  }

  void stop() => _dismiss(_doneKey, DateTime.now());
  void snooze() => _dismiss(_snoozeKey, DateTime.now().add(snoozeTime));

  void _dismiss(String mapKey, DateTime time) {
    final items = ringing;
    final now = DateTime.now().millisecondsSinceEpoch;
    final map = _readMap(mapKey)
      ..removeWhere((_, value) => now - (value as int) > 2 * 86400000);
    for (final item in items) {
      // 延後過的鬧鐘，記錄要掛在原本的時間上
      map[mapKey == _snoozeKey ? _originalKey(item) : item.key] =
          time.millisecondsSinceEpoch;
    }
    _prefs.setString(mapKey, jsonEncode(map));
    _setRinging(const []);
    _test = null;
    // 排在同一個佇列，取消完才會重新安排延後的鬧鐘
    _queue = _queue.then((_) async {
      for (final item in items) {
        _scheduled.remove(item.id);
        await _backend!.cancel(item.id);
      }
    });
    sync();
  }

  String _originalKey(Reminder item) =>
      remindersOf(
        _store.todos,
        DateTime.now().subtract(const Duration(days: 2)),
      ).where((other) => other.id == item.id).firstOrNull?.key ??
      item.key;

  @override
  void dispose() {
    _disposed = true;
    _store.removeListener(sync);
    _timer?.cancel();
    _nativeRinging?.cancel();
    super.dispose();
  }
}
