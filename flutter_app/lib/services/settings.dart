import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/util.dart';
import 'characters.dart';

enum AppTheme { dark, light, healing }

/// 只存在這支手機上的設定。key 名稱沿用網頁版的 localStorage。
class Settings extends ChangeNotifier {
  Settings(this._prefs) {
    if (_prefs.getInt(_firstVisitKey) == null) {
      _prefs.setInt(_firstVisitKey, DateTime.now().millisecondsSinceEpoch);
    }
  }

  static const dailyLimit = 10; // 每日免費 AI 次數
  static const _adminHash =
      '02927efad17a63b96fc3a48cc8dc7ff42de17d20c8a96bd7defd01068425080c';
  static const _firstVisitKey = 'sw_first_visit';

  final SharedPreferences _prefs;

  void _set(String key, Object? value) {
    switch (value) {
      case null || false || '':
        _prefs.remove(key);
      case final String text:
        _prefs.setString(key, text);
      case final int number:
        _prefs.setInt(key, number);
      default:
        _prefs.setBool(key, true);
    }
    notifyListeners();
  }

  AppTheme get theme =>
      AppTheme.values.asNameMap()[_prefs.getString('_sw_theme')] ??
      AppTheme.dark;
  set theme(AppTheme value) => _set('_sw_theme', value.name);

  Character get character => Character.byId(_prefs.getString('_sw_character'));
  set character(Character value) => _set('_sw_character', value.id);

  bool get onboarded => _prefs.getBool('_sw_onboarded') ?? false;
  set onboarded(bool value) => _set('_sw_onboarded', value);

  String get apiKey => _prefs.getString('starwish_gemini_api_key') ?? '';
  set apiKey(String value) => _set('starwish_gemini_api_key', value.trim());

  /// off / night / morning / rain；沒選過的人預設播放星夜
  String get track => _prefs.getString('sw_bgm_track') ?? 'night';
  set track(String value) => _set('sw_bgm_track', value);

  int get volume => _prefs.getInt('sw_bgm_volume') ?? 50;
  set volume(int value) => _set('sw_bgm_volume', value);

  // === 每日免費 AI 次數 ===

  int get aiUsed => _prefs.getString('starwish_proxy_date') == utcDate()
      ? _prefs.getInt('starwish_proxy_count') ?? 0
      : 0;
  int get aiRemaining => (dailyLimit - aiUsed).clamp(0, dailyLimit);

  bool useAi() {
    if (aiUnlimited) return true;
    final used = aiUsed;
    if (used >= dailyLimit) return false;
    _prefs.setString('starwish_proxy_date', utcDate());
    _set('starwish_proxy_count', used + 1);
    return true;
  }

  // === 管理員模式 ===

  /// 新的待辦有時間時，預設幾分鐘前提醒；null 為不要提醒
  int? get defaultReminder {
    final minutes = _prefs.getInt(_defaultReminderKey) ?? 60;
    return minutes < 0 ? null : minutes;
  }

  set defaultReminder(int? minutes) => _set(_defaultReminderKey, minutes ?? -1);
  static const _defaultReminderKey = 'sw_default_reminder';

  bool get admin => _prefs.getBool('sw_admin_unlocked') ?? false;
  bool get aiUnlimited => _prefs.getBool('sw_ai_unlimited') ?? false;
  set aiUnlimited(bool value) => _set('sw_ai_unlimited', value);
  bool get adsDisabled => _prefs.getBool('sw_ads_disabled') ?? false;
  set adsDisabled(bool value) => _set('sw_ads_disabled', value);

  bool unlockAdmin(String password) {
    if ('${sha256.convert(utf8.encode(password))}' != _adminHash) return false;
    _set('sw_admin_unlocked', true);
    return true;
  }

  // === 廣告提示：安裝滿 8 天後，每天最多 2 次，間隔至少 4 小時 ===

  bool shouldShowAd() {
    if (adsDisabled) return false;
    final now = DateTime.now().millisecondsSinceEpoch;
    final hour = const Duration(hours: 1).inMilliseconds;
    if (now - _prefs.getInt(_firstVisitKey)! < 8 * 24 * hour) return false;
    final today = utcDate();
    final count = _prefs.getString('sw_ad_date') == today
        ? _prefs.getInt('sw_ad_count') ?? 0
        : 0;
    if (count >= 2) return false;
    if (now - (_prefs.getInt('sw_ad_last') ?? 0) < 4 * hour) return false;
    _prefs.setString('sw_ad_date', today);
    _prefs.setInt('sw_ad_count', count + 1);
    _prefs.setInt('sw_ad_last', now);
    return true;
  }
}
