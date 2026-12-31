import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../core/util.dart';
import '../data/schema.dart';
import '../data/todo_store.dart';
import '../services/reminders.dart';
import '../services/sound.dart';
import 'reminder_sheet.dart';
import 'theme.dart';
import 'toast_host.dart';
import 'widgets.dart';

const priorityLabels = {1: '1 最高', 3: '3 高', 5: '5 中', 7: '7 低', 9: '9 最低'};
const visibilityLabels = {
  'PRIVATE': '私人',
  'PUBLIC': '公開',
  'CONFIDENTIAL': '機密',
};
const alarmLabels = {
  '-PT0M': '事件當下',
  '-PT15M': '15 分鐘前',
  '-PT30M': '30 分鐘前',
  '-PT60M': '1 小時前',
  '-PT1440M': '1 天前',
};

/// 提醒的名稱；不是固定選項時顯示實際時間
String alarmLabel(String trigger, [DateTime? base]) {
  if (alarmLabels[trigger] case final label?) return t(label);
  final offset = parseTrigger(trigger);
  return base == null || offset == null
      ? trigger
      : formatTodoTime(localDateTime(base.add(offset)));
}

/// 待辦的時間是沒有時區的本地時間；匯入的 iCal 可能帶 Z（UTC），先換成本地
DateTime? parseTodoTime(Object? value) =>
    value is String ? DateTime.tryParse(value)?.toLocal() : null;

String formatTodoTime(Object? value) {
  final time = parseTodoTime(value);
  return time == null
      ? ''
      : DateFormat.yMd(app.i18n.intlLocale).add_Hm().format(time);
}

Future<void> showTodoEditor(BuildContext context, String id) async {
  final todo = app.store.find(id);
  if (todo == null) return;
  await showSheet<void>(context, (_) => _EditSheet(todo: todo));
}

class _EditSheet extends StatefulWidget {
  const _EditSheet({required this.todo});
  final Todo todo;

  @override
  State<_EditSheet> createState() => _EditSheetState();
}

class _EditSheetState extends State<_EditSheet> {
  late final _summary = TextEditingController(text: widget.todo.summary);
  late final _description = TextEditingController(
    text: widget.todo.description,
  );
  late final _location = TextEditingController(
    text: widget.todo['location'] as String,
  );
  late String _bucket = widget.todo.bucket;
  late final Set<String> _categories = {...widget.todo.categories};

  /// 提醒時間 → 是不是鬧鐘
  late final Map<String, bool> _alarms = {
    for (final alarm in (widget.todo['valarm'] as List).cast<Map>())
      alarm['trigger'] as String: alarm['action'] == 'AUDIO',
  };
  late String? _due = widget.todo['due'] as String?;
  late String? _start = widget.todo['dtstart'] as String?;
  late String? _end = widget.todo['dtend'] as String?;
  late bool _allDay = widget.todo['allDay'] as bool;
  late bool _free = widget.todo['transp'] == 'TRANSPARENT';
  late String _visibility = widget.todo['visibility'] as String;
  late num? _priority = widget.todo['priority'] as num?;

  @override
  void dispose() {
    _summary.dispose();
    _description.dispose();
    _location.dispose();
    super.dispose();
  }

  Todo get _times => {'dtstart': _start, 'due': _due, 'allDay': _allDay};

  /// 原本沒有時間的待辦，設定時間後自動加上預設提醒；使用者自己改過提醒就不再動
  late bool _autoReminder =
      _alarms.isEmpty && reminderBase(widget.todo) == null;

  void _changeTime(VoidCallback change) => setState(() {
    final auto = _autoReminder;
    change();
    if (!auto) return;
    _alarms.clear();
    final trigger = defaultTrigger(_times, app.settings.defaultReminder);
    if (trigger != null) _alarms[trigger] = false;
  });

  void _editReminders(VoidCallback change) => setState(() {
    _autoReminder = false;
    change();
  });

  Future<DateTime?> _askDate(DateTime? current) => showDatePicker(
    context: context,
    initialDate: current ?? DateTime.now(),
    firstDate: DateTime(1970),
    lastDate: DateTime(2100),
  );

  Future<void> _pickDue() async {
    final date = await _askDate(parseTodoTime(_due));
    if (date == null || !mounted) return;
    _changeTime(() => _due = localDate(date));
  }

  Future<void> _pickTime(String? current, ValueChanged<String> onPicked) async {
    final initial = parseTodoTime(current);
    final date = await _askDate(initial);
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(initial ?? DateTime.now()),
    );
    if (time == null || !mounted) return;
    onPicked(
      localDateTime(
        DateTime(date.year, date.month, date.day, time.hour, time.minute),
      ),
    );
  }

  void _save() {
    final raw = _summary.text.trim();
    final parsed = app.store.parseTitle(raw, _categories.toList());
    final before = app.store.find(widget.todo.id);
    if (before == null || parsed.text.isEmpty) {
      if (before == null) Navigator.pop(context); // 編輯途中被另一台裝置刪掉
      return;
    }
    final alarmsBefore = {
      for (final alarm in before['valarm'] as List)
        (alarm as Map)['trigger']: alarm,
    };
    app.store.update(before.id, {
      'summary': parsed.text,
      'description': _description.text.trim(),
      'location': _location.text.trim(),
      'dtstart': _start,
      'dtend': _end,
      'due': _due,
      'allDay': _allDay,
      'timeBucket': _bucket,
      'categories': parsed.categories,
      'priority': _priority,
      'transp': _free ? 'TRANSPARENT' : 'OPAQUE',
      'visibility': _visibility,
      'valarm': [
        for (final MapEntry(key: trigger, value: isAlarm) in _alarms.entries)
          {
            ...?alarmsBefore[trigger],
            'trigger': trigger,
            'action': isAlarm ? 'AUDIO' : 'DISPLAY',
          },
      ],
      'sequence': (before['sequence'] as num) + 1,
    });
    app.sound.play(Sfx.save);
    Navigator.pop(context);

    final changes = [
      if (before.bucket != _bucket)
        t('移至「{b}」', {'b': t(bucketLabels[_bucket] ?? _bucket)}),
      for (final label in parsed.categories)
        if (!before.categories.contains(label)) t('加入「{l}」', {'l': t(label)}),
      for (final label in before.categories)
        if (!parsed.categories.contains(label)) t('移除「{l}」', {'l': t(label)}),
    ];
    if (changes.isNotEmpty) {
      showUndoToast(t('任務已{msgs}', {'msgs': changes.join(t('、'))}));
    }
    for (final tag in parsed.unknownTags) {
      askNewLabel(before.id, tag);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    final style = TextStyle(fontSize: 16, color: p.text);
    final base = reminderBase(_times);
    return SheetFrame(
      title: Text(t('完整編輯')),
      actions: [
        SecondaryButton(t('取消'), onPressed: () => Navigator.pop(context)),
        FilledButton(onPressed: _save, child: Text(t('儲存'))),
      ],
      children: [
        FieldLabel(t('標題'), top: 4),
        TextField(
          controller: _summary,
          style: style,
          minLines: 1,
          maxLines: 4,
          keyboardType: TextInputType.text,
          textInputAction: TextInputAction.done,
          decoration: InputDecoration(hintText: t('任務標題')),
        ),
        FieldLabel(t('備註')),
        TextField(
          controller: _description,
          style: style,
          minLines: 3,
          maxLines: 8,
          decoration: InputDecoration(hintText: t('備註（選填）')),
        ),
        FieldLabel(t('時間分類')),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final bucket in timeBuckets)
              PillChip(
                t(bucketLabels[bucket]!),
                selected: _bucket == bucket,
                onTap: () => setState(() => _bucket = bucket),
              ),
          ],
        ),
        FieldLabel(t('主題標籤')),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            // 待辦上已經從清單刪掉的標籤也列出來，才不會一存檔就消失
            for (final label in {
              ...app.store.labels,
              ...widget.todo.categories,
            })
              PillChip(
                t(label),
                selected: _categories.contains(label),
                onTap: () => setState(() {
                  if (!_categories.remove(label)) _categories.add(label);
                }),
              ),
          ],
        ),
        FieldLabel(t('截止日')),
        _DateField(
          value: _due ?? '',
          onTap: _pickDue,
          onClear: () => _changeTime(() => _due = null),
        ),
        FieldLabel(t('優先度')),
        Dropdown<num?>(
          value: _priority,
          items: {
            null: t('無'),
            for (final entry in priorityLabels.entries)
              entry.key: t(entry.value),
            // 匯入的資料可能有 2、4 這類數值
            if (_priority != null && !priorityLabels.containsKey(_priority))
              _priority: '$_priority',
          },
          onChanged: (value) => setState(() => _priority = value),
        ),
        FieldLabel(t('開始時間')),
        _DateField(
          value: formatTodoTime(_start),
          onTap: () =>
              _pickTime(_start, (value) => _changeTime(() => _start = value)),
          onClear: () => _changeTime(() => _start = null),
        ),
        FieldLabel(t('結束時間')),
        _DateField(
          value: formatTodoTime(_end),
          onTap: () => _pickTime(
            _end ?? _start,
            (value) => setState(() => _end = value),
          ),
          onClear: () => setState(() => _end = null),
        ),
        _CheckRow(
          t('全天事件'),
          value: _allDay,
          onChanged: (value) => _changeTime(() => _allDay = value),
        ),
        FieldLabel(t('地點'), top: 8),
        TextField(
          controller: _location,
          style: style,
          decoration: InputDecoration(hintText: t('地點（選填）')),
        ),
        _CheckRow(
          t('此事件不佔用時間（Free）'),
          value: _free,
          onChanged: (value) => setState(() => _free = value),
        ),
        FieldLabel(t('隱私'), top: 8),
        Dropdown<String>(
          value: _visibility,
          items: {
            for (final entry in visibilityLabels.entries)
              entry.key: t(entry.value),
            if (!visibilityLabels.containsKey(_visibility))
              _visibility: _visibility,
          },
          onChanged: (value) => setState(() => _visibility = value),
        ),
        FieldLabel(t('提醒')),
        if (_alarms.isNotEmpty)
          for (final MapEntry(key: trigger, value: isAlarm)
              in _alarms.entries.toList())
            ReminderRow(
              label: alarmLabel(trigger, base),
              isAlarm: isAlarm,
              onChanged: (value) =>
                  _editReminders(() => _alarms[trigger] = value),
              onDelete: () => _editReminders(() => _alarms.remove(trigger)),
            ),
        if (_alarms.isNotEmpty && base == null)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Hint(t('先設定開始時間或截止日，提醒才會生效。')),
          ),
        if (_alarms.length < maxReminders)
          Dropdown<String?>(
            value: null,
            items: {
              null: t('+ 新增提醒'),
              for (final trigger in alarmLabels.keys)
                if (!_alarms.containsKey(trigger)) trigger: alarmLabel(trigger),
            },
            onChanged: (value) {
              if (value != null) _editReminders(() => _alarms[value] = false);
            },
          ),
      ],
    );
  }
}

class _DateField extends StatelessWidget {
  const _DateField({
    required this.value,
    required this.onTap,
    required this.onClear,
  });

  final String value;
  final VoidCallback onTap;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: InputDecorator(
        decoration: InputDecoration(
          suffixIconConstraints: const BoxConstraints(minHeight: 44),
          suffixIcon: value.isEmpty
              ? Padding(
                  padding: const EdgeInsets.only(right: 12),
                  child: Icon(Icons.event, size: 20, color: p.muted),
                )
              : IconButton(
                  tooltip: t('清除'),
                  icon: Icon(Icons.close, size: 20, color: p.muted),
                  onPressed: onClear,
                ),
        ),
        child: Text(
          value.isEmpty ? '—' : value,
          style: TextStyle(
            fontSize: 16,
            color: value.isEmpty ? p.muted : p.text,
          ),
        ),
      ),
    );
  }
}

/// 下拉選單
class Dropdown<T> extends StatelessWidget {
  const Dropdown({
    super.key,
    required this.value,
    required this.items,
    required this.onChanged,
  });

  final T value;
  final Map<T, String> items;
  final ValueChanged<T> onChanged;

  @override
  Widget build(BuildContext context) {
    final p = context.pal;
    return InputDecorator(
      decoration: const InputDecoration(
        contentPadding: EdgeInsets.symmetric(horizontal: 12),
      ),
      child: DropdownButtonHideUnderline(
        child: DropdownButton<T>(
          value: value,
          isExpanded: true,
          dropdownColor: p.card,
          iconEnabledColor: p.muted,
          style: TextStyle(fontSize: 16, color: p.text),
          items: [
            for (final entry in items.entries)
              DropdownMenuItem(value: entry.key, child: Text(entry.value)),
          ],
          onChanged: (value) => onChanged(value as T),
        ),
      ),
    );
  }
}

class _CheckRow extends StatelessWidget {
  const _CheckRow(this.label, {required this.value, required this.onChanged});

  final String label;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) => CheckboxListTile(
    contentPadding: EdgeInsets.zero,
    dense: true,
    controlAffinity: ListTileControlAffinity.leading,
    title: Text(
      label,
      style: TextStyle(fontSize: 14, color: context.pal.muted),
    ),
    value: value,
    onChanged: (value) => onChanged(value ?? false),
  );
}
