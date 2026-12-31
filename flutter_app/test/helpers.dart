import 'dart:io';
import 'dart:typed_data';

import 'package:shared_preferences/shared_preferences.dart';
import 'package:starwish/app_state.dart';
import 'package:starwish/core/i18n.dart';
import 'package:starwish/services/age_gate.dart';
import 'package:starwish/services/auth.dart';
import 'package:starwish/services/chat.dart';
import 'package:starwish/services/gcal.dart';
import 'package:starwish/services/reminders.dart';
import 'package:http/http.dart' as http;

class FakeAuth extends Auth {
  FakeAuth([this._profile]);
  Profile? _profile;
  bool loading = false;
  String? failWith;

  void become(String? uid) {
    _profile = uid == null
        ? null
        : Profile(
            uid: uid,
            name: 'Test User',
            email: '$uid@example.com',
            hasPassword: true,
          );
    notifyListeners();
  }

  @override
  Profile? get profile => _profile;
  @override
  bool get checking => loading;
  @override
  Future<void> signIn(String email, String password) async {
    if (failWith != null) throw AuthException(failWith!);
    become('u1');
  }

  @override
  Future<void> register(String name, String email, String password) async =>
      become('u1');
  @override
  Future<void> signInWithGoogle() async => become('g1');
  @override
  Future<void> signOut() async => become(null);
  @override
  Future<void> updateName(String name) async {}
  @override
  Future<void> updatePassword(String password) async {}
  @override
  Future<String?> idToken() async => 'token';
}

class FakeAgeRecords implements AgeRecords {
  FakeAgeRecords({this.all = false});
  final bool all; // 一般測試：當作每個帳號都確認過
  final confirmed = <String>{};
  @override
  Future<bool> isConfirmed(String uid) async => all || confirmed.contains(uid);
  @override
  Future<void> confirm(String uid) async => confirmed.add(uid);
}

class FakeRecorder implements VoiceRecorder {
  bool allowed = true;
  int started = 0;
  @override
  Future<bool> requestPermission() async => allowed;
  @override
  Future<void> start() async => started++;
  @override
  Future<Uint8List?> stop() async => Uint8List.fromList([1, 2, 3]);
}

class FakeCalendar implements CalendarAccess {
  String? silent;
  String? asked = 'calendar-token';
  int asks = 0;
  final revoked = <String>[];
  @override
  Future<String?> token({required bool ask}) async {
    if (ask) asks++;
    return ask ? asked : silent;
  }

  @override
  Future<void> forget(String token) async => silent = null;
  @override
  Future<void> revoke(String token) async => revoked.add(token);
}

/// 建立一個不連網路、不發聲的 App
Future<AppState> createApp({
  Map<String, Object> saved = const {},
  String lang = 'zh-TW',
  Auth? auth,
  http.Client? client,
  VoiceRecorder? recorder,
  CalendarAccess? calendar,
  ReminderBackend? reminders,
  AgeRecords? ageRecords,
}) async {
  SharedPreferences.setMockInitialValues({
    'sw_lang': lang,
    'sw_lang_chosen': true,
    '_sw_onboarded': true,
    ...saved,
  });
  final prefs = await SharedPreferences.getInstance();
  final json = File('assets/i18n.json').readAsStringSync();
  return app = AppState(
    prefs: prefs,
    i18n: I18n(prefs, json),
    auth: auth ?? FakeAuth(const Profile(uid: 'u1', name: 'Test User')),
    httpClient: client,
    ageRecords: ageRecords ?? FakeAgeRecords(all: true),
    recorder: recorder ?? FakeRecorder(),
    calendarAccess: calendar ?? FakeCalendar(),
    reminderBackend: reminders,
    soundEnabled: false,
  );
}
