import 'dart:convert';

import '../core/util.dart';

/// 待辦在記憶體、手機儲存空間和雲端都用同一份 Map，欄位名稱和網頁版完全相同。
typedef Todo = Map<String, dynamic>;

/// 尚未送到雲端的修改：待辦 id → { at, rev, del?, fields? }
///   at      修改時間；rev 每次修改都不同，用來確認送達的是不是最新一次
///   del     已刪除
///   fields  改過的欄位；null 代表整筆（新增的，或不知道改了哪裡）
typedef Pending = Map<String, Map<String, dynamic>>;

/// 共用資料格式，和網頁版 data.js 是同一套規則（schemaVersion 2）。
/// 只有純函式，不碰畫面、儲存空間或網路。改這裡之前請先對照 data.js，兩邊必須一致。
///
///   users/{uid}/todos/{待辦id}   待辦，一筆一份文件
///   users/{uid}/data/meta        資料格式版本
///   users/{uid}/data/todos       舊格式（全部待辦擠在一份文件），轉換後保留不動
class Schema {
  Schema._();

  static const version = 2;

  static T? _orNull<T>(Object? value) =>
      value is T && value != '' ? value : null;

  static String _str(Object? value) => value is String ? value : '';

  static num? _num(Object? value) =>
      value is num && value.isFinite ? value : null;

  /// 補齊缺少的欄位，去掉不認識的
  static Todo migrate(Map<String, dynamic> item) {
    final now = nowIso();
    final completed = item['completed'] == true;
    final summary = _str(item['summary']);
    return {
      'id': item['id'],
      'uid': _orNull<String>(item['uid']) ?? '${item['id']}@starwish',
      'type': _orNull<String>(item['type']) ?? 'todo',
      'summary': summary.isNotEmpty ? summary : _str(item['text']),
      'description': _str(item['description']),
      'location': _str(item['location']),
      'dtstart': _orNull<String>(item['dtstart']),
      'dtend': _orNull<String>(item['dtend']),
      'due': _orNull<String>(item['due']),
      'allDay': item['allDay'] == true,
      'timeBucket': _orNull<String>(item['timeBucket']) ?? 'inbox',
      'categories': [
        for (final c in item['categories'] is List ? item['categories'] : [])
          if (c is String) c,
      ],
      'priority': _num(item['priority']),
      'status':
          _orNull<String>(item['status']) ??
          (completed ? 'COMPLETED' : 'NEEDS-ACTION'),
      'completed': completed,
      'percentComplete': _num(item['percentComplete']) ?? (completed ? 100 : 0),
      'rrule': _orNull<String>(item['rrule']),
      'parentId': item['parentId'],
      'planId': item['planId'],
      'stageId': item['stageId'],
      'estimateMinutes': _num(item['estimateMinutes']),
      'order': _num(item['order']),
      'created': _orNull<String>(item['created']) ?? now,
      'lastModified': _orNull<String>(item['lastModified']) ?? now,
      'gcalCalendarId': _orNull<String>(item['gcalCalendarId']),
      'gcalEventId': _orNull<String>(item['gcalEventId']),
      'transp': _orNull<String>(item['transp']) ?? 'OPAQUE',
      'visibility': _orNull<String>(item['visibility']) ?? 'PRIVATE',
      'sequence': _num(item['sequence']) ?? 0,
      'valarm': [
        for (final a in item['valarm'] is List ? item['valarm'] : [])
          if (a is Map && a['trigger'] is String) Map<String, dynamic>.from(a),
      ],
      'exdate': item['exdate'] is List ? [...item['exdate']] : [],
      'recurrenceId': _orNull<Object>(item['recurrenceId']),
      'gcalColorId': _orNull<String>(item['gcalColorId']),
      'gcalUpdated': _orNull<String>(item['gcalUpdated']),
      'completedAt': _orNull<String>(item['completedAt']),
    };
  }

  static bool isValidId(Object? id) => id is String || id is num;

  /// Firestore 文件 id 不能有「/」，也不能是 . 或 .. 或 __x__
  static String docId(Object id) {
    final safe = '$id'.replaceAll('%', '%25').replaceAll('/', '%2F');
    return RegExp(r'^(\.\.?|__.*__)$').hasMatch(safe) ? '%$safe' : safe;
  }

  // --- 比對 ---

  /// 欄位順序不影響結果；null 和沒有這個欄位視為相同
  static String stable(Object? value) {
    if (value is List) return '[${value.map(stable).join(',')}]';
    if (value is Map) {
      final keys =
          value.keys.where((k) => value[k] != null).map((k) => '$k').toList()
            ..sort();
      return '{${keys.map((k) => '${jsonEncode(k)}:${stable(value[k])}').join(',')}}';
    }
    // JavaScript 不分 1 和 1.0
    if (value is double && value.isFinite && value == value.roundToDouble()) {
      return '${value.toInt()}';
    }
    return jsonEncode(value);
  }

  static List<String> changedFields(Map before, Map after) => [
    for (final key in {...before.keys, ...after.keys})
      if (stable(before[key]) != stable(after[key])) '$key',
  ];

  // --- 排序 ---
  // 陣列的順序就是畫面順序，存到雲端時用 order 欄位記住。
  // 只改真正移動過的項目：保留最長的一段遞增 order，其他的插進前後兩個值中間。
  static const _orderStep = 1024;

  static List<Todo> assignOrder(List<Todo> items) {
    num? order(int i) => _num(items[i]['order']);
    final tails = <int>[]; // tails[k] = 長度 k+1 的遞增序列中，結尾最小者的索引
    final previous = <int, int>{};
    for (var i = 0; i < items.length; i++) {
      final value = order(i);
      if (value == null) continue;
      var low = 0, high = tails.length;
      while (low < high) {
        final mid = (low + high) >> 1;
        if (order(tails[mid])! < value) {
          low = mid + 1;
        } else {
          high = mid;
        }
      }
      previous[i] = low > 0 ? tails[low - 1] : -1;
      if (low == tails.length) {
        tails.add(i);
      } else {
        tails[low] = i;
      }
    }
    final keep = <int>{};
    for (var i = tails.isEmpty ? -1 : tails.last; i >= 0; i = previous[i]!) {
      keep.add(i);
    }

    var start = 0;
    while (start < items.length) {
      if (keep.contains(start)) {
        start++;
        continue;
      }
      var end = start;
      while (end < items.length && !keep.contains(end)) {
        end++;
      }
      final count = end - start;
      final before = start > 0 ? order(start - 1) : null;
      final after = end < items.length ? order(end) : null;
      num step = _orderStep;
      num first;
      if (before == null && after == null) {
        first = 0;
      } else if (before == null) {
        first = after! - step * count;
      } else if (after == null) {
        first = before + step;
      } else {
        step = (after - before) / (count + 1);
        first = before + step;
        if (step < 1e-6) {
          // 中間塞不下了，全部重新編號
          for (var i = 0; i < items.length; i++) {
            items[i]['order'] = i * _orderStep;
          }
          return items;
        }
      }
      for (var i = start; i < end; i++) {
        items[i]['order'] = first + step * (i - start);
      }
      start = end;
    }
    return items;
  }

  /// 沒有 order 的（例如其他功能直接寫進雲端的）排最前面，和新增待辦的位置一致
  static List<Todo> sortByOrder(List<Todo> items) {
    final indexed = [for (var i = 0; i < items.length; i++) (i, items[i])];
    indexed.sort((a, b) {
      final x = _num(a.$2['order']) ?? double.negativeInfinity;
      final y = _num(b.$2['order']) ?? double.negativeInfinity;
      if (x != y) return x < y ? -1 : 1;
      if (x == double.negativeInfinity) return a.$1 - b.$1; // 維持原本的先後
      return '${a.$2['id']}'.compareTo('${b.$2['id']}');
    });
    return [for (final entry in indexed) entry.$2];
  }

  /// 子項目只能有一層；上層不存在就變回一般項目
  static List<Todo> fixHierarchy(List<Todo> items) {
    final byId = {for (final item in items) '${item['id']}': item};
    for (final item in items) {
      final parent = item['parentId'] == null
          ? null
          : byId['${item['parentId']}'];
      if (parent == null ||
          identical(parent, item) ||
          parent['parentId'] != null) {
        item['parentId'] = null;
      }
    }
    return items;
  }

  // --- 尚未送到雲端的修改 ---

  static int _revision = 0;
  static String _nextRev() =>
      '${DateTime.now().millisecondsSinceEpoch}-${++_revision}-${randomSuffix(4)}';

  /// saved 是上次存檔時每筆待辦的內容（id → stable 字串），比對後更新 pending 與 saved
  static void recordChanges(
    Pending pending,
    Map<String, String> saved,
    List<Todo> items,
  ) {
    final at = nowIso();
    final seen = <String>{};
    for (final item in items) {
      final id = '${item['id']}';
      seen.add(id);
      final key = stable(item);
      final before = saved[id];
      if (before == key) continue;
      final entry = pending[id];
      final wholeItem =
          before == null ||
          (entry != null && (entry['del'] == true || entry['fields'] == null));
      pending[id] = {
        // 新項目用它自己的時間：重複匯入同一個行程時，才不會蓋掉另一台已完成的狀態
        'at': before == null ? item['lastModified'] ?? at : at,
        'rev': _nextRev(),
        'fields': wholeItem
            ? null
            : <String>{
                ...?(entry?['fields'] as List?)?.cast<String>(),
                ...changedFields(jsonDecode(before) as Map, item),
              }.toList(),
      };
      saved[id] = key;
    }
    for (final id in saved.keys.toList()) {
      if (seen.contains(id)) continue;
      pending[id] = {'at': at, 'rev': _nextRev(), 'del': true};
      saved.remove(id);
    }
  }

  /// 不知道改了哪裡時，整筆標成待送出；時間用該筆自己的修改時間，合併時較新的一方優先
  static Pending markAll(Pending pending, Iterable<Todo> items) {
    for (final item in items) {
      pending['${item['id']}'] = {
        'at': item['lastModified'] ?? '',
        'rev': _nextRev(),
        'fields': null,
      };
    }
    return pending;
  }

  static bool _later(String a, String b) => a.compareTo(b) > 0;

  /// 把還沒送出的修改套到雲端版本上，同一欄位取較新的。
  /// 已經送達或輸給雲端的修改會從 pending 移除。cloudDocs 是雲端文件的原始內容。
  static List<Todo> applyPending(
    List<Map<String, dynamic>> cloudDocs,
    List<Todo> localItems,
    Pending pending,
  ) {
    final merged = <String, Todo>{};
    final times = <String, Map>{};
    for (final doc in cloudDocs) {
      if (!isValidId(doc['id'])) continue;
      final id = '${doc['id']}';
      merged[id] = migrate(doc);
      times[id] = doc['changedAt'] is Map ? doc['changedAt'] as Map : const {};
    }
    final local = {for (final item in localItems) '${item['id']}': item};
    for (final id in pending.keys.toList()) {
      final entry = pending[id]!;
      final deleted = entry['del'] == true;
      final cloud = merged[id];
      final mine = local[id];
      if (deleted ? cloud == null : mine == null) {
        pending.remove(id);
        continue;
      }
      if (cloud == null) {
        entry['fields'] = null;
        merged[id] = mine!;
        continue;
      }
      final at = '${entry['at'] ?? ''}';
      final changedAt = times[id]!;
      final fields = (entry['fields'] as List?)?.cast<String>();
      if (fields == null) {
        var cloudTime = _str(cloud['lastModified']);
        for (final time in changedAt.values) {
          if (time is String && _later(time, cloudTime)) cloudTime = time;
        }
        if (_later(cloudTime, at)) {
          pending.remove(id);
        } else if (deleted) {
          merged.remove(id);
        } else {
          merged[id] = mine!;
        }
        continue;
      }
      final winning = [
        for (final field in fields)
          if (_later(at, '${changedAt[field] ?? changedAt['all'] ?? ''}')) field,
      ];
      if (winning.isEmpty) {
        pending.remove(id);
        continue;
      }
      entry['fields'] = winning;
      merged[id] = {
        ...cloud,
        for (final field in winning) field: mine![field],
      };
    }
    return merged.values.toList();
  }

  /// 依 id 合併，兩邊都有時取較新的，時間相同則以 base 為準
  static List<Map<String, dynamic>> mergeNewest(
    Iterable<Map<String, dynamic>> base,
    Iterable<Map<String, dynamic>> extra,
  ) {
    final merged = {for (final item in base) '${item['id']}': item};
    for (final item in extra) {
      final existing = merged['${item['id']}'];
      if (existing == null ||
          _later(_str(item['lastModified']), _str(existing['lastModified']))) {
        merged['${item['id']}'] = item;
      }
    }
    return merged.values.toList();
  }
}

/// 讀取待辦欄位的捷徑
extension TodoFields on Todo {
  String get id => '${this['id']}';
  String get summary => this['summary'] as String;
  String get description => this['description'] as String;
  bool get completed => this['completed'] as bool;
  String get bucket => this['timeBucket'] as String;
  String? get parentId => this['parentId'] == null ? null : '${this['parentId']}';
  List<String> get categories => (this['categories'] as List).cast<String>();
  List<String> get alarms => [
    for (final alarm in this['valarm'] as List) (alarm as Map)['trigger'] as String,
  ];
}
