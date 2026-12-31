import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../core/i18n.dart';
import '../core/util.dart';
import '../data/transfer.dart';
import '../services/settings.dart';
import '../services/sound.dart';
import 'pickers.dart';
import 'reminder_sheet.dart';
import 'profile_sheet.dart';
import 'theme.dart';
import 'toast_host.dart';
import 'widgets.dart';

Future<void> showSettings(BuildContext context) =>
    showSheet<void>(context, (_) => const SettingsSheet());

const _tracks = {'off': '關閉音樂', 'night': '星夜', 'morning': '晨光', 'rain': '雨聲'};

class SettingsSheet extends StatefulWidget {
  const SettingsSheet({super.key});

  @override
  State<SettingsSheet> createState() => _SettingsSheetState();
}

class _SettingsSheetState extends State<SettingsSheet> {
  final _key = TextEditingController(text: app.settings.apiKey);
  final _label = TextEditingController();
  bool _showKey = false;
  String _status = '';

  Settings get _settings => app.settings;

  @override
  void dispose() {
    _key.dispose();
    _label.dispose();
    super.dispose();
  }

  void _setStatus(String text) {
    if (mounted) setState(() => _status = text);
  }

  // === 匯入 / 匯出 ===

  Future<void> _export(String extension) async {
    final count = app.store.todos.length;
    final isJson = extension == 'json';
    final text = isJson ? exportJson(app.store) : exportIcal(app.store.todos);
    try {
      final saved = await FilePicker.saveFile(
        fileName: 'starwish-${localDate(DateTime.now())}.$extension',
        bytes: utf8.encode(text),
        mimeType: isJson ? 'application/json' : 'text/calendar',
      );
      if (saved == null && !kIsWeb) return; // 使用者取消
      _setStatus(
        t(isJson ? '已匯出 {n} 筆任務。' : '已匯出 {n} 筆任務 (.ics)。', {'n': count}),
      );
    } catch (error) {
      debugPrint('[export] $error');
      _setStatus(t('匯出失敗：{msg}', {'msg': error}));
    }
  }

  Future<void> _import(String extension) async {
    try {
      final file = await FilePicker.pickFile();
      if (file == null) return;
      final text = utf8.decode(await file.readAsBytes());
      if (extension == 'json') {
        final data = parseJson(text);
        app.store.replaceAll(data.todos);
        if (data.labels case final labels?) app.store.setLabels(labels);
        _setStatus(t('已匯入 {n} 筆任務。', {'n': app.store.todos.length}));
      } else {
        final items = parseIcal(text);
        if (items.isEmpty) {
          _setStatus(t('iCal 匯入失敗：{msg}', {'msg': t('無有效 VTODO 資料')}));
          return;
        }
        app.store.append(items);
        _setStatus(t('已匯入 {n} 筆任務（附加）。', {'n': items.length}));
      }
    } catch (error) {
      debugPrint('[import] $error');
      _setStatus(t('匯入失敗：格式不正確。'));
    }
  }

  // === 其他動作 ===

  void _addLabel() {
    if (app.store.addLabel(_label.text)) _label.clear();
  }

  Future<void> _deleteLabel(String label) async {
    final name = {'l': t(label)};
    if (await confirm(
      context,
      t('確定要刪除標籤「{l}」嗎？此操作無法復原。', name),
      again: t('再次確認：永久刪除標籤「{l}」。要繼續嗎？', name),
    )) {
      app.store.deleteLabel(label);
    }
  }

  Future<void> _clearChat() async {
    if (await confirm(
      context,
      t('確定要清除過去的聊天對話嗎？'),
      again: t('再次確認：這會永久刪除本機儲存的聊天紀錄。要繼續嗎？'),
    )) {
      app.chat.clearHistory();
      _setStatus(t('已清除過去對話。'));
    }
  }

  Future<void> _deleteAll() async {
    if (await confirm(
      context,
      t('確定要刪除所有待辦事項嗎？'),
      again: t('再次確認：這會永久刪除全部待辦事項。要繼續嗎？'),
    )) {
      app.store.deleteAll();
      _setStatus(t('已刪除所有待辦事項。'));
    }
  }

  Future<void> _unlockAdmin() async {
    final password = await showDialog<String>(
      context: context,
      builder: (_) => const _PasswordDialog(),
    );
    if (password == null) return;
    _setStatus(
      t(_settings.unlockAdmin(password) ? '管理員模式已開啟。' : '密碼錯誤，無法開啟管理員模式。'),
    );
  }

  Future<void> _calendar() async {
    final message = await app.gcal.importNow();
    if (message != null) _setStatus(message);
  }

  // === 畫面 ===

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([
      _settings,
      app.store,
      app.gcal,
      app.auth,
      app.language,
    ]),
    builder: (context, _) => SheetFrame(
      title: Text(t('設定')),
      children: [
        _account(context),
        _language(context),
        _Section(t('切換 AI 角色'), const [CharacterPicker()]),
        _Section(t('UI 外觀'), const [ThemePicker()]),
        _music(context),
        if (app.reminders.supported)
          _Section(null, [
            SecondaryButton(
              t('提醒與鬧鐘'),
              onPressed: () => showReminderSettings(context),
            ),
          ]),
        _apiKey(context),
        _labels(context),
        _googleCalendar(context),
        _Section(t('資料備份'), [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              SecondaryButton(t('匯出 JSON'), onPressed: () => _export('json')),
              SecondaryButton(t('匯出 iCal'), onPressed: () => _export('ics')),
              SecondaryButton(t('匯入 JSON'), onPressed: () => _import('json')),
              SecondaryButton(t('匯入 iCal'), onPressed: () => _import('ics')),
            ],
          ),
        ]),
        _Section(null, [
          Wrap(
            spacing: 8,
            runSpacing: 4,
            children: [
              SecondaryButton(t('清除過去對話'), onPressed: _clearChat),
              SecondaryButton(t('刪除所有待辦事項'), onPressed: _deleteAll),
            ],
          ),
        ]),
        _admin(context),
        _Section(t('支持開發'), [
          _StatusRow(
            t('點擊廣告贊助開發者，讓這個專案持續進化'),
            SecondaryButton(t('贊助開發者'), onPressed: openAdLink),
          ),
        ]),
      ],
    ),
  );

  Widget _account(BuildContext context) {
    final p = context.pal;
    final profile = app.auth.profile;
    return Material(
      color: Colors.transparent,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(color: p.border),
      ),
      clipBehavior: Clip.antiAlias,
      child: ListTile(
        leading: ProfilePhoto(profile?.photoUrl, size: 40),
        title: Text(
          profile?.firstName ?? t('會員'),
          style: TextStyle(fontWeight: FontWeight.w600, color: p.text),
        ),
        subtitle: Text(
          t('點擊查看會員資料'),
          style: TextStyle(fontSize: 12, color: p.muted),
        ),
        trailing: Icon(Icons.chevron_right, color: p.muted),
        onTap: () => showProfile(context),
      ),
    );
  }

  Widget _language(BuildContext context) {
    final native = I18n.nativeWords[app.i18n.lang];
    return _Section([?native, '語言', 'Language'].join(' / '), [
      InputDecorator(
        decoration: const InputDecoration(
          contentPadding: EdgeInsets.symmetric(horizontal: 12),
        ),
        child: DropdownButtonHideUnderline(
          child: DropdownButton<String>(
            value: app.i18n.lang,
            isExpanded: true,
            menuMaxHeight: 360,
            dropdownColor: context.pal.card,
            style: TextStyle(fontSize: 16, color: context.pal.text),
            items: [
              for (final entry in I18n.langs.entries)
                DropdownMenuItem(value: entry.key, child: Text(entry.value)),
            ],
            onChanged: (code) {
              app.setLang(code!);
              _setStatus('');
            },
          ),
        ),
      ),
    ]);
  }

  Widget _music(BuildContext context) => _Section(t('背景音樂'), [
    Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final entry in _tracks.entries)
          ChoiceTile(
            t(entry.value),
            selected: _settings.track == entry.key,
            onTap: () => _settings.track = entry.key,
          ),
      ],
    ),
    Row(
      children: [
        Text(t('音量'), style: TextStyle(color: context.pal.text)),
        Expanded(
          child: Slider(
            max: 100,
            value: _settings.volume.toDouble(),
            onChanged: _settings.track == 'off'
                ? null
                : (value) => _settings.volume = value.round(),
          ),
        ),
      ],
    ),
    Hint(t('語音對話或離開頁面時會自動暫停。')),
  ]);

  Widget _apiKey(BuildContext context) => _Section(t('Gemini API Key（選填）'), [
    Hint(t('填入自己的 Gemini API Key，或留空使用每日免費額度。')),
    const SizedBox(height: 10),
    TextField(
      controller: _key,
      obscureText: !_showKey,
      autocorrect: false,
      enableSuggestions: false,
      style: TextStyle(color: context.pal.text),
      decoration: InputDecoration(
        hintText: t('輸入 API Key（留空使用免費額度）'),
        suffixIcon: TextButton(
          onPressed: () => setState(() => _showKey = !_showKey),
          child: Text(t(_showKey ? '隱藏' : '顯示')),
        ),
      ),
      onChanged: (value) {
        _settings.apiKey = value;
        _setStatus(value.trim().isEmpty ? '' : t('輸入內容已自動儲存在這台裝置。'));
      },
    ),
    const SizedBox(height: 10),
    Align(
      alignment: Alignment.centerRight,
      child: SecondaryButton(
        t('清除'),
        onPressed: () {
          _key.clear();
          _settings.apiKey = '';
          _setStatus(t('已清除本機 API Key。'));
        },
      ),
    ),
    if (_settings.apiKey.isEmpty)
      Hint(
        t('今日免費次數剩餘：{n} 次（共 {max} 次）', {
          'n': _settings.aiRemaining,
          'max': Settings.dailyLimit,
        }),
      ),
    if (_status.isNotEmpty) Hint(_status),
  ]);

  Widget _labels(BuildContext context) {
    final p = context.pal;
    return _Section(t('主題標籤'), [
      Wrap(
        spacing: 8,
        children: [
          for (final label in app.store.labels)
            InputChip(
              label: Text(t(label), style: TextStyle(color: p.text)),
              backgroundColor: p.hover,
              deleteIconColor: p.muted,
              deleteButtonTooltipMessage: t('刪除標籤「{l}」', {'l': t(label)}),
              shape: StadiumBorder(side: BorderSide(color: p.border)),
              onDeleted: () => _deleteLabel(label),
            ),
        ],
      ),
      const SizedBox(height: 10),
      Row(
        spacing: 8,
        children: [
          Expanded(
            child: TextField(
              controller: _label,
              style: TextStyle(color: p.text),
              decoration: InputDecoration(hintText: t('新增標籤…')),
              onSubmitted: (_) => _addLabel(),
            ),
          ),
          SecondaryButton(t('新增'), onPressed: _addLabel),
        ],
      ),
    ]);
  }

  Widget _googleCalendar(BuildContext context) {
    final gcal = app.gcal;
    return _Section(t('Google 日曆'), [
      Hint(t('連結後，每天會提醒你把當天的行程加進「今天」。語音對話時，行程標題會和其他待辦一起傳給 AI。')),
      _StatusRow(
        t(
          !gcal.connected
              ? '尚未連結'
              : gcal.importedToday
              ? '今天的行程已匯入'
              : '已連結，尚未匯入今天的行程',
        ),
        SecondaryButton(
          t(gcal.connected ? '立即匯入' : '連結 Google 日曆'),
          onPressed: gcal.importing ? null : _calendar,
        ),
      ),
      if (gcal.connected)
        Align(
          alignment: Alignment.centerLeft,
          child: SecondaryButton(t('中斷連結'), onPressed: gcal.disconnect),
        ),
    ]);
  }

  Widget _admin(BuildContext context) {
    if (!_settings.admin) {
      return _Section(t('管理員模式'), [
        Align(
          alignment: Alignment.centerLeft,
          child: SecondaryButton(t('輸入密碼解鎖'), onPressed: _unlockAdmin),
        ),
      ]);
    }
    return _Section('🔐 ${t('管理員模式')}', [
      _StatusRow(
        t(_settings.adsDisabled ? '廣告已關閉' : '廣告已開啟（預設）'),
        SecondaryButton(
          t(_settings.adsDisabled ? '重新開啟廣告' : '關閉廣告'),
          onPressed: () => _settings.adsDisabled = !_settings.adsDisabled,
        ),
      ),
      const SizedBox(height: 6),
      Wrap(
        spacing: 8,
        children: [
          SecondaryButton(t('測試廣告'), onPressed: showAd),
          SecondaryButton(
            t(_settings.aiUnlimited ? '取消 AI 無限制' : 'AI 使用無限制'),
            onPressed: () => _settings.aiUnlimited = !_settings.aiUnlimited,
          ),
        ],
      ),
      Hint(t('開啟後不受每日次數限制，再按一次可恢復限制。')),
    ]);
  }
}

class _Section extends StatelessWidget {
  const _Section(this.title, this.children);
  final String? title;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 18),
    padding: const EdgeInsets.only(top: 14),
    decoration: BoxDecoration(
      border: Border(top: BorderSide(color: context.pal.border)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (title case final text?) FieldLabel(text, top: 0),
        ...children,
      ],
    ),
  );
}

class _StatusRow extends StatelessWidget {
  const _StatusRow(this.text, this.button);
  final String text;
  final Widget button;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(
      spacing: 12,
      children: [
        Expanded(
          child: Text(
            text,
            style: TextStyle(fontSize: 14, color: context.pal.text),
          ),
        ),
        Flexible(
          child: Align(alignment: Alignment.centerRight, child: button),
        ),
      ],
    ),
  );
}

class _PasswordDialog extends StatefulWidget {
  const _PasswordDialog();

  @override
  State<_PasswordDialog> createState() => _PasswordDialogState();
}

class _PasswordDialogState extends State<_PasswordDialog> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit() {
    app.sound.play(Sfx.close);
    Navigator.pop(context, _controller.text);
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(
      t('請輸入管理員密碼：'),
      style: TextStyle(fontSize: 16, color: context.pal.text),
    ),
    content: TextField(
      controller: _controller,
      autofocus: true,
      obscureText: true,
      style: TextStyle(color: context.pal.text),
      onSubmitted: (_) => _submit(),
    ),
    actions: [
      SecondaryButton(t('取消'), onPressed: () => Navigator.pop(context)),
      FilledButton(onPressed: _submit, child: Text(t('確定'))),
    ],
  );
}
