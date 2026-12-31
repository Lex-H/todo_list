import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import 'schema.dart';
import 'todo_store.dart';

/// 把 [TodoStore] 和 Firestore 同步，流程和網頁版 firebase.js 相同：
/// 先等伺服器回覆第一份資料並合併，之後持續監聽；只送出改過的待辦、改過的欄位，
/// 所以兩台裝置改同一筆的不同欄位也都會保留。
class CloudSync {
  CloudSync(this._db, this._store) {
    _store.onChanged = _scheduleSave;
  }

  static const _batchSize = 400; // Firestore 一批最多 500 筆
  static const _retryMin = Duration(seconds: 15);
  static const _retryMax = Duration(minutes: 10);

  final FirebaseFirestore _db;
  final TodoStore _store;

  String? _uid;
  int _session = 0; // 每次開始或停止監聽就加一，讓上一輪還沒結束的工作失效
  final List<StreamSubscription> _listeners = [];
  bool _synced = false; // 這次登入是否已和雲端完成第一次同步
  bool _fresh = false; // 雲端還沒有新格式的資料，第一次送出成功後才標記完成
  Timer? _saveTimer;
  Timer? _retryTimer;
  Duration _retryDelay = _retryMin;
  final Map<String, String> _inFlight = {}; // 待辦 id → 已送出、等待確認的 rev
  Set<String> _known = {}; // 雲端已有的待辦文件

  bool get isSynced => _synced;

  CollectionReference<Map<String, dynamic>> _collection(String name) =>
      _db.collection('users').doc(_uid).collection(name);

  void start(String uid) {
    _reset();
    _uid = uid;
    _retryDelay = _retryMin;
    unawaited(_listen());
  }

  void stop() {
    _reset();
    _uid = null;
  }

  void _reset() {
    _session++;
    for (final listener in _listeners) {
      listener.cancel();
    }
    _listeners.clear();
    _saveTimer?.cancel();
    _saveTimer = null;
    _retryTimer?.cancel();
    _inFlight.clear();
    _known = {};
    _synced = false;
    _fresh = false;
  }

  /// 停下來，過一段時間從頭同步。沒送出的修改都記在手機裡，不會遺失。
  void _restartLater(Object error, [Duration? delay]) {
    debugPrint('[sync] 同步中斷，稍後重試：$error');
    _reset();
    _retryTimer = Timer(delay ?? _retryDelay, () => unawaited(_listen()));
    _retryDelay = _retryDelay * 2 > _retryMax ? _retryMax : _retryDelay * 2;
  }

  StreamSubscription<T> _subscribe<T>(
    Stream<T> stream,
    void Function(T) onNext,
  ) {
    final mine = _session;
    final subscription = stream.listen(
      (snapshot) {
        if (mine == _session) onNext(snapshot);
      },
      onError: (Object error) {
        if (mine == _session) _restartLater(error);
      },
    );
    _listeners.add(subscription);
    return subscription;
  }

  /// 離線時的空結果不代表雲端沒有資料，所以等到伺服器回覆為止
  Future<DocumentSnapshot<Map<String, dynamic>>> _fromServer(String id) async {
    final result = Completer<DocumentSnapshot<Map<String, dynamic>>>();
    final subscription = _subscribe(
      _collection('data').doc(id).snapshots(includeMetadataChanges: true),
      (snapshot) {
        if (!snapshot.metadata.isFromCache && !result.isCompleted) {
          result.complete(snapshot);
        }
      },
    );
    final snapshot = await result.future;
    unawaited(subscription.cancel());
    _listeners.remove(subscription);
    return snapshot;
  }

  Future<void> _listen() async {
    final mine = _session;
    final meta = await _fromServer('meta');
    if (mine != _session) return;
    List<Map<String, dynamic>>? legacy;
    if (!meta.exists) {
      final old = await _fromServer('todos');
      if (mine != _session) return;
      final items = old.data()?['items'];
      if (items is List) {
        legacy = [
          for (final item in items)
            if (item is Map) Map<String, dynamic>.from(item),
        ];
      }
    }

    _subscribe(
      _collection('todos').snapshots(includeMetadataChanges: true),
      (snapshot) {
        if (!_synced && snapshot.metadata.isFromCache) return;
        if (_synced && snapshot.docChanges.isEmpty) return; // 只有連線狀態改變
        _known = {for (final doc in snapshot.docs) doc.id};
        final items = [for (final doc in snapshot.docs) doc.data()];
        if (_synced) {
          _store.cloudUpdate(items);
          return;
        }
        _synced = true;
        _fresh = !meta.exists;
        // 沒有完成標記但已有文件，代表上次轉換到一半：兩邊合併後重做
        final nothingYet = _fresh && legacy == null && items.isEmpty;
        _store.initialSync(
          nothingYet ? null : Schema.mergeNewest(items, legacy ?? const []),
          fresh: _fresh,
        );
      },
    );
  }

  void _scheduleSave() {
    // 第一次同步完成前不寫入，避免蓋掉還沒讀到的雲端資料；修改記在手機，同步時再合併
    if (!_synced) return;
    _saveTimer?.cancel();
    _saveTimer = Timer(
      const Duration(milliseconds: 400),
      () => unawaited(flush()),
    );
  }

  Map<String, dynamic> _toCloud(Todo item, Object? at) => {
    for (final entry in item.entries)
      if (entry.value != null) entry.key: entry.value,
    'changedAt': {'all': at},
    'updatedAt': FieldValue.serverTimestamp(),
  };

  Future<void> flush() async {
    _saveTimer?.cancel();
    _saveTimer = null;
    if (!_synced) return;
    final mine = _session;
    final byId = {for (final item in _store.todos) item.id: item};
    final work = [
      for (final entry in _store.pending.entries)
        if (_inFlight[entry.key] != entry.value['rev'] &&
            (entry.value['del'] == true || byId.containsKey(entry.key)))
          entry,
    ];
    try {
      final commits = <Future<void>>[];
      for (var i = 0; i < work.length; i += _batchSize) {
        final batch = _db.batch();
        final sent = <String, String>{};
        for (final MapEntry(key: id, value: change) in work.skip(i).take(
          _batchSize,
        )) {
          final key = Schema.docId(id);
          final ref = _collection('todos').doc(key);
          final fields = (change['fields'] as List?)?.cast<String>();
          if (change['del'] == true) {
            batch.delete(ref);
            _known.remove(key);
          } else if (fields != null && _known.contains(key)) {
            batch.update(ref, {
              'updatedAt': FieldValue.serverTimestamp(),
              for (final field in fields) ...{
                field: byId[id]![field],
                'changedAt.$field': change['at'],
              },
            });
          } else {
            batch.set(ref, _toCloud(byId[id]!, change['at']));
            _known.add(key);
          }
          sent[id] = _inFlight[id] = change['rev'] as String;
        }
        commits.add(
          batch.commit().then((_) {
            if (mine != _session) return;
            sent.forEach((id, rev) {
              if (_inFlight[id] == rev) _inFlight.remove(id);
            });
            _store.markSaved(sent);
          }),
        );
      }
      await Future.wait(commits);
      if (mine != _session) return;
      _retryDelay = _retryMin;
      if (_fresh) {
        _fresh = false;
        await _collection('data').doc('meta').set({
          'schemaVersion': Schema.version,
          'migratedAt': FieldValue.serverTimestamp(),
        }, SetOptions(merge: true));
      }
    } on FirebaseException catch (error) {
      // not-found：別台裝置剛刪掉這筆，馬上重新同步，把這裡的修改整筆寫回去
      if (mine == _session) {
        _restartLater(error, error.code == 'not-found' ? Duration.zero : null);
      }
    }
  }

  /// 登出前送出最後的修改；離線時最多等 3 秒，沒送達的記在手機，下次登入再送
  Future<void> flushBeforeSignOut() =>
      flush().timeout(const Duration(seconds: 3), onTimeout: () {});

  /// 等第一次同步完成；連不上雲端時最多等 5 秒，讓手機上的功能仍可使用
  Future<void> whenSynced() async {
    final deadline = DateTime.now().add(const Duration(seconds: 5));
    while (_uid != null && !_synced && DateTime.now().isBefore(deadline)) {
      await Future<void>.delayed(const Duration(milliseconds: 100));
    }
  }
}
