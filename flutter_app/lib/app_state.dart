import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'core/i18n.dart';
import 'core/util.dart';
import 'data/cloud_sync.dart';
import 'data/todo_store.dart';
import 'services/age_gate.dart';
import 'services/auth.dart';
import 'services/chat.dart';
import 'services/gcal.dart';
import 'services/gemini.dart';
import 'services/reminders.dart';
import 'services/settings.dart';
import 'services/sound.dart';
import 'services/toasts.dart';

/// 整個 App 共用的物件，在這裡接起來
class AppState with WidgetsBindingObserver {
  AppState({
    required SharedPreferences prefs,
    required this.i18n,
    required this.auth,
    required AgeRecords ageRecords,
    CloudSync Function(TodoStore store)? sync,
    http.Client? httpClient,
    VoiceRecorder? recorder,
    CalendarAccess? calendarAccess,
    ReminderBackend? reminderBackend,
    bool soundEnabled = true,
  }) : settings = Settings(prefs),
       store = TodoStore(prefs, i18n),
       age = AgeGate(prefs, ageRecords) {
    this.sync = sync?.call(store);
    sound = Sound(settings, enabled: soundEnabled);
    chat = Chat(
      prefs,
      i18n,
      store,
      Gemini(settings, i18n, auth.idToken, client: httpClient),
      sound,
      recorder: recorder,
    );
    gcal = GoogleCalendar(
      prefs,
      i18n,
      store,
      toasts,
      access: calendarAccess,
      client: httpClient,
      whenSynced: this.sync?.whenSynced,
    );
    reminders = Reminders(
      prefs,
      store,
      reminderBackend,
      playRingtone: sound.ring,
    )..addListener(() => sound.setState(ringing: reminders.ringing.isNotEmpty));
    auth.addListener(_onAuthChanged);
    WidgetsBinding.instance.addObserver(this);
    _dailyTimer = Timer.periodic(const Duration(minutes: 1), (_) => _onTick());
    _onAuthChanged();
  }

  final I18n i18n;
  final Auth auth;
  final Settings settings;
  final AgeGate age;
  final TodoStore store;
  final Toasts toasts = Toasts();
  late final language = ValueNotifier(i18n.lang);
  final today = ValueNotifier(localDate(DateTime.now()));
  late final CloudSync? sync;
  late final Sound sound;
  late final Chat chat;
  late final GoogleCalendar gcal;
  late final Reminders reminders;
  late final Timer _dailyTimer;
  bool _foreground = true;
  String? _uid;

  void _onAuthChanged() {
    if (auth.checking) return;
    final uid = auth.profile?.uid;
    if (uid == _uid && (uid != null || store.owner == null)) return;
    _uid = uid;
    age.setUser(uid);
    sync?.stop();
    toasts.clear();
    if (uid == null) {
      unawaited(chat.close());
      store.signedOut();
    } else {
      store.signedIn(uid);
      sync?.start(uid);
    }
    sound.setState(signedIn: uid != null);
    gcal.onOwnerChanged();
  }

  /// 每分鐘和回到前景時執行，所以開著跨過午夜也會更新
  void _onTick() {
    if (!_foreground) return;
    today.value = localDate(DateTime.now());
    reminders.sync(); // 換時區或電腦剛睡醒時重新對時
    unawaited(gcal.checkDaily());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    sound.setState(foreground: _foreground);
    if (state == AppLifecycleState.paused) unawaited(sync?.flush());
    _onTick();
  }

  Future<void> signOut() async {
    await sync?.flushBeforeSignOut();
    await auth.signOut();
  }

  void setLang(String code) {
    i18n.setLang(code);
    store.onLanguageChanged();
    language.value = code;
  }

  void dispose() {
    _dailyTimer.cancel();
    auth.removeListener(_onAuthChanged);
    reminders.dispose();
    WidgetsBinding.instance.removeObserver(this);
    sync?.stop();
    toasts.clear();
  }
}

/// main() 或測試啟動時指定
late AppState app;

String t(String key, [Map<String, Object?>? params]) => app.i18n.t(key, params);
