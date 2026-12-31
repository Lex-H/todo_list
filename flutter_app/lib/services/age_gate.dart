import 'dart:async';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// 雲端的確認紀錄。和網頁版 age.js 用同一個欄位：
/// users/{uid}/data/prefs 的 ageConfirmedAt。不儲存出生日期。
abstract class AgeRecords {
  Future<bool> isConfirmed(String uid);
  Future<void> confirm(String uid);
}

class FirestoreAgeRecords implements AgeRecords {
  FirestoreAgeRecords(this._db);
  final FirebaseFirestore _db;

  DocumentReference<Map<String, dynamic>> _prefs(String uid) =>
      _db.collection('users').doc(uid).collection('data').doc('prefs');

  @override
  Future<bool> isConfirmed(String uid) async =>
      (await _prefs(uid).get()).data()?['ageConfirmedAt'] != null;

  @override
  Future<void> confirm(String uid) => _prefs(uid).set({
    'ageConfirmedAt': DateTime.now().toUtc().toIso8601String(),
  }, SetOptions(merge: true));
}

enum AgeStatus { checking, needed, blocked, ok }

bool isAdult(DateTime birth, DateTime now) =>
    !DateTime(birth.year + AgeGate.minAge, birth.month, birth.day).isAfter(now);

/// 18 歲以上年齡確認：登入後檢查一次，新舊帳號都一樣。
class AgeGate extends ChangeNotifier {
  AgeGate(this._prefs, this._records);

  static const minAge = 18;

  /// 填了未滿 18 歲：這台裝置 24 小時內不能重填
  static const blockFor = Duration(hours: 24);
  static const _blockKey = 'starwish-age-blocked';
  static String _okKey(String uid) => 'starwish-age-ok-$uid';

  final SharedPreferences _prefs;
  final AgeRecords _records;
  String? _uid;
  AgeStatus status = AgeStatus.checking;

  bool get _blocked =>
      DateTime.now().millisecondsSinceEpoch - (_prefs.getInt(_blockKey) ?? 0) <
      blockFor.inMilliseconds;

  void _set(AgeStatus next) {
    status = next;
    notifyListeners();
  }

  void setUser(String? uid) {
    _uid = uid;
    if (uid == null) return _set(AgeStatus.checking);
    if (_prefs.getBool(_okKey(uid)) ?? false) return _set(AgeStatus.ok);
    _set(AgeStatus.checking);
    unawaited(_check(uid));
  }

  Future<void> _check(String uid) async {
    var confirmed = false;
    try {
      confirmed = await _records
          .isConfirmed(uid)
          .timeout(const Duration(seconds: 5));
    } catch (error) {
      debugPrint('[age] 讀取紀錄失敗：$error');
    }
    if (uid != _uid) return; // 期間已登出或換帳號
    if (confirmed) {
      await _prefs.setBool(_okKey(uid), true);
      if (uid == _uid) _set(AgeStatus.ok);
    } else {
      _set(_blocked ? AgeStatus.blocked : AgeStatus.needed);
    }
  }

  void submit(DateTime birth) {
    final uid = _uid;
    if (uid == null || status != AgeStatus.needed) return;
    if (!isAdult(birth, DateTime.now())) {
      _prefs.setInt(_blockKey, DateTime.now().millisecondsSinceEpoch);
      return _set(AgeStatus.blocked);
    }
    _prefs.setBool(_okKey(uid), true);
    // 離線時寫入會留在本機，連上後再送，所以不等它
    unawaited(
      _records
          .confirm(uid)
          .catchError((Object error) => debugPrint('[age] 寫入紀錄失敗：$error')),
    );
    _set(AgeStatus.ok);
  }
}
