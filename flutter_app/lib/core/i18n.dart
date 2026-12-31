import 'dart:convert';
import 'dart:ui';

import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// 多語系。以繁體中文原文當 key；翻譯表 assets/i18n.json 由 tool/extract_i18n.js
/// 從網頁版的 i18n.js 產生。查不到翻譯時顯示原文。
class I18n {
  I18n(this._prefs, String json) {
    final data = jsonDecode(json) as Map<String, dynamic>;
    final order = (data['order'] as List).cast<String>();
    final table = data['table'] as Map<String, dynamic>;
    for (var i = 0; i < order.length; i++) {
      _strings[order[i]] = {
        for (final entry in table.entries)
          entry.key: (entry.value as List)[i] as String,
      };
    }
    final saved = _prefs.getString(_langKey);
    lang = langs.containsKey(saved) ? saved! : detectLang();
  }

  static Future<I18n> load(SharedPreferences prefs) async =>
      I18n(prefs, await rootBundle.loadString('assets/i18n.json'));

  static const _langKey = 'sw_lang';
  static const _chosenKey = 'sw_lang_chosen';

  static const langs = {
    'zh-TW': '繁體中文',
    'zh-CN': '简体中文',
    'en': 'English',
    'ja': '日本語',
    'ko': '한국어',
    'de': 'Deutsch',
    'fr': 'Français',
    'es': 'Español',
    'pt': 'Português',
    'ru': 'Русский',
    'id': 'Indonesia',
    'vi': 'Tiếng Việt',
    'it': 'Italiano',
  };

  static const englishNames = {
    'zh-TW': 'Traditional Chinese',
    'zh-CN': 'Simplified Chinese',
    'en': 'English',
    'ja': 'Japanese',
    'ko': 'Korean',
    'de': 'German',
    'fr': 'French',
    'es': 'Spanish',
    'pt': 'Portuguese',
    'ru': 'Russian',
    'id': 'Indonesian',
    'vi': 'Vietnamese',
    'it': 'Italian',
  };

  /// 設定頁「語言」標題前面加上的母語寫法
  static const nativeWords = {
    'zh-CN': '语言',
    'ja': '言語',
    'ko': '언어',
    'de': 'Sprache',
    'fr': 'Langue',
    'es': 'Idioma',
    'pt': 'Idioma',
    'ru': 'Язык',
    'id': 'Bahasa',
    'vi': 'Ngôn ngữ',
    'it': 'Lingua',
  };

  final SharedPreferences _prefs;
  final Map<String, Map<String, String>> _strings = {};
  late String lang;

  String get englishName => englishNames[lang]!;
  bool get isChosen => _prefs.getBool(_chosenKey) ?? false;

  Locale get locale => switch (lang) {
    'zh-TW' => const Locale.fromSubtags(
      languageCode: 'zh',
      scriptCode: 'Hant',
      countryCode: 'TW',
    ),
    'zh-CN' => const Locale.fromSubtags(
      languageCode: 'zh',
      scriptCode: 'Hans',
      countryCode: 'CN',
    ),
    final code => Locale(code),
  };

  /// intl 套件用的語系代碼
  String get intlLocale => lang.replaceAll('-', '_');

  void setLang(String code) {
    if (!langs.containsKey(code)) return;
    lang = code;
    _prefs.setString(_langKey, code);
  }

  void markChosen() => _prefs.setBool(_chosenKey, true);

  static String? _normalize(Locale locale) {
    if (locale.languageCode == 'zh') {
      final simplified =
          locale.scriptCode == 'Hans' ||
          (locale.scriptCode == null &&
              const ['CN', 'SG'].contains(locale.countryCode));
      return simplified ? 'zh-CN' : 'zh-TW';
    }
    // Android 舊代碼的印尼文是 in
    final code = locale.languageCode == 'in' ? 'id' : locale.languageCode;
    return langs.containsKey(code) ? code : null;
  }

  static String detectLang() {
    for (final locale in PlatformDispatcher.instance.locales) {
      final found = _normalize(locale);
      if (found != null) return found;
    }
    return 'en';
  }

  String t(String key, [Map<String, Object?>? params]) {
    var text = _strings[lang]?[key] ?? key;
    params?.forEach(
      (name, value) => text = text.replaceAll('{$name}', '$value'),
    );
    return text;
  }
}
