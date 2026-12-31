import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/i18n.dart';
import '../core/util.dart';
import 'schema.dart';

enum TodoView { inbox, today, week, month, other, labels }

const timeBuckets = ['inbox', 'today', 'week', 'month', 'other'];

const bucketLabels = {
  'inbox': 'Inbox 蒐集箱',
  'today': '今天',
  'week': '本周',
  'month': '本月',
  'other': '其他',
};

const defaultLabels = ['個人', '工作', '學習', '健康', '家庭', '朋友', '點子'];

/// 從「#標籤」文字整理出的結果
typedef ParsedTitle = ({
  String text,
  List<String> categories,
  List<String> unknownTags,
});

/// 待辦清單與標籤：畫面讀這裡，所有修改也都經過這裡，再存到手機並交給雲端同步。
///
/// 待辦屬於某個帳號（owner）。登出時把該帳號的待辦和未送出的修改收起來，清空畫面，
/// 避免被下一個登入的帳號上傳。行為和網頁版 app.js 相同。
class TodoStore extends ChangeNotifier {
  TodoStore(this._prefs, this._i18n) {
    _load();
  }

  static const _todosKey = 'starwish_todos';
  static const _ownerKey = 'starwish_todos_owner';
  static const _pendingKey = 'starwish_todos_pending';
  static const _labelsKey = 'starwish_labels';
  static String _stashKey(String uid) => '${_todosKey}_$uid';
  static const _undoLimit = 20;

  final SharedPreferences _prefs;
  final I18n _i18n;

  List<Todo> todos = [];
  List<String> labels = [];
  String? owner;
  Pending pending = {};
  TodoView view = TodoView.inbox;
  late String activeLabel;

  /// 有修改要送上雲端時呼叫
  VoidCallback? onChanged;

  Map<String, String> _saved = {}; // 上次存檔時的內容，用來找出改了哪些欄位
  final List<String> _undoStack = [];
  final List<String> _redoStack = [];

  bool get canUndo => _undoStack.isNotEmpty;
  bool get canRedo => _redoStack.isNotEmpty;

  // === 讀取與存檔 ===

  void _load() {
    owner = _prefs.getString(_ownerKey);
    todos = _readTodos(_prefs.getString(_todosKey)) ?? _starterTodos();
    _saved = _snapshot();
    pending = _readPending(_prefs.getString(_pendingKey));
    labels = _readLabels(_prefs.getString(_labelsKey)) ?? [...defaultLabels];
    activeLabel = labels.first;
  }

  static List<Todo>? _readTodos(String? json) {
    if (json == null) return null;
    try {
      return Schema.fixHierarchy(_cleanList(jsonDecode(json) as List));
    } catch (_) {
      return null;
    }
  }

  static List<Todo> _cleanList(List items) => [
    for (final item in items)
      if (item is Map && Schema.isValidId(item['id']))
        Schema.migrate(Map<String, dynamic>.from(item)),
  ];

  static Pending _readPending(String? json) {
    if (json == null) return {};
    try {
      return pendingFrom(jsonDecode(json));
    } catch (_) {
      return {};
    }
  }

  static Pending pendingFrom(Object? value) => {
    if (value is Map)
      for (final entry in value.entries)
        '${entry.key}': Map<String, dynamic>.from(entry.value as Map),
  };

  static List<String>? _readLabels(String? json) {
    if (json == null) return null;
    try {
      final list = cleanLabels(jsonDecode(json));
      return list.isEmpty ? null : list;
    } catch (_) {
      return null;
    }
  }

  static List<String> cleanLabels(Object? value) => [
    if (value is List)
      for (final label in value)
        if (label is String && label.trim().isNotEmpty) label,
  ];

  List<Todo> _starterTodos() => [
    Schema.migrate({'id': 1, 'text': _i18n.t('歡迎使用星願清單')}),
    Schema.migrate({'id': 2, 'text': _i18n.t('點擊核取方塊完成任務'), 'completed': true}),
  ];

  /// 還沒改過歡迎範例的人換語言時，範例跟著換
  void onLanguageChanged() {
    if (_prefs.getString(_todosKey) == null) {
      todos = _starterTodos();
      _saved = _snapshot();
    }
    notifyListeners();
  }

  Map<String, String> _snapshot() => {
    for (final item in todos) item.id: Schema.stable(item),
  };

  void _writeTodos() => _prefs.setString(_todosKey, jsonEncode(todos));

  void _writePending() {
    if (pending.isEmpty) {
      _prefs.remove(_pendingKey);
    } else {
      _prefs.setString(_pendingKey, jsonEncode(pending));
    }
  }

  void _persist() {
    Schema.assignOrder(todos);
    _writeTodos();
    if (owner != null) {
      Schema.recordChanges(pending, _saved, todos);
      _writePending();
      onChanged?.call();
    }
    notifyListeners();
  }

  // === 復原 / 重做 ===

  void _recordUndo() {
    _undoStack.add(jsonEncode(todos));
    if (_undoStack.length > _undoLimit) _undoStack.removeAt(0);
    _redoStack.clear();
  }

  void _restore(List<String> from, List<String> to) {
    if (from.isEmpty) return;
    to.add(jsonEncode(todos));
    todos = _cleanList(jsonDecode(from.removeLast()) as List);
    _persist();
  }

  void undo() => _restore(_undoStack, _redoStack);
  void redo() => _restore(_redoStack, _undoStack);

  /// 記住目前狀態後套用修改；[items] 是修改後的整份清單
  void _commit(List<Todo> items) {
    _recordUndo();
    todos = items;
    _persist();
  }

  void _patchWhere(bool Function(Todo) test, Map<String, dynamic> patch) {
    _commit([
      for (final item in todos)
        test(item) ? {...item, ...patch, 'lastModified': nowIso()} : item,
    ]);
  }

  // === 畫面要的清單 ===

  Todo? find(String id) {
    for (final item in todos) {
      if (item.id == id) return item;
    }
    return null;
  }

  /// 目前視圖的待辦：未完成在前，子項目跟在上層後面
  List<Todo> get visible {
    final sorted = [
      ...todos.where((item) => !item.completed),
      ...todos.where((item) => item.completed),
    ];
    final ids = {for (final item in sorted) item.id};
    final children = <String, List<Todo>>{};
    final roots = <Todo>[];
    for (final item in sorted) {
      final parent = item.parentId;
      if (parent == null || !ids.contains(parent)) {
        roots.add(item);
      } else {
        children.putIfAbsent(parent, () => []).add(item);
      }
    }
    return [
      for (final root in roots)
        if (view == TodoView.labels
            ? root.categories.contains(activeLabel)
            : root.bucket == view.name) ...[
          root,
          ...?children[root.id],
        ],
    ];
  }

  void switchView(TodoView value) {
    view = value;
    notifyListeners();
  }

  void switchLabel(String label) {
    activeLabel = label;
    notifyListeners();
  }

  // === 修改待辦 ===

  Todo _newTodo(String summary, {List<String> categories = const []}) {
    final now = nowIso();
    return Schema.migrate({
      'id': newId(),
      'uid': '${newId()}@starwish',
      'summary': summary,
      'timeBucket': view == TodoView.labels ? 'inbox' : view.name,
      'categories': {
        if (view == TodoView.labels) activeLabel,
        ...categories,
      }.toList(),
      'created': now,
      'lastModified': now,
    });
  }

  /// 新增到最上面，回傳 id
  String add(
    String summary, {
    List<String> categories = const [],
    Map<String, dynamic> fields = const {},
  }) {
    final todo = {..._newTodo(summary, categories: categories), ...fields};
    _commit([todo, ...todos]);
    return todo.id;
  }

  /// 在指定待辦後面插入空白待辦，回傳 id
  String? addBlankAfter(String id) {
    final index = todos.indexWhere((item) => item.id == id);
    if (index < 0) return null;
    final current = todos[index];
    final todo = {
      ..._newTodo(''),
      'timeBucket': current.bucket,
      'categories': [...current.categories],
      'completed': current.completed,
    };
    _commit([...todos]..insert(index + 1, todo));
    return todo.id;
  }

  /// 完成或取消完成，子項目一起變
  void toggle(String id) {
    final current = find(id);
    if (current == null) return;
    final completed = !current.completed;
    _patchWhere((item) => item.id == id || item.parentId == id, {
      'completed': completed,
      'status': completed ? 'COMPLETED' : 'NEEDS-ACTION',
      'percentComplete': completed ? 100 : 0,
      'completedAt': completed ? nowIso() : null,
    });
  }

  void update(String id, Map<String, dynamic> patch) =>
      _patchWhere((item) => item.id == id, patch);

  void delete(String id) => _commit([
    for (final item in todos)
      if (item.id != id && item.parentId != id) item,
  ]);

  void deleteAll() {
    if (todos.isNotEmpty) _commit([]);
  }

  /// 匯入時整份取代
  void replaceAll(List<Map<String, dynamic>> items) => _commit(
    Schema.fixHierarchy(
      _cleanList(
        {
          for (final item in items)
            if (Schema.isValidId(item['id'])) '${item['id']}': item,
        }.values.toList(),
      ),
    ),
  );

  void append(List<Todo> items) => _commit([...todos, ...items]);

  /// 一次套用多項修改（語音指令、日曆匯入），只算一步復原
  void replaceList(List<Todo> items) => _commit(items);

  /// 拖曳結束：[orderedIds] 是畫面上的新順序。[newParentId] 有給時才改變階層。
  void applyDrag(
    List<String> orderedIds, {
    String? movedId,
    bool changeParent = false,
    String? newParentId,
  }) {
    final byId = {for (final item in todos) item.id: item};
    final shown = orderedIds.toSet();
    final slots = [
      for (var i = 0; i < todos.length; i++)
        if (shown.contains(todos[i].id)) i,
    ];
    final next = [...todos];
    for (var k = 0; k < orderedIds.length; k++) {
      next[slots[k]] = byId[orderedIds[k]]!;
    }
    if (changeParent) {
      final index = next.indexWhere((item) => item.id == movedId);
      next[index] = {
        ...next[index],
        'parentId': newParentId == null ? null : byId[newParentId]!['id'],
      };
    }
    _commit(next);
  }

  // === 標籤 ===

  void _persistLabels() {
    _prefs.setString(_labelsKey, jsonEncode(labels));
    if (!labels.contains(activeLabel)) {
      activeLabel = labels.firstOrNull ?? defaultLabels.first;
    }
    notifyListeners();
  }

  bool addLabel(String name) {
    final label = name.trim();
    if (label.isEmpty || labels.contains(label)) return false;
    labels = [...labels, label];
    _persistLabels();
    return true;
  }

  void deleteLabel(String label) {
    labels = [
      for (final item in labels)
        if (item != label) item,
    ];
    _persistLabels();
  }

  void setLabels(List<String> value) {
    labels = value;
    _persistLabels();
  }

  /// 把標題裡的 #標籤 拿出來；清單裡沒有的標籤放進 unknownTags，由畫面詢問要不要新增
  ParsedTitle parseTitle(String raw, List<String> current) {
    final tags = <String>[];
    final text = raw
        .replaceAllMapped(RegExp(r'(^|\s)#(\S+)'), (match) {
          tags.add(match[2]!);
          return match[1]!;
        })
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
    return (
      text: text,
      categories: {...current, ...tags.where(labels.contains)}.toList(),
      unknownTags: [
        for (final tag in tags)
          if (!labels.contains(tag)) tag,
      ],
    );
  }

  // === 帳號與雲端 ===

  void _setOwner(String? uid) {
    owner = uid;
    if (uid == null) {
      _prefs.remove(_ownerKey);
    } else {
      _prefs.setString(_ownerKey, uid);
    }
    _writePending();
  }

  void _replaceTodos(List<Todo> items) {
    todos = Schema.fixHierarchy(items);
    _saved = _snapshot();
    _writeTodos();
    _undoStack.clear();
    _redoStack.clear();
    notifyListeners();
  }

  void signedIn(String uid) {
    if (owner == uid) return;
    if (owner != null) signedOut();
    List<Todo>? stashed;
    final stash = _prefs.getString(_stashKey(uid));
    pending = {};
    if (stash != null) {
      try {
        final data = jsonDecode(stash) as Map;
        stashed = _cleanList(data['todos'] as List);
        pending = pendingFrom(data['pending']);
      } catch (_) {
        stashed = null;
      }
    }
    _setOwner(uid);
    if (stashed != null) {
      _replaceTodos(stashed);
      _prefs.remove(_stashKey(uid));
    }
  }

  void signedOut() {
    final uid = owner;
    if (uid == null) return;
    _prefs.setString(
      _stashKey(uid),
      jsonEncode({'todos': todos, 'pending': pending}),
    );
    pending = {};
    _setOwner(null);
    _replaceTodos([]);
  }

  /// 登入後第一次讀到雲端資料。[cloud] 為 null 代表雲端什麼都沒有；
  /// [fresh] 代表雲端還不是新格式，要把全部待辦重新寫一次。
  void initialSync(List<Map<String, dynamic>>? cloud, {required bool fresh}) {
    if (cloud == null) Schema.markAll(pending, todos);
    final merged = Schema.applyPending(cloud ?? const [], todos, pending);
    if (fresh) Schema.markAll(pending, merged);
    _replaceTodos(Schema.sortByOrder(merged));
    _persist();
  }

  void cloudUpdate(List<Map<String, dynamic>> cloud) {
    // 還沒送達的修改繼續留在畫面上；用副本，因為送達與否由 markSaved 決定
    final copy = pendingFrom(jsonDecode(jsonEncode(pending)));
    final merged = Schema.fixHierarchy(
      Schema.sortByOrder(Schema.applyPending(cloud, todos, copy)),
    );
    if (Schema.stable(merged) != Schema.stable(todos)) _replaceTodos(merged);
  }

  /// [sent] 是已送達的修改（待辦 id → rev）
  void markSaved(Map<String, String> sent) {
    sent.forEach((id, rev) {
      if (pending[id]?['rev'] == rev) pending.remove(id);
    });
    _writePending();
  }
}
